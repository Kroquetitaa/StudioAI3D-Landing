import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import worker from '../_worker.js';

const site = 'https://studioai3d.com';
const pages = 'https://studioai3d.pages.dev';
const join = (fields = {}) => ({
  action: 'join',
  email: 'player+test@example.com',
  locale: 'es',
  newsletter: false,
  website: '',
  key: randomUUID(),
  ...fields
});
const leave = key => ({ action: 'leave', key });
const unsubscribe = key => ({ action: 'unsubscribe', key });
const accepted = () => Response.json({ id: randomUUID() });

// Cada prueba tiene una base vacía. Se ejecuta el SQL real del Worker, sin
// credenciales ni red. Como D1, batch ejecuta las sentencias en una transacción.
function fixture(t, { mail = false, respond = accepted } = {}) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec('PRAGMA foreign_keys = ON');
  const counts = db.prepare('SELECT total_changes() AS total, changes() AS direct');
  const binding = {
    prepare(sql) {
      let args = [];
      function execute() {
        // La tabla puede crearse en una sentencia anterior del mismo lote.
        const before = counts.get().total;
        const results = db.prepare(sql).all(...args).map(row => ({ ...row }));
        const { total, direct } = counts.get();
        const changes = total === before ? 0 : direct;
        return { success: true, meta: { changes }, results };
      }
      return {
        bind(...values) { args = values; return this; },
        run: execute,
        all: execute,
        first(column) {
          const [row] = execute().results;
          if (!row) return null;
          if (column === undefined) return row;
          if (!Object.hasOwn(row, column)) throw new Error('D1_COLUMN_NOTFOUND');
          return row[column];
        }
      };
    },
    batch(statements) {
      db.exec('BEGIN');
      try {
        const results = statements.map(stmt => stmt.run());
        db.exec('COMMIT');
        return results;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }
  };

  // Interceptar incluso las pruebas sin proveedor evita cualquier salida a la red.
  const env = { WAITLIST: binding };
  if (mail) env.RESEND_API_KEY = 'mock';
  const sent = [];
  const provider = t.mock.method(globalThis, 'fetch', async (input, init) => {
    const req = new Request(input, init);
    sent.push({ req, body: await req.json() });
    return respond(sent.length);
  });
  t.after(() => assert.equal(provider.mock.callCount(), mail ? sent.length : 0));
  return {
    env, sent,
    rows: () => db.prepare('SELECT * FROM waitlist ORDER BY email').all(),
    jobs: () => db.prepare('SELECT * FROM waitlist_welcome').all(),
    counters: () => db.prepare('SELECT * FROM waitlist_limits').all(),
    tables: () => db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()
  };
}

// Las respuestas públicas son deliberadamente iguales para altas nuevas y repetidas.
async function request(env, payload, expected = 200, options = {}) {
  const { host = site, origin = host, method = 'POST', query = '', headers = {} } = options;
  const req = new Request(host + '/api/waitlist' + query, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'CF-Connecting-IP': '192.0.2.1',
      ...(origin ? { Origin: origin } : {}),
      ...headers
    },
    body: method === 'POST' ? options.body ?? JSON.stringify(payload) : undefined,
    duplex: 'half'
  });
  const result = await worker.fetch(req, env);
  assert.equal(result.status, expected);
  assert.equal(result.headers.get('Cache-Control'), 'no-store');
  assert.equal(result.headers.get('Access-Control-Allow-Origin'), null);
  assert.match(result.headers.get('Content-Type'), /^application\/json/);
  assert.deepEqual(await result.json(), { ok: expected === 200 });
  return result.headers;
}

test('solo la ruta exacta de altas invoca la API y las demás conservan los recursos', async () => {
  const routes = JSON.parse(readFileSync(new URL('../_routes.json', import.meta.url), 'utf8'));
  assert.deepEqual(routes, { version: 1, include: ['/api/waitlist'], exclude: [] });
  const env = { ASSETS: { fetch: req => new Response(req.url) } };
  for (const path of ['/', '/assets/hero.js', '/api/other', '/api/waitlist/']) {
    const req = new Request(site + path);
    assert.equal(await (await worker.fetch(req, env)).text(), req.url);
  }
});

