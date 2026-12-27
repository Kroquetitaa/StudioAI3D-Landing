// Solo se invoca tras la comprobación de la sesión de propietario del panel.
// Las campañas guardan referencias revocables a las altas, nunca direcciones.
const mailReady = new WeakSet();
const mailDraftTTL = 30 * 60 * 1000;
const mailRetryTTL = 23 * 60 * 60 * 1000;
const mailBatchSize = 4;
const mailBusy = 'Ya se está procesando un lote. Actualiza el historial antes de continuar.';
const mailQuota = 'Envío en pausa para reservar cuota de Resend. Consulta el consumo antes de continuar.';

function mailError(error) {
  return { ok: false, error };
}

async function ensureMailTables(db) {
  if (mailReady.has(db)) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS admin_campaigns (
      id TEXT PRIMARY KEY NOT NULL,
      subject TEXT NOT NULL, body TEXT NOT NULL, link TEXT NOT NULL, label TEXT NOT NULL,
      audience TEXT NOT NULL, locale TEXT NOT NULL,
      created_at INTEGER NOT NULL, started_at INTEGER,
      total INTEGER NOT NULL DEFAULT 0, sent INTEGER NOT NULL DEFAULT 0,
      skipped INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'draft',
      lease TEXT, locked_until INTEGER NOT NULL DEFAULT 0
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS admin_mail_queue (
      task INTEGER PRIMARY KEY,
      campaign TEXT NOT NULL REFERENCES admin_campaigns(id) ON DELETE CASCADE,
      target TEXT REFERENCES waitlist(key_hash) ON DELETE SET NULL,
      locale TEXT NOT NULL, first_attempt INTEGER,
      UNIQUE(campaign, target)
    )`),
    db.prepare('CREATE INDEX IF NOT EXISTS admin_mail_by_campaign ON admin_mail_queue(campaign, task)'),
    db.prepare('CREATE INDEX IF NOT EXISTS admin_mail_by_target ON admin_mail_queue(target)'),
    db.prepare('CREATE TABLE IF NOT EXISTS admin_mail_limit (id INTEGER PRIMARY KEY, hold_until INTEGER NOT NULL)')
  ]);
  mailReady.add(db);
}

function mailDraft(data) {
  const { audience = 'newsletter', locale = '', subject, body, label = '', link = '' } = data;
  if (!['newsletter', 'launch'].includes(audience) || (locale !== '' && !locales.has(locale))) return null;
  if (typeof subject !== 'string' || typeof body !== 'string' ||
      typeof label !== 'string' || typeof link !== 'string' ||
      !subject.trim() || subject.length > 150 || !body.trim() || body.length > 5000 ||
      label.length > 60 || link.length > 2048 || !!label.trim() !== !!link.trim() ||
      /[\x00-\x1f\x7f\u2028\u2029]/.test(subject + label + link) ||
      /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(body)) return null;
  const draft = { subject: subject.trim(), body: body.trim().replace(/\r\n?/g, '\n'), audience, locale,
    label: label.trim(), link: link.trim() };
  if (draft.link) {
    if (!/^https:\/\//i.test(draft.link) || /[\s\\]/.test(draft.link)) return null;
    try {
      const url = new URL(draft.link);
      if (url.protocol !== 'https:' || url.username || url.password) return null;
      draft.link = url.href;
    } catch { return null; }
  }
  return draft;
}

function mailTemplate(draft, locale, leave) {
  const escape = value => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const strings = ({
    es: ['Recibes este correo porque te apuntaste a la newsletter de StudioAI 3D.',
      'Te apuntaste para recibir este aviso de lanzamiento de la beta.', 'Darme de baja de la lista'],
    de: ['Du hast den Newsletter von StudioAI 3D abonniert.',
      'Du hast dich für die Benachrichtigung zum Start der Beta angemeldet.', 'Von der Liste abmelden'],
    fr: ['Tu reçois cet e-mail car tu as choisi la newsletter de StudioAI 3D.',
      'Tu as demandé à recevoir cette annonce de lancement de la bêta.', 'Me retirer de la liste']
  })[locale] || ['You opted in to the StudioAI 3D newsletter.',
    'You signed up to receive this beta launch announcement.', 'Leave the mailing list'];
  const news = draft.audience === 'newsletter';
  const notice = leave ? strings[news ? 0 : 1] : 'Prueba privada del panel de StudioAI 3D.';
  const tag = news ? 'NEWSLETTER' : 'BETA';
  const support = 'beta@studioai3d.com';
  const text = ['StudioAI 3D · ' + tag, draft.subject, draft.body,
    draft.link && draft.label + '\n' + draft.link, notice, support, leave && strings[2] + '\n' + leave]
    .filter(Boolean).join('\n\n');
  const cta = draft.link
    ? `<p style="margin:26px 0 0;text-align:center"><a href="${escape(draft.link)}" style="display:inline-block;background:#ff8848;padding:14px 22px;color:#251407;text-decoration:none;font-size:16px;font-weight:bold;border-radius:10px">${escape(draft.label)} &nbsp;&#8594;</a></p>`
    : '';
  const unsubscribe = leave
    ? `<br><a href="${escape(leave)}" style="color:#c6cbd6;text-decoration:underline">${escape(strings[2])}</a>`
    : '';
  const html = `<!doctype html>
<html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark"><title>${escape(draft.subject)}</title></head>
<body bgcolor="#101115" style="margin:0;padding:0;background:#101115;color:#f6f7fb;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="#101115">
<tr><td align="center" style="padding:28px 12px">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="#191b21" style="max-width:580px;border:1px solid #30333b;border-radius:20px;font-family:Arial,Helvetica,sans-serif">
<tr><td style="padding:20px 24px;border-bottom:1px solid #30333b">
<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
<td style="font-size:21px;font-weight:bold;color:white;letter-spacing:-.7px">StudioAI <span style="color:#ff8848">3D</span></td>
<td align="right" style="font-size:11px;font-weight:bold;letter-spacing:1px;color:#ff9b67">${tag}</td></tr></table></td></tr>
<tr><td align="center" style="padding:12px 0 0;background-image:radial-gradient(ellipse at 50% 50%,#354253 0%,#191b21 70%)">
<img alt="" src="https://studioai3d.com/assets/frames/faro-3d.webp" width="184" style="display:block;width:184px;height:auto;max-width:80%;border:0"></td></tr>
<tr><td style="padding:4px 26px 30px;overflow-wrap:anywhere;word-break:break-word">
<h1 style="text-align:center;margin:0 0 18px;font-size:28px;line-height:35px;letter-spacing:-.8px;color:#fafbff">${escape(draft.subject)}</h1>
<p style="text-align:left;margin:0;color:#d4d7e1;font-size:16px;line-height:26px">${escape(draft.body).replace(/\n/g, '<br>')}</p>${cta}
</td></tr>
<tr><td align="center" style="border-top:1px solid #30333b;padding:20px;color:#b8bece;font-size:13px;line-height:22px">
${escape(notice)}<br><a href="mailto:${support}" style="color:#ffab7c;font-weight:bold;text-decoration:none">${support}</a>${unsubscribe}
</td></tr></table></td></tr></table></body></html>`;
  return { html, text, subject: (leave ? '' : '[Prueba] ') + draft.subject };
}

// Resend Free comunica el uso en las respuestas. Deja margen para el acceso
// del propietario y las bienvenidas, que comparten la misma clave.
async function recordMailLimit(db, response) {
  const now = new Date();
  const day = response.headers.get('x-resend-daily-quota');
  const month = response.headers.get('x-resend-monthly-quota');
  let until = 0;
  if (day !== null) {
    if (Number.parseInt(day, 10) >= 95) {
      until = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
    }
    if (Number.parseInt(month, 10) >= 2990) {
      until = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
    }
  }
  if (response.status === 429) {
    const seconds = Number(response.headers.get('retry-after')) || 60;
    until = Math.max(until, Date.now() + Math.min(seconds, 86400) * 1000);
  }
  if (until) {
    await db.prepare(`INSERT INTO admin_mail_limit(id, hold_until) VALUES(1, ?)
      ON CONFLICT(id) DO UPDATE SET hold_until = MAX(hold_until, excluded.hold_until)`).bind(until).run();
  }
  return until > 0;
}

async function postAdminEmail(db, apiKey, to, mail, key) {
  let response;
  try {
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(7500),
      headers: { 'Authorization': 'Bearer ' + apiKey, 'Content-Type': 'application/json',
        'Idempotency-Key': 'studioai3d-panel/' + key },
      body: JSON.stringify({ from: 'StudioAI 3D <beta@studioai3d.com>',
        reply_to: 'beta@studioai3d.com', to: [to], ...mail })
    });
  } catch {
    return { error: 'Sin confirmación de Resend. Reanuda antes de 23 horas para comprobar el intento.' };
  }
  const pause = await recordMailLimit(db, response);
  if (response.ok) {
    const result = await response.json().catch(() => null);
    if (result?.id) return { accepted: true, pause };
  }
  if (response.status === 429) {
    return { rejected: true, error: 'Resend ha limitado los envíos. Revisa tu cuota y continúa más tarde.' };
  }
  if (response.status === 401 || response.status === 403) {
    return { rejected: true, error: 'Resend no ha autorizado el envío. Revisa la clave y el dominio.' };
  }
  if (response.status === 400 || response.status === 422) {
    return { failed: true, error: 'Resend ha rechazado el mensaje. Revisa el contenido y el registro en Resend.' };
  }
  return { error: 'Resend no ha confirmado el envío. Revisa el registro y reanuda antes de 23 horas.' };
}

