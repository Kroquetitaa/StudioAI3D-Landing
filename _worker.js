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
async function readBody(stream, limit = maxBytes) {
  if (!stream) return null;
  const reader = stream.getReader();
  const bytes = new Uint8Array(limit);
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.byteLength > limit - length) {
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
    statements.push(db.prepare(`CREATE TABLE IF NOT EXISTS waitlist_welcome (
      id TEXT PRIMARY KEY NOT NULL,
      key_hash TEXT NOT NULL UNIQUE REFERENCES waitlist(key_hash) ON DELETE CASCADE,
      locale TEXT NOT NULL,
      unsubscribe_hash TEXT NOT NULL UNIQUE,
      created_at INTEGER NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      next_attempt INTEGER NOT NULL DEFAULT 0,
      last_status INTEGER,
      state TEXT NOT NULL DEFAULT 'pending'
    )`));
    statements.push(db.prepare(`CREATE INDEX IF NOT EXISTS waitlist_welcome_pending
      ON waitlist_welcome(state, next_attempt, created_at)`));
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

async function hashText(input) {
  return Array.from(await digest(input), b => b.toString(16).padStart(2, '0')).join('');
}

async function unsubscribeKey(job) {
  return hashText('studio/leave/' + job.id + '/' + job.key_hash);
}

async function save(db, data, email, enabled) {
  if (data.action === 'unsubscribe') {
    // Solo autoriza la baja. No sirve para consultar la cuenta o cambiar preferencias.
    const deleted = await db.prepare(`DELETE FROM waitlist WHERE key_hash =
      (SELECT key_hash FROM waitlist_welcome WHERE unsubscribe_hash = ?)`)
      .bind(await hashText(data.key)).run();
    return { success: deleted.success };
  }
  const hash = await hashText(data.key.toLowerCase());
  if (data.action === 'leave') {
    return db.prepare('DELETE FROM waitlist WHERE key_hash = ?').bind(hash).run();
  }

  const now = new Date().toISOString();
  const consent = data.newsletter ? 1 : 0;
  const job = { id: crypto.randomUUID(), key_hash: hash };
  const cancel = await hashText(await unsubscribeKey(job));
  // Inserción, reserva del único mensaje y cambios de preferencias se confirman
  // en la misma transacción. Las altas anteriores al lanzamiento no se importan.
  const results = await db.batch([
    db.prepare(`INSERT INTO waitlist
      (email, locale, newsletter, created_at, updated_at, newsletter_opt_in_at, key_hash)
      VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`)
      .bind(email, data.locale, consent, now, now, consent ? now : null, hash),
    db.prepare(`INSERT INTO waitlist_welcome
      (id, key_hash, locale, unsubscribe_hash, created_at)
      SELECT ?, key_hash, locale, ?, ? FROM waitlist
      WHERE email = ? AND key_hash = ? AND created_at = ? AND ? = 1
      ON CONFLICT(key_hash) DO NOTHING`)
      .bind(job.id, cancel, Date.now(), email, hash, now, enabled ? 1 : 0),
    db.prepare(`UPDATE waitlist SET locale = ?, newsletter = ?, updated_at = ?,
      newsletter_opt_in_at = CASE WHEN ? = 0 THEN NULL ELSE COALESCE(newsletter_opt_in_at, ?) END
      WHERE email = ? AND key_hash = ? AND (locale != ? OR newsletter != ?)`)
      .bind(data.locale, consent, now, consent, now, email, hash, data.locale, consent)
  ]);
  return { success: results.every(r => r.success), welcome: results[1].meta.changes === 1 ? job.id : null };
}

async function sendWelcome(db, apiKey, id) {
  // El servidor decide destinatario, remitente, contenido y dominio de los enlaces.
  const now = Date.now();
  const job = await db.prepare(`SELECT w.*, s.email FROM waitlist_welcome w
    JOIN waitlist s ON s.key_hash = w.key_hash WHERE w.id = ?
    AND w.state = 'pending' AND w.next_attempt <= ? AND w.created_at > ?`)
    .bind(id, now, now - 23 * 3600000).first();
  if (!job) return;
  const claim = await db.prepare(`UPDATE waitlist_welcome SET attempts = attempts + 1,
    next_attempt = ? WHERE id = ? AND state = 'pending' AND next_attempt <= ?`)
    .bind(now + 60000, id, now).run();
  if (claim.meta.changes !== 1) return;
  const unsubscribe = 'https://studioai3d.com/?lang=' + job.locale + '#unsubscribe=' + await unsubscribeKey(job);
  const message = welcomeEmail(job.locale, unsubscribe);
  let status = 0;
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
      headers: {
        'Authorization': 'Bearer ' + apiKey,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'studioai3d-welcome/' + job.id
      },
      body: JSON.stringify({
        from: 'StudioAI 3D <beta@studioai3d.com>', to: [job.email], reply_to: 'beta@studioai3d.com',
        subject: message.subject, html: message.html, text: message.text
      })
    });
    status = response.status;
    if (response.ok && !(await response.json()).id) status = 0;
  } catch {
    // Se conserva únicamente el código de respuesta, sin datos ni claves en el registro.
    status = 0;
  }
  const accepted = status >= 200 && status < 300;
  const temporary = !status || status === 408 || status === 429 || status >= 500;
  const state = accepted ? 'accepted' : temporary && job.attempts < 3 ? 'pending' : 'failed';
  const after = [60000, 300000, 3600000, 0][job.attempts] || 0;
  await db.prepare(`UPDATE waitlist_welcome SET state = ?, last_status = ?, next_attempt = ?
    WHERE id = ?`).bind(state, status, now + after, job.id).run();
  if (!accepted) console.warn('welcome: ' + state + ' (' + status + ')');
}

