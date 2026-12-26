// La URL permite compartir una versión concreta. En las siguientes visitas se
// respeta la selección del usuario, aunque el navegador use otro idioma.
(() => {
  const storageKey = 'studio.locale';
  const columns = ['en-US', 'en-GB', 'de', 'fr'];
  const labels = { es: 'ES', 'en-GB': 'EN UK', 'en-US': 'EN US', de: 'DE', fr: 'FR' };
  const supported = lang => Object.hasOwn(labels, lang);
  const url = new URL(location.href);
  const requested = url.searchParams.get('lang');
  let saved;
  try { saved = localStorage.getItem(storageKey); } catch {}
  const lang = supported(requested) ? requested : supported(saved) ? saved : 'es';
  const index = columns.indexOf(lang);
  const catalog = window.studioTranslations;
  const clean = text => text.trim().replace(/\s+/g, ' ');
  function lookup(text) {
    return catalog?.[clean(text)]?.[index] ?? text;
  }
  window.studioLang = lang;
  window.studioText = lookup;
  document.documentElement.lang = lang;
  const picker = document.querySelector('.localePicker');
  const select = picker.querySelector('select');
  select.value = lang;
  select.setAttribute('aria-label', lookup('Cambiar idioma'));
  picker.querySelector('span').textContent = labels[lang];
  picker.hidden = false;
  function remember(language) {
    try { localStorage.setItem(storageKey, language); } catch {}
  }
  if (supported(requested)) remember(lang);
  select.addEventListener('change', () => {
    if (!supported(select.value)) return;
    remember(select.value);
    const target = new URL(location.href);
    target.searchParams.set('lang', select.value);
    location.replace(target.href);
  });

  // Conserva también el idioma en las guías cuando el almacenamiento está bloqueado.
  function localizeLinks(root) {
    if (lang === 'es' && !supported(requested)) return;
    for (const link of root.querySelectorAll('a[href]')) {
      const href = link.getAttribute('href');
      if (!/^(?:\.\.\/)?(?:ia-para-[\w-]+\/)?index\.html(?:#|$)/.test(href)) continue;
      const target = new URL(link.href);
      target.searchParams.set('lang', lang);
      link.href = target.href;
    }
  }

  localizeLinks(document);
  document.addEventListener('DOMContentLoaded', () => localizeLinks(document));
  if (lang === 'es') return;
  document.title = lookup(document.title);
  for (const item of document.querySelectorAll('meta[name=description],meta[property^="og:"]')) {
    item.content = item.getAttribute('property') === 'og:locale'
      ? ({ 'en-US':'en_US', 'en-GB':'en_GB', de:'de_DE', fr:'fr_FR' })[lang] : lookup(item.content);
  }

  // Los nodos de texto conservan sus enlaces, iconos, espacios y manejadores.
  // El mismo proceso cubre los controles creados al abrir el cine y el juego.
  const ignored = 'script,style,noscript,svg,[translate=no]';
  const attrs = ['title', 'alt', 'aria-label', 'placeholder'];
  function attribute(el, name) {
    const current = el.getAttribute(name);
    if (!current) return;
    const value = lookup(current);
    if (value !== current) el.setAttribute(name, value);
  }
  function translate(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const source = node.data;
      if (!source.trim()) return;
      const value = lookup(source);
      if (value !== source) node.data = source.replace(/\S[\s\S]*\S|\S/, () => value);
    } else if (node.nodeType === Node.ELEMENT_NODE && !node.matches(ignored)) {
      for (const name of attrs) attribute(node, name);
      for (const child of node.childNodes) translate(child);
    }
  }
  translate(document.body);
  new MutationObserver(records => {
    for (const record of records) {
      if (record.target.closest(ignored)) continue;
      if (record.type === 'attributes') attribute(record.target, record.attributeName);
      else for (const node of record.addedNodes) translate(node);
    }
  }).observe(document.body, { childList: true, subtree: true, attributeFilter: attrs });
})();
