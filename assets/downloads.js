// Aviso compartido por la portada y las guías. El lanzamiento se habilita manualmente.
(() => {
  const scriptURL = document.currentScript.src;
  const preferred = /Mac/.test(navigator.platform) ? 'mac' : 'win';
  const previews = {
    win: new URL('../downloads/StudioAI3D-Demo-Windows.html', scriptURL),
    mac: new URL('../downloads/StudioAI3D-Demo-macOS.html', scriptURL)
  };

  function highlight(platform) {
    for (const card of document.querySelectorAll('.platform')) {
      const selected = card.id === 'download-' + platform;
      card.classList.toggle('preferred', selected);
      const button = card.querySelector('[data-beta]');
      button.classList.toggle('cta', selected);
      button.classList.toggle('outline', !selected);
    }
  }

  const dialog = document.createElement('dialog');
  dialog.id = 'betaDialog';
  dialog.setAttribute('aria-labelledby', 'betaTitle');
  dialog.setAttribute('aria-describedby', 'betaMessage');
  dialog.innerHTML = `
    <div class="beta-top">
      <h2 id="betaTitle">StudioAI <span>3D</span></h2>
      <button type="button" class="beta-close" aria-label="Cerrar aviso">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>
      </button>
    </div>
    <div class="beta-illustration" aria-hidden="true"></div>
    <p id="betaMessage">
      La versión <strong>1.0.0 BETA</strong> para <strong>Windows y macOS</strong>
      estará disponible el
      <time datetime="2027-01-10">10 de enero de 2027</time>
    </p>
    <a class="beta-signup">Apúntate a la beta <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 12h16m-7-7 7 7-7 7"/></svg></a>
    <div class="beta-actions">
      <a class="beta-preview">Ver interfaz
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10v10M7 17 17 7"/></svg>
      </a>
      <button type="button" autofocus>Entendido</button>
    </div>`;
  document.body.append(dialog);

  const signup = dialog.querySelector('.beta-signup');
  const form = document.getElementById('waitlist');
  signup.href = form ? '#waitlist' : '../index.html#waitlist';
  signup.addEventListener('click', () => {
    dialog.close();
    form?.querySelector('input[type=email]').focus({ preventScroll: true });
  });

  const preview = dialog.querySelector('.beta-preview');
  for (const button of dialog.querySelectorAll('button')) {
    button.addEventListener('click', () => dialog.close());
  }
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  preview.addEventListener('click', () => dialog.close());

  highlight(preferred);
  for (const button of document.querySelectorAll('[data-beta]')) {
    button.setAttribute('aria-controls', dialog.id);
    button.addEventListener('click', () => {
      const platform = button.dataset.beta || preferred;
      if (button.dataset.beta) highlight(platform);
      preview.href = previews[platform].href;
      preview.setAttribute('aria-label', window.studioText('Ver interfaz') + ' · ' + (platform === 'mac' ? 'macOS' : 'Windows'));
      dialog.showModal();
    });
  }
})();
