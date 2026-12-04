import { installAmbience } from './ambience.js';
import { createRoutePaving } from './route-paving.js';
import { installCampusChat, updateCampusWeather } from './campus-hud.js';
import * as T from 'three';
import { destinations } from './campus-places.js';
import { installPassport } from './passport.js';
import { installFieldGuide } from './field-guide.js';
import { characterEditor } from './character.js';
import { campusSky, solarElevation } from './atmosphere.js';
import { avatar } from './avatar.js';
import { scooter, box, createWorld, route, spawn } from './world.js';
import { blocked, placeName, withinCampus } from './geography.js';
import { campusAtlas, campusCompass, campusMap, northUpPoint } from './campus-map.js';
import { elevation } from './terrain.js';
import { loadReleasedCampus, loadReleasedQuad, releasedCrowns } from './released-quad.js';
import { streamReleasedTrees } from './released-trees.js';
import { stadiumHeight } from './stadium-layout.js';

const $ = (id) => document.getElementById(id);
let renderer;
const loading = $('loading');
const app = document.querySelector('.app');
const gateHalfWidth = 2.85;
const gatePostWidth = .18;
const roofClearance = 32;
const takeoffHeight = 38;
if(solarElevation(new Date())<0)loading.classList.add('after-sunset');
function startupError(message, error) {
  if (error) console.error(error);
  loading.remove();
  app.inert = false;
  $('title-menu').hidden=true;
  $('character').hidden=true;
  $('error').textContent = message;
  $('error').hidden = false;
  for (const id of ['explore', 'start-race', 'walk-open', 'map-toggle', 'passport-open', 'source-open']) $(id).disabled = true;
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
    requestAnimationFrame(async () => {
      try {
        const paving = createRoutePaving(renderer);
        run(await loadReleasedQuad(paving), paving);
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

function run(quad, paving) {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(57,1,.12,480);
  renderer.setPixelRatio(Math.min(devicePixelRatio,matchMedia('(pointer:coarse)').matches ? 1.25 : 1.5));
  $('view').append(renderer.domElement);
  renderer.domElement.tabIndex=0;
  renderer.domElement.setAttribute('aria-label','3D campus. Use W A S D or arrow keys to move.');
  const {sky,update:updateSky}=campusSky(scene,renderer);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const {updateLamps, groundHeight: pathHeight, fallbackLayers, fallbackTrees, detailedBuildingNames} = createWorld(scene, undefined, true, releasedCrowns, paving);
  const groundHeight = (x,z) => stadiumHeight(x,z) ?? pathHeight(x,z);
  scene.add(quad);
  const updateTrees = streamReleasedTrees(scene, fallbackTrees);
  let campusSettled = false;

  const player=avatar(), vehicle=scooter(), parked=new T.Vector2(spawn[0]+7,2.2);
  scene.add(player.group,vehicle);
  const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=64;
  const ink=shadowCanvas.getContext('2d'),fade=ink.createRadialGradient(32,32,1,32,32,32);
  fade.addColorStop(0,'rgba(29,30,42,.42)');fade.addColorStop(.52,'rgba(29,30,42,.23)');fade.addColorStop(1,'rgba(29,30,42,0)');
  ink.fillStyle=fade;ink.fillRect(0,0,64,64);
  const blob=new T.Mesh(new T.PlaneGeometry(1.18,.91),new T.MeshBasicMaterial({
    map:new T.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2
  }));
  blob.rotation.x=-Math.PI/2;scene.add(blob);
  function contactShadow(x,z,height){
    const slopeX=(groundHeight(x+.2,z)-groundHeight(x-.2,z))/.4;
    const slopeZ=(groundHeight(x,z+.2)-groundHeight(x,z-.2))/.4;
    blob.rotation.set(-Math.PI/2-Math.atan(slopeZ),-Math.atan(slopeX),0);
    blob.position.set(x,height+.018,z);
  }
  const gates=route.slice(1).map(([x,z],i)=>{
    const group=new T.Group();
    const previous=route[i];
    group.position.set(x,elevation(x,z),z);
    group.rotation.y=-Math.atan2(z-previous[1],x-previous[0]);
    const mat=new T.MeshBasicMaterial({color:0xe7cf9d});
    for(const side of [-1,1]) box(group,0,1.8,side*gateHalfWidth,.19,3.6,gatePostWidth,mat);
    box(group,0,3.54,0,.19,.2,gateHalfWidth*2,mat);
    const label=document.createElement('canvas');label.width=256;label.height=64;
    const ink=label.getContext('2d');ink.fillStyle='#14283e';ink.fillRect(0,0,256,64);
    ink.fillStyle='#f7efdc';ink.textAlign='center';ink.font='bold 34px system-ui';
    ink.fillText(i===route.length-2?'FINISH':`GATE ${i+1}`,128,44);
    const texture=new T.CanvasTexture(label);texture.colorSpace=T.SRGBColorSpace;
    const name=new T.Sprite(new T.SpriteMaterial({map:texture}));name.scale.set(3.6,.9,1);name.position.y=4.25;group.add(name);
    group.visible=false;scene.add(group);return group;
  });

  const marker = new T.Group();
  const markerMaterial = new T.MeshBasicMaterial({ color: 0xddf2a7 });
  const circle = new T.Mesh(new T.RingGeometry(.9, 1.12, 32), markerMaterial);
  circle.rotation.x = -Math.PI / 2;
  const pin = new T.Mesh(new T.OctahedronGeometry(.34), markerMaterial);
  pin.scale.y = 1.35;
  pin.position.y = 1.06;
  marker.add(circle, pin);
  marker.visible = false;
  scene.add(marker);

  const keys=new Set(), touchKeys=new Map(), pos=new T.Vector2(...spawn);
  const atlas = campusAtlas(route);
  const paintCompass = campusCompass($('compass'),$('compass-north'),atlas);
  const paintMap=campusMap($('map'),campusAtlas(route, true),college=>{
    if (college.visited) $('map-college-info').textContent = `${college.name} · Stamped`;
    else setWaypoint(college);
  });
  let wide=false;
  function setMapScale(next) {
    wide=next;
    $('map-scale').textContent=wide?'Nearby':'Whole campus';
    drawMap();
  }
  $('map-scale').onclick=()=>setMapScale(!wide);
  let flying=false, landing=false, altitude=0, flightTarget=takeoffHeight;
  let mounted=false, yaw=0, heading=0, speed=0, pitch=.12, dragStart, hoverStart, gait=0, strideAmount=0;
  let checkpoint=0, race='idle', started=0, elapsed=0, best;
  let lapSplits = [], bestSplits;
  const bestKey = 'rice-quad-scooter-best';
  const splitsKey = 'rice-quad-scooter-best-splits-v1';
  const splitLabel = $('race-split');
  try {
    const time = Number(localStorage.getItem(bestKey));
    if (time > 0 && Number.isFinite(time)) best = time;
    const saved = JSON.parse(localStorage.getItem(splitsKey));
    if (Array.isArray(saved) && saved.length === gates.length && saved.at(-1) === best &&
        saved.every((split, index) => Number.isFinite(split) && split > 0 && (!index || split >= saved[index - 1]))) {
      bestSplits = saved;
    }
  } catch {}
  const format=(ms)=>{
    const centis=Math.floor(ms/10);
    return `${Math.floor(centis/6000)}:${String(Math.floor(centis/100)%60).padStart(2,'0')}.${String(centis%100).padStart(2,'0')}`;
  };
  const showBest=()=>{$('best').textContent=best?format(best):'—';};
  showBest();

  function showSplit(index) {
    const reference = bestSplits?.[index] ?? (index === gates.length - 1 ? best : undefined);
    const delta = reference === undefined ? 0 : lapSplits[index] - reference;
    const seconds = (Math.abs(delta) / 1000).toFixed(2);
    const tied = seconds === '0.00';
    splitLabel.hidden = false;
    splitLabel.dataset.pace = reference === undefined || tied ? '' : delta < 0 ? 'ahead' : 'behind';
    const label = index === gates.length - 1 ? 'Finish' : `Gate ${index + 1}`;
    const pace = tied ? 'even with best' : `${seconds}s ${delta < 0 ? 'ahead of' : 'behind'} best`;
    splitLabel.textContent = `${label} · ${reference === undefined ? format(lapSplits[index]) : pace}`;
  }

  function resetRace() {
    race='idle';checkpoint=0;gates.forEach(g=>g.visible=false);
    $('race-hud').hidden=true;$('start-race').textContent='Scooter loop';
  }
  function goHome() {
    setMapOpen(false);
    fieldGuide.closeWalk();fieldGuide.showArrival();
    resetFlight();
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
    closeOverlays();clearInput();
    fieldGuide.closeWalk();fieldGuide.showArrival();
    focusScene();
    resetFlight();
    pos.set(route[0][0],route[0][1]);
    heading=Math.atan2(route[1][1]-pos.y,route[1][0]-pos.x);
    yaw=0;pitch=.31;speed=0;mounted=true;elapsed=0;checkpoint=0;
    cameraAngle=heading;cameraPitch=pitch;visualHeading=heading;
    lapSplits = [];
    splitLabel.hidden = true;
    race='ready';
    $('race-hud').hidden=false;$('clock').textContent=format(0);
    $('start-race').textContent='Retry loop';
    showCheckpoint();$('race-next').textContent='Accelerate to start';
  }
  function resetFlight() {
    flying=landing=false;
    altitude=0;
    flightTarget=takeoffHeight;
  }
  function toggleFlight() {
    fieldGuide.exitPhotoView();
    closeOverlays();
    focusScene();
    if (flying) {
      landing=!landing && canLand(pos.x,pos.y);
      return;
    }
    if (mounted) toggleScooter();
    flying=true;
  }
  function toggleScooter() {
    if(flying)return;
    if(mounted){
      mounted=false;parked.copy(pos);speed=0;
      if(race==='ready'||race==='running')resetRace();
    }else if(pos.distanceTo(parked)<3.4){
      mounted=true;pos.copy(parked);speed=0;
    }
  }
  function focusScene() { renderer.domElement.focus({preventScroll:true}); }
  const mapToggle=$('map-toggle');
  function setMapOpen(open) {
    mapToggle.setAttribute('aria-expanded',String(open));
    $('compass-open').setAttribute('aria-expanded',String(open));
    if(open){setHelpOpen(false);drawMap();}
  }
  mapToggle.onclick=()=>setMapOpen(mapToggle.getAttribute('aria-expanded')==='false');
  $('compass-open').onclick=()=>{
    setMapOpen(true);
    setMapScale(true);
    $('map-close').focus();
  };
  $('map-close').onclick=()=>{
    setMapOpen(false);
    $('compass-open').focus();
  };
  function setHelpOpen(open) {
    $('controls').hidden=!open;
    $('help').setAttribute('aria-expanded',String(open));
  }
  function closeOverlays() {
    setMapOpen(false);
    setHelpOpen(false);
  }
  $('walk-open').addEventListener('click',closeOverlays);
  $('explore').onclick=()=>{
    closeOverlays();
    fieldGuide.closeWalk();fieldGuide.showArrival();
    resetRace();clearInput();focusScene();
  };
  const passportDialog = $('passport-dialog');
  const waypointPanel = $('map-waypoint');
  let collegeWaypoint;
  const passport = installPassport(passportDialog, $('passport-open'), $('passport-announcement'), {
    beforeOpen() {
      closeOverlays();
      clearInput();
    },
    onWaypoint: setWaypoint
  });
  function setWaypoint(waypoint) {
    fieldGuide.closeWalk();
    collegeWaypoint = waypoint;
    waypointPanel.hidden = false;
    $('map-college-info').textContent = '';
    $('waypoint-name').textContent = waypoint.name;
    setMapOpen(true);
    setMapScale(true);
    focusScene();
  }
  function clearWaypoint() {
    collegeWaypoint = undefined;
    waypointPanel.hidden = true;
    drawMap();
  }
  $('waypoint-clear').onclick = () => {
    clearWaypoint();
    $('map-scale').focus();
  };
  const directory=$('destinations');
  for(const [index,[name,kind]] of destinations.entries()){
    $(kind+'-options').append(new Option(name,index));
  }
  function goTo(x,z,angle) {
    resetFlight();
    resetRace();pos.set(x,z);parked.copy(pos);
    if(!mounted){
      for(const offset of [1.5,-1.5]){
        const sx=x-Math.sin(angle)*offset,sz=z+Math.cos(angle)*offset;
        if(!blocked(sx,sz)){parked.set(sx,sz);break;}
      }
    }
    passport.recordVisit(x,z);
    speed=0;heading=angle;yaw=mounted?0:angle;pitch=.12;
    cameraAngle=angle;cameraPitch=pitch;visualHeading=angle;
    clearInput();focusScene();
  }
  const fieldGuide = installFieldGuide(
    stop => {
      const [x,z] = stop.position, [tx,tz] = stop.target;
      mounted = false;
      goTo(x,z,Math.atan2(tz-z,tx-x));
    },
    focusScene,
    ([x,z]) => {
      yaw = heading = Math.atan2(z-pos.y,x-pos.x);
      pitch = .12;
    }
  );
  directory.onchange=()=>{
    if(directory.value==='')return;
    const [name,,x,z,angle]=destinations[Number(directory.value)];
    fieldGuide.closeWalk();
    setMapOpen(false);
    goTo(x,z,angle);
    fieldGuide.showArrival(name);
    directory.value='';
  };
  $('start-race').onclick=startRace;
  $('help').onclick=()=>{
    setMapOpen(false);
    setHelpOpen($('controls').hidden);
  };
  installAmbience($('ambience'));
  const flightButton=$('flight-toggle'), flightStatus=$('flight-status');
  flightButton.onclick=toggleFlight;
  $('touch-scooter').onclick=()=>{fieldGuide.exitPhotoView();toggleScooter();};
  let screen='title',menuSince=performance.now();
  const portraitLight=new T.PointLight(0xffedd8,14,7,2);
  portraitLight.position.set(48.4,elevation(46,0)+3,1.8);scene.add(portraitLight);
  const restoreLook=characterEditor(player,()=>setScreen('title'));
  const chat=installCampusChat($, clearInput, focusScene);
  function setScreen(next){
    if(screen==='play' && next!=='play')menuSince=performance.now();
    if(next==='play' && race==='running')started+=performance.now()-menuSince;
    screen=next;
    renderer.domElement.tabIndex=next==='play'?0:-1;
    // Focus the already visible canvas before changing the layout of the HUD.
    if(next==='play')renderer.domElement.focus({preventScroll:true});
    app.dataset.screen=next;
    clearInput();closeOverlays();
    $('title-menu').hidden=next!=='title';$('character').hidden=next!=='character';
    if(next==='play')updateCampusWeather($('campus-weather'));
    else {
      fieldGuide.closeWalk();
      chat.close(false);
    }
    if(next==='character')restoreLook();
    updateCameraProjection();
    if(next==='title')$('play').focus({preventScroll:true});
    else if(next==='character')$('character-title').focus({preventScroll:true});
  }
  const resources = document.querySelector('.title-resources');
  for (const id of ['source-dialog','campus-preview']) {
    $(id).addEventListener('close',() => {
      if (screen !== 'title' || !resources.open) return;
      resources.open = false;
      resources.querySelector('summary').focus();
    });
  }
  $('play').onclick=()=>setScreen('play');
  $('title-explore').onclick=()=>{
    setScreen('play');
    $('compass-open').click();
  };
  $('customize').onclick=()=>setScreen('character');
  $('open-menu').onclick=()=>setScreen('title');
  const allowed = /^(Key[WASD]|Arrow(Up|Down|Left|Right)|Shift(Left|Right)|Space|Key[CEFR]|Escape)$/;
  window.addEventListener('keydown',event=>{
    if(screen!=='play'){
      if(screen==='character'&&event.code==='Escape'){restoreLook();setScreen('title');}
      return;
    }
    if(passportDialog.open || fieldGuide.sourcesOpen || event.defaultPrevented)return;
    if(event.code==='Escape' && chat.open){
      event.preventDefault();
      chat.close();
      return;
    }
    if(event.key==='Enter' && !event.repeat && !event.isComposing &&
      !event.ctrlKey && !event.metaKey && !event.altKey &&
      !event.target.closest?.('button,a,select,input,[contenteditable],#campus-chat')){
      event.preventDefault();
      chat.show();
      return;
    }
    if(event.target.closest?.('select,input,#campus-chat'))return;
    if(event.ctrlKey||event.metaKey||event.altKey||!allowed.test(event.code))return;
    if(event.code==='Space'&&event.target.closest?.('button'))return;
    event.preventDefault();keys.add(event.code);
    if(event.repeat)return;
    if(event.code==='KeyE'){fieldGuide.exitPhotoView();toggleScooter();}
    if(event.code==='KeyF')toggleFlight();
    if(event.code==='KeyR')startRace();
    if(event.code==='Escape') {
      if(mapToggle.getAttribute('aria-expanded')==='true') $('map-close').click();
      else if(!$('controls').hidden) { setHelpOpen(false); $('help').focus(); }
      else goHome();
    }
  });
  window.addEventListener('keyup',event=>keys.delete(event.code));
  function clearInput() { keys.clear();touchKeys.clear();dragStart=hoverStart=undefined; }
  window.addEventListener('blur',clearInput);
  document.addEventListener('visibilitychange',clearInput);
  const canvas=renderer.domElement;
  function canLook() {
    return screen==='play' && !chat.open && !document.querySelector('dialog[open]') &&
      mapToggle.getAttribute('aria-expanded')==='false' && $('controls').hidden;
  }
  function orbit(dx,dy,scale) {
    yaw-=dx*scale;
    pitch=T.MathUtils.clamp(pitch+dy*scale*.5,.06,.95);
  }
  canvas.addEventListener('pointerdown',event=>{
    if(!canLook()||event.button!==0||dragStart)return;
    fieldGuide.exitPhotoView();
    dragStart={id:event.pointerId,x:event.clientX,y:event.clientY};canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove',event=>{
    const point={id:event.pointerId,x:event.clientX,y:event.clientY};
    if(!canLook()){
      hoverStart=undefined;
      return;
    }
    if(dragStart?.id===event.pointerId){
      orbit(dragStart.x-point.x,point.y-dragStart.y,.008);
      dragStart=point;
      return;
    }
    if(event.pointerType!=='mouse'||event.buttons||fieldGuide.photoView){
      hoverStart=undefined;
      return;
    }
    if(hoverStart?.id===point.id)orbit(point.x-hoverStart.x,point.y-hoverStart.y,.004);
    hoverStart=point;
  });
  canvas.addEventListener('pointerleave',()=>{hoverStart=undefined;});
  canvas.addEventListener('wheel',event=>{
    if(!canLook()||fieldGuide.photoView||event.ctrlKey||event.metaKey)return;
    event.preventDefault();
    const unit=event.deltaMode===1?16:event.deltaMode===2?canvas.clientHeight:1;
    orbit(event.deltaX*unit,event.deltaY*unit,.003);
  },{passive:false});
  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    canvas.addEventListener(type,event=>{
      if(dragStart?.id===event.pointerId)dragStart=hoverStart=undefined;
    });
  }
  for (const button of document.querySelectorAll('[data-key]')) {
    button.addEventListener('pointerdown',event=>{
      if(event.button!==0)return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      touchKeys.set(event.pointerId,button.dataset.key);
    });
    for (const type of ['pointerup','pointercancel','lostpointercapture']) {
      button.addEventListener(type,event=>touchKeys.delete(event.pointerId));
    }
  }

  function canLand(x,z) {
    return !blocked(x,z)&&!blocked(x+.4,z)&&!blocked(x-.4,z)&&!blocked(x,z+.4)&&!blocked(x,z-.4);
  }
  function move(dx,dz,free=canLand) {
    if(free(pos.x+dx,pos.y))pos.x+=dx;
    if(free(pos.x,pos.y+dz))pos.y+=dz;
  }
  function has(...codes) {
    if(codes.some(code=>keys.has(code)))return true;
    for(const key of touchKeys.values())if(codes.includes(key))return true;
    return false;
  }
  function crossedGate(previousX, previousZ) {
    const gate = gates[checkpoint];
    const { x, z } = gate.position;
    const forwardX = Math.cos(gate.rotation.y);
    const forwardZ = -Math.sin(gate.rotation.y);
    const before = (previousX-x)*forwardX+(previousZ-z)*forwardZ;
    const after = (pos.x-x)*forwardX+(pos.y-z)*forwardZ;
    if ((before<0)===(after<0)) return false;
    const crossing = before/(before-after);
    const crossX = T.MathUtils.lerp(previousX,pos.x,crossing)-x;
    const crossZ = T.MathUtils.lerp(previousZ,pos.y,crossing)-z;
    return Math.abs(crossZ*forwardX-crossX*forwardZ)<gateHalfWidth-gatePostWidth/2;
  }
  function simulate(dt, now) {
    if(passportDialog.open || fieldGuide.sourcesOpen)clearInput();
    const forward=Number(has('KeyW','ArrowUp'))-Number(has('KeyS','ArrowDown'));
    const turn=Number(has('KeyA','ArrowLeft'))-Number(has('KeyD','ArrowRight'));
    if(forward||turn)fieldGuide.exitPhotoView();
    const previousX=pos.x, previousZ=pos.y;
    const sprint=has('ShiftLeft','ShiftRight');
    if(flying){
      const open=canLand(pos.x,pos.y);
      const climb=has('Space'), descend=has('KeyC');
      if(climb)landing=false;
      if(climb||descend)flightTarget=T.MathUtils.clamp(altitude+(Number(climb)-Number(descend))*25*dt,3,110);
      const target=landing?0:Math.max(open?0:roofClearance,flightTarget);
      altitude+=T.MathUtils.clamp(target-altitude,-25*dt,25*dt);
      if(landing && altitude===0)resetFlight();
      if(flying && !landing && (forward||turn)){
        const direction=yaw+Math.atan2(turn,forward);
        const pace=sprint?46:31;
        const free=altitude>=roofClearance?withinCampus:canLand;
        move(Math.cos(direction)*pace*dt,Math.sin(direction)*pace*dt,free);
        heading=direction;
      }
    } else if(mounted){
      const target=has('Space')?0:forward>0?9:forward<0?-2.5:0;
      const acceleration=has('Space')?14:7;
      speed+=T.MathUtils.clamp(target-speed,-dt*acceleration,dt*acceleration);
      heading+=turn*dt*(Math.abs(speed)>1?1.75:1.2);
      move(Math.cos(heading)*speed*dt,Math.sin(heading)*speed*dt);
      const distance=Math.hypot(pos.x-previousX,pos.y-previousZ);
      for(const wheel of vehicle.userData.wheels)wheel.rotation.z-=Math.sign(speed)*distance/vehicle.userData.wheelRadius;
      if(race==='ready'&&forward>0&&!has('Space')){
        race='running';started=now;showCheckpoint();
      }
    } else if(forward||turn){
      const direction=yaw+Math.atan2(turn,forward);
      const pace=sprint?12:8;
      move(Math.cos(direction)*pace*dt, Math.sin(direction)*pace*dt);
      heading=direction;gait+=Math.hypot(pos.x-previousX,pos.y-previousZ)*2.8;
    }
    if(race==='running'){
      elapsed=now-started;
      $('clock').textContent=format(elapsed);
      if(crossedGate(previousX,previousZ)){
        lapSplits.push(elapsed);
        showSplit(checkpoint);
        checkpoint++;
        if(checkpoint<gates.length)showCheckpoint();
        else {
          race='finished';gates.forEach(g=>g.visible=false);
          const record=!best||elapsed<best;
          if(record){
            best=elapsed;bestSplits=lapSplits;showBest();
            try {
              localStorage.setItem(bestKey, String(best));
              localStorage.setItem(splitsKey, JSON.stringify(bestSplits));
            } catch {}
          }
          $('race-progress').textContent=record?'NEW PERSONAL BEST':'LAP COMPLETE';
          $('race-next').textContent='Loop complete';
          $('start-race').textContent='Ride again';
        }
      }
    }
    $('location').textContent=placeName(pos.x,pos.y);
    $('mode').textContent=flying?'IN FLIGHT':mounted?'ON SCOOTER':'ON FOOT';
    const flightLabel=landing?'Cancel':flying?'Land':'Fly';
    if(flightButton.textContent!==flightLabel)flightButton.textContent=flightLabel;
    const status=landing?'Landing…':flying&&!canLand(pos.x,pos.y)?'Move over open ground to land':'';
    if(flightStatus.textContent!==status)flightStatus.textContent=status;
    flightStatus.hidden=!status;
    $('touch-flight-height').hidden=!flying;
    $('ride-hint').hidden=flying||!mounted&&pos.distanceTo(parked)>=3.4||race==='running'||race==='ready';
    $('ride-text').textContent=mounted?'Dismount':'Ride scooter';
    const touchScooter=$('touch-scooter');
    touchScooter.textContent=mounted?'Dismount':'Scooter';
    touchScooter.hidden=flying;
    touchScooter.disabled=!mounted&&pos.distanceTo(parked)>=3.4;
    $('touch-brake').hidden=!mounted;
    const moving=!flying&&!mounted && Math.hypot(pos.x-previousX,pos.y-previousZ)>.001;
    strideAmount=T.MathUtils.damp(strideAmount,moving?1:0,14,dt);
    player.pose(gait,strideAmount,mounted);
  }

  function drawMap(){
    const gate=(race==='running'||race==='ready')?route[checkpoint+1]:null;
    if (collegeWaypoint && passport.stamped.has(collegeWaypoint.name)) {
      collegeWaypoint = undefined;
      waypointPanel.hidden = true;
    }
    if (collegeWaypoint) {
      const [x,z] = collegeWaypoint.position;
      $('waypoint-distance').textContent = `${Math.round(Math.hypot(x-pos.x,z-pos.y))} m`;
    }
    paintMap(pos.x,pos.y,heading,gate,wide,fieldGuide.stop,passport.stamped,collegeWaypoint);
  }

  const aim=new T.Vector3(), goal=new T.Vector3();
  function lookAtCampus(x,y,z) {
    // Camera positions and targets come from the same local frame as the collision data.
    sky.position.copy(camera.position);
    camera.position.applyMatrix4(scene.matrix);
    camera.lookAt(aim.set(x,y,z).applyMatrix4(scene.matrix));
  }
  let last=performance.now(), lastMap=0;
  let cameraAngle=0, cameraPitch=pitch, visualHeading=0;
  function dampAngle(current,target,amount){
    const difference=Math.atan2(Math.sin(target-current),Math.cos(target-current));
    return current+difference*amount;
  }
  const view = $('view');
  let viewWidth = 0, viewHeight = 0;
  function updateCameraProjection() {
    if (!viewWidth || !viewHeight) return;
    camera.clearViewOffset();
    camera.aspect = viewWidth / viewHeight;
    if (screen === 'character') {
      const portrait = viewWidth <= 650 && viewHeight > viewWidth;
      camera.setViewOffset(viewWidth, viewHeight, portrait ? 0 : -viewWidth * .17,
        portrait ? viewHeight * .235 : 0, viewWidth, viewHeight);
    }
    camera.updateProjectionMatrix();
  }
  function resize(width, height) {
    if (!width || !height || (width === viewWidth && height === viewHeight)) return;
    viewWidth = width;
    viewHeight = height;
    updateCameraProjection();
    renderer.setSize(width, height, false);
  }
  new ResizeObserver(([{ contentRect }]) => {
    resize(Math.round(contentRect.width), Math.round(contentRect.height));
  }).observe(view);
  resize(view.clientWidth, view.clientHeight);
  let prepareWalkingView = true;
  function frame(now){
    const dt=Math.min((now-last)/1000,.05);last=now;
    updateSky(new Date());
    const daylight=sky.material.uniforms.daylight.value;
    sky.material.uniforms.time.value=reduceMotion?0:now*.000015;
    portraitLight.visible=screen==='character';
    if(screen!=='play'){
      if (prepareWalkingView && screen === 'title') {
        prepareWalkingView = false;
        // Prepare the walking camera's GPU resources without drawing a second full frame.
        renderer.setScissor(0, 0, 1, 1);
        renderer.setScissorTest(true);
        try {
          renderWalkingView(now, 0, daylight, true);
        } finally {
          renderer.setScissorTest(false);
        }
      }
      marker.visible = false;
      const editor=screen==='character';
      player.group.visible=editor;vehicle.visible=false;blob.visible=editor;
      gates.forEach(g=>g.visible=false);
      if(editor){
        const ground=groundHeight(46,0);
        player.group.position.set(46,ground,0);player.group.rotation.y=.09;
        player.pose();
        contactShadow(46,0,ground);
        const portrait=camera.aspect<1 && viewWidth<=650;
        camera.position.set(46+(portrait?4.25:2.93),ground+1.28,.44);
        lookAtCampus(46,ground+.99,0);updateLamps(46,0,daylight);
      }else{
        const drift=reduceMotion?0:Math.sin(now*.000047)*4;
        camera.position.set(camera.aspect<1?-87:-68,22,-33+drift);
        lookAtCampus(8,11,camera.aspect<1?-3:-7);updateLamps(-7,0,daylight);
      }
      renderer.render(scene,camera);return;
    }
    prepareWalkingView = false;
    renderWalkingView(now, dt, daylight);
  }
  function renderWalkingView(now, dt, daylight, preparing = false) {
    if(race==='ready'||race==='running')gates[checkpoint].visible=true;
    if (!preparing) simulate(dt,now);
    const orbitBlend=1-Math.exp(-dt*13);
    cameraAngle=dampAngle(cameraAngle,yaw+(mounted?heading:0),orbitBlend);
    cameraPitch=T.MathUtils.lerp(cameraPitch,pitch,orbitBlend);
    visualHeading=dampAngle(visualHeading,heading,mounted?1:1-Math.exp(-dt*15));
    const angle=cameraAngle;
    const distance=flying?9:mounted?8.1:5.3;
    const base=groundHeight(pos.x,pos.y);
    goal.set(pos.x-Math.cos(angle)*distance,base+altitude+1.65+Math.sin(cameraPitch)*distance,pos.y-Math.sin(angle)*distance);
    // Keep the camera on the player's side of walls, including the Sallyport wings.
    for(let t=.1;altitude<roofClearance&&t<=1.01;t+=.1) {
      const x=T.MathUtils.lerp(pos.x,goal.x,t), z=T.MathUtils.lerp(pos.y,goal.z,t);
      if(blocked(x,z)){
        const safe=Math.max(.035,t-.12);
        goal.x=T.MathUtils.lerp(pos.x,goal.x,safe);goal.z=T.MathUtils.lerp(pos.y,goal.z,safe);
        break;
      }
    }
    goal.y=Math.max(goal.y,groundHeight(goal.x,goal.z)+1.2);
    const photo = fieldGuide.photoView;
    const fov = photo?.fov ?? 57;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    if (photo) {
      const [tx,tz] = photo.target;
      camera.position.set(pos.x,base+1.65,pos.y);
      lookAtCampus(tx,elevation(tx,tz)+photo.aimHeight,tz);
    } else {
      camera.position.copy(goal);
      lookAtCampus(pos.x+Math.cos(angle)*3.3,base+altitude+1.55,pos.y+Math.sin(angle)*3.3);
    }
    player.group.visible = vehicle.visible = !photo;
    blob.visible=!photo&&!flying;
    player.group.position.set(pos.x,base+altitude+(mounted?.23:0),pos.y);
    player.group.rotation.y=-visualHeading;
    const [sx,sz]=mounted?[pos.x,pos.y]:[parked.x,parked.y];
    vehicle.position.set(sx,groundHeight(sx,sz),sz);
    vehicle.rotation.y=mounted?-heading:0;
    contactShadow(pos.x,pos.y,base);
    const stop = fieldGuide.stop ?? collegeWaypoint;
    markerMaterial.color.setHex(stop === collegeWaypoint ? 0xffdb90 : 0xddf2a7);
    marker.visible = false;
    if (stop) {
      const [x,z] = stop.position;
      marker.visible = Math.hypot(x-pos.x,z-pos.y)>4 && !photo;
      marker.position.set(x,elevation(x,z)+.245,z);
    }
    if(!preparing && now-lastMap>50){
      if(!flying){
        passport.recordVisit(pos.x,pos.y);
        fieldGuide.update(pos.x,pos.y);
      }
      const viewHeading = photo ? Math.atan2(photo.target[1]-pos.y,photo.target[0]-pos.x) : cameraAngle;
      paintCompass(pos.x,pos.y,viewHeading,mounted ? null : parked);
      if(mapToggle.getAttribute('aria-expanded')==='true' || collegeWaypoint) drawMap();
      lastMap=now;
    }
    if (!preparing && campusSettled) updateTrees(now, pos.x, pos.y);
    updateLamps(pos.x,pos.y,daylight);
    renderer.render(scene,camera);
  }
  // Apply the geographic orientation after the local meshes have been batched.
  const [eastX,southX]=northUpPoint(1,0);
  const [eastZ,southZ]=northUpPoint(0,1);
  scene.matrixAutoUpdate=false;
  scene.matrix.set(eastX,0,eastZ,0, 0,1,0,0, southX,0,southZ,0, 0,0,0,1);
  scene.matrixWorldNeedsUpdate=true;
  // The scene transform reflects lettering attached to meshes. Billboard sprites face the camera.
  scene.traverse(object=>{
    if (!object.material?.userData.reflectLettering) return;
    const { map } = object.material;
    map.repeat.x=-1;
    map.offset.x=1;
  });
  renderer.domElement.tabIndex=-1;
  frame(performance.now());
  renderer.setAnimationLoop(frame);
  loadReleasedCampus(paving, detailedBuildingNames).then(campus => {
    scene.add(campus);
    scene.remove(quad, ...fallbackLayers);
    prepareWalkingView = true;
    app.dataset.campusMap = 'released';
  }).catch(error => {
    app.dataset.campusMap = 'fallback';
    console.warn('Using the built-in campus geometry.', error);
  }).finally(() => { campusSettled = true; });
}
