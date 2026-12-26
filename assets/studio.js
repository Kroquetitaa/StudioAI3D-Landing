/* Vistas del producto y visita al faro. Todo el contenido es local. */
(() => {
  const cycle=(n,delta,length)=>(n+delta+length)%length;
  const pad=n=>String(n).padStart(2,'0');
  function select(buttons,index) {
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
  }
  function showImage(target,url,description) {
    target.src=url;
    target.alt=description;
    if(!motion)target.animate([{opacity:.5},{opacity:1}],{duration:260});
  }
  const steps=$$('[data-desk]'), zoom=$('#deskZoom');
  const descriptions={
    plano:'Plano de la taberna con planta, alzados, cotas y aprobación de obra',
    agentes:'Seguimiento de la construcción de la taberna con tres agentes en curso',
    obra:'Taberna terminada con pozo y carro de barriles, abierta en el visor 3D',
    biblioteca:'Biblioteca de ocho objetos con bancos, faroles y otros recursos de proyectos anteriores',
    juego:'Panel de reglas y controles del modo en primera persona',
    'juego-andar':'Partida a contrarreloj ante la puerta abierta de la taberna'
  };
  let step=steps.findIndex(b=>b.matches('[aria-pressed=true]'));
  const copy=document.createElement('p');
  copy.id='deskExplanation';
  copy.setAttribute('aria-live','polite');
  copy.textContent=$('span>span',steps[step]).textContent;
  $('#deskSteps').append(copy);
  function chooseStep(i) {
    step=i;
    const b=steps[i],key=b.dataset.desk;
    select(steps,i);
    copy.textContent=$('span>span',b).textContent;
    $('#deskCount').textContent=pad(i+1)+' / '+pad(steps.length);
    showImage($('#deskImage'),'assets/frames/studio-'+key+'.webp',descriptions[key]);
    $('#zoomTitle').textContent=$('b',b).textContent;
    if(zoom.open)showImage($('#zoomShot'),$('#deskImage').src,descriptions[key]);
  }
  steps.forEach((b,i)=>b.onclick=()=>chooseStep(i));
  $('#enlargeDesk').onclick=()=>{zoom.showModal();chooseStep(step)};
  const advance=d=>chooseStep(cycle(step,d,steps.length));
  $$('[data-desk-dir]').forEach(b=>b.onclick=()=>advance(+b.dataset.deskDir));
  zoom.onkeydown=e=>{
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      e.preventDefault();
      advance(e.key==='ArrowRight'?1:-1);
    }
  };
  $$('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());

  const walkViews=[
    ['archipielago','Cine · Exterior','El castillo del lago','145.157 piezas repartidas en 43 zonas. Cambia de vista para pasar del exterior a las capturas del modo de juego.','Barcas en la niebla frente al castillo iluminado'],
    ['interior','Render · Interior','El gran comedor','La cuarta fase añade las estancias interiores. Aquí la luz del ventanal llega hasta las mesas, entre las velas y las vigas.','Comedor con un gran ventanal y lámparas colgantes'],
    ['jugando','Videojuego · Captura','Entre barriles','Baja a las bodegas y busca las luces a ras de suelo. En el visor de juego los materiales se simplifican para que puedas moverte en tiempo real.','Vista en primera persona de las luces entre los barriles de las bodegas'],
    ['galeria','Videojuego · Captura','La torre','En la aplicación puedes guardar este punto de salida, cambiar la hora y recorrer la misma torre al caer la noche.','Recorrido en primera persona junto a las ventanas de la torre']
  ];
  let slide=0;
  const tabs=$$('[data-walk]');
  function view(n) {
    const [file,type,title,copy,alt]=walkViews[n];
    slide=n;
    select(tabs,n);
    showImage($('#walkShot'),'assets/frames/'+file+'.webp',alt);
    $('#walkType').textContent=type;
    $('#walkName').textContent=title;
    $('#walkText').textContent=copy;
    $('.walkArt').classList.toggle('gameGrab',n>=2);
  }
  tabs.forEach((b,i)=>b.onclick=()=>view(i));
  $$('[data-direction]').forEach(b=>b.onclick=()=>view(cycle(slide,+b.dataset.direction,tabs.length)));
  $('[data-unity]').onclick=()=>showFormat(2);
  $('[data-engine]').onclick=()=>$('#unrealHelp').open=true;

  const tour=$('#tour'), tourWindow=$('#tourWindow'),light=$('#tourLight');
  const places=$$('[data-place]'), canvas=$('canvas',host), originalLabel=canvas.getAttribute('aria-label');
  const parent=host.parentNode, marker=host.nextSibling;
  let previous, stop=0;
  function place(i) {
    stop=i;
    select(places,i);
    demo.visit(i);
    const help=window.studioText('Arrastra o usa las flechas para mirar. A y D cambian el punto de vista. Inicio centra la vista.');
    canvas.setAttribute('aria-label',places[i].textContent.trim()+'. '+help);
    if(!motion)canvas.animate([{opacity:.58},{opacity:1}],{duration:290});
  }
  function setLight() {
    light.setAttribute('aria-pressed',String(s.night));
    light.innerHTML=icon(s.night?'Sun':'Moon');
    demo.change();
  }
  $$('[data-tour]').forEach(b=>{
    if(!demo.loaded) { b.hidden=true;return; }
    b.onclick=()=>{
      stopBuild();
      previous={night:s.night,angle:s.angle,spin:s.spin};
      s.spin=false;
      tour.showModal();
      tourWindow.appendChild(host);
      setLight();
      place(0);
      canvas.focus({preventScroll:true});
    };
  });
  if(!demo.loaded)$('#tourCopy').hidden=true;
  places.forEach((b,i)=>b.onclick=()=>place(i));
  light.onclick=()=>{s.night=!s.night;setLight()};
  tour.onkeydown=e=>{
    if(e.ctrlKey||e.altKey||e.metaKey)return;
    const key=e.key.toLowerCase();
    if(key==='a'||key==='d')place(cycle(stop,key==='a'?-1:1,places.length));
  };
  tour.onclose=()=>{
    parent.insertBefore(host,marker);
    canvas.setAttribute('aria-label',originalLabel);
    Object.assign(s,previous);
    demo.visit(null);
  };
})();

