(() => {
  const form = document.getElementById('signupForm');
  if (!form || location.protocol === 'file:') return;

  const email = form.elements.email;
  const newsletter = form.elements.newsletter;
  const submit = form.querySelector('button[type=submit]');
  const label = submit.querySelector('span');
  const status = document.getElementById('signupStatus');
  const leave = document.getElementById('leaveList');
  const t = window.studioText;

  async function post(payload) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(form.action, {
        method: 'POST', credentials: 'omit', signal: controller.signal,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      });
      if (response.status === 429) return 'Prueba a enviar el formulario de nuevo en unos minutos.';
      if (payload.action === 'join' && response.status === 400) {
        email.setAttribute('aria-invalid', 'true');
        return 'Escribe una dirección de correo válida.';
      }
      if (!response.ok || (await response.json()).ok !== true) throw new Error('waitlist');
    } finally {
      clearTimeout(timeout);
    }
  }

  // La clave del enlace no sustituye a la que conserva el navegador al apuntarse.
  function offerUnsubscribe() {
    const match = /^#unsubscribe=([a-f0-9]{64})$/.exec(location.hash);
    if (!match) return;
    history.replaceState(history.state, '', '#waitlist');
    document.getElementById('unsubscribeDialog')?.remove();
    const dialog = document.createElement('dialog');
    dialog.id = 'unsubscribeDialog';
    dialog.setAttribute('aria-labelledby', 'unsubscribeTitle');
    dialog.setAttribute('aria-describedby', 'unsubscribeDetails');
    dialog.innerHTML = `
      <h2 id="unsubscribeTitle"></h2>
      <p id="unsubscribeDetails"></p>
      <p role="status"></p>
      <div>
        <button type="button" autofocus></button>
        <button type="button" class="cta"></button>
      </div>`;
    const title = dialog.querySelector('h2');
    const details = dialog.querySelector('#unsubscribeDetails');
    const result = dialog.querySelector('[role=status]');
    const [cancel, confirm] = dialog.querySelectorAll('button');
    title.textContent = t('¿Quieres darte de baja?');
    details.textContent = t('Te quitaremos de la lista de espera de StudioAI 3D y dejarás de recibir la newsletter.');
    cancel.textContent = t('Cancelar');
    confirm.textContent = t('Darme de baja');
    cancel.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    dialog.addEventListener('cancel', event => {
      if (confirm.disabled) event.preventDefault();
    });
    confirm.addEventListener('click', async () => {
      if (confirm.disabled || confirm.hidden || !dialog.open) return;
      cancel.disabled = confirm.disabled = true;
      result.textContent = '';
      confirm.textContent = t('Guardando…');
      try {
        const error = await post({ action: 'unsubscribe', key: match[1] });
        if (error) {
          result.textContent = t(error);
          return;
        }
        title.textContent = t('Tu solicitud de baja se ha registrado.');
        details.hidden = confirm.hidden = true;
        cancel.textContent = t('Cerrar');
        cancel.className = 'cta';
        cancel.setAttribute('aria-describedby', title.id);
      } catch {
        result.textContent = t('No hemos podido tramitar la baja. Inténtalo de nuevo o escríbenos.');
      } finally {
        cancel.disabled = confirm.disabled = false;
        confirm.textContent = t('Darme de baja');
        cancel.focus();
      }
    });
    document.body.append(dialog);
    document.getElementById('waitlist').scrollIntoView({ block: 'center', behavior: 'instant' });
    dialog.showModal();
    // Al navegar al ancla durante la carga, Chrome puede quitar el foco al diálogo.
    if (document.readyState !== 'complete') {
      window.addEventListener('load', () => {
        if (dialog.open && document.activeElement === document.body) cancel.focus();
      }, { once: true });
    }
  }

  window.addEventListener('hashchange', offerUnsubscribe);
  offerUnsubscribe();
  if (!window.crypto?.randomUUID) return;
  const address = () => email.value.trim().toLowerCase();
  const keys = new Map();
  const pending = new Map();
  let active;
  let busy = false;

  // La clave de baja pertenece a este navegador. Nunca guardamos el correo en claro.
  async function keyFor(value) {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    const name = 'studio.waitlist.' + Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
    let key = keys.get(name);
    try { key ||= localStorage.getItem(name); } catch {}
    return { name, key };
  }

  function show(message, success = false) {
    status.dataset.success = String(success);
    status.textContent = t(message);
  }

  async function refresh() {
    show('');
    active = null;
    leave.hidden = true;
    const value = address();
    if (!value || !email.validity.valid) return;
    const record = await keyFor(value);
    if (address() !== value || busy || !record.key) return;
    active = record;
    leave.hidden = false;
  }

  async function save(joining) {
    if (busy || (!joining && !active)) return;
    const value = address();
    busy = true;
    for (const control of form.elements) control.disabled = true;
    show('');
    label.textContent = t('Guardando…');
    try {
      const record = joining ? await keyFor(value) : active;
      // Si se pierde la respuesta, el siguiente intento debe usar la misma clave.
      const key = record.key || pending.get(record.name) || crypto.randomUUID();
      if (joining) pending.set(record.name, key);
      const payload = joining
        ? { action: 'join', key, email: value, locale: window.studioLang,
            newsletter: newsletter.checked, website: form.elements.website.value }
        : { action: 'leave', key };
      const error = await post(payload);
      if (error) return show(error);
      pending.delete(record.name);
      if (joining) {
        keys.set(record.name, key);
        try { localStorage.setItem(record.name, key); } catch {}
        active = { name: record.name, key };
        show('Hemos recibido tu solicitud.', true);
      } else {
        keys.delete(record.name);
        try { localStorage.removeItem(record.name); } catch {}
        active = null;
        form.reset();
        show('Tu solicitud de baja se ha registrado.', true);
      }
      leave.hidden = !active;
    } catch {
      show(joining ? 'No se ha podido guardar tu solicitud. Inténtalo de nuevo más tarde.'
        : 'No hemos podido tramitar la baja. Inténtalo de nuevo o escríbenos.');
    } finally {
      busy = false;
      for (const control of form.elements) control.disabled = false;
      label.textContent = t('Apuntarme');
    }
  }

  email.addEventListener('input', () => {
    email.removeAttribute('aria-invalid');
    refresh();
  });
  newsletter.addEventListener('change', () => show(''));
  form.addEventListener('submit', event => {
    event.preventDefault();
    save(true);
  });
  leave.addEventListener('click', () => save(false));
  document.getElementById('signupOffline').hidden = true;
  form.hidden = false;
  refresh();
})();
