const player = document.createElement('dialog');
player.className = 'videoBox';
player.setAttribute('aria-labelledby', 'movieTitle');
player.innerHTML = '<div class="row between"><b id="movieTitle"></b><button class="close" aria-label="Cerrar vídeo">' + icon('X') + '</button></div><video controls playsinline></video><p hidden>No se ha podido reproducir el vídeo. Prueba a volver a abrirlo.</p>';
document.body.append(player);
const video = $('video', player);
$('button', player).onclick = () => player.close();
video.onerror = () => {
  if (video.hasAttribute('src')) $('p', player).hidden = false;
};
player.onclose = () => {
  video.pause();
  video.removeAttribute('src');
  video.load();
};

function watch(i) {
  $('#movieTitle').textContent = videoList[i][0];
  $('p', player).hidden = true;
  video.playbackRate = 1;
  video.volume = .8;
  video.src = videoList[i][1];
  player.showModal();
  video.play().catch(() => {});
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-movie]');
  if (b) watch(+b.dataset.movie);
  if (e.target instanceof HTMLDialogElement) {
    let r = e.target.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.target.close();
  }
});
