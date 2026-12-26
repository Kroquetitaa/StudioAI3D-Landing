/* Estimación base de puestos.estimar. El historial de gasto.py solo interviene en la app. */
const sizeConfig = [[3, 4, '2–4', 'una casa'], [7, 8, '5–8', 'un edificio'], [13, 10, '10–16', 'un conjunto'], [28, 12, '20–36', 'un pueblo']];
let sizeNo = 1;

function estimate(size, level, detail, inside, closeReview = true) {
  const [zones, parallel] = sizeConfig[size];
  const perRound = [4, 9, 14][level];
  const photo = detail === 3;
  const extra = (photo ? 1.5 : detail === 2 ? 1 : detail === 1 && level !== 0 ? .25 : 0)
    + (inside ? .6 : 0) + (closeReview && detail !== 0 ? .2 : 0);
  const templates = zones > 10 ? Math.floor(zones / 2) : 0;
  const phases = zones > 14 ? Math.ceil(zones / 7) : 0;
  const perZone = [45000, 130000, 190000][level] * ((detail === 2 || photo ? 1.9 : 1) * (phases ? 1.15 : 1));
  // puestos.estimar reserva tres vueltas para comparar y corregir las formas.
  // Las obras por fases usan su propio cálculo de tiempo.
  const rounds = Math.ceil(zones / parallel) + (photo ? 3 : extra ? 1 : 0);
  const minutes = phases
    ? phases * ((extra ? 2 : 1) * perRound + 8) + 5
    : (rounds + (templates ? .7 : 0)) * perRound + 2 + zones / 4 + 3 * level;
  const tokens = (zones * (1 + extra) + templates * .8) * perZone + 40000 + 60000 * phases;
  return {minutes: Math.round(minutes), tokens: Math.round(tokens), phases};
}

