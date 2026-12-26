// Cloudflare Pages, modo avanzado. WAITLIST es un binding D1, no una variable pública.
const endpoint = '/api/waitlist';
const allowed = new Set(['https://studioai3d.com', 'https://studioai3d.pages.dev']);
const locales = new Set(['es', 'en-GB', 'en-US', 'de', 'fr']);
const maxBytes = 2048;
const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ready = new WeakSet();

function reply(status, headers = {}) {
  return Response.json({ ok: status === 200 }, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...headers
    }
  });
}

// El límite se aplica también a peticiones que no indiquen Content-Length.
async function readBody(stream) {
  if (!stream) return null;
  const reader = stream.getReader();
  const bytes = new Uint8Array(maxBytes);
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.byteLength > maxBytes - length) {
        await reader.cancel();
        return undefined;
      }
      bytes.set(value, length);
      length += value.byteLength;
    }
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, length));
    return JSON.parse(text);
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

function normalizeEmail(value) {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (email.length > 254) return null;
  const parts = email.split('@');
  if (parts.length !== 2) return null;
  const [local, domain] = parts;
  if (!local || local.length > 64 || local.startsWith('.') || local.endsWith('.') ||
      local.includes('..') || !/^[a-z0-9.!#$%&'*+/=?^_\x60{|}~-]+$/.test(local)) return null;
  const labels = domain.split('.');
  if (labels.length < 2 || !/^(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/.test(labels.at(-1))) return null;
  if (labels.some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return null;
  return email;
}

async function digest(text) {
  const bytes = new TextEncoder().encode(text);
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
}

// Los contadores son por grupos de red y operación. Se reparten de nuevo cada
// 10 minutos. No almacenamos IP, hash de IP completo ni vínculo con las altas.
async function checkLimit(db, request, joining) {
  const windowSeconds = 600;
  const now = Math.floor(Date.now() / 1000);
  const period = Math.floor(now / windowSeconds);
  const address = request.headers.get('CF-Connecting-IP') || 'unknown';
  const id = await digest(period + ':' + address);
  const bucket = ((id[0] << 4) | (id[1] >> 4)) + (joining ? 0 : 4096);
  const statements = [];

  if (!ready.has(db)) {
    statements.push(db.prepare(`CREATE TABLE IF NOT EXISTS waitlist (
      email TEXT COLLATE NOCASE PRIMARY KEY NOT NULL,
      locale TEXT NOT NULL,
      newsletter INTEGER NOT NULL CHECK (newsletter IN (0, 1)),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      newsletter_opt_in_at TEXT,
      key_hash TEXT NOT NULL UNIQUE
    )`));
    statements.push(db.prepare(`CREATE TABLE IF NOT EXISTS waitlist_limits (
      period INTEGER NOT NULL, bucket INTEGER NOT NULL, hits INTEGER NOT NULL,
      PRIMARY KEY (period, bucket)
    ) WITHOUT ROWID`));
  }
  // La primera solicitud del siguiente intervalo retira los contadores caducados.
  statements.push(db.prepare('DELETE FROM waitlist_limits WHERE period < ?').bind(period));
  statements.push(db.prepare(`INSERT INTO waitlist_limits (period, bucket, hits)
    VALUES (?, ?, 1)
    ON CONFLICT (period, bucket) DO UPDATE SET hits = hits + 1
    WHERE hits < ?`).bind(period, bucket, joining ? 10 : 30));

  const result = await db.batch(statements);
  if (result.some(row => !row.success)) throw new Error('D1');
  ready.add(db);
  return result.at(-1).meta.changes === 1 ? 0 : windowSeconds - (now % windowSeconds);
}

async function save(db, data, email) {
  const key = await digest(data.key.toLowerCase());
  const hash = Array.from(key, byte => byte.toString(16).padStart(2, '0')).join('');

  if (data.action === 'leave') {
    return db.prepare('DELETE FROM waitlist WHERE key_hash = ?').bind(hash).run();
  }

  const now = new Date().toISOString();
  // Una misma clave no da de alta varios correos. Para cambiar el consentimiento
  // deben coincidir la dirección y su clave. Las repeticiones son idempotentes.
  return db.prepare(`INSERT INTO waitlist
    (email, locale, newsletter, created_at, updated_at, newsletter_opt_in_at, key_hash)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (email) DO UPDATE SET
      locale = excluded.locale,
      newsletter = excluded.newsletter,
      updated_at = excluded.updated_at,
      newsletter_opt_in_at = CASE
        WHEN excluded.newsletter = 0 THEN NULL
        ELSE COALESCE(waitlist.newsletter_opt_in_at, excluded.newsletter_opt_in_at)
      END
    WHERE waitlist.key_hash = excluded.key_hash
      AND (waitlist.locale != excluded.locale OR waitlist.newsletter != excluded.newsletter)
    ON CONFLICT (key_hash) DO NOTHING`)
    .bind(email, data.locale, data.newsletter ? 1 : 0, now, now, data.newsletter ? now : null, hash)
    .run();
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== endpoint) return env.ASSETS.fetch(request);
    if (request.method !== 'POST') return reply(405, { Allow: 'POST' });
    if (!allowed.has(url.origin) || request.headers.get('Origin') !== url.origin) return reply(403);
    if (url.search) return reply(400);
    const type = request.headers.get('Content-Type') || '';
    if (!/^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?$/i.test(type) ||
        request.headers.has('Content-Encoding')) return reply(415);
    if (Number(request.headers.get('Content-Length')) > maxBytes) return reply(413);

    const data = await readBody(request.body);
    if (data === undefined) return reply(413);
    if (!data || typeof data !== 'object' || Array.isArray(data) ||
        typeof data.key !== 'string' || !uuidV4.test(data.key)) return reply(400);

    const joining = data.action === 'join';
    let email;
    if (joining) {
      email = normalizeEmail(data.email);
      if (!email || typeof data.newsletter !== 'boolean' || !locales.has(data.locale) ||
          typeof data.website !== 'string' || Object.keys(data).length !== 6) return reply(400);
      if (data.website !== '') return reply(200);
    } else if (data.action !== 'leave' || Object.keys(data).length !== 2) {
      return reply(400);
    }

    try {
      const db = env.WAITLIST;
      if (!db) return reply(503);
      const retry = await checkLimit(db, request, joining);
      if (retry) return reply(429, { 'Retry-After': String(retry) });
      const result = await save(db, data, email);
      return reply(result.success ? 200 : 503);
    } catch {
      // No exponer errores de D1, datos personales ni información de registro.
      return reply(503);
    }
  }
};