async function deliver(db, apiKey, id) {
  try {
    if (id) await sendWelcome(db, apiKey, id);
    // Recupera un envío pendiente en la siguiente petición sin bloquear el formulario.
    const now = Date.now();
    const retry = await db.prepare(`SELECT id FROM waitlist_welcome WHERE state = 'pending'
      AND next_attempt <= ? AND created_at > ? AND id != ?
      ORDER BY next_attempt, created_at LIMIT 1`).bind(now, now - 23 * 3600000, id || '').first();
    if (retry) await sendWelcome(db, apiKey, retry.id);
  } catch {
    console.warn('welcome: no se pudo completar el envío');
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) {
      // Una copia sin empaquetar nunca sirve desde ASSETS la carpeta de administración.
      if (typeof adminRouter !== 'function') return reply(404);
      return adminRouter(request, env, url);
    }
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
        typeof data.key !== 'string') return reply(400);
    const validKey = data.action === 'unsubscribe' ? /^[a-f0-9]{64}$/ : uuidV4;
    if (!validKey.test(data.key)) return reply(400);

    const joining = data.action === 'join';
    let email;
    if (joining) {
      email = normalizeEmail(data.email);
      if (!email || typeof data.newsletter !== 'boolean' || !locales.has(data.locale) ||
          typeof data.website !== 'string' || Object.keys(data).length !== 6) return reply(400);
      if (data.website !== '') return reply(200);
    } else if (!['leave', 'unsubscribe'].includes(data.action) || Object.keys(data).length !== 2) {
      return reply(400);
    }

    try {
      const db = env.WAITLIST;
      if (!db) return reply(503);
      const retry = await checkLimit(db, request, joining);
      if (retry) return reply(429, { 'Retry-After': String(retry) });
      const result = await save(db, data, email, Boolean(env.RESEND_API_KEY));
      if (result.success && joining && env.RESEND_API_KEY) {
        const task = deliver(db, env.RESEND_API_KEY, result.welcome);
        if (ctx?.waitUntil) ctx.waitUntil(task);
        else await task;
      }
      return reply(result.success ? 200 : 503);
    } catch {
      // No exponer errores de D1, datos personales ni información de registro.
      return reply(503);
    }
  }
};

