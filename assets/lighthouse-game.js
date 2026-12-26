/* Recorrido del faro. Reutiliza el visor de la portada y su cámara de visita. */
window.playLighthouseGame = function playLighthouseGame() {
  if (!demo.loaded || !demo.scene || s.walk || document.querySelector('#lighthouseGame')) return;
  if (typeof running !== 'undefined' && running && typeof stopBuild === 'function') stopBuild();
  const scene = demo.scene, canvas = host.querySelector('canvas'), parent = host.parentNode;
  const before = host.nextSibling, label = canvas.getAttribute('aria-label'), original = {...s};
  const dialog = document.createElement('dialog'), events = new AbortController();
  const listen = (element, type, fn, capture=false) => element.addEventListener(type, fn, {capture,signal:events.signal});
  const gemIcon = '<svg aria-hidden="true" viewBox="0 0 20 24"><path d="M10 1 19 11 10 23 1 11Z" fill="currentColor"/><path d="M10 1v22l-5-12Z" fill="#fff" opacity=".55"/><path d="M1 11h18l-9 12Z" fill="#523708" opacity=".26"/></svg>';
  dialog.id = 'lighthouseGame';
  dialog.className = 'studioModal';
  dialog.setAttribute('aria-labelledby','lgTitle');
  dialog.setAttribute('aria-describedby','lgMission lgControls');
  dialog.innerHTML = '<div class="lgTop"><div class="lgSeal">'+icon('Compass')+'</div>'+
    '<div><strong id="lgTitle">Guardia del faro</strong><p id="lgMission">Recoge tres cristales para encender el faro.</p></div>'+
    '<div class="lgCount"><span aria-hidden="true">'+gemIcon.repeat(3)+'</span><b>0 / 3</b></div>'+
    '<button type="button" class="lgClose" aria-label="Salir del juego" title="Salir del juego (Esc)">'+icon('X')+'</button></div>'+
    '<div class="lgField"><div class="lgNav">'+
    '<svg class="lgMap" aria-label="Mapa de la isla. El triángulo indica tu posición." viewBox="-70 -54 140 140">'+
    '<circle cy="16" r="68" fill="#0b1c2a" fill-opacity=".85" stroke="#bfd3fe55"/>'+
    '<path d="M-59 8 -55-16 -32-34 -8-42 29-34 51-19 60 3 48 20 21 32 6 36 -7 36 -27 32 -50 24Z" fill="#274544" stroke="#547663"/>'+
    '<path d="M-2 60H2V25H25M2 25H-27V5" fill="none" stroke="#928667" stroke-width="6"/>'+
    '<rect x="-9" y="52" width="18" height="21" rx="2" fill="#6a5644"/>'+
    '<rect x="7" y="-19" width="39" height="29" rx="3" fill="#28333c" stroke="#95a0ab"/>'+
    '<circle cx="-25" cy="-7" r="19" fill="#28333c" stroke="#95a0ab"/>'+
    '<g fill="#ffc859" stroke="#442313" class="lgPins"><path d="M0 43 5 50 0 57 -5 50Z"/><path d="M-27 16 -22 23 -27 30 -32 23Z"/><path d="M27 16 32 23 27 30 22 23Z"/></g>'+
    '<path class="lgSelf" d="M0-9 6 6 0 3 -6 6Z" fill="#fff" stroke="#0f1822" stroke-width="1.5"/></svg>'+
    '<div class="lgGoal"><span>'+icon('ArrowUp')+'</span><b></b></div>'+
    '<button type="button" class="lgStick" aria-label="Arrastra para caminar"><i></i></button>'+
    '<button type="button" class="lgAim" aria-label="Mirar hacia el próximo cristal" title="Mirar hacia el próximo cristal">'+icon('Compass')+'<span> Orientar</span></button></div>'+
    '<div class="lgMessage" role="status" aria-live="polite"></div>'+
    '<div class="lgEnd" hidden><div><strong>¡Faro encendido!</strong><p>Tu luz vuelve a guiar a los barcos.</p></div>'+
    '<button class="cta" type="button">'+icon('RotateCcw')+' Jugar de nuevo</button></div></div>'+
    '<div id="lgControls"><span class="lgKeys"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Caminar</span>'+
    '<span class="lgTouch">Mueve el joystick para caminar</span><span>'+icon('Mouse')+' Arrastra para mirar</span>'+
    '<span class="lgKeys"><kbd>Esc</kbd> Salir</span></div>';
  const find = sel => dialog.querySelector(sel);
  const field = find('.lgField'), stick = find('.lgStick'), end = find('.lgEnd'), message = find('.lgMessage');
  const keys = new Set(), joy = {x:0, y:0}, reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (x,lo,hi) => Math.max(lo,Math.min(x,hi));
  const game = new THREE.Group();
  // La luz y los paneles de la linterna están en el mismo grupo del faro.
  let beam;
  scene.traverse(o => {if(o.material?.uniforms?.brightness) beam=o});
  const lamp = [];
  beam?.parent.parent.traverse(o=>{if(o.isSprite||o===beam||o.material?.isMeshBasicMaterial)lamp.push(o)});
  const lights = lamp.map(o=>[o,o.visible]);
  const setLamp = on => lights.forEach(([o,visible])=>o.visible=on&&visible);
  const support = new THREE.HemisphereLight(0xfff0da,0xaabbea,.6);
  game.add(support);
  const glow = document.createElement('canvas');
  glow.width=glow.height=128;
  const ctx=glow.getContext('2d'), grad=ctx.createRadialGradient(64,64,0,64,64,64);
  grad.addColorStop(0,'#ffec96');grad.addColorStop(.28,'#ffb30096');grad.addColorStop(1,'#ff950000');
  ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);
  const texture=new THREE.CanvasTexture(glow);
  const gemShape=new THREE.OctahedronGeometry(.108), ringShape=new THREE.TorusGeometry(.136,.005,6,36);
  const crystalMat=new THREE.MeshStandardMaterial({color:0xffbb29,emissive:0xff9900,emissiveIntensity:.75,roughness:.21,flatShading:true});
  const edgeShape=new THREE.EdgesGeometry(gemShape), edges=new THREE.LineBasicMaterial({color:0xfff4b0});
  const gold=new THREE.MeshBasicMaterial({color:0xffdf75});
  const shine=new THREE.SpriteMaterial({map:texture,blending:THREE.AdditiveBlending,transparent:true,opacity:.8,depthWrite:false});
  const crystals = [
    [0,1.39,2.50,'Escalera'],[-1.35,2.015,1.15,'Torre del faro'],[1.35,2.015,1.15,'Casa del guarda']
  ].map(([x,y,z,name],index)=>{
    const group=new THREE.Group(), gem=new THREE.Mesh(gemShape,crystalMat);
    gem.add(new THREE.LineSegments(edgeShape,edges));gem.scale.y=1.48;
    const ring=new THREE.Mesh(ringShape,gold), aura=new THREE.Sprite(shine);
    ring.rotation.x=Math.PI/2;ring.position.y=-.203;
    aura.scale.setScalar(.85);
    group.add(gem,ring,aura);group.position.set(x,y,z);
    game.add(group);
    return {group,gem,x,y,z,name,pin:find('.lgPins').children[index]};
  });
  const lampGlow = new THREE.PointLight(0xffbb54,1.7,4.6);
  lampGlow.position.set(-1.22,6.9,.45);game.add(lampGlow);
  let frame=0, previous=0, lastGrab=-10, time=0, count=0, done=false, drag=null, stickID=null;
  let x=0,z=3.63,manual=false,changed=true;
  const distance = item => Math.hypot(x-item.x,z-item.z);
  function nearest(){
    return crystals.filter(item=>item.group.visible).sort((a,b)=>distance(a)-distance(b))[0];
  }
  function status(){
    find('.lgCount b').textContent=count+' / 3';
    find('.lgCount').setAttribute('aria-label',count+' '+window.studioText('de 3 cristales'));
    dialog.querySelectorAll('.lgCount svg').forEach((el,i)=>el.classList.toggle('lgLit',i<count));
  }
  // Las mismas cotas del muelle, la escalera y la meseta de island.js.
  const height = z=>.328+1.192*clamp((2.704-z)/.774,0,1);
  // El sendero frontal termina donde empiezan los accesos a la torre y la casa.
  function valid(a,b){
    if(b>3.74 || b<.99)return false;
    if(b>1.68)return Math.abs(a)<(b>2.8?.41:.325);
    if((a/3.12)**2+((b+.19)/2.055)**2>1)return false;


    return a>=-2.27&&a<=2.48;
  }
  function release(){
    keys.clear();
    joy.x=joy.y=0;
    find('.lgStick i').style.transform='';
    if(stickID!=null&&stick.hasPointerCapture(stickID))stick.releasePointerCapture(stickID);
    if(drag&&canvas.hasPointerCapture(drag.id))canvas.releasePointerCapture(drag.id);
    stickID=drag=null;
  }
  function start(){
    release();
    count=time=0;lastGrab=-10;done=manual=false;
    x=0;z=3.63;
    message.textContent='';message.hidden=true;
    end.hidden=true;
    find('.lgNav').hidden=false;
    crystals.forEach(c=>{c.group.visible=true;c.pin.style.display=''});
    status();
    Object.assign(s,{night:true,spin:false,progress:1,pause:reduced,light:false});
    demo.visit(0);
    Object.assign(s.walk,{at:[x,height(z)+.65,z],yaw:0,pitch:.4,lens:76});
    setLamp(false);lampGlow.intensity=0;
    canvas.focus({preventScroll:true});
    demo.render();
  }
  function collect(c){
    c.group.visible=false;c.pin.style.display='none';
    count++;status();
    lastGrab=time;
    message.hidden=false;
    message.textContent=window.studioText('Cristal recogido ·')+' '+count+' / 3';
    if(count!==3)return;
    done=true;release();setLamp(true);lampGlow.intensity=1.7;
    // Encuadre final desde el mar para ver el haz de la linterna.
    Object.assign(s.walk,{at:[3.15,4.24,7.36],yaw:.42,pitch:-.025,lens:71});
    message.textContent='¡Faro encendido!';message.hidden=true;
    find('.lgNav').hidden=true;end.hidden=false;
    find('.lgEnd button').focus({preventScroll:true});
    demo.render();
  }
  function orient(){
    const c=nearest();
    if(!c||done)return;
    const v=s.walk;
    v.yaw=z>1.65&&c.z<1.65?Math.atan2(x,z-1.35):Math.atan2(x-c.x,z-c.z);
    v.pitch=Math.atan2(c.y-v.at[1],distance(c));
    manual=false;changed=true;
  }
  function move(dt){
    const v=s.walk;
    const turn=Number(keys.has('ArrowLeft'))-Number(keys.has('ArrowRight'));
    const tilt=Number(keys.has('ArrowUp'))-Number(keys.has('ArrowDown'));
    v.yaw+=turn*dt*1.93;
    if(tilt)manual=true;
    v.pitch=clamp(v.pitch+tilt*dt*1.36,-1.23,1.39);
    const f=Number(keys.has('KeyW'))-Number(keys.has('KeyS'))-joy.y;
    const r=Number(keys.has('KeyD'))-Number(keys.has('KeyA'))+joy.x;
    const speed=.93*dt/Math.max(1,Math.hypot(f,r));
    let dx=(r*Math.cos(v.yaw)-f*Math.sin(v.yaw))*speed;
    let dz=(-r*Math.sin(v.yaw)-f*Math.cos(v.yaw))*speed;
    if(valid(x+dx,z))x+=dx;
    if(valid(x,z+dz))z+=dz;
    if(!manual&&(f||r))v.pitch+=(clamp((z-2)*.49,-.13,.46)-v.pitch)*Math.min(1,dt*6);
    v.at[0]=x;v.at[1]=height(z)+.65;v.at[2]=z;
    find('.lgSelf').setAttribute('transform','translate('+x*20+' '+z*20+') rotate('+(-v.yaw*180/Math.PI)+')');
    const target=nearest();
    if(distance(target)<.385){collect(target);return}
    const way = z>1.65&&target.z<1.65 ? [0,1.35] : [target.x,target.z];
    const bearing=Math.atan2(way[0]-x,z-way[1])+v.yaw;
    find('.lgGoal span').style.transform='rotate('+bearing+'rad)';
    const instruction=window.studioText(way[1]===1.35?'Sube la escalera':target.name);
    if(find('.lgGoal b').textContent!==instruction)find('.lgGoal b').textContent=instruction;
  }
  function tick(now){
    if(!dialog.open)return;
    const dt=Math.max(0,Math.min((now-previous)/1000,.079));previous=now;time+=dt;
    if(!done){
      if(!reduced)crystals.forEach((c,i)=>{
        c.group.position.y=c.y+.033*Math.sin(time*2.35+i);
        c.gem.rotation.y=time*1.5+i;
      });
      if(time-lastGrab>1.3)message.hidden=true;
      move(dt);
      if(s.pause&&(keys.size||stickID!=null||drag||changed))demo.render();
      changed=false;
    }
    frame=requestAnimationFrame(tick);
  }
  function close(){
    cancelAnimationFrame(frame);release();events.abort();
    parent.insertBefore(host,before);
    if(label===null)canvas.removeAttribute('aria-label');else canvas.setAttribute('aria-label',label);
    scene.remove(game);Object.assign(s,original);
    demo.visit(null);setLamp(true);
    if(!('walk' in original))delete s.walk;
    [gemShape,ringShape,edgeShape,crystalMat,edges,gold,shine,texture].forEach(asset=>asset.dispose());
    dialog.remove();
  }
  const controlKeys = ['KeyW','KeyS','KeyA','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'];
  listen(dialog,'keydown',e=>{
    if(!controlKeys.includes(e.code)||e.metaKey||e.altKey||e.ctrlKey)return;
    e.stopPropagation();e.preventDefault();
    if(done)return;
    if(e.code==='Home')orient();else keys.add(e.code);
  },true);
  listen(window,'keyup',e=>keys.delete(e.code),true);
  listen(window,'blur',release);
  listen(document,'visibilitychange',release);
  listen(canvas,'pointerdown',e=>{
    e.stopImmediatePropagation();
    if(done||drag)return;
    drag={x:e.clientX,y:e.clientY,id:e.pointerId};
    canvas.setPointerCapture(e.pointerId);
  },true);
  listen(canvas,'pointermove',e=>{
    e.stopImmediatePropagation();
    if(!drag||e.pointerId!==drag.id)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    s.walk.yaw-=dx*.006;changed=true;
    s.walk.pitch=clamp(s.walk.pitch-dy*.006,-1.23,1.39);
    drag.x=e.clientX;drag.y=e.clientY;if(Math.abs(dy)>1)manual=true;
  },true);
  listen(canvas,'lostpointercapture',()=>drag=null);
  function joystick(e){
    if(stickID!==e.pointerId)return;
    const rect=stick.getBoundingClientRect(),r=rect.width*.31;
    const h=e.clientX-rect.left-rect.width*.5,v=e.clientY-rect.top-rect.height*.5;
    const length=Math.max(r,Math.hypot(h,v));
    joy.x=h/length;joy.y=v/length;
    find('.lgStick i').style.transform='translate('+joy.x*r+'px,'+joy.y*r+'px)';
  }
  listen(stick,'pointerdown',e=>{
    if(stickID!=null)return;
    stickID=e.pointerId;stick.setPointerCapture(stickID);joystick(e);
  });
  listen(stick,'pointermove',joystick);
  listen(stick,'lostpointercapture',()=>{stickID=null;joy.x=joy.y=0;find('.lgStick i').style.transform=''});
  listen(find('.lgAim'),'click',orient);
  listen(find('.lgClose'),'click',()=>dialog.close());
  listen(find('.lgEnd button'),'click',start);
  listen(dialog,'close',close);
  listen(dialog,'click',e=>{
    if(e.target!==dialog)return;
    const b=dialog.getBoundingClientRect();
    if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close();
  });
  document.body.appendChild(dialog);dialog.showModal();
  field.prepend(host);
  canvas.setAttribute('aria-label','Isla del faro. Camina con W, A, S y D. Mira con las flechas o arrastra. Pulsa Inicio para orientarte.');
  scene.add(game);start();frame=requestAnimationFrame(tick);
};

