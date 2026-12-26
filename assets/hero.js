const motion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const host = $('#world'),
  demo = makeIsland(host, true),
  s = demo.s,
  build = $('#build'),
  night = $('#night'),
  pause = $('#pause');
const dust = $('#dust');
let seed = 96;
const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
for (let i = 0; i < 118; i++) {
  let p = document.createElement('i');
  p.style.cssText = 'top:' + rand() * 100 + '%;left:' + rand() * 100 + '%;animation-delay:-' + rand() * 9 + 's;opacity:' + rand() * .45;
  dust.appendChild(p);
}

let running = false, autoBuild, last = 0, frame = 0, elapsed = 0, visible = false;
const phase = $('#phase'), visual = $('.visual'), film = $('#direct'), gameButton = $('#gameOn');
const workers = $$('.tag span',host);
const gameIcon = '<svg class="ic" aria-hidden="true" viewBox="0 0 24 24"><path d="M7 6h10c3 0 4 3 5 10 0 3-2 4-4 2l-2-2H8l-2 2c-2 2-4 1-4-2C3 9 4 6 7 6ZM6 11h4m-2-2v4m7-1h.1m2.8-2h.1"/></svg>';
const tasks = [
  [0,'Perfilando la isla','Trazando la torre','Elevando el terreno','Tallando las rocas'],
  [.18,'Levantando el faro','Alzando la torre','Cimentando la casa','Plantando pinos'],
  [.36,'Montando la casa','Abriendo ventanas','Montando los muros','Pintando la costa'],
  [.53,'Instalando la luz','Armando la galería','Colocando tejas','Midiendo el muelle'],
  [.71,'Construyendo el muelle','Revisando la luz','Ajustando la puerta','Uniendo tablones'],
  [.89,'Últimos detalles','Faro listo','Casa lista','Amarrando la barca']
];
let step = -1;
const updatePause = () => {
  pause.innerHTML = icon(s.pause ? 'Play' : 'Pause');
  pause.title = s.pause ? 'Reanudar animación' : 'Pausar animación';
  pause.setAttribute('aria-label',pause.title);
  $$('#dust i').forEach(p => p.style.animationPlayState = s.pause ? 'paused' : 'running');
};
function statusMessage(message) {
  if (phase.textContent !== message) phase.textContent = message;
}
function showTask(index) {
  if (step === index) return;
  step = index;
  const row = tasks[index];
  statusMessage(row ? window.studioText('Simulación ·') + ' ' + window.studioText(row[1]) : 'Faro terminado · Elige cómo darle vida');
  workers.forEach((element,i) => {
    const subtitle = $('small',element) || document.createElement('small');
    if (!row) return subtitle.remove();
    subtitle.textContent = row[i+2];
    element.append(subtitle);
  });
}
function progress(now) {
  if (!running || !visible) return;
  if (!s.pause && !document.hidden && !document.querySelector('dialog[open]')) {
    elapsed += Math.max(0, Math.min(140, now - last));
    s.progress = Math.min(1, .018 + elapsed/11800);
    showTask(tasks.findLastIndex(([from]) => s.progress >= from));
    demo.change();
    build.style.setProperty('--at', s.progress*100+'%');
    const percent = Math.floor(s.progress*100)+'%';
    const number = $('b',build);
    if (number.textContent !== percent) number.textContent = percent;
  }
  last = now;
  if (s.progress >= 1) return stopBuild();
  frame = requestAnimationFrame(progress);
}
function stopBuild() {
  clearTimeout(autoBuild);
  cancelAnimationFrame(frame);
  running = false;
  s.progress = 1;
  demo.change();
  visual.classList.remove('assembling');
  showTask(-1);
  build.innerHTML = icon('RotateCcw') + ' Construir';
  build.title = 'Repetir la construcción con tres agentes';
  build.setAttribute('aria-label',build.title);
}
function startBuild() {
  clearTimeout(autoBuild);
  running = true;
  s.pause = false;
  updatePause();
  last = performance.now();
  elapsed = 0;
  demo.reset();
  s.progress = .018;
  visual.classList.add('assembling');
  build.innerHTML = icon('SkipForward' in icons ? 'SkipForward' : 'ArrowRight') + '<b>0%</b>';
  build.title = 'Saltar al faro terminado';
  build.setAttribute('aria-label',build.title);
  showTask(0);
  demo.change();
  frame = requestAnimationFrame(progress);
}
function setNight() {
  night.setAttribute('aria-pressed', s.night);
  night.innerHTML = icon(s.night ? 'Sun' : 'Moon');
  demo.change();
}
if (demo.loaded) {
  $('.demoControls').hidden = false;
  film.innerHTML = icon('Clapperboard')+' Cinemática';
  gameButton.innerHTML = gameIcon+' Videojuego';
  build.onclick = () => running ? stopBuild() : startBuild();
  pause.onclick = () => {
    clearTimeout(autoBuild);
    s.pause = !s.pause;
    s.spin = !s.pause;
    updatePause();
    demo.change();
  };
  night.onclick = () => { clearTimeout(autoBuild); s.night = !s.night; setNight(); };
  host.addEventListener('orbit', () => clearTimeout(autoBuild));
  host.addEventListener('keydown', () => clearTimeout(autoBuild));
  stopBuild();
  setNight();
  updatePause();
  statusMessage('Simulación 3D · Arrastra para girar');
  let fresh = !motion;
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    cancelAnimationFrame(frame);
    if (!visible) { clearTimeout(autoBuild); return; }
    if (running) { last = performance.now(); frame = requestAnimationFrame(progress); }
    else if (fresh) {
      fresh = false;
      autoBuild = setTimeout(() => {
        if (!s.pause && !s.walk && !document.querySelector('dialog[open]') && !document.hidden) startBuild();
      }, 2100);
    }
  },{threshold:.18}).observe(visual);
  gameButton.onclick = () => {stopBuild(); playLighthouseGame();};
} else {
  $('canvas',host).removeAttribute('tabindex');
}

