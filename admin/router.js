// Autorización en el servidor, exclusivamente en el dominio de producción.
// El propietario se establece en D1 desde la cuenta de Cloudflare. No hay alta web.
const panelOrigin = 'https://studioai3d.com';
const sessionName = '__Host-studio-session';
const challengeName = '__Host-studio-code';
const sessionTTL = 8 * 3600;
const challengeTTL = 600;
const panelHeaders = {
  'Cache-Control': 'private, no-store, max-age=0',
  'CDN-Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'none'",
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
};
const authReady = new WeakSet();
async function ensureLogin(db) {
  if (authReady.has(db)) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS admin_owner (
      id INTEGER PRIMARY KEY CHECK(id=1), email TEXT NOT NULL UNIQUE)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS admin_codes (
      id TEXT PRIMARY KEY NOT NULL, owner TEXT NOT NULL, proof TEXT NOT NULL,
      created INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, used INTEGER NOT NULL DEFAULT 0)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS admin_sessions (
      id INTEGER PRIMARY KEY CHECK(id=1), owner TEXT NOT NULL, token TEXT NOT NULL, expires INTEGER NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS admin_limits (
      bucket INTEGER PRIMARY KEY, expires INTEGER NOT NULL, hits INTEGER NOT NULL)`)
  ]);
  authReady.add(db);
}

function panelReply(value, status = 200) {
  return Response.json(value, {status, headers:panelHeaders});
}
function panelFail(status, error = 'Acceso restringido.') {
  return panelReply({ok:false, error},status);
}
function panelFile(name) {
  const mime = {js:'text/javascript', css:'text/css', html:'text/html'}[name.split('.')[1]];
  return new Response(adminFiles[name], {headers:{...panelHeaders, 'Content-Type':mime + '; charset=utf-8'}});
}
function panelCookie(res, name, value, seconds) {
  res.headers.append('Set-Cookie', name + '=' + value + '; Path=/; Max-Age=' + seconds + '; HttpOnly; Secure; SameSite=Strict');
  return res;
}
function cookieValue(req, name) {
  const rows = (req.headers.get('Cookie') || '').split(';').map(v=>v.trim()).filter(v=>v.startsWith(name+'='));
  if (rows.length !== 1) return null;
  const value = rows[0].slice(name.length+1);
  return /^[a-f0-9]{64}$/.test(value) ? value : null;
}
function randomToken() {
  const values = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(values, b=>b.toString(16).padStart(2,'0')).join('');
}
function loginDigits() {
  const n = new Uint32Array(1);
  do { crypto.getRandomValues(n); } while (n[0] >= 4200000000);
  return String(n[0] % 100000000).padStart(8,'0');
}
async function panelSession(db, request) {
  const cookie = cookieValue(request,sessionName);
  if (!cookie) return null;
  await ensureLogin(db);
  return db.prepare(`SELECT o.email,s.token,s.expires FROM admin_sessions s
    JOIN admin_owner o ON s.owner=o.email WHERE o.id=1 AND s.token=? AND s.expires>?`)
    .bind(await hashText(cookie),Date.now()).first();
}

async function sendLoginCode(apiKey, owner, code) {
  const note = 'Caduca en 10 minutos y solo funciona en el navegador que lo solicitó. Si no has sido tú, ignora este mensaje. Nunca compartas el código.';
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#101114;color:#f5f5f7;font-family:Arial,sans-serif">
  <div style="max-width:520px;margin:auto;padding:42px 22px">
  <p style="font-size:19px;font-weight:bold">StudioAI <span style="color:#ff8848">3D</span></p>
  <div style="padding:24px;background:#1a1b20;border-radius:16px;border:1px solid #34363c">
    <p style="color:#ff975e;font:12px monospace;letter-spacing:1.5px">ACCESO PRIVADO</p>
    <h1 style="font-size:25px;margin:12px 0">Tu código de acceso</h1>
    <p style="padding:16px 8px;text-align:center;background:#101114;color:#ff945b;font:bold 29px monospace;letter-spacing:4px;border-radius:10px">` + code + `</p>
    <p style="font-size:15px;line-height:1.6;color:#c5c6cf">` + note + `</p>
  </div></div></body></html>`;
  const res = await fetch('https://api.resend.com/emails',{
    method:'POST', redirect:'error', signal:AbortSignal.timeout(8000),
    headers:{Authorization:'Bearer '+apiKey, 'Content-Type':'application/json'},
    body:JSON.stringify({from:'StudioAI 3D <beta@studioai3d.com>', to:[owner],
      subject:'Acceso al panel privado de StudioAI 3D', text:'Tu código de acceso es '+code+'. '+note, html})
  });
  return res.ok && Boolean((await res.json()).id);
}

async function requestCode(db, request, apiKey, email) {
  if (!apiKey) return panelFail(503,'El servicio de acceso no está disponible.');
  email = normalizeEmail(email);
  if (!email) return panelFail(400,'Escribe una dirección válida.');
  await ensureLogin(db);
  const now = Date.now(), period = 900000;
  const address = request.headers.get('CF-Connecting-IP') || 'unknown';
  const network = await digest(Math.floor(now / period) + ':' + address);
  const bucket = (network[0] << 8) | network[1];
  const [, , limit, owners] = await db.batch([
    db.prepare('DELETE FROM admin_limits WHERE expires <= ?').bind(now),
    db.prepare('DELETE FROM admin_codes WHERE created <= ?').bind(now-3600000),
    db.prepare(`INSERT INTO admin_limits(bucket,expires,hits) VALUES(?,?,1)
      ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 WHERE hits<10`).bind(bucket,now+period),
    db.prepare('SELECT email FROM admin_owner WHERE id=1')
  ]);
  if (!limit.meta.changes) return panelFail(429,'Demasiadas solicitudes. Vuelve a intentarlo en 15 minutos.');
  const owner = owners.results[0]?.email;
  if (!owner) return panelFail(503,'Aún no se ha configurado el acceso.');
  const secret = randomToken(), id = await hashText(secret);
  const ok = () => panelCookie(panelReply({ok:true}),challengeName,secret,challengeTTL);
  // Incluso para direcciones desconocidas, la respuesta y la cookie tienen el mismo formato.
  if (email !== owner) return ok();
  const code = loginDigits();
  const proof = await hashText(secret + ':' + code);
  const inserted = await db.prepare(`INSERT INTO admin_codes (id,owner,proof,created)
    SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM admin_codes WHERE created>?)<5
    AND NOT EXISTS (SELECT 1 FROM admin_codes WHERE created>?)`)
    .bind(id,owner,proof,now,now-3600000,now-60000).run();
  if (!inserted.meta.changes) {
    // Conserva el desafío vigente si se vuelve a pulsar durante el minuto de espera.
    return panelReply({ok:true});
  }
  try {
    if (await sendLoginCode(apiKey,owner,code)) return ok();
  } catch { /* No registrar direcciones, códigos ni respuestas del proveedor. */ }
  await db.prepare('UPDATE admin_codes SET used=1 WHERE id=?').bind(id).run();
  return panelFail(503,'No se ha podido enviar el código. Espera un minuto e inténtalo de nuevo.');
}

async function verifyCode(db, request, code) {
  const secret = cookieValue(request,challengeName);
  const denied = () => panelFail(401,'El código no es válido o ha caducado. Comprueba los ocho dígitos.');
  if (!secret || typeof code !== 'string' || !/^[0-9]{8}$/.test(code)) return denied();
  await ensureLogin(db);
  const id = await hashText(secret);
  const proof = await hashText(secret + ':' + code);
  const now = Date.now();
  // La comprobación y el consumo son una única escritura incluso con pestañas concurrentes.
  const row = await db.prepare(`UPDATE admin_codes SET tries=tries+1,used=(proof=?)
    WHERE id=? AND used=0 AND tries<5 AND created>? AND owner=(SELECT email FROM admin_owner WHERE id=1)
    RETURNING owner,used`).bind(proof,id,now-challengeTTL*1000).first();
  if (!row?.used) return denied();
  const token = randomToken();
  await db.batch([
    db.prepare('UPDATE admin_codes SET used=1 WHERE created<=? AND used=0').bind(now),
    db.prepare(`INSERT INTO admin_sessions(id,owner,token,expires) VALUES(1,?,?,?)
      ON CONFLICT(id) DO UPDATE SET owner=excluded.owner,token=excluded.token,expires=excluded.expires`)
      .bind(row.owner,await hashText(token),now+sessionTTL*1000)
  ]);
  const response = panelCookie(panelReply({ok:true}),challengeName,'',0);
  return panelCookie(response,sessionName,token,sessionTTL);
}

async function readStats(db, days, owner) {
  if (![7,30,90].includes(days)) return panelFail(400,'Elige un periodo de 7, 30 o 90 días.');
  const today = new Date();
  const series = Array.from({length:days},(_,index) => ({
    day:new Date(today.getTime()-(days-index-1)*86400000).toISOString().slice(0,10), total:0, newsletter:0
  }));
  const counts = 'COUNT(*) AS total,COALESCE(SUM(newsletter),0) AS newsletter';
  const [all, daily, languages, welcome] = await db.batch([
    db.prepare('SELECT '+counts+' FROM waitlist'),
    db.prepare(`SELECT substr(created_at,1,10) AS day, `+counts+
      ' FROM waitlist WHERE created_at>=? GROUP BY day ORDER BY day').bind(series[0].day),
    db.prepare('SELECT locale,'+counts+' FROM waitlist GROUP BY locale ORDER BY total DESC,locale'),
    db.prepare(`SELECT state, COUNT(*) AS n FROM waitlist_welcome GROUP BY state`)
  ]);
  const {total,newsletter} = all.results[0];
  const byDay = new Map(daily.results.map(row=>[row.day,row]));
  const states = new Map(welcome.results.map(row=>[row.state,row.n]));
  return panelReply({ok:true,owner,total,newsletter,betaOnly:total-newsletter,
    accepted:states.get('accepted')||0, pending:states.get('pending')||0, failed:states.get('failed')||0,
    series:series.map(item=>byDay.get(item.day)||item), locales:languages.results});
}

async function listContacts(db, {page=1,search='',locale='',audience='all'}) {
  if (!Number.isInteger(page) || page<1 || page>1000000 || typeof search!=='string' || search.length>254 ||
      (locale!=='' && !locales.has(locale)) || !['all','newsletter','betaOnly'].includes(audience)) {
    return panelFail(400,'Revisa el filtro y la página solicitada.');
  }
  const filters = [], params = [], pageSize = 20;
  if (search.trim()) { filters.push('instr(s.email,?)>0'); params.push(search.trim().toLowerCase()); }
  if (locale) { filters.push('s.locale=?'); params.push(locale); }
  if (audience!=='all') { filters.push('s.newsletter=?'); params.push(audience==='newsletter'?1:0); }
  const where = filters.length ? ' WHERE '+filters.join(' AND ') : '';
  const count = db.prepare('SELECT COUNT(*) AS n FROM waitlist s'+where);
  const [totals,pageRows] = await db.batch([
    params.length ? count.bind(...params) : count,
    db.prepare(`SELECT s.email, s.locale, s.newsletter, s.created_at, s.newsletter_opt_in_at, w.state AS welcome
      FROM waitlist s LEFT JOIN waitlist_welcome w ON s.key_hash=w.key_hash`+
      where+' ORDER BY s.created_at DESC,s.email LIMIT ? OFFSET ?').bind(...params,pageSize,(page-1)*pageSize)
  ]);
  return panelReply({ok:true,page,pageSize,total:totals.results[0].n,rows:pageRows.results});
}

async function adminRouter(request, env, url) {
  const path = url.pathname;
  if (url.origin!==panelOrigin || url.search) return panelFail(404);
  try {
    const db = env.WAITLIST;
    if (path==='/admin' && request.method==='GET') {
      return new Response(null,{status:303,headers:{...panelHeaders,Location:'/admin/'}});
    }
    if (path!=='/admin/api') {
      if (request.method!=='GET') return panelFail(405);
      if (path==='/admin/login.js' || path==='/admin/login.css') return panelFile(path.slice(7));
      if (!['/admin/','/admin/panel.js','/admin/panel.css'].includes(path)) return panelFail(404);
      const authenticated = db && await panelSession(db,request);
      if (path==='/admin/') {
        if (!authenticated) return panelFile('login.html');
        const lifetime = Math.max(0,authenticated.expires-Date.now());
        const html = adminFiles['panel.html'].replace('<head>','<head><meta name="session-ms" content="'+lifetime+'">');
        return new Response(html,{headers:{...panelHeaders, 'Content-Type':'text/html; charset=utf-8'}});
      }
      if (!authenticated) return panelFail(401);
      return panelFile(path.slice(7));
    }
    if (request.method!=='POST') return panelFail(405);
    if (request.headers.get('Origin')!==panelOrigin || request.headers.get('X-Studio-Admin')!=='1' ||
        !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(request.headers.get('Content-Type')||'') ||
        request.headers.has('Content-Encoding')) return panelFail(403);
    if (!db) return panelFail(503,'El servicio no está disponible.');
    const data = await readBody(request.body,32768);
    if (data===undefined) return panelFail(413,'El mensaje es demasiado largo.');
    if (!data || typeof data.action!=='string') return panelFail(400);
    if (data.action==='requestCode') return await requestCode(db,request,env.RESEND_API_KEY,data.email);
    if (data.action==='verifyCode') return await verifyCode(db,request,data.code);
    const session = await panelSession(db,request);
    if (!session) return panelFail(401,'Inicia sesión para continuar.');
    switch (data.action) {
      case 'session': return panelReply({ok:true});
      case 'logout':
        await db.prepare('DELETE FROM admin_sessions WHERE token=?').bind(session.token).run();
        return panelCookie(panelReply({ok:true}),sessionName,'',0);
      case 'stats': return await readStats(db,data.days ?? 30,session.email);
      case 'list': return await listContacts(db,data);
      case 'mailTest': case 'mailPrepare': case 'mailSend': case 'mailHistory':
        return panelReply(await adminMail(db,env.RESEND_API_KEY,session.email,data.action,data));
      default: return panelFail(400);
    }
  } catch {
    return panelFail(503,'No se ha podido completar la operación. Actualiza el panel antes de continuar.');
  }
}