test('exige POST desde el mismo origen HTTPS autorizado', async t => {
  const { env, tables } = fixture(t);
  for (const method of ['GET', 'HEAD', 'OPTIONS', 'PUT', 'PATCH', 'DELETE']) {
    const headers = await request(env, null, 405, { method });
    assert.equal(headers.get('Allow'), 'POST');
  }
  for (const origin of ['', 'null', pages, 'https://example.org']) {
    await request(env, join(), 403, { origin });
  }
  for (const host of ['http://studioai3d.com', 'https://example.org', 'https://preview.studioai3d.pages.dev']) {
    await request(env, join(), 403, { host });
  }
  await request(env, join(), 400, { query: '?test=1' });
  assert.equal(tables().length, 0);
  await request(env, join(), 200, { host: pages });
});

test('rechaza tipos de contenido ajenos, JSON incorrecto y cuerpos de más de 2 KiB', async t => {
  const { env, tables } = fixture(t);
  for (const type of ['text/plain', 'application/jsonp', 'application/json; charset=latin1', 'multipart/form-data']) {
    await request(env, join(), 415, { headers: { 'Content-Type': type } });
  }
  await request(env, join(), 415, { headers: { 'Content-Encoding': 'gzip' } });
  for (const body of ['', 'null', '[]', '{}', '1', 'false', '{"key":', new Uint8Array([0xe2, 0x82])]) {
    await request(env, null, 400, { body });
  }
  await request(env, join(), 413, { headers: { 'Content-Length': '2049' } });
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(1900));
      controller.enqueue(new Uint8Array(149));
      controller.close();
    }
  });
  await request(env, null, 413, { body });
  assert.equal(tables().length, 0);
  await request(env, null, 200, {
    body: JSON.stringify(join()).padEnd(2048),
    headers: { 'Content-Type': 'application/json; charset=UTF-8' }
  });
});

test('valida campos, dirección y clave, y descarta altas automáticas sin guardar nada', async t => {
  const { env, tables } = fixture(t);
  for (const email of [
    null, 7, '', 'name', '@example.com', 'a@localhost', 'a..b@example.com',
    'a b@example.com', 'a@@example.com', 'a@.example.com', 'a@-example.com',
    'a@example.com\ncc:a@example.org', 'x'.repeat(65) + '@example.com'
  ]) {
    await request(env, join({ email }), 400);
  }
  for (const fields of [
    { newsletter: 'false' }, { newsletter: 0 }, { admin: true }, { locale: 'en' },
    { action: 'delete' }, { website: null }, { website: undefined }, { key: 123 },
    { key: '00000000-0000-0000-0000-000000000000' }, { key: '11111111-1111-3111-8111-111111111111' }
  ]) {
    await request(env, join(fields), 400);
  }
  await request(env, leave('not-a-key'), 400);
  await request(env, join({ action: 'leave' }), 400);
  await request(env, join({ website: 'bot.example.org' }));
  assert.equal(tables().length, 0);
});

test('normaliza el correo y solo la clave original permite cambiar el consentimiento', async t => {
  const { env, rows } = fixture(t);
  const user = join({ email: '  PLAYER+Test@example.COM ' });
  await request(env, user);
  const [first] = rows();
  assert.equal(first.email, 'player+test@example.com');
  assert.equal(first.locale, 'es');
  assert.equal(first.newsletter, 0);
  assert.equal(first.newsletter_opt_in_at, null);
  assert.match(first.key_hash, /^[a-f0-9]{64}$/);
  assert(!JSON.stringify(first).includes(user.key));
  await request(env, user);
  await request(env, join({ newsletter: true, locale: 'fr' }));
  assert.deepEqual(rows(), [first]);

  const optedIn = { ...user, key: user.key.toUpperCase(), locale: 'en-GB', newsletter: true };
  await request(env, optedIn);
  const [updated] = rows();
  assert.equal(updated.newsletter, 1);
  assert.equal(updated.locale, 'en-GB');
  assert(updated.newsletter_opt_in_at);
  assert.equal(updated.created_at, first.created_at);
  await request(env, { ...optedIn, locale: 'en-US' });
  assert.equal(rows()[0].newsletter_opt_in_at, updated.newsletter_opt_in_at);
  await request(env, { ...user, locale: 'de' });
  assert.equal(rows()[0].newsletter, 0);
  assert.equal(rows()[0].newsletter_opt_in_at, null);
});

