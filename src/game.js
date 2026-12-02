import * as T from 'three';
import campus from './campus.json';
import { twilight } from './atmosphere.js';
import { avatar, scooter, blocked, box, createWorld, route, spawn } from './world.js';
import { elevation } from './terrain.js';

const $ = (id) => document.getElementById(id);
let renderer;
const loading = $('loading');
const app = document.querySelector('.app');
function startupError(message, error) {
  if (error) console.error(error);
  loading.remove();
  app.inert = false;
  $('error').textContent = message;
  $('error').hidden = false;
  $('start-race').disabled = true;
  $('hud').hidden = true;
  $('touch').hidden = true;
}

// Let the browser paint the lightweight title before WebGL setup occupies the main thread.
requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    try {
      renderer = new T.WebGLRenderer({antialias:true});
    } catch (error) {
      startupError('The 3D scene needs a browser with WebGL 2 enabled.', error);
      return;
    }
    loading.dataset.stage = 'scene';
    requestAnimationFrame(() => {
      try {
        run();
        app.inert = false;
        loading.dataset.stage = 'ready';
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) loading.remove();
        else loading.addEventListener('transitionend', () => loading.remove(), {once:true});
      } catch (error) {
        startupError('The campus could not load. Reload the page to try again.', error);
      }
    });
  });
});

