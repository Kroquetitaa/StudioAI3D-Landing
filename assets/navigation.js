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
window.addEventListener('resize', updateNav, {
  passive: true
});
