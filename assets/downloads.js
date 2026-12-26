// Descargas directas. Un instalador publicado se añade a la demo de su plataforma.
const platformChoice = /Mac/.test(navigator.platform) ? 'mac' : 'win';
const platforms = {
  win: { name: 'Windows', extension: '.exe' },
  mac: { name: 'macOS', extension: '.dmg' }
};

function installerURL(os) {
  const value = window.StudioAI3DReleases?.[os]?.trim();
  if (!value) return null;
  try {
    const url = new URL(value, document.baseURI);
    if (/^https:\/\//i.test(value) && !url.username && !url.password) return url;
    const directory = new URL('downloads/', document.baseURI);
    if (url.href.startsWith(directory.href)) return url;
  } catch {
    // Conserva solamente la demo si se ha introducido una ruta incorrecta.
  }
  return null;
}

function selectPlatform(os) {
  for (const [key, { card, demoLink, installer }] of Object.entries(platforms)) {
    const selected = key === os;
    card.classList.toggle('preferred', selected);
    demoLink.className = selected && !installer ? 'cta' : 'outline';
    if (installer) installer.className = selected ? 'cta' : 'outline';
  }
}

// En file://, algunos navegadores abren los HTML locales aunque el enlace
// tenga el atributo download. Cargamos la copia portátil solo al solicitarla.
let localDemo;
async function saveLocalDemo(os, fileName) {
  if (!localDemo) {
    localDemo = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'downloads/offline.js';
      script.onload = () => resolve(window.StudioAI3DDemo);
      script.onerror = reject;
      document.head.append(script);
    });
  }

  const source = await localDemo;
  const html = source
    .replace("const fallbackOS='auto'", "const fallbackOS='" + os + "'")
    .replace('data-os="win"', 'data-os="' + os + '"');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

function addPlatform(os) {
  const platform = platforms[os];
  const { name, extension } = platform;
  const card = platform.card = document.getElementById('download-' + os);
  const demoLink = platform.demoLink = $('[data-save]', card);
  const status = $('#downloadStatus');
  demoLink.addEventListener('click', async event => {
    selectPlatform(os);
    if (location.protocol === 'file:') {
      event.preventDefault();
      status.textContent = 'Preparando la demo de ' + name + '…';
      try {
        await saveLocalDemo(os, demoLink.download);
      } catch {
        localDemo = null;
        status.textContent = 'No se ha podido guardar la demo. Usa «Ver interfaz» para abrirla.';
        return;
      }
    }
    status.textContent = 'Para explorar la demo de ' + name + ', abre el archivo HTML con tu navegador.';
  });

  const url = installerURL(os);
  if (!url) return;
  const installer = platform.installer = document.createElement('a');
  installer.href = url.href;
  installer.download = '';
  installer.rel = 'noopener noreferrer';
  installer.innerHTML = $('svg', demoLink).outerHTML + ' Descargar para ' + name;
  installer.addEventListener('click', () => {
    selectPlatform(os);
    status.textContent = '';
  });
  $('small', card).textContent = 'Instalador ' + extension;
  $('.row', card).before(installer);
  $('#demoAvailability').hidden = true;
}

for (const os of Object.keys(platforms)) addPlatform(os);
selectPlatform(platformChoice);

for (const link of $$('[data-download]')) {
  const os = link.dataset.download;
  link.className = os === platformChoice ? 'cta' : 'outline';
  link.addEventListener('click', event => {
    selectPlatform(os);
    $('#downloadStatus').textContent = '';
    if (innerWidth <= 780) {
      event.preventDefault();
      platforms[os].card.scrollIntoView({ block: 'start' });
    }
  });
}