// Correo transaccional independiente de los scripts de la landing.
function welcomeEmail(locale, unsubscribeUrl) {
  const requested = String(locale || "es").trim().toLowerCase().replace(/_/g, "-");
  const language = requested.split("-")[0];
  const lang = language === "en" ? (requested === "en-us" ? "en-US" : "en-GB")
    : language === "de" || language === "fr" ? language : "es";
  const en = {
    subject: "You’re on the StudioAI 3D beta waiting list",
    title: "You’re on the list.",
    message: "Thanks for joining the StudioAI 3D beta waiting list. We’ll email you when the beta is available.",
    release: "Planned launch",
    date: "10 January 2027",
    systems: "Platforms",
    action: "Explore the demo",
    alt: "A 3D lighthouse on a rocky island",
    help: "Questions?",
    unsubscribe: "Leave the waiting list"
  };
  const t = ({
    es: {
      subject: "Ya estás en la lista de espera de StudioAI 3D",
      title: "Ya estás en la lista.",
      message: "Gracias por apuntarte a la lista de espera de StudioAI 3D. Te avisaremos por correo cuando la beta esté disponible.",
      release: "Lanzamiento previsto",
      date: "10 de enero de 2027",
      systems: "Plataformas",
      action: "Explorar la demo",
      alt: "Faro en 3D sobre una isla rocosa",
      help: "¿Alguna duda?",
      unsubscribe: "Darme de baja de la lista"
    },
    "en-GB": en,
    "en-US": {
      ...en,
      subject: "You’re on the StudioAI 3D beta waitlist",
      message: "Thanks for joining the StudioAI 3D beta waitlist. We’ll email you when the beta is available.",
      date: "January 10, 2027",
      unsubscribe: "Leave the waitlist"
    },
    de: {
      subject: "Du stehst auf der Warteliste für StudioAI 3D",
      title: "Du bist auf der Liste.",
      message: "Danke für deine Anmeldung zur Warteliste von StudioAI 3D. Wir schicken dir eine E-Mail, sobald die Beta verfügbar ist.",
      release: "Geplanter Start",
      date: "10. Januar 2027",
      systems: "Plattformen",
      action: "Demo erkunden",
      alt: "3D-Leuchtturm auf einer Felseninsel",
      help: "Noch Fragen?",
      unsubscribe: "Von der Warteliste abmelden"
    },
    fr: {
      subject: "Ton inscription à la liste d’attente de StudioAI 3D est confirmée",
      title: "Tu es sur la liste !",
      message: "Merci pour ton inscription à la liste d’attente de StudioAI 3D. Nous te préviendrons par e-mail dès que la bêta sera disponible.",
      release: "Sortie prévue",
      date: "10 janvier 2027",
      systems: "Plateformes",
      action: "Explorer la démo",
      alt: "Phare en 3D sur un îlot rocheux",
      help: "Une question ?",
      unsubscribe: "Me retirer de la liste d’attente"
    }
  })[lang];
  const escape = value => String(value)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const support = "beta@studioai3d.com";
  const demo = "https://studioai3d.com/?lang=" + lang + "#hero";
  const address = String(unsubscribeUrl || "").trim().replace(/[\u0000-\u001f\u007f]/g, "");
  const leave = /^https?:\/\//i.test(address) ? address : "mailto:" + support + "?subject=Unsubscribe";
  const text = [
    "StudioAI 3D · BETA", "", t.title, t.message, "",
    t.release + " · " + t.date, t.systems + " · Windows · macOS", "",
    t.action, demo, "", t.help + " " + support, "", t.unsubscribe, leave
  ].join("\n");
  const font = "Arial,Helvetica,sans-serif";
  const html = `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="dark">
  <meta name="supported-color-schemes" content="dark">
  <title>${escape(t.subject)}</title>
  <style>
    @media only screen and (max-width:480px) {
      .outer {padding:12px 8px !important}
      .header {padding:18px 20px !important}
      .copy {padding:0 20px !important}
      .headline {font-size:26px !important;line-height:32px !important}
      .island {width:208px !important}
      .facts {padding:20px 14px 0 !important}
      .fact {display:block !important;width:100% !important;padding:13px 0 !important}
      .second {border-left:0 !important;border-top:1px solid #33363f !important}
      .action {padding:24px 12px !important}
    }
  </style>
</head>
<body bgcolor="#101115" style="margin:0;padding:0;background-color:#101115;color:#f6f7fb;font-family:${font};-webkit-text-size-adjust:100%;">
  <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${escape(t.release)} · ${escape(t.date)} · Windows · macOS</div>
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" bgcolor="#101115" style="width:100%;background-color:#101115;border-collapse:collapse;">
    <tr>
      <td class="outer" align="center" style="padding:32px 12px;">
        <!--[if mso]><table role="presentation" width="580" border="0" cellspacing="0" cellpadding="0"><tr><td><![endif]-->
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" bgcolor="#191b21" style="width:100%;max-width:580px;background-color:#191b21;border:1px solid #30333b;border-radius:20px;border-spacing:0;font-family:${font};">
          <tr>
            <td class="header" style="padding:20px 30px;border-bottom:1px solid #30333b;">
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td valign="middle" style="font-family:${font};font-size:22px;line-height:28px;font-weight:bold;letter-spacing:-0.8px;color:#fafbff;">StudioAI <span style="color:#ff8848;">3D</span></td>
                  <td valign="middle" align="right" style="font-family:${font};font-size:11px;line-height:18px;font-weight:bold;letter-spacing:1.6px;color:#ff9b67;">BETA</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td align="center" bgcolor="#191b21" style="padding:8px 0 0;background-color:#191b21;background-image:radial-gradient(ellipse at 50% 50%,#354253 0%,#191b21 70%);">
              <img class="island" src="https://studioai3d.com/assets/frames/faro-3d.webp" width="248" alt="${escape(t.alt)}" style="display:block;width:248px;max-width:92%;height:auto;color:#d7dbe6;font-family:${font};font-size:13px;line-height:20px;border:0;outline:none;text-decoration:none;">
            </td>
          </tr>
          <tr>
            <td class="copy" align="center" style="padding:0 48px;">
              <h1 class="headline" style="margin:0;font-family:${font};font-size:34px;line-height:42px;font-weight:bold;letter-spacing:-1px;color:#fafbff;">${escape(t.title)}</h1>
              <p style="margin:12px 0 0;font-family:${font};font-size:16px;line-height:25px;color:#c5c9d4;">${escape(t.message)}</p>
            </td>
          </tr>
          <tr>
            <td class="facts" style="padding:26px 36px 0;">
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" bgcolor="#22252d" style="width:100%;background-color:#22252d;border:1px solid #33363f;border-spacing:0;border-radius:12px;">
                <tr>
                  <td class="fact" align="center" valign="middle" width="50%" style="padding:17px 4px;font-family:${font};color:#f6f7fb;font-size:16px;line-height:24px;">
                    <span style="font-size:12px;line-height:18px;color:#b8bece;">${escape(t.release)}</span><br>
                    <strong>${escape(t.date)}</strong>
                  </td>
                  <td class="fact second" align="center" valign="middle" width="50%" style="padding:17px 4px;border-left:1px solid #33363f;font-family:${font};color:#f6f7fb;font-size:16px;line-height:24px;">
                    <span style="font-size:12px;line-height:18px;color:#b8bece;">${escape(t.systems)}</span><br>
                    <strong>Windows · macOS</strong>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td class="action" align="center" style="padding:28px 14px 32px;">
              <table role="presentation" border="0" cellspacing="0" cellpadding="0" align="center">
                <tr>
                  <td align="center" bgcolor="#ff8848" style="background-color:#ff8848;border-radius:10px;mso-padding-alt:15px 26px;">
                    <a href="${escape(demo)}" style="display:inline-block;padding:15px 26px;font-family:${font};font-weight:bold;font-size:16px;line-height:20px;color:#211107;text-decoration:none;border-radius:10px;">${escape(t.action)}&nbsp;&nbsp;&#8594;</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:19px 16px 21px;border-top:1px solid #30333b;font-family:${font};font-size:14px;line-height:23px;color:#b8bece;">
              ${escape(t.help)} <a href="mailto:${support}" style="color:#ffab7c;text-decoration:none;font-weight:bold;">${support}</a>
              <p style="margin:6px 0 0;font-size:13px;line-height:21px;"><a href="${escape(leave)}" style="color:#b8bece;text-decoration:underline;">${escape(t.unsubscribe)}</a></p>
            </td>
          </tr>
        </table>
        <!--[if mso]></td></tr></table><![endif]-->
      </td>
    </tr>
  </table>
</body>
</html>`;
  return { subject: t.subject, html, text };
}