// El alta, la dirección y el consentimiento se comprueban de nuevo justo antes
// de enviar. Las altas posteriores a la preparación quedan fuera de esta campaña.
async function prepareMail(db, draft) {
  const id = crypto.randomUUID();
  const result = await db.batch([
    db.prepare(`INSERT INTO admin_campaigns
      (id,subject,body,link,label,audience,locale,created_at) VALUES(?,?,?,?,?,?,?,?)`)
      .bind(id, draft.subject, draft.body, draft.link, draft.label, draft.audience, draft.locale, Date.now()),
    db.prepare(`INSERT INTO admin_mail_queue(campaign,target,locale)
      SELECT ?,s.key_hash,s.locale FROM waitlist s
      JOIN waitlist_welcome w ON w.key_hash = s.key_hash
      WHERE (? = 'launch' OR s.newsletter = 1) AND (? = '' OR s.locale = ?)
      ORDER BY s.created_at,s.key_hash`).bind(id, draft.audience, draft.locale, draft.locale),
    db.prepare(`UPDATE admin_campaigns SET total =
      (SELECT COUNT(*) FROM admin_mail_queue WHERE campaign = ?) WHERE id = ?`).bind(id, id),
    db.prepare('DELETE FROM admin_campaigns WHERE id = ? AND total = 0').bind(id)
  ]);
  const total = result[1].meta.changes;
  return total ? { ok: true, id, total } : mailError('No hay suscriptores con enlace de baja para esta selección.');
}

