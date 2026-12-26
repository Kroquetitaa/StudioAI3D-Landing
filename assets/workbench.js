// Illustrated elevation. 20 drawing units = 1 m. Callouts and table select the same parts.
(() => {
  const sheet = document.getElementById('towerSheet');
  const picker = document.getElementById('partPick');
  const t = window.studioText;
  const number = new Intl.NumberFormat(window.studioLang, { minimumFractionDigits: 2 });
  const metres = units => number.format(units / 20) + ' m';
  const times = (count, draw) => Array.from({length:count}, (_, k) => draw(k)).join('');
  const windowAt = (x,y) => '<g transform="translate('+x+' '+y+')">' +
    '<rect x="-11" y="-16" width="22" height="32" fill="#112338"/>' +
    '<path d="M-7-12H7V12H-7ZM0-12V12M-7 0H7M-14 17H14V20H-14Z"/>' +
    '<path d="M-14-17H14V-20H-14Z" fill="currentColor"/></g>';

  const parts = [
    {
      name:'Cubierta', material:'Cobre pintado', swatch:'#f46e4a',
      top:92, width:136, lift:-57, start:[50,134], end:101,
      shape:'<path d="M0 92v26m0-25 43 12H0Z" class="tint"/><circle cy="113" r="4" class="solid"/>' +
        '<path d="M-68 142-10 115H10L68 142V148L52 152H-52L-68 148Z" class="solid"/>' +
        '<path d="M-68 142-10 115H10L68 142Z" class="tint"/><path d="M-67 142H67M-68 147H68M-18 119H18"/>' +
        times(7,k=>'<path d="M'+(k-3)*2+' 116L'+(k-3)*16+' 142"/>')
    },
    {
      name:'Linterna', material:'Vidrio y latón', swatch:'#ffd67a',
      top:152, width:104, lift:-28, start:[40,179], end:164,
      shape:'<path d="M-52 152H52V158H47V198H52V212H-52V198H-47V158H-52Z" class="solid"/>' +
        '<path d="M-47 158H47V198H-47Z" class="glass"/>' +
        '<circle cy="178" r="15" class="tint"/><circle cy="178" r="9" stroke-width="2.5"/>' +
        times(7,k=>'<path d="M-13 '+(169+k*3)+'H13" opacity=".8"/>') +
        '<path d="M-46 162H46M-47 194H47M-45 202H45M-52 208H52"/>' +
        times(6,k=>'<path d="M'+[-42,-30,-16,16,30,42][k]+' 158v40h2v-40"/>')
    },
    {
      name:'Galería', material:'Acero galvanizado', swatch:'#7f9cb4',
      top:212, railing:26, width:160, lift:2, start:[74,219], end:231,
      shape:'<path d="M-80 212H80V220H72L48 242H-48L-72 220H-80Z" class="solid"/>' +
        '<path d="M-78 216H78M-73 220H73M-53 237H53M-76 186H76v4H-76ZM-76 200H76"/>' +
        times(15,k=>'<path d="M'+Math.round(76*Math.sin((k-7)*Math.PI/14))+' 186v26"/>') +
        times(9,k=>'<path d="M'+(k-4)*17+' 220l'+(4-k)*6+' 17" stroke-width="3"/>')
    },
    {
      name:'Torre', material:'Mampostería pintada', swatch:'#ffb58b',
      top:242, width:132, lift:33, start:[54,334], end:314,
      shape:'<path d="M-42 242H42L66 482H-66Z" class="solid"/>' +
        '<path d="M-42 242H42L66 482H-66Z" fill="url(#towerHatch)"/>' +
        '<path d="M-46.8 290H46.8L51.6 338H-51.6ZM-56.4 386H56.4L61.2 434H-61.2Z" class="tint"/>' +
        '<path d="M-43 251H43M-65 472H65M-65 478H65M-34 249-52 470M34 249 52 470" opacity=".6"/>' +
        windowAt(-14,312)+windowAt(23,356)+windowAt(-14,408) +
        '<path d="M-20 482v-39h40v39M-23 443h46v-6h-46Z" class="solid"/>' +
        '<path d="M-15 481v-33h30v33M-8 448v33M0 448v33M8 448v33"/><circle cx="10" cy="465" r="2"/>'
    },
    {
      name:'Basamento', material:'Granito', swatch:'#a6a296',
      top:482, width:168, lift:66, start:[76,497], end:470,
      shape:'<path d="M-72 482H72V496H79V504H84V512H-84V504H-79V496H-72Z" class="solid"/>' +
        '<path d="M-72 487H72M-72 496H72M-79 504H79M-22 482L-31 512H31L22 482" class="tint"/>' +
        times(4,k=>'<path d="M'+(-24-k*2)+' '+(488+k*6)+'h'+(48+4*k)+'"/>') +
        '<path d="M-62 487v9m18-9v9m8-9v9m-17 0v8m15-8v8m-31 0v8M62 487v9m-18-9v9m-8-9v9m17 0v8m-15-8v8m31 0v8"/>'
    }
  ];
  const floor = 512;
  const label = i => '0' + (i+1);
  const height = i => (parts[i+1]?.top ?? floor) - parts[i].top + (parts[i].railing || 0);
  const dimension = (x, y1, y2, value) =>
    '<g transform="translate('+x+' 0)" class="measure">' +
    '<path d="M0 '+y1+'V'+y2+'M-5 '+(y1+5)+'l10-10M-5 '+(y2+5)+'l10-10"/>' +
    '<text transform="translate(-10 '+((y1+y2)/2)+') rotate(-90)">'+value+'</text></g>';

  sheet.innerHTML = '<defs><pattern id="towerHatch" width="6" height="6" patternUnits="userSpaceOnUse">' +
    '<path d="M0 6 6 0" stroke="#abdfff" opacity=".16" stroke-width="1"/></pattern>' +
    '<radialGradient id="glassLight"><stop stop-color="#ffe2a5" stop-opacity=".85"/>' +
    '<stop offset="1" stop-color="#ffc465" stop-opacity=".1"/></radialGradient></defs>' +
    '<g transform="translate(255 0)">' +
    '<g class="axis"><path d="M0 15V591M-216 242H221M-210 512H218"/>' +
    '<circle cy="178" r="122"/><circle cy="178" r="126"/><path d="M-130 178H135M-131 178l-65-43M-131 178l-65 43"/></g>' +
    '<g class="total"><path d="M-203 92H-12M-203 512H-86M-84 519v47M84 519v47M-84 557H84M-89 562l10-10M79 562l10-10"/>' +
    dimension(-196,92,floor,metres(floor-92)) + '<text x="0" y="548">'+metres(168)+'</text></g>' +
    parts.map((p,i) => '<g class="sheetPart" data-index="'+i+'" style="--lift:'+p.lift+'px">' +
      '<g class="partMeasure"><path stroke-dasharray="3 5" d="M-145 '+(p.top-(p.railing||0))+'h'+(145-p.width/2)+'M-145 '+(parts[i+1]?.top??floor)+'h'+(145-p.width/2)+'"/>' +
      dimension(-137,p.top-(p.railing||0),parts[i+1]?.top??floor,metres(height(i)))+'</g>' +
      p.shape + '<path d="M'+p.start.join(' ')+'H104L'+(104+Math.abs(p.end-p.start[1]))+' '+p.end+'H182"/>' +
      '<circle cx="'+p.start[0]+'" cy="'+p.start[1]+'" r="3" fill="currentColor"/>' +
      '<circle class="marker" cx="202" cy="'+p.end+'" r="20"/><text x="202" y="'+(p.end+6)+'">'+label(i)+'</text>' +
      '<circle cx="202" cy="'+p.end+'" r="30" fill="transparent" stroke="none"/></g>').join('') + '</g>';

  picker.innerHTML = parts.map((p,i) => '<button type="button"><small>'+label(i)+'</small>' +
    '<span>'+t(p.name)+'</span><i style="--material:'+p.swatch+'"></i></button>').join('');
  const rows = [...picker.children];
  const shapes = [...sheet.querySelectorAll('.sheetPart')];
  function inspect(i) {
    rows.forEach((b,k) => b.setAttribute('aria-pressed',k===i));
    shapes.forEach((el,k) => el.classList.toggle('picked',k===i));
    document.getElementById('partHeight').textContent = metres(height(i));
    document.getElementById('partWidth').textContent = metres(parts[i].width);
    document.getElementById('partMaterial').textContent = t(parts[i].material);
  }
  rows.forEach((button,i) => {
    button.addEventListener('click', () => inspect(i));
    shapes[i].addEventListener('click', () => inspect(i));
  });
  const modes = document.querySelectorAll('[data-explode]');
  modes.forEach(button => button.addEventListener('click', () => {
    modes.forEach(b => b.setAttribute('aria-pressed',b===button));
    sheet.classList.toggle('exploded',button.dataset.explode==='1');
  }));
  inspect(1);
})();

