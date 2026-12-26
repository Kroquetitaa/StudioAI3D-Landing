const roles = [
  ['Arquitecto','DraftingCompass','#b396ff','panorama',0,'Castillo · Planificación','Decide qué va en cada lugar.','Dibuja plantas y alzados con medidas. En proyectos de más de 14 zonas organiza la obra por fases. El castillo se levantó en cuatro, desde el lago hasta los interiores.','4 fases','43 zonas en el castillo'],
  ['Delineante','Layers','#78c8ff','studio-plano',0,'Taberna · Plano general','Pasa de la planta a cada pieza.','Dibuja el objeto a escala y numera sus piezas. Puedes revisar las medidas y los materiales antes de que el constructor reciba la lámina.','Vistas a escala','Medidas por pieza'],
  ['Inventor','Wrench','#75d2e7','engranajes',0,'Castillo · Mecanismo del reloj','Crea las herramientas que faltan.','Si el equipo necesita una forma que todavía no sabe construir, el inventor programa una herramienta y la prueba en Blender. Una rueda dentada, por ejemplo, puede servir en muchos mecanismos.','Herramientas reutilizables','Biblioteca local'],
  ['Personas','ScanFace','#ffaa90','persona',0,'Embarcadero · Reparto','Da vida a los personajes.','Define rasgos, peinado, vestuario y postura. El taller prepara el movimiento y adapta la ropa al cuerpo. Con MPFB instalado en Blender puedes rodar primeros planos con más detalle.','Personajes editables','Acciones y miradas por plano'],
  ['Constructores','Hammer','#66dfba',1,1,'Villa · Obra','Levantan la escena en paralelo.','Cada constructor trabaja sobre una zona. Las casas, árboles y carros se pueden diseñar una vez y repetir con variaciones.','15 modelos reutilizables','12 agentes configurados en la villa'],
  ['Interioristas','House','#9dc6ff','biblioteca',0,'Castillo · Biblioteca','Preparan la escena para entrar.','Añaden suelos, tabiques, escaleras, lámparas y muebles. Ahora puedes grabar una toma entre las estanterías o recorrer la sala a pie.','15 zonas interiores','Castillo del lago'],
  ['Detallistas','Paintbrush','#ffc063',2,0,'Taberna · Acabados','Trabajan a escala de primer plano.','Añaden herrajes, juntas, plantas y desgaste allí donde se van a ver de cerca. En la taberna, una sola pasada por el patio sumó más de mil piezas.','1.252 piezas añadidas','Patio y entorno de la taberna'],
  ['Revisor','ScanEye','#fb9891','patio',0,'Castillo · Patio','Busca los huecos a ras de suelo.','Estudia las vistas generales y, si activas la revisión de cerca, examina fotos tomadas a la altura de una persona. Pide correcciones en las zonas que necesitan más trabajo.','Revisión de cerca','Detalle rico o extremo'],
  ['Director de cine','Clapperboard','#e59bff','tunel',0,'El último tren · Cine','Convierte tu idea en planos.','Propone encuadres, movimientos, iluminación y rótulos. Tú ajustas el inicio de cada acción, la duración de la toma y el sonido antes del render final.','12 planos y una cartela','Tráiler de 23 segundos'],
  ['Demolición','Orbit','#ff9562',3,1,'Castillo · Física','Estudia cómo cede el edificio.','Examina los materiales, identifica los apoyos y propone tres tipos de rotura. Blender calcula el movimiento y guarda el resultado por separado.','3 propuestas por edificio','8 efectos disponibles']
];


const projects=[
 {title:'El último faro',type:'Tráiler',time:'0:24',pieces:'14.813',zones:5,shots:11,tokens:'927.259',
 desc:'Una casa y un faro comparten el mismo islote. Solo la linterna y la galería suman 1.611 piezas. La cámara sube desde el muelle y vuelve al agua de noche.',
 frames:[['01','0:01','Amanecer','La isla desde el agua.'],['03','0:05','Muelle','Avance hacia la torre del faro.'],['05','0:11','Linterna','Detalle de la galería y su luz.'],['12','0:20','Noche','La cámara se aleja del islote.']]},
 {title:'Villa medieval del río',type:'Tráiler',time:'0:40',pieces:'172.100',zones:47,shots:12,tokens:'9.882.726',
 desc:'Del río al castillo, la obra reúne 33 zonas de construcción y 14 de interiores. En las calles se repiten con variaciones 15 modelos del catálogo.',
 frames:[['01','0:03','Muralla','El castillo aparece por encima de las casas.'],['03','0:10','Calle','Paso por la Puerta Mayor hacia la plaza.'],['04','0:14','Mercado','La cámara desciende entre los puestos.'],['11','0:33','Torre','El pendón ondea sobre la torre del homenaje.']]},
 {title:'Taberna medieval con pozo',type:'Corto',time:'0:23',pieces:'14.283',zones:7,shots:8,tokens:'1.036.344',
 desc:'Cuatro zonas de estructura, dos de interiores y una de detalle. La película entra por la puerta, recorre el comedor y sube a los dormitorios.',
 frames:[['01','0:01','Fachada','La fachada de madera al atardecer.'],['02','0:05','Letrero','Detalle del letrero sobre la entrada.'],['04','0:10','Chimenea','La escalera y la chimenea encendida.'],['07','0:19','Dormitorio','La habitación con cortinas granates.']]},
 {title:'El último tren',media:5,initialShot:2,type:'Tráiler',time:'0:23',pieces:'23.631',zones:10,shots:12,tokens:'2.921.684',
 desc:'Primero, la montaña y la estación. En una segunda fase llegan la locomotora, dos vagones y los viajeros. La cámara sigue el tren bajo la nieve hasta su última parada.',
 frames:[['06','0:10','Túnel','Los faros asoman en el túnel.'],['07','0:11','Puente','El tren cruza el arroyo helado.'],['10','0:16','Andén','La locomotora entra en la estación.'],['11','0:18','Reloj','Un primer plano del reloj bajo la nieve.']]}
];