function mailSummary(row) {
  const { id, total, sent, skipped, failed, status } = row;
  return { id, total, sent, skipped, failed, status };
}

async function mailHistory(db) {
  const { results } = await db.prepare(`SELECT id,total,sent,skipped,failed,status,subject,audience,locale,started_at
    FROM admin_campaigns WHERE started_at IS NOT NULL ORDER BY started_at DESC LIMIT 20`).all();
  return { ok: true, rows: results.map(row => ({ ...mailSummary(row), subject: row.subject,
    audience: row.audience, locale: row.locale, created_at: new Date(row.started_at).toISOString() })) };
}

async function processMailTask(db, apiKey, campaign, task) {
  const row = await db.prepare(`SELECT q.first_attempt,q.locale,s.email,w.id,w.key_hash,w.unsubscribe_hash
    FROM admin_mail_queue q
    JOIN waitlist s ON s.key_hash = q.target AND s.locale = q.locale
    JOIN waitlist_welcome w ON w.key_hash = s.key_hash
    WHERE q.task = ? AND q.campaign = ? AND (? = 'launch' OR s.newsletter = 1)`)
    .bind(task, campaign.id, campaign.audience).first();
  if (!row) return { skipped: true };
  if (!locales.has(row.locale) || !normalizeEmail(row.email)) return { failed: true };
  const cancel = await unsubscribeKey(row);
  if (await hashText(cancel) !== row.unsubscribe_hash) return { failed: true };
  // Resend conserva la clave 24 h. Tras una respuesta ambigua, nunca repetir
  // el mismo intento fuera de ese plazo, ni siquiera al reanudar al día siguiente.
  if (row.first_attempt && row.first_attempt <= Date.now() - mailRetryTTL) {
    return { failed: true, error: 'Un intento ha quedado sin confirmar. Se ha omitido para evitar duplicados. Revisa Resend.' };
  }
  const leave = 'https://studioai3d.com/?lang=' + row.locale + '#unsubscribe=' + cancel;
  const message = mailTemplate(campaign, row.locale, leave);
  const claim = await db.prepare(`UPDATE admin_mail_queue SET first_attempt = COALESCE(first_attempt, ?)
    WHERE task = ? AND target IN (SELECT key_hash FROM waitlist WHERE key_hash = ? AND locale = ?
      AND (? = 'launch' OR newsletter = 1)) AND campaign = ? AND EXISTS (
        SELECT 1 FROM admin_campaigns WHERE id = ? AND lease = ? AND locked_until > ?)`)
    .bind(Date.now(), task, row.key_hash, row.locale, campaign.audience,
      campaign.id, campaign.id, campaign.lease, Date.now() + 9000).run();
  if (!claim.meta.changes) return { error: 'La lista ha cambiado o el lote ha caducado. Actualiza y continúa.' };
  const result = await postAdminEmail(db, apiKey, row.email, message, campaign.id + '/' + task);
  if (result.rejected && !row.first_attempt) {
    // Solo un rechazo explícito en el primer intento descarta toda ambigüedad.
    await db.prepare('UPDATE admin_mail_queue SET first_attempt = NULL WHERE task = ? AND campaign = ?')
      .bind(task, campaign.id).run();
  }
  return result;
}

