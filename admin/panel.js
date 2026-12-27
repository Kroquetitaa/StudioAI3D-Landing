'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const number = new Intl.NumberFormat('es-ES');
  const shortDay = new Intl.DateTimeFormat('es-ES', {day:'numeric', month:'short', timeZone:'UTC'});
  const date = new Intl.DateTimeFormat('es-ES', {day:'numeric', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit'});
  const time = new Intl.DateTimeFormat('es-ES', {hour:'2-digit', minute:'2-digit'});
  const languages = new Map([['es','Español'], ['en-US','Inglés (EE. UU.)'], ['en-GB','Inglés (RU)'], ['fr','Francés'], ['de','Alemán']]);
  const names = {resumen:'Comunidad', contactos:'Contactos', correos:'Correos', redactar:'Nuevo correo'};
  const screens = {resumen:'summary', contactos:'contacts', correos:'mail', redactar:'write'};
  const unit = (n, one, many) => number.format(n) + ' ' + (n === 1 ? one : many);
  const recipients = n => unit(n,'destinatario','destinatarios');
  const text = (id, value) => { $(id).textContent = value; };
  function el(tag, label, css) {
    const node = document.createElement(tag);
    if (label != null) node.textContent = label;
    if (css) node.className = css;
    return node;
  }
  function svg(tag, attrs, value) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for(const [key,val] of Object.entries(attrs)) node.setAttribute(key,val);
    if (value != null) node.textContent = value;
    return node;
  }
  const paths = {
    grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    users:'M3 21v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v2M21 21v-2a5 5 0 0 0-3-4.6M9.5 3a4 4 0 1 0 .01 0M16 3.4a4 4 0 0 1 0 7.2',
    mail:'M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 6l9 7 9-7',
    link:'M6 18 18 6M7 6h11v11', next:'M4 12h16m-7-7 7 7-7 7', left:'m15 6-6 6 6 6', right:'m9 6 6 6-6 6',
    logout:'M9 3H4v18h5M9 12h12m-5-5 5 5-5 5',
    shield:'M12 2c2 2 5 3 8 3v7c0 4-4 8-8 10-4-2-8-6-8-10V5q4 0 8-3Zm-3.5 10 2.5 2.5 5-5',
    reload:'M20 5v5h-5m5 0a8.2 8.2 0 1 0-.8 6',
    edit:'M13 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M17 3l4 4m.5-2.5-2-2a1.4 1.4 0 0 0-2 0l-9 9L8 16l4.5-.5 9-9a1.4 1.4 0 0 0 0-2z',
    bell:'M10 20a2.1 2.1 0 0 0 4 0M4 17c0-2 2-2 2-6V9a6 6 0 0 1 12 0v2c0 4 2 4 2 6ZM12 3V2',
    trend:'M2 18 9 11l4 4 9-9M15 6h7v7',
    search:'M10 3a7 7 0 1 0 .1 0ZM15 15l6 6',
    eye:'M2 12c5-9 15-9 20 0-5 9-15 9-20 0Zm10-3a3 3 0 1 0 .01 0Z',
    send:'M2 10 22 2l-8 20-4-8-8-4ZM10 14 22 2'
  };
  function icon(key) {
    const node = svg('svg',{viewBox:'0 0 24 24',class:'ic','aria-hidden':'true'});
    node.append(svg('path',{d:paths[key]}));
    return node;
  }
  for(const node of document.querySelectorAll('[data-icon]')) node.append(icon(node.dataset.icon));
  for (const id of ['language','locale']) {
    $(id).add(new Option('Todos los idiomas',''));
    for (const [value,name] of languages) $(id).add(new Option(name,value));
  }
  let view, page=1, days=30, requestId=0, stats, timer, sending=false, pause=false, active=null, draft=null;
  // Cerrar la sesión retira la vista privada de todas las pestañas de este navegador.
  const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('studio-admin-session'):null;
  function endSession(){
    sending=false;
    pause=true;
    document.body.hidden=true;
    location.replace('/admin/');
  }
  if(channel) channel.onmessage=event=>{ if(event.data==='logout') endSession(); };
  function notice(message='') {
    text('notice',message);
    $('notice').hidden = !message;
  }
  async function api(action, fields={}) {
    let response, result;
    try {
      response = await fetch('/admin/api',{
        method:'POST', cache:'no-store', credentials:'same-origin', redirect:'error',
        headers:{'Content-Type':'application/json','X-Studio-Admin':'1'},
        body:JSON.stringify({action,...fields}), signal:AbortSignal.timeout(45000)
      });
      if (response.status === 401) {
        endSession();
      }
      result = await response.json();
    } catch {
      throw new Error('No se pudo confirmar la operación. Revisa la conexión y actualiza los datos.');
    }
    if (!response.ok || !result.ok) throw new Error(result.error || 'No se pudo completar la operación.');
    return result;
  }

  // Oculta también una vista que siga abierta cuando caduque la sesión del servidor.
  const lifetime = Number(document.querySelector('meta[name="session-ms"]')?.content);
  if (Number.isFinite(lifetime)) setTimeout(endSession, lifetime);
  document.addEventListener('visibilitychange',()=>{
    if (document.visibilityState==='visible') api('session').catch(()=>endSession());
  });

  // Los gráficos usan los días UTC de D1 y recuentos de altas que siguen activas.
  let series=[], selected=0, bounds;
  function plot() {
    const root=$('trend'), width=root.clientWidth, height=root.clientHeight;
    if (!width || !height || !series.length) return;
    const max=Math.max(...series.map(r=>r.total));
    const step=Math.max(1,Math.ceil(max/4));
    const left=String(step*4).length*8+14, right=width-24, base=height-28;
    const x=i=>left+(right-left)*i/Math.max(1,series.length-1);
    const y=n=>base-(base-14)*n/(step*4);
    bounds={left,right,x,y};
    const gradient=svg('linearGradient',{id:'shading',x1:0,x2:0,y1:0,y2:1});
    gradient.append(svg('stop',{offset:'0%','stop-color':'#ff8848','stop-opacity':.26}),
      svg('stop',{offset:'100%','stop-color':'#ff8848','stop-opacity':0}));
    root.replaceChildren(gradient);
    for(let i=0;i<5;i++){
      const n=i*step;
      root.append(svg('path',{d:'M'+left+' '+y(n)+'H'+right,class:'rule'}),
        svg('text',{x:left-11,y:y(n)+4,'text-anchor':'end'},number.format(n)));
    }
    const marks=Math.min(series.length,width<400?4:width<580?5:7);
    for(let i=0;i<marks;i++){
      const index=Math.round((series.length-1)*i/(marks-1));
      root.append(svg('text',{x:x(index),y:height-4,'text-anchor':'middle'},shortDay.format(new Date(series[index].day))));
    }
    for(const key of ['total','newsletter']){
      if(!max || (key==='newsletter' && !series.some(row=>row.newsletter))) continue;
      const path=series.map((row,i)=>(i?'L':'M')+x(i)+' '+y(row[key])).join(' ');
      if(key==='total') root.append(svg('path',{d:path+' V'+base+' H'+left+' Z',fill:'url(#shading)'}));
      root.append(svg('path',{d:path,class:key}));
    }
    const cursor=svg('g',{id:'cursor'});
    root.append(cursor);
    $('chartEmpty').hidden=Boolean(max);
    $('plot').setAttribute('aria-valuemax',String(series.length));
    inspectDay(selected);
  }
  function inspectDay(index) {
    const row=series[index];
    if(!row || !bounds || !$('cursor')) return;
    selected=index;
    const {x,y}=bounds, px=x(index);
    const summary=shortDay.format(new Date(row.day))+' · '+unit(row.total,'alta','altas')+' · '+row.newsletter+' con newsletter';
    $('plot').setAttribute('aria-valuenow',String(index+1));
    $('plot').setAttribute('aria-valuetext',summary);
    text('dayValue',summary);
    $('cursor').replaceChildren(svg('path',{d:'M'+px+' 14V'+y(0),class:'guide'}),
      svg('circle',{cx:px,cy:y(row.total),r:4,class:'total'}),
      svg('circle',{cx:px,cy:y(row.newsletter),r:row.total===row.newsletter?2:4,class:'newsletter'}));
  }
  $('plot').onpointermove=$('plot').onpointerdown=e=>{
    if (!bounds || !series.length) return;
    const {left,right}=bounds;
    const fraction=(e.clientX-$('trend').getBoundingClientRect().left-left)/(right-left);
    inspectDay(Math.round(Math.min(1,Math.max(0,fraction))*(series.length-1)));
  };
  $('plot').onkeydown=event=>{
    const moves={Home:0,End:series.length-1,ArrowLeft:selected-1,ArrowRight:selected+1,ArrowUp:selected+1,ArrowDown:selected-1};
    if(Object.hasOwn(moves,event.key)){
      event.preventDefault();
      inspectDay(Math.min(series.length-1,Math.max(0,moves[event.key])));
    }
  };
  new ResizeObserver(plot).observe($('plot'));
  function distribution() {
    const ring=$('donut');
    ring.querySelectorAll('.slice').forEach(section=>section.remove());
    $('localeList').replaceChildren();
    let offset=0, n=0, count=0;
    for(const [locale,language] of languages) {
      const quantity=stats.locales.find(row=>row.locale===locale)?.total || 0;
      const item=el('li',null,'lang'+n);
      item.append(el('span',language),el('b',number.format(quantity)));
      $('localeList').append(item);
      if(quantity && stats.total){
        const pct=100*quantity/stats.total;
        ring.append(svg('circle',{r:53,cx:62,cy:62,pathLength:100, 'stroke-dasharray':pct+' 100','stroke-dashoffset':-offset,class:'slice lang'+n}));
        offset+=pct;
        count++;
      }
      n++;
    }
    text('localeCount',count);
    $('localeCount').dataset.unit=count===1?'idioma':'idiomas';
  }
  function renderStats() {
    for(const [id,value] of Object.entries({total:stats.total,news:stats.newsletter,beta:stats.betaOnly,
      accepted:stats.accepted,pending:stats.pending,failed:stats.failed})) text(id,number.format(value));
    text('newsRate',stats.total?(100*stats.newsletter/stats.total).toLocaleString('es-ES',{maximumFractionDigits:1})+' % de la lista':'Con novedades');
    const end=Date.parse(stats.series.at(-1)?.day)||Date.now();
    const dayMap=new Map(stats.series.map(row=>[row.day,row]));
    series=Array.from({length:days},(_,i)=>{
      const day=new Date(end-(days-i-1)*86400000).toISOString().slice(0,10);
      return dayMap.get(day)||{day,total:0,newsletter:0};
    });
    text('periodCaption','Últimos '+days+' días');
    text('recent',number.format(series.reduce((a,b)=>a+b.total,0)));
    selected=series.length-1;
    distribution();
    plot();
    reach();
  }
  function blank(root, glyph, title, caption) {
    const box=el('div',null,'empty');
    box.append(icon(glyph),el('b',title),el('p',caption,'caption'));
    root.replaceChildren(box);
  }
  function table(root, labels, rows) {
    const grid=el('table');
    const line=grid.createTHead().insertRow();
    for(const label of labels){
      const th=el('th',label);
      th.scope='col';
      line.append(th);
    }
    const gridBody=grid.createTBody();
    for(const cells of rows) {
      const row=gridBody.insertRow();
      cells.forEach((value,i)=>{
        const cell=row.insertCell();
        cell.dataset.column=labels[i];
        cell.append(value);
      });
    }
    root.replaceChildren(grid);
  }
  function contacts(root,rows) {
    if(!rows.length) {
      const filtered=root.id==='results'&&!$('clear').hidden;
      return blank(root,'users',filtered?'Sin coincidencias':'Todavía no hay altas',
        filtered?'Prueba con otro correo o cambia los filtros.':'Las personas que se apunten en la web aparecerán aquí.');
    }
    const states={accepted:['Aceptada','mint'],pending:['Pendiente','amber'],failed:['Fallida','red']};
    table(root,['Correo','Idioma','Suscripción','Fecha de alta','Bienvenida'],rows.map(row=>{
      const email=el('div',null,'address');
      email.append(el('span',row.email[0].toUpperCase()),el('b',row.email));
      const badge=el('span',row.newsletter?'Beta + newsletter':'Solo beta','badge '+(row.newsletter?'mint':'sky'));
      if(row.newsletter_opt_in_at) badge.title='Aceptó la newsletter el '+date.format(new Date(row.newsletter_opt_in_at));
      const [state,color]=states[row.welcome]||['Sin registro',''];
      return [email,languages.get(row.locale)||row.locale,badge,date.format(new Date(row.created_at)),el('span',state,'status '+color)];
    }));
  }
  function audienceLabel(row) {
    return (row.audience==='launch'?'Lanzamiento de la beta':'Newsletter')+' · '+(languages.get(row.locale)||'Todos los idiomas');
  }
  function status(row) {
    return row.sent+' aceptados · '+row.skipped+' omitidos · '+row.failed+' fallidos';
  }
  function renderHistory(rows) {
    if(!rows.length) return blank($('history'),'mail','Todavía no hay envíos','Aquí aparecerán tus newsletters y avisos de lanzamiento.');
    table($('history'),['Asunto','Fecha','Destinatarios','Progreso','Estado'],rows.map(row=>{
      const group=el('div',null,'subjectCell');
      group.append(el('b',row.subject),el('span',audienceLabel(row),'caption'));
      const stage=el('div');
      if(row.status==='done') {
        stage.append(el('span','Finalizado','status '+(row.failed?'amber':'mint')));
      } else {
        const resume=el('button',row.status==='paused'?'Reanudar':'Continuar','accent');
        resume.onclick=()=>confirmCampaign(row,true);
        stage.append(resume);
      }
      return [group,date.format(new Date(row.created_at)),number.format(row.total),status(row),stage];
    }));
  }
  function filters(){
    const search=$('query').value.trim(), audience=$('group').value, locale=$('language').value;
    $('clear').hidden=!search && audience==='all' && !locale;
    return {search,audience,locale,page};
  }
  async function load() {
    clearTimeout(timer);
    const id=++requestId;
    $('reload').disabled=true;
    notice();
    text('updated','Actualizando…');
    try {
      if(view==='contactos') {
        const list=await api('list',filters());
        if (id!==requestId) return;
        const pages=Math.max(1,Math.ceil(list.total/list.pageSize));
        if(page>pages) { page=pages; return load(); }
        contacts($('results'),list.rows);
        text('countLabel',unit(list.total,'contacto','contactos')+' · Página '+page+' de '+pages);
        $('previous').disabled=page===1;
        $('next').disabled=page>=pages;
      } else {
        const [info,data]=await Promise.all([api('stats',{days}),view==='resumen'
          ?api('list',{page:1,search:'',audience:'all',locale:''}):view==='correos'?api('mailHistory'):null]);
        if (id!==requestId) return;
        stats=info;
        renderStats();
        if(view==='resumen') contacts($('latest'),data.rows.slice(0,5));
        if(view==='correos') renderHistory(data.rows);
      }
      text('updated','Actualizado a las '+time.format(new Date()));
    } catch (error) {
      if(id===requestId) {
        text('updated','Sin actualizar');
        notice(error.message);
      }
    } finally { if(id===requestId) $('reload').disabled=false; }
  }
  function route(){
    if (sending) return;
    if (location.hash==='#contenido' && view) return;
    document.querySelector('.tools').hidden=false;
    const target=location.hash.slice(1);
    view=Object.hasOwn(screens,target)?target:'resumen';
    for (const [k,v] of Object.entries(screens)) $(v).hidden=k!==view;
    $('progress').hidden=true;
    $('new').hidden=view==='redactar';
    for (const link of document.querySelectorAll('nav a')){
      if(link.hash==='#'+(view==='redactar'?'correos':view)) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    text('pageTitle',names[view]);
    document.title=names[view]+' · StudioAI 3D';
    window.scrollTo(0,0);
    $('pageTitle').focus({preventScroll:true});
    load();
  }
  function reset(){
    $('query').value='';
    $('language').value='';
    $('group').value='all';
    page=1;
  }
  for(const button of document.querySelectorAll('[data-segment]')) button.onclick=()=>{
    reset();
    $('group').value=button.dataset.segment;
    location.hash='contactos';
  };
  for(const button of document.querySelectorAll('[data-days]')) button.onclick=()=>{
    days=Number(button.dataset.days);
    for(const item of document.querySelectorAll('[data-days]')) item.setAttribute('aria-pressed',String(item===button));
    load();
  };
  $('clear').onclick=()=>{reset();load();};
  $('previous').onclick=()=>{page--; load();};
  $('next').onclick=()=>{page++; load();};
  $('query').oninput=()=>{
    clearTimeout(timer);
    requestId++;
    page=1;
    timer=setTimeout(load,300);
  };
  $('language').onchange=$('group').onchange=()=>{page=1; load();};
  $('reload').onclick=load;
  $('logout').onclick=async()=>{
    $('logout').disabled=true;
    try {
      await api('logout');
      channel?.postMessage('logout');
      endSession();
    } catch (error) {
      notice(error.message);
      $('logout').disabled=false;
    }
  };

  // La estimación local es orientativa. Solo el servidor fija la lista del envío.
  function reach() {
    const isLaunch=$('audience').value==='launch';
    const locale=$('locale').value;
    const info=locale?stats?.locales.find(row=>row.locale===locale):stats;
    text('reach',stats?recipients((isLaunch?info?.total:info?.newsletter) || 0):'Sin calcular');
    text('consent',isLaunch?'Incluye a quienes esperan solo la beta. Usa esta lista exclusivamente para anunciar su disponibilidad.':'Solo recibirán este mensaje quienes hayan aceptado la newsletter.');
    $('consent').classList.toggle('amber',isLaunch);
    text('emailKind',isLaunch?'Beta':'Newsletter');
    text('footerReason',isLaunch?'Recibes este aviso porque te apuntaste a la lista de espera de StudioAI 3D.':'Recibes este mensaje porque aceptaste recibir novedades de StudioAI 3D.');
  }
  function fields(){
    return Object.fromEntries(['subject','body','audience','locale','link','label'].map(key=>[key,$(key).value.trim()]));
  }
  function preview() {
    const data=fields();
    text('characters',number.format($('body').value.length)+' / 5000');
    text('subjectOutput',data.subject||'Asunto del correo');
    text('bodyOutput',data.body||'Tu mensaje aparecerá aquí.');
    text('labelOutput',data.label+' →');
    $('labelOutput').hidden=!data.label;
    text('composeStatus','');
    reach();
  }
  function validate(data) {
    for(const key of ['subject','body','label','link']) $(key).setCustomValidity('');
    if(!data.subject) $('subject').setCustomValidity('Escribe un asunto.');
    if(!data.body) $('body').setCustomValidity('Escribe un mensaje.');
    if(data.link || data.label){
      $('buttonDetails').open=true;
      if(!data.label) $('label').setCustomValidity('Escribe el texto del botón.');
      let url;
      try { url=new URL(data.link); } catch { url=null; }
      if(!url || url.protocol!=='https:' || !/^https:\/\//i.test(data.link) || /[\s\\]/.test(data.link) || url.username || url.password) {
        $('link').setCustomValidity('Usa un enlace HTTPS válido sin credenciales.');
      }
    }
    return $('message').reportValidity();
  }
  $('message').onsubmit=e=>e.preventDefault();
  $('message').oninput=preview;
  async function prepare(test) {
    const data=fields();
    if(!validate(data)) return;
    $('review').disabled=$('test').disabled=$('fields').disabled=true;
    const start=view;
    try {
      text('composeStatus',test?'Enviando la prueba a tu buzón…':'Comprobando destinatarios…');
      const result=await api(test?'mailTest':'mailPrepare',data);
      if(test) {
        text('composeStatus','Prueba aceptada para '+(stats?.owner || 'tu correo')+'.');
      } else {
        text('composeStatus','');
        if(view===start) confirmCampaign({...data,...result},false);
      }
    } catch(error) {
      text('composeStatus',error.message);
    } finally {
      $('review').disabled=$('test').disabled=$('fields').disabled=false;
    }
  }
  $('test').onclick=()=>prepare(true);
  $('review').onclick=()=>prepare(false);
  function confirmCampaign(row,resuming) {
    if(sending || !row.total) return;
    draft={...row,resuming};
    text('dialogTitle',resuming?'Continuar envío':'Confirmar envío');
    text('confirmSubject',row.subject);
    text('confirmSummary',audienceLabel(row)+' · '+recipients(row.total)+(resuming?' en el grupo inicial. '+status(row):'. Cada persona recibirá un correo individual.'));
    text('attest',row.audience==='launch'?'Confirmo que este correo anuncia la disponibilidad de la beta a la lista de espera.':'He revisado el mensaje y los destinatarios de la newsletter.');
    $('checked').checked=false;
    $('send').disabled=true;
    text('send',resuming?'Continuar envío':'Enviar a '+number.format(row.total));
    $('confirm').showModal();
  }
  $('checked').onchange=()=>{ $('send').disabled=!$('checked').checked; };
  $('cancel').onclick=()=>$('confirm').close();
  $('confirm').onclose=()=>{ draft=null; };
  $('pause').onclick=()=>{ pause=true; $('pause').disabled=true; };
  $('resume').onclick=()=>confirmCampaign(active,true);
  $('send').onclick=()=>{
    if(!draft || sending || !$('checked').checked) return;
    active={sent:0,skipped:0,failed:0,...draft};
    $('confirm').close();
    if(!active.resuming){
      $('message').reset();
      $('buttonDetails').open=false;
      preview();
    }
    send();
  };
  async function send() {
    sending=true;
    requestId++;
    pause=false;
    notice();
    $('pause').disabled=false;
    $('pause').hidden=$('progress').hidden=false;
    $('resume').hidden=$('openHistory').hidden=true;
    document.querySelector('.tools').hidden=true;
    document.querySelector('nav').inert=$('logout').disabled=true;
    for(const id of Object.values(screens)) $(id).hidden=true;
    text('activeTitle',active.subject);
    text('pageTitle','Enviando correo');
    text('sendReason','Mantén abierta esta pestaña hasta que termine el envío o se ponga en pausa.');
    $('delivered').max=active.total;
    function show(){
      $('delivered').value=active.sent+active.skipped+active.failed;
      text('sendStatus',recipients(active.total)+' · '+status(active));
    }
    show();
    window.scrollTo(0,0);
    try {
      do {
        const batch=await api('mailSend',{id:active.id,total:active.total});
        active={...active,...batch,error:batch.error};
        show();
        if(batch.status!=='sending') break;
        if(!pause) await new Promise(resolve=>setTimeout(resolve,1200));
      } while (!pause);
      const done=active.status==='done';
      text('pageTitle',done?'Envío finalizado':'Envío en pausa');
      text('sendReason',active.error || (done?'Resend ha procesado el envío. El recuento de aceptados no confirma la entrega en el buzón.':'Puedes continuar desde el historial de correos.'));
      $('resume').hidden=done;
    } catch (error) {
      text('pageTitle','Envío sin confirmar');
      text('sendReason',error.message+' Comprueba el historial antes de continuar.');
      $('resume').hidden=false;
    } finally {
      sending=false;
      $('pause').hidden=true;
      $('openHistory').hidden=false;
      document.querySelector('nav').inert=$('logout').disabled=false;
    }
  }
  document.addEventListener('click',event=>{
    const a=event.target.closest('a[href^="#"]');
    if(!a) return;
    if(sending){event.preventDefault();return;}
    if(a.hash===location.hash && a.hash!=='#contenido') route();
  });
  window.addEventListener('hashchange',()=>{
    $('confirm').close();
    route();
  });
  window.addEventListener('beforeunload',event=>{
    if(sending){ event.preventDefault(); event.returnValue=true; }
  });
  window.addEventListener('pagehide',()=>{document.body.hidden=true;channel?.close();});
  window.addEventListener('pageshow',event=>{if(event.persisted) location.reload();});
  preview();
  route();
})();
