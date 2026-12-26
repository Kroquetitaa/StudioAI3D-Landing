/* Cuatro tomas sobre la maqueta de portada. La película de Blender es independiente. */
(() => {
  if (!demo.loaded) return;
  const reel = document.createElement('dialog');
  reel.className = 'studioModal';
  reel.id = 'take';
  reel.setAttribute('aria-labelledby','takeTitle');
  reel.innerHTML =
    '<div class="modalBar"><b id="takeTitle">'+icon('Clapperboard')+'Faro de Bruma <span>· Cámara 3D</span></b>'+
    '<button aria-label="Cerrar cinemática" autofocus>'+icon('X')+'</button></div>'+
    '<div id="rushes"><div id="slate"></div></div>'+
    '<div class="transport"><button id="roll"></button><output id="tc"></output>'+
    '<input aria-label="Tiempo de la cinemática" type="range" min="0" max="16" step="0.05" value="0">'+
    '<button id="actualFilm">'+icon('Volume2')+' Ver tráiler con sonido · 0:24</button></div>';
  document.body.append(reel);
  const slate = $('#slate'), roll = $('#roll'), range = $('input',reel), tc = $('#tc');
  const canvas = $('canvas',host);
  const shots = [
    ['La llegada', [7.6,4.1,13.8], [2.4,3.8,11.3], [0,3.95,0], [0,3.9,0], 46],
    ['Desde el muelle', [-1.4,.84,6.45], [.15,1.24,4.28], [0,1.53,1.7], [-.65,3.27,-.32], 59],
    ['La linterna', [2.33,6.5,2.95], [-.45,7.27,3.75], [-1.24,6.78,-.35], [-1.24,6.85,-.35], 43],
    ['Última luz', [-4.25,5.9,9.9], [6.8,7.92,15.2], [-.31,4.2,0], [0,3.7,0], 48]
  ];
  const vec = p => new THREE.Vector3(...p);
  const clock = t => '0:'+String(Math.floor(t)).padStart(2,'0');
  let saved, parent, marker, raf, now, time, playing, trailer;
  function show() {
    const n = Math.min(3,Math.floor(time/4));
    const [label,from,to,start,end,fov] = shots[n];
    const u = time/4-n;
    const pos = vec(from).lerp(vec(to),u);
    const dir = vec(end).lerpVectors(vec(start),vec(end),u).sub(pos).normalize();
    Object.assign(s.walk, {
      at: pos.toArray(), pitch: Math.asin(dir.y), yaw: Math.atan2(-dir.x,-dir.z), lens:fov
    });
    if (s.night !== (n===3)) {s.night = n===3; demo.change();}
    demo.render();
    const caption = '0'+(n+1)+' / 04   ·   '+window.studioText(label);
    const counter = clock(time)+' / 0:16';
    if (slate.textContent !== caption) slate.textContent = caption;
    if (tc.textContent !== counter) tc.textContent = counter;
    range.value = time;
  }
  function tick(stamp) {
    if (!playing || !reel.open) return;
    if (!document.hidden) time = Math.min(16,time+Math.max(0,Math.min(150,stamp-now))/1000);
    now = stamp;
    show();
    if (time >= 16) setPlaying(false);
    else raf = requestAnimationFrame(tick);
  }
  function setPlaying(value) {
    cancelAnimationFrame(raf);
    playing = value;
    s.pause = !value;
    roll.innerHTML = icon(playing?'Pause':time>=16?'RotateCcw':'Play');
    roll.title = playing?'Pausar':time>=16?'Repetir':'Reproducir';
    roll.setAttribute('aria-label',roll.title);
    if (!playing) return;
    now = performance.now();
    if (time >= 16) time=0;
    raf = requestAnimationFrame(tick);
  }
  film.onclick = () => {
    stopBuild();
    saved = {spin:s.spin,night:s.night,pause:s.pause};
    parent = host.parentNode;
    marker = host.nextSibling;
    time = 0;
    trailer = false;
    s.spin = false;
    canvas.tabIndex = -1;
    reel.showModal();
    $('#rushes').append(host);
    demo.visit(0);
    show();
    setPlaying(true);
  };
  range.oninput = () => {time=+range.value; show(); setPlaying(false);};
  roll.onclick = () => setPlaying(!playing);
  $('.modalBar button',reel).onclick = () => reel.close();
  $('#actualFilm').onclick = () => {trailer=true;reel.close();};
  reel.onclose = () => {
    setPlaying(false);
    parent.insertBefore(host,marker);
    canvas.tabIndex = 0;
    Object.assign(s,saved);
    demo.visit(null);
    if (trailer) watch(0);
  };
})();