// La reserva impide que dos pestañas procesen el mismo lote a la vez. Ante
// un corte, la reserva caduca y se recuperan únicamente las tareas pendientes.
async function sendMailBatch(db, apiKey, data, held) {
  const { id, total } = data;
  if (typeof id !== 'string' || !uuidV4.test(id) || !Number.isSafeInteger(total) || total < 1) {
    return mailError('Confirma la campaña y el número de destinatarios.');
  }
  const now = Date.now(), lease = crypto.randomUUID();
  const campaign = await db.prepare(`UPDATE admin_campaigns SET lease = ?, locked_until = ?,
    started_at = COALESCE(started_at, ?), status = 'sending'
    WHERE id = ? AND total = ? AND status != 'done' AND locked_until <= ?
    AND (started_at IS NOT NULL OR created_at > ?) RETURNING *`)
    .bind(lease, now + 65000, now, id, total, now, now - mailDraftTTL).first();
  if (!campaign) {
    const row = await db.prepare('SELECT * FROM admin_campaigns WHERE id = ? AND total = ?').bind(id, total).first();
    if (row?.status === 'done') return { ok: true, ...mailSummary(row) };
    return mailError(row && row.locked_until > now ? mailBusy : 'Revisa la selección. La confirmación ha cambiado o ha caducado.');
  }

  let error = held ? mailQuota : undefined;
  try {
    const { results } = await db.prepare(`SELECT task FROM admin_mail_queue
      WHERE campaign = ? ORDER BY task LIMIT ?`).bind(id, held ? 0 : mailBatchSize).all();
    for (const { task } of results) {
      const result = await processMailTask(db, apiKey, campaign, task);
      if (result.accepted || result.skipped || result.failed) {
        const saved = await db.batch([
          db.prepare(`UPDATE admin_campaigns SET sent = sent + ?, skipped = skipped + ?, failed = failed + ?
            WHERE id = ? AND lease = ? AND EXISTS (
              SELECT 1 FROM admin_mail_queue WHERE campaign = ? AND task = ?)`)
            .bind(result.accepted ? 1 : 0, result.skipped ? 1 : 0, result.failed ? 1 : 0, id, lease, id, task),
          db.prepare(`DELETE FROM admin_mail_queue WHERE task = ? AND campaign = ? AND EXISTS
            (SELECT 1 FROM admin_campaigns WHERE id = ? AND lease = ?)`).bind(task, id, id, lease)
        ]);
        if (saved.some(r => r.meta.changes !== 1)) return mailError(mailBusy);
      }
      error = result.error || (result.pause ? mailQuota : undefined);
      if (error) break;
    }
  } catch {
    error = 'El envío se ha detenido. Actualiza el historial antes de reanudar.';
  }
  const row = await db.prepare(`UPDATE admin_campaigns SET
    status = CASE WHEN sent + skipped + failed = total THEN 'done' ELSE ? END,
    body = CASE WHEN sent + skipped + failed = total THEN '' ELSE body END,
    link = CASE WHEN sent + skipped + failed = total THEN '' ELSE link END,
    label = CASE WHEN sent + skipped + failed = total THEN '' ELSE label END,
    lease = NULL, locked_until = 0 WHERE id = ? AND lease = ? RETURNING *`)
    .bind(error ? 'paused' : 'sending', id, lease).first();
  if (!row) return mailError(mailBusy);
  if (row.status === 'done' && error === mailQuota) error = undefined;
  return { ok: true, ...mailSummary(row), ...(error ? { error } : {}) };
}