// Browser previews follow the channel curves in revelado.py. Original stills and films stay intact.
(() => {
  const grades = [
    ['Natural','#52667a','#ded7bc'],
    ['Cine','#224973','#f5b879',['0 .222 .512 .79 1','0 .23 .5 .762 .968','0 .262 .505 .735 .94'],.97],
    ['Cálido','#a0402a','#ffde89',['0 .262 .535 .79 1','0 .244 .498 .75 .962','0 .222 .455 .695 .91']],
    ['Frío','#203564','#67c6eb',['0 .212 .455 .715 .955','0 .232 .488 .745 .98','0 .268 .535 .785 1'],.78],
    ['Épico','#15202b','#c4a683',['0 .19 .505 .815 1','0 .195 .498 .798 .978','0 .21 .495 .78 .96'],.78],
    ['Vivo','#006a89','#ff9274',Array(3).fill('0 .24 .52 .785 1'),1.3],
    ['Blanco y negro','#21222a','#eee',Array(3).fill('0 .195 .5 .815 1'),0]
  ];
  const image = document.getElementById('projectImage');
  const preview = document.getElementById('gradeImage');
  const slider = document.getElementById('gradeRange');
  const divider = document.getElementById('gradeDivider');
  const toggle = document.getElementById('compareGrade');
  const pick = document.getElementById('gradePick');
  const name = document.getElementById('gradeName');
  const t = window.studioText;
  const syncFrame = () => { preview.src = image.src; };
  new MutationObserver(syncFrame).observe(image, {attributes:true, attributeFilter:['src']});
  syncFrame();

  document.getElementById('gradeFilters').innerHTML = grades.slice(1).map(([, , , curves, sat=1], i) =>
    '<filter id="look'+(i+1)+'" color-interpolation-filters="sRGB" x="0%" y="0%" width="100%" height="100%">' +
    '<feColorMatrix type="saturate" values="'+sat+'"/><feComponentTransfer>' +
    curves.map((values,c) => '<feFunc'+'RGB'[c]+' type="table" tableValues="'+values+'"/>').join('') +
    '</feComponentTransfer></filter>').join('');
  pick.innerHTML = grades.map(([title,a,b]) => '<button type="button" style="--low:'+a+';--high:'+b+'">' +
    '<i></i><span>'+t(title)+'</span></button>').join('');
  const buttons = [...pick.children];
  function split() {
    const position = slider.hidden ? 0 : Number(slider.value);
    preview.style.clipPath = 'inset(0 0 0 '+position+'%)';
    divider.style.left = position+'%';
    slider.setAttribute('aria-valuetext',position+'% '+t('Original'));
  }
  function compare(active) {
    toggle.setAttribute('aria-pressed',active);
    slider.hidden = divider.hidden = !active;
    split();
  }
  function grade(i) {
    buttons.forEach((b,k) => b.setAttribute('aria-pressed',i===k));
    toggle.disabled = i === 0;
    preview.hidden = i === 0;
    preview.style.filter = i ? 'url(#look'+i+')' : '';
    name.textContent = t(i ? grades[i][0] : 'Original')+' · 1920 × 804';
    compare(i > 0 && !slider.hidden);
  }
  buttons.forEach((b,i) => b.addEventListener('click',() => grade(i)));
  toggle.addEventListener('click',() => compare(slider.hidden));
  slider.addEventListener('input',split);
  grade(0);
})();
