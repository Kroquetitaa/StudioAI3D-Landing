/* Reproducción de las dos simulaciones originales */
const clip = $('#impactClip'),
  scrub = $('#scrub'),
  speed = $('#speed'),
  playBig = $('#impactPlay'),
  playSmall = $('#impactToggle');
let impactIndex = 4,
  slow = 1,
  delayedSeek = null;
const clockText = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');

function syncPlayer() {
  playBig.hidden = !clip.paused;
  playSmall.innerHTML = icon(clip.paused ? 'Play' : 'Pause');
  playSmall.setAttribute('aria-label', clip.paused ? 'Reproducir simulación' : 'Pausar simulación');
  if (isFinite(clip.duration)) {
    scrub.value = 1000 * clip.currentTime / clip.duration;
    $('#impactTime').textContent = clockText(clip.currentTime);
    $('#impactEnd').textContent = clockText(Math.round(clip.duration));
  }
  scrub.style.setProperty('--at', scrub.value / 10 + '%');
}

function setClip(i) {
  clip.pause();
  impactIndex = i;
  clip.poster = stills[i][i === 4 ? 1 : 0];
  clip.removeAttribute('src');
  clip.load();
  clip.setAttribute('aria-label', videoList[i][0]);
  $('#impactProblem').hidden = true;
  scrub.value = 0;
  $('#impactTime').textContent = '0:00';
  $('#impactEnd').textContent = i === 4 ? '0:20' : '0:15';
  delayedSeek = null;
  $$('[data-impact]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.impact === i));
  syncPlayer();
}

function loadClip() {
  if (!clip.hasAttribute('src')) {
    clip.src = videoList[impactIndex][1];
    clip.preload = 'auto';
    clip.load();
  }
  clip.playbackRate = slow;
}

function playback() {
  if (!clip.paused) {
    clip.pause();
    return;
  }
  loadClip();
  clip.play().catch(e => {
    if (e.name !== 'AbortError') $('#impactProblem').hidden = false;
  });
}
clip.addEventListener('loadedmetadata', () => {
  if (delayedSeek !== null) {
    clip.currentTime = clip.duration * delayedSeek;
    delayedSeek = null;
  }
  clip.playbackRate = slow;
  syncPlayer();
});
clip.addEventListener('error', () => {
  if (clip.hasAttribute('src')) $('#impactProblem').hidden = false;
});
['play', 'pause', 'timeupdate', 'ended'].forEach(ev => clip.addEventListener(ev, syncPlayer));
scrub.oninput = () => {
  loadClip();
  if (isFinite(clip.duration)) clip.currentTime = clip.duration * scrub.value / 1000;else delayedSeek = scrub.value / 1000;
};
speed.onclick = () => {
  slow = slow === 1 ? .5 : slow === .5 ? .25 : 1;
  clip.playbackRate = slow;
  speed.textContent = slow.toLocaleString(window.studioLang) + '×';
  speed.setAttribute('aria-label', window.studioText('Velocidad') + ' ' + speed.textContent + '. ' + window.studioText('Cambiar velocidad'));
};
$('#expandImpact').onclick = async () => {
  if (document.fullscreenElement) {
    await document.exitFullscreen();
    return;
  }
  if ($('.impactViewer').requestFullscreen) {
    try {
      await $('.impactViewer').requestFullscreen();
      return;
    } catch {}
  }
  clip.pause();
  watch(impactIndex);
  video.playbackRate = slow;
};
clip.onclick = playBig.onclick = playSmall.onclick = playback;
$$('[data-impact]').forEach(b => b.onclick = () => setClip(+b.dataset.impact));
setClip(4);
new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) clip.pause();
}).observe(clip);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) clip.pause();
});
player.addEventListener('play', () => clip.pause(), true);
clip.addEventListener('playing', () => $('#impactProblem').hidden = true);

const volumeSwitch = $('#impactVolume');
function makeVolumeLabel() {
  volumeSwitch.innerHTML = icon(clip.muted ? 'VolumeX' : 'Volume2');
  volumeSwitch.title = clip.muted ? 'Activar sonido' : 'Silenciar simulación';
  volumeSwitch.setAttribute('aria-label',volumeSwitch.title);
}
clip.volume = .8;
volumeSwitch.onclick = () => { clip.muted = !clip.muted; };
clip.addEventListener('volumechange',makeVolumeLabel);
makeVolumeLabel();
