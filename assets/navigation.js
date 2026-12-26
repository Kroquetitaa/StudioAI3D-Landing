const navItems = $$('#links a'),
  sections = navItems.map(link => $(link.hash));
let currentSection = -2;

function updateNav() {
  const mark = Math.min(innerHeight * .35, 230);
  const found = sections.findIndex(el => {
    const box = el.getBoundingClientRect();
    return box.top <= mark && box.bottom > mark;
  });
  if (found === currentSection) return;
  currentSection = found;
  navItems.forEach((a, i) => i === found ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current'));
}
window.addEventListener('scroll', updateNav, {
  passive: true
});
updateNav();
const menu = $('#menu'),
  links = $('#links');

function toggleMenu(open) {
  links.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', open);
  menu.innerHTML = icon(open ? 'X' : 'Menu');
}
menu.onclick = () => toggleMenu(!links.classList.contains('open'));
document.addEventListener('click', event => {
  if (links.classList.contains('open') && !event.composedPath().includes(menu)) toggleMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && links.classList.contains('open')) {
    toggleMenu(false);
    menu.focus();
  }
});
matchMedia('(max-width:780px)').addEventListener('change', () => toggleMenu(false));
window.addEventListener('resize', updateNav, {
  passive: true
});