$('#roles').innerHTML = roles.map(([name, ic, col], i) => '<button data-role="' + i + '" style="--hue:' + col + '"><i>' + icon(ic) + '</i>' + name + icon('ChevronRight') + '</button>').join('');

function selectRole(i) {
  const [name, ic, col, m, n, scene, title, desc, first, second] = roles[i];
  $$('[data-role]').forEach((el, k) => el.setAttribute('aria-pressed', i === k));
  $('#profile').style.setProperty('--hue', col);
  $('#roleImage').src = typeof m === 'string' ? 'assets/frames/' + m + '.webp' : stills[m][n];
  $('#roleImage').alt = scene;
  $('#roleLabel').textContent = scene;
  $('#roleTitle').textContent = title;
  $('#roleDesc').textContent = desc;
  $('#roleProof').innerHTML = icon(ic) + '<b>' + first + '</b><span>' + second + '</span>';
}
$$('[data-role]').forEach((el, i) => el.onclick = () => {
  selectRole(i);
  if (innerWidth <= 780 && $('#roles').scrollWidth > $('#roles').clientWidth) {
    const left = el.offsetLeft - $('#roles').offsetLeft;
    $('#roles').scrollTo({
      left: left - 10,
      behavior: motion ? 'instant' : 'smooth'
    });
  }
});
selectRole(0);
let projectIndex = 1;

function chooseFrame(j) {
  const f = projects[projectIndex].frames[j],
    img = $('#projectImage');
  img.src = stills[projects[projectIndex].media ?? projectIndex][j];
  img.alt = f[3];
  $('#timeStamp').textContent = window.studioText('PLANO') + ' ' + f[0] + '   /   ' + f[1];
  $('#frameDetails').innerHTML = '<b>' + icon('Camera') + ' ' + f[2] + '</b><p>' + f[3] + '</p>';
  $$('[data-shot]').forEach((b, k) => b.setAttribute('aria-pressed', k === j));
}

function chooseFilm(i) {
  projectIndex = i;
  let p = projects[i];
  $$('[data-project]').forEach(el => el.setAttribute('aria-pressed', +el.dataset.project === i));
  $('#caseLabel').textContent = window.studioText(p.type) + ' · ' + p.time;
  $('#caseTitle').textContent = p.title;
  $('#caseDescription').textContent = p.desc;
  const quantity = n => Number(String(n).replaceAll('.', '')).toLocaleString(window.studioLang);
  $('#caseMetrics').innerHTML = [[p.pieces, 'Piezas'], [p.zones, 'Zonas'], [p.shots, 'Planos'], [p.tokens, 'Tokens de IA']].map(([n, t]) => '<div><dt>' + t + '</dt><dd>' + quantity(n) + '</dd></div>').join('');
  $('#watchCase').dataset.movie = p.media ?? i;
  $('#watchLabel').textContent = p.type === 'Corto' ? 'Ver corto completo' : 'Ver tráiler completo';
  $('#timeline').innerHTML = p.frames.map((f, j) => '<button data-shot="' + j + '"><img alt="" src="' + stills[p.media ?? i][j] + '"><span>' + f[2] + '</span></button>').join('');
  $$('[data-shot]').forEach((b, k) => {
    const [number, , name] = p.frames[k];
    b.setAttribute('aria-label', window.studioText('Ver plano {n}').replace('{n}', number) + '. ' + window.studioText(name));
    b.onclick = () => chooseFrame(k);
  });
  chooseFrame(p.initialShot ?? 0);
}
$$('[data-project]').forEach(b => b.onclick = () => chooseFilm(+b.dataset.project));
chooseFilm(3);