async function adminMail(db, apiKey, ownerEmail, action, data) {
  if (!db) return mailError('La lista de espera no está disponible.');
  if (!['mailTest', 'mailPrepare', 'mailHistory', 'mailSend'].includes(action)) {
    return mailError('Acción de correo desconocida.');
  }
  await ensureMailTables(db);
  await db.prepare("DELETE FROM admin_campaigns WHERE status = 'draft' AND created_at <= ?")
    .bind(Date.now() - mailDraftTTL).run();
  if (action === 'mailHistory') return mailHistory(db);
  if (!apiKey) return mailError('Falta configurar Resend para los envíos.');
  if (action !== 'mailPrepare') {
    const hold = await db.prepare('SELECT hold_until FROM admin_mail_limit WHERE id = 1').first();
    const held = hold?.hold_until > Date.now();
    if (action === 'mailSend') return sendMailBatch(db, apiKey, data, held);
    if (held) return mailError(mailQuota);
  }

  const draft = mailDraft(data);
  if (!draft) return mailError('Revisa el asunto, el mensaje, la audiencia y el botón. El enlace debe usar HTTPS.');
  if (action === 'mailPrepare') return prepareMail(db, draft);
  const to = normalizeEmail(ownerEmail);
  if (!to) return mailError('Falta la dirección verificada del propietario.');
  const key = await hashText(JSON.stringify([to, draft, Math.floor(Date.now() / 60000)]));
  const result = await postAdminEmail(db, apiKey, to, mailTemplate(draft, draft.locale || 'es', null), 'test/' + key);
  return result.accepted ? { ok: true } : mailError(result.error);
}