test('una clave identifica una sola dirección y la baja es idempotente', async t => {
  const { env, rows } = fixture(t);
  const a = join();
  const b = join({ email: 'other@example.org', newsletter: true, locale: 'fr' });
  await request(env, a);
  await request(env, b);
  const original = rows();
  assert.equal(original.length, 2);
  await request(env, { ...a, email: 'third@example.net' });
  await request(env, { ...b, key: a.key, newsletter: false });
  await request(env, leave(randomUUID()));
  assert.deepEqual(rows(), original);
  await request(env, leave(a.key.toUpperCase()));
  await request(env, leave(a.key));
  assert.deepEqual(rows().map(row => row.email), [b.email]);
});

test('las solicitudes simultáneas no duplican el correo ni sustituyen la clave', async t => {
  const { env, rows } = fixture(t);
  const user = join();
  await request(env, user);
  const original = rows();
  await Promise.all(Array.from({ length: 8 }, () => request(env, join({ newsletter: true }))));
  assert.deepEqual(rows(), original);
});

function unsubscribeToken({ text, html }, locale) {
  const link = text.match(/^https:\/\/studioai3d\.com\/\?lang=([\w-]+)#unsubscribe=([a-f0-9]{64})$/m);
  assert.ok(link, 'La versión de texto debe incluir el enlace de baja');
  assert.equal(link[1], locale);
  assert.ok(html.includes('href="' + link[0] + '"'));
  return link[2];
}

for (const [locale, subject, date] of [
  ['es', /lista de espera/i, '10 de enero de 2027'],
  ['de', /Warteliste/i, '10. Januar 2027'],
  ['en-GB', /waiting list/i, '10 January 2027'],
  ['en-US', /waitlist/i, 'January 10, 2027'],
  ['fr', /liste d[’']attente/i, '10 janvier 2027']
]) {
  test('bienvenida sin suscripción a novedades en ' + locale, async t => {
    const { env, sent, jobs, rows } = fixture(t, { mail: true });
    const user = join({ locale, email: '  PLAYER+Test@example.COM ' });
    await request(env, user);
    assert.equal(rows()[0].newsletter, 0);
    assert.equal(sent.length, 1);
    const [{ req, body }] = sent;
    assert.equal(req.url, 'https://api.resend.com/emails');
    assert.equal(req.method, 'POST');
    assert.equal(req.headers.get('Authorization'), 'Bearer mock');
    assert.match(req.headers.get('Content-Type'), /^application\/json\b/);
    assert.ok(req.headers.get('Idempotency-Key'));
    assert.equal(body.from, 'StudioAI 3D <beta@studioai3d.com>');
    assert.deepEqual(body.to, ['player+test@example.com']);
    assert.equal(body.reply_to, 'beta@studioai3d.com');
    assert.match(body.subject, subject);
    assert.ok(body.html.includes('lang="' + locale + '"'));
    assert.ok(body.text.includes(date));
    assert.ok(body.html.includes(date));
    assert.ok(!JSON.stringify(body).includes(user.key));
    const token = unsubscribeToken(body, locale);
    assert.equal(jobs()[0].state, 'accepted');
    assert.ok(!JSON.stringify(jobs()).includes(token));
  });
}

test('el señuelo, los duplicados, los cambios y la baja local no añaden envíos', async t => {
  const { env, sent, rows, jobs } = fixture(t, { mail: true });
  await request(env, join({ website: 'bot.example.org' }));
  assert.equal(sent.length, 0);
  const user = join({ newsletter: true });
  await Promise.all([request(env, user), request(env, user)]);
  assert.equal(sent.length, 1);
  await request(env, join({ email: user.email.toUpperCase() }));
  assert.equal(rows()[0].newsletter, 1);
  await request(env, { ...user, newsletter: false, locale: 'de' });
  assert.equal(rows()[0].newsletter, 0);
  await request(env, leave(user.key));
  assert.equal(rows().length, 0);
  assert.equal(jobs().length, 0);
  assert.equal(sent.length, 1);
});

test('el enlace de baja es idempotente y solo cancela el alta que lo originó', async t => {
  const { env, sent, rows, jobs } = fixture(t, { mail: true });
  const a = join({ newsletter: true });
  const b = join({ email: 'other@example.org' });
  await request(env, a);
  await request(env, b);
  assert.equal(sent.length, 2);
  const key = unsubscribeToken(sent[0].body, a.locale);
  await request(env, unsubscribe(a.key), 400);
  await request(env, unsubscribe(key.slice(1)), 400);
  await request(env, unsubscribe('g'.repeat(64)), 400);
  await request(env, leave(key), 400);
  await request(env, unsubscribe('0'.repeat(64)));
  assert.equal(rows().length, 2);
  await request(env, unsubscribe(key));
  await request(env, unsubscribe(key));
  assert.deepEqual(rows().map(row => row.email), [b.email]);
  assert.equal(jobs().length, 1);
  assert.equal(sent.length, 2);
  await request(env, join({ email: a.email }));
  await request(env, unsubscribe(key));
  assert.equal(rows().length, 2);
  assert.equal(sent.length, 3);
});

test('un fallo temporal conserva el alta y el reintento usa el mismo mensaje y clave', async t => {
  const { env, sent, rows, jobs } = fixture(t, {
    mail: true,
    respond: n => n === 1 ? new Response(null, { status: 503 }) : accepted()
  });
  t.mock.method(console, 'warn', () => {});
  const start = Date.now();
  const clock = t.mock.method(Date, 'now', () => start);
  const user = join();
  await request(env, user, 200);
  assert.equal(rows()[0].email, user.email);
  assert.equal(jobs()[0].state, 'pending');
  await request(env, user);
  assert.equal(sent.length, 1);
  clock.mock.mockImplementation(() => start + 60_001);
  await request(env, user);
  assert.equal(sent.length, 2);
  const id = sent[0].req.headers.get('Idempotency-Key');
  assert.ok(id);
  assert.equal(sent[1].req.headers.get('Idempotency-Key'), id);
  assert.deepEqual(sent[1].body, sent[0].body);
  assert.equal(jobs()[0].state, 'accepted');
  await request(env, user);
  assert.equal(sent.length, 2);
});

test('un error de red mantiene el alta y la baja cancela el envío pendiente', async t => {
  const { env, sent, rows, jobs } = fixture(t, {
    mail: true,
    respond: () => { throw new TypeError('offline'); }
  });
  t.mock.method(console, 'warn', () => {});
  const user = join();
  await request(env, user, 200);
  assert.equal(rows()[0].email, user.email);
  assert.equal(jobs()[0].state, 'pending');
  await request(env, leave(user.key));
  assert.equal(jobs().length, 0);
  assert.equal(sent.length, 1);
});

test('limita altas y bajas por separado y retira contadores caducados', async t => {
  const { env, counters, rows } = fixture(t);
  const start = Date.UTC(2026, 11, 26, 18, 1, 0);
  const clock = t.mock.method(Date, 'now', () => start);
  const user = join();
  for (let i = 0; i < 10; i++) await request(env, user);
  const headers = await request(env, join({ email: 'ignored@example.com' }), 429);
  assert.equal(headers.get('Retry-After'), '540');
  assert.equal(rows().length, 1);
  await request(env, leave(user.key));
  assert.equal(rows().length, 0);
  for (let i = 1; i < 30; i++) await request(env, leave(randomUUID()));
  await request(env, leave(randomUUID()), 429);
  const old = counters();
  assert.equal(old.length, 2);
  assert(!JSON.stringify(old).includes('192.0.2.1'));
  clock.mock.mockImplementation(() => start + 600_000);
  await request(env, user);
  assert.equal(counters().length, 1);
  assert.notEqual(counters()[0].period, old[0].period);
});

test('una base ausente o una excepción de D1 devuelven un error sin datos internos', async t => {
  const { env, rows } = fixture(t);
  await request({}, join(), 503);
  await request({ WAITLIST: { prepare() { throw new Error('D1 error'); } } }, join(), 503);
  await request(env, join());
  env.WAITLIST.batch = () => { throw new Error('D1 unavailable'); };
  await request(env, join({ email: 'second@example.org' }), 503);
  assert.equal(rows().length, 1);
});