(() => {
  const root = document.getElementById('performance');
  const $ = sel => root.querySelector(sel);
  const $$ = sel => [...root.querySelectorAll(sel)];
  const review = $('#closeReview'), cap = $('#tokenCap'), gauge = $('#capGauge');
  const quality = $('#quality'), detailSelect = $('#detail'), photoHint = $('#photoEstimateHint');
  let qualityBeforePhoto = null;
  let reviewPreference = review.checked;
  const lang = window.studioLang || 'es';
  const t = key => window.studioText?.(key) ?? key;
  const format = (n, digits) => n.toLocaleString(lang === 'es' ? 'es-ES' : lang, {maximumFractionDigits: digits});
  const english = lang.startsWith('en');
  // El orden y la puntuación de las frases compuestas dependen del idioma.
  const copy = {
    es: {for: 'Para', calculation: 'El cálculo usa', in: 'en', phases: 'fases', max: 'hasta', zero: '0 adicionales'},
    en: {for: 'For', calculation: 'The estimate assumes', in: 'in', phases: 'phases', max: 'up to', zero: '0 extra'},
    de: {for: 'Für', calculation: 'Die Schätzung berücksichtigt', in: 'in', phases: 'Phasen', max: 'bis zu', zero: '0 zusätzlich'},
    fr: {for: 'Pour', calculation: 'Le calcul suppose', in: 'en', phases: 'phases', max: 'jusqu’à', zero: '0 de plus'}
  }[english ? 'en' : lang];
  const millions = n => format(n, n < 1 ? 2 : 1) + (lang === 'de' ? ' Mio.' : ' M');

  function updateCap(tokens) {
    // Mismo intervalo y unidad que app.millones. Se admiten la coma y el punto decimales.
    const raw = cap.value.trim().replace(',', '.');
    const value = Number(raw);
    const valid = /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw) && value >= .05 && value <= 1000;
    cap.setAttribute('aria-invalid', String(Boolean(raw) && !valid));
    gauge.hidden = !valid;
    const message = $('#capMessage');
    if (!valid) {
      message.dataset.state = raw ? 'warn' : 'off';
      message.textContent = t(raw ? 'Elige entre 0,05 y 1000 millones de tokens.' : 'Sin tope de tokens');
      return;
    }
    const limit = Math.round(value * 1e6);
    const percent = tokens / limit * 100;
    const status = tokens >= limit ? 'over' : tokens >= .8 * limit ? 'warn' : 'ok';
    const label = {over: 'Pausa prevista', warn: 'Aviso previsto', ok: 'Dentro del margen'};
    const shown = tokens > limit ? Math.ceil(percent) : Math.floor(percent);
    gauge.firstElementChild.style.width = Math.min(100, percent) + '%';
    gauge.dataset.state = message.dataset.state = status;
    const amount = shown ? format(shown, 0) : t('Menos del 1');
    message.textContent = t(label[status]) + ' · ' + amount + (english ? '' : ' ') + t('% del tope');
  }

  function displayEstimate() {
    const [zones, max, range, example] = sizeConfig[sizeNo];
    const detail = +detailSelect.value;
    // Como en Idea, la selección inicial es editable. Cambiar el tamaño o
    // el presupuesto no debe volver a aplicar los ajustes predeterminados.
    if (detail === 3 && qualityBeforePhoto === null) {
      qualityBeforePhoto = quality.value;
      quality.value = '2';
      reviewPreference = true;
      detailSelect.setAttribute('aria-describedby', photoHint.id);
    } else if (detail !== 3 && qualityBeforePhoto !== null) {
      quality.value = qualityBeforePhoto;
      qualityBeforePhoto = null;
      detailSelect.removeAttribute('aria-describedby');
    }
    photoHint.hidden = detail !== 3;
    const level = +quality.value;
    review.disabled = detail === 0;
    review.checked = !review.disabled && reviewPreference;
    $('#reviewHint').textContent = t(review.disabled
      ? 'Disponible a partir del nivel de detalle Rico.'
      : 'El revisor busca huecos a la altura de los ojos.');
    const {minutes, tokens, phases} = estimate(sizeNo, level, detail, $('#inside').checked, review.checked);
    $$('[data-size]').forEach((b, i) => b.setAttribute('aria-pressed', sizeNo === i));
    $('#estTime').textContent = minutes < 90 ? Math.round(minutes / 5) * 5 + ' min' : format(minutes / 60, 1) + (english ? ' hr' : ' h');
    $('#estTokens').textContent = millions(tokens / 1e6);
    $('#workBars').innerHTML = Array.from({length: 28}, (_, i) =>
      '<i class="' + (i < zones ? 'lit' : '') + '"></i>').join('');
    const phasesText = phases ? ' ' + copy.in + ' ' + phases + ' ' + copy.phases : '';
    const reviewText = t(['ninguna ronda de revisión general', 'una ronda de revisión general', 'dos rondas de revisión general'][level]);
    const highlight = document.createElement('b');
    highlight.textContent = range + ' ' + t('zonas');
    $('#estimateNotes').replaceChildren(
      copy.for + ' ' + t(example) + (english || lang === 'fr' ? ', ' : ' ') + t('se prevén') + ' ',
      highlight,
      '. ' + copy.calculation + ' ' + zones + ' ' + t('zonas') + phasesText +
      ', ' + copy.max + ' ' + max + ' ' + t('agentes en paralelo y') + ' ' + reviewText + '.'
    );
    updateCap(tokens);
  }

  $$('[data-size]').forEach((b, i) => b.onclick = () => {
    sizeNo = i;
    displayEstimate();
  });
  review.onchange = () => {
    reviewPreference = review.checked;
    displayEstimate();
  };
  $$('.config select, #inside').forEach(el => el.onchange = displayEstimate);
  cap.oninput = displayEstimate;
  $('#resetEstimate').onclick = () => {
    sizeNo = 1;
    qualityBeforePhoto = null;
    quality.value = '1';
    detailSelect.value = '1';
    detailSelect.removeAttribute('aria-describedby');
    $('#inside').checked = false;
    reviewPreference = true;
    cap.value = '';
    displayEstimate();
  };
  displayEstimate();

  const benches=[
   [['Trabajo','Tiempo','Tokens de IA'],[['Taberna · 13.031 piezas','18 min','0,9 M'],['Villa · 172.100 piezas','Algo más de 1 h','9,9 M'],['Ciudad · 36 zonas con interiores','≈ 3 h 30 min','40 M'],['Exportación de un modelo mediano','7–13 s','0']],'La taberna llegó a 14.283 piezas tras añadir detalles al patio. La ciudad se construyó de una vez con calidad máxima y detalle extremo, antes de incorporar las fases.'],
   [['Trabajo','Tiempo','Tokens de IA'],[['Tráiler 1080p · 25–40 s','5–10 min','≈ 25.000 para el guion'],['Mismo tráiler en modo realista','30–90 min','0 adicionales'],['Foto 4K rápida','7 s','0'],['Foto 4K realista','≈ 30 s','0']],'El tamaño de la escena influye. En la villa, el tráiler rápido tardó 35 minutos y una foto 4K realista, unos 4 minutos.'],
   [['Calidad de rotura','Casa','Castillo'],[['Baja · ≈ 600 fragmentos','30 s','2 min'],['Media · ≈ 2.200 fragmentos','1–2 min','5 min'],['Alta · ≈ 5.500 fragmentos','3 min','10 min']],'Tiempos orientativos del cálculo de la rotura. El análisis inicial de un edificio consume unos 12.000 tokens. La simulación se calcula en Blender.']
  ];

  function benchCell(value) {
    if (value === '0 adicionales') return copy.zero;
    if (/^\d+(,\d+)? M$/.test(value)) return millions(parseFloat(value.replace(',', '.')));
    if (english && /^(≈ )?[\d–]+( h \d+)? (s|min)$/.test(value)) return value.replace(/ h /, ' hr ').replace(/ s$/, ' sec');
    return t(value);
  }
  function bench(i) {
    const [headers, rows, foot] = benches[i];
    $$('[data-bench]').forEach((b, k) => b.setAttribute('aria-pressed', k === i));
    const table = document.createElement('table');
    const header = table.createTHead().insertRow();
    for (const value of headers) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = t(value);
      header.append(th);
    }
    const body = table.createTBody();
    for (const [label, time, cost] of rows) {
      const tr = body.insertRow(), th = document.createElement('th');
      th.scope = 'row';
      th.textContent = t(label);
      tr.append(th);
      tr.insertCell().textContent = benchCell(time);
      tr.insertCell().textContent = benchCell(cost);
    }
    const note = document.createElement('p');
    note.textContent = t(foot);
    $('#benchTable').replaceChildren(table, note);
  }
  $$('[data-bench]').forEach((b, i) => b.onclick = () => bench(i));
  bench(0);
})();