function run() {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(57,1,.12,480);
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
  $('view').append(renderer.domElement);
  renderer.domElement.tabIndex=0;
  renderer.domElement.setAttribute('aria-label','3D campus. Use W A S D or arrow keys to move.');
  const sky = twilight(scene, renderer);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const updateLamps = createWorld(scene);

  const player=avatar(), vehicle=scooter(), parked=new T.Vector2(spawn[0]+7,2.2);
  scene.add(player.group,vehicle);
  const blob = new T.Mesh(new T.CircleGeometry(0.59,24),new T.MeshBasicMaterial({color:0x252e27,transparent:true,opacity:.25,depthWrite:false}));
  blob.rotation.x=-Math.PI/2;scene.add(blob);
  const gates=route.slice(1).map(([x,z],i)=>{
    const group=new T.Group();
    const previous=route[i];
    group.position.set(x,elevation(x,z),z);
    group.rotation.y=-Math.atan2(z-previous[1],x-previous[0]);
    const mat=new T.MeshBasicMaterial({color:0xd5f886});
    for(const side of [-1,1]) box(group,0,1.8,side*2.85,.19,3.6,.18,mat);
    box(group,0,3.54,0,.19,.2,5.7,mat);
    const label=document.createElement('canvas');label.width=256;label.height=64;
    const ink=label.getContext('2d');ink.fillStyle='#203a43';ink.fillRect(0,0,256,64);
    ink.fillStyle='#e4ffb0';ink.textAlign='center';ink.font='bold 34px system-ui';
    ink.fillText(i===route.length-2?'FINISH':`GATE ${i+1}`,128,44);
    const texture=new T.CanvasTexture(label);texture.colorSpace=T.SRGBColorSpace;
    const name=new T.Sprite(new T.SpriteMaterial({map:texture}));name.scale.set(3.6,.9,1);name.position.y=4.25;group.add(name);
    group.visible=false;scene.add(group);return group;
  });

  const keys=new Set(), pos=new T.Vector2(...spawn);
  const map=$('map'), mapCtx=map.getContext('2d');
  const mapBase=document.createElement('canvas');mapBase.width=map.width;mapBase.height=map.height;
  const base=mapBase.getContext('2d');
  const mapX=x=>126+x*1.76, mapY=z=>180+z*2.45;
  function trace(ctx,points) {
    ctx.beginPath();
    points.forEach(([x,z],i)=>ctx[i?'lineTo':'moveTo'](mapX(x),mapY(z)));
  }
  base.fillStyle='#e7ebdb';base.fillRect(0,0,map.width,map.height);
  base.strokeStyle='#d5dac8';base.lineWidth=1;
  for(let x=0;x<map.width;x+=28){base.beginPath();base.moveTo(x,0);base.lineTo(x,360);base.stroke();}
  for(let y=0;y<map.height;y+=28){base.beginPath();base.moveTo(0,y);base.lineTo(560,y);base.stroke();}
  for(const [,points] of campus.paths){trace(base,points);base.strokeStyle='#f9f6e9';base.lineWidth=4;base.stroke();}
  for(const [name,,points] of campus.buildings){
    trace(base,points);base.closePath();base.fillStyle=name==='Lovett Hall'||name==='Fondren Library'?'#aa9580':'#c9baa2';base.fill();
  }
  trace(base,route);base.setLineDash([9,6]);base.strokeStyle='#647a42';base.lineWidth=4;base.stroke();base.setLineDash([]);
  base.fillStyle='#243d43';base.font='700 19px system-ui';base.textAlign='center';
  for(const [label,x,z] of [['SALLYPORT',17,56],['THE QUAD',104,-5],['FONDREN',215,29]])base.fillText(label,mapX(x),mapY(z));
  let mounted=false, yaw=0, heading=0, speed=0, pitch=.12, dragStart, gait=0;
  let checkpoint=0, race='idle', started=0, elapsed=0, best;
  try { const time=Number(localStorage.getItem('rice-quad-scooter-best')); if(time>0&&Number.isFinite(time))best=time; } catch {}
  const format=(ms)=>{
    const centis=Math.floor(ms/10);
    return `${Math.floor(centis/6000)}:${String(Math.floor(centis/100)%60).padStart(2,'0')}.${String(centis%100).padStart(2,'0')}`;
  };
  const showBest=()=>{$('best').textContent=best?format(best):'—';};
  showBest();

  function resetRace() {
    race='idle';checkpoint=0;gates.forEach(g=>g.visible=false);
    $('race-hud').hidden=true;$('start-race').firstChild.nodeValue='Start scooter loop ';
  }
  function goHome() {
    resetRace();mounted=false;pos.set(...spawn);parked.set(spawn[0]+7,2.2);
    speed=0;heading=0;yaw=0;pitch=.12;
    cameraAngle=0;cameraPitch=pitch;visualHeading=0;
  }
  function showCheckpoint() {
    gates.forEach((gate,index)=>gate.visible=index===checkpoint);
    $('race-progress').textContent=`GATE ${checkpoint+1} / ${gates.length}`;
    $('race-next').textContent=`Next · ${route[checkpoint+1][2]}`;
  }
  function startRace() {
    renderer.domElement.focus({preventScroll:true});
    pos.set(route[0][0],route[0][1]);
    heading=Math.atan2(route[1][1]-pos.y,route[1][0]-pos.x);
    yaw=0;pitch=.31;speed=0;mounted=true;elapsed=0;checkpoint=0;
    cameraAngle=heading;cameraPitch=pitch;visualHeading=heading;
    race='ready';
    $('race-hud').hidden=false;$('clock').textContent=format(0);
    $('start-race').firstChild.nodeValue='Restart scooter loop ';
    showCheckpoint();$('race-next').textContent='Accelerate to start';
  }
  function toggleScooter() {
    if(mounted){
      mounted=false;parked.copy(pos);speed=0;
      if(race==='ready'||race==='running')resetRace();
    }else if(pos.distanceTo(parked)<3.4){
      mounted=true;pos.copy(parked);speed=0;
    }
  }
  $('start-race').onclick=startRace;
  $('help').onclick=()=>{
    const panel=$('controls');panel.hidden=!panel.hidden;
    $('help').setAttribute('aria-expanded',String(!panel.hidden));
  };
  $('touch-scooter').onclick=toggleScooter;
  const allowed = /^(Key[WASD]|Arrow(Up|Down|Left|Right)|Shift(Left|Right)|Space|Key[ER]|Escape)$/;
  window.addEventListener('keydown',event=>{
    if(event.ctrlKey||event.metaKey||event.altKey||!allowed.test(event.code))return;
    if(event.code==='Space'&&event.target.closest?.('button'))return;
    event.preventDefault();keys.add(event.code);
    if(event.repeat)return;
    if(event.code==='KeyE')toggleScooter();
    if(event.code==='KeyR')startRace();
    if(event.code==='Escape')goHome();
  });
  window.addEventListener('keyup',event=>keys.delete(event.code));
  function clearInput() { keys.clear();dragStart=undefined; }
  window.addEventListener('blur',clearInput);
  document.addEventListener('visibilitychange',clearInput);
  const canvas=renderer.domElement;
  canvas.addEventListener('pointerdown',event=>{
    if(event.button!==0)return;
    dragStart=[event.clientX,event.clientY];canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove',event=>{
    if(!dragStart)return;
    yaw-=(event.clientX-dragStart[0])*.008;
    pitch=T.MathUtils.clamp(pitch+(event.clientY-dragStart[1])*.004,.06,.95);
    dragStart=[event.clientX,event.clientY];
  });
  canvas.addEventListener('lostpointercapture',()=>{dragStart=undefined;});
  for(const button of document.querySelectorAll('[data-key]')){
    const key=button.dataset.key;
    button.addEventListener('pointerdown',event=>{event.preventDefault();button.setPointerCapture(event.pointerId);keys.add(key);});
    button.addEventListener('lostpointercapture',()=>keys.delete(key));
  }

  function move(dx,dz) {
    const free=(x,z)=>!blocked(x,z)&&!blocked(x+.4,z)&&!blocked(x-.4,z)&&!blocked(x,z+.4)&&!blocked(x,z-.4);
    if(free(pos.x+dx,pos.y))pos.x+=dx;
    if(free(pos.x,pos.y+dz))pos.y+=dz;
  }
  function has(...codes){return codes.some(code=>keys.has(code));}
  function simulate(dt, now) {
    const forward=Number(has('KeyW','ArrowUp'))-Number(has('KeyS','ArrowDown'));
    const turn=Number(has('KeyD','ArrowRight'))-Number(has('KeyA','ArrowLeft'));
    const previousX=pos.x, previousZ=pos.y;
    if(mounted){
      const target=has('Space')?0:forward>0?9:forward<0?-2.5:0;
      const acceleration=has('Space')?14:7;
      speed+=T.MathUtils.clamp(target-speed,-dt*acceleration,dt*acceleration);
      heading+=turn*dt*(Math.abs(speed)>1?1.75:1.2);
      move(Math.cos(heading)*speed*dt,Math.sin(heading)*speed*dt);
      const distance=Math.hypot(pos.x-previousX,pos.y-previousZ);
      for(const wheel of vehicle.userData.wheels)wheel.rotation.z-=Math.sign(speed)*distance/vehicle.userData.wheelRadius;
      if(race==='ready'&&forward!==0){
        race='running';started=now;showCheckpoint();
      }
    } else if(forward||turn){
      const direction=yaw+Math.atan2(turn,forward);
      const pace=has('ShiftLeft','ShiftRight')?7.1:5.4;
      move(Math.cos(direction)*pace*dt, Math.sin(direction)*pace*dt);
      heading=direction;gait+=Math.hypot(pos.x-previousX,pos.y-previousZ)*2.8;
    }
    if(race==='running'){
      elapsed=now-started;
      $('clock').textContent=format(elapsed);
      const [x,z]=route[checkpoint+1];
      if(Math.hypot(pos.x-x,pos.y-z)<3.6){
        checkpoint++;
        if(checkpoint<gates.length)showCheckpoint();
        else {
          race='finished';gates.forEach(g=>g.visible=false);
          const record=!best||elapsed<best;
          if(record){
            best=elapsed;showBest();
            try{localStorage.setItem('rice-quad-scooter-best',String(best));}catch{}
          }
          $('race-progress').textContent=record?'NEW PERSONAL BEST':'LAP COMPLETE';
          $('race-next').textContent='Press R to ride again';
          $('start-race').firstChild.nodeValue='Ride again ';
        }
      }
    }
    $('location').textContent=pos.x<24?'Sallyport':pos.x>164?'Fondren Library':'Academic Quad';
    $('mode').textContent=mounted?'ON SCOOTER':'ON FOOT';
    $('ride-hint').hidden=!mounted&&pos.distanceTo(parked)>=3.4||race==='running'||race==='ready';
    $('ride-text').textContent=mounted?'Dismount':'Ride scooter';
    $('touch-scooter').textContent=mounted?'Dismount':'Scooter';
    const stride=forward||turn?Math.sin(gait)*.64:0;
    player.left.position.set(mounted?-.19:0,.84,mounted?-.055:-.16);
    player.right.position.set(mounted?.16:0,.84,mounted?.055:.16);
    player.left.rotation.z=mounted?.09:stride;
    player.right.rotation.z=mounted?-.09:-stride;
    player.arms.forEach((arm,i)=>{
      arm.position.z=(i===0?-1:1)*(mounted?.255:.36);
      arm.rotation.z=mounted?1.09:(i===0?-stride:stride)*.7;
    });
  }

  function drawMap(){
    mapCtx.drawImage(mapBase,0,0);
    if(race==='ready'||race==='running'){
      const [x,z]=route[checkpoint+1];
      mapCtx.fillStyle='#718941';mapCtx.beginPath();mapCtx.arc(mapX(x),mapY(z),11,0,Math.PI*2);mapCtx.fill();
      mapCtx.strokeStyle='#fffaf0';mapCtx.lineWidth=3;mapCtx.stroke();
    }
    mapCtx.save();
    mapCtx.translate(mapX(pos.x),mapY(pos.y));mapCtx.rotate(heading);
    mapCtx.fillStyle='#1a3d62';mapCtx.strokeStyle='#fffaf0';mapCtx.lineWidth=3;
    mapCtx.beginPath();mapCtx.moveTo(12,0);mapCtx.lineTo(-8,-8);mapCtx.lineTo(-4,0);mapCtx.lineTo(-8,8);mapCtx.closePath();mapCtx.stroke();mapCtx.fill();
    mapCtx.restore();
  }

  const aim=new T.Vector3(), goal=new T.Vector3();
  let last=performance.now(), lastMap=0;
  let cameraAngle=0, cameraPitch=pitch, visualHeading=0;
  function dampAngle(current,target,amount){
    const difference=Math.atan2(Math.sin(target-current),Math.cos(target-current));
    return current+difference*amount;
  }
  function resize(){
    const {clientWidth:w,clientHeight:h}=$('view');
    if(!w||!h)return;
    camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);
  }
  new ResizeObserver(resize).observe($('view'));resize();
  function frame(now){
    const dt=Math.min((now-last)/1000,.05);last=now;
    simulate(dt,now);
    const orbitBlend=1-Math.exp(-dt*13);
    cameraAngle=dampAngle(cameraAngle,yaw+(mounted?heading:0),orbitBlend);
    cameraPitch=T.MathUtils.lerp(cameraPitch,pitch,orbitBlend);
    visualHeading=dampAngle(visualHeading,heading,mounted?1:1-Math.exp(-dt*15));
    const angle=cameraAngle;
    const distance=mounted?8.1:5.3;
    const base=elevation(pos.x,pos.y);
    goal.set(pos.x-Math.cos(angle)*distance,base+1.65+Math.sin(cameraPitch)*distance,pos.y-Math.sin(angle)*distance);
    // Keep the camera on the player's side of walls, including the Sallyport wings.
    for(let t=.1;t<=1.01;t+=.1) {
      const x=T.MathUtils.lerp(pos.x,goal.x,t), z=T.MathUtils.lerp(pos.y,goal.z,t);
      if(blocked(x,z)){
        const safe=Math.max(.035,t-.12);
        goal.x=T.MathUtils.lerp(pos.x,goal.x,safe);goal.z=T.MathUtils.lerp(pos.y,goal.z,safe);
        break;
      }
    }
    goal.y=Math.max(goal.y,elevation(goal.x,goal.z)+1.2);
    camera.position.copy(goal);
    aim.set(pos.x+Math.cos(angle)*3.3,base+1.55,pos.y+Math.sin(angle)*3.3);
    camera.lookAt(aim);
    sky.position.copy(camera.position);
    sky.material.uniforms.time.value=reduceMotion?0:now*.000015;
    player.group.position.set(pos.x,base+(mounted?.23:0),pos.y);
    player.group.rotation.y=-visualHeading;
    const [sx,sz]=mounted?[pos.x,pos.y]:[parked.x,parked.y];
    vehicle.position.set(sx,elevation(sx,sz),sz);
    vehicle.rotation.y=mounted?-heading:0;
    blob.position.set(pos.x,base+.14,pos.y);
    if(now-lastMap>50){drawMap();lastMap=now;}
    updateLamps(pos.x, pos.y);
    renderer.render(scene,camera);
  }
  frame(performance.now());
  renderer.setAnimationLoop(frame);
}
