import campus from './campus.json';
import { stadiumPoint } from './stadium-layout.js';
import { destinations } from './campus-places.js';

// Invert the campus importer’s rotated, reflected horizontal axes.
const axisLength = Math.hypot(.88, .475);
const eastX = -.88 / axisLength;
const eastZ = .475 / axisLength;
const southX = eastZ;
const southZ = -eastX;
export const northUpPoint = (x, z) => [eastX * x + eastZ * z, southX * x + southZ * z];

export function campusAtlas(route, northUp = false) {
  const points=campus.boundary;
  const bounds=northUp ? points.map(([x,z])=>northUpPoint(x,z)) : points;
  const minX=Math.min(...bounds.map(p=>p[0]))-40, maxX=Math.max(...bounds.map(p=>p[0]))+40;
  const minZ=Math.min(...bounds.map(p=>p[1]))-40, maxZ=Math.max(...bounds.map(p=>p[1]))+40;
  const atlas=document.createElement('canvas');
  atlas.width=Math.ceil(maxX-minX);atlas.height=Math.ceil(maxZ-minZ);
  const ink=atlas.getContext('2d');
  ink.fillStyle='#d0d5ce';ink.fillRect(0,0,atlas.width,atlas.height);
  ink.translate(-minX,-minZ);
  if (northUp) ink.transform(eastX, southX, eastZ, southZ, 0, 0);
  function trace(ring){
    ring.forEach(([x,z],i)=>i?ink.lineTo(x,z):ink.moveTo(x,z));
  }
  function fill(ring,color,holes=[]){
    ink.beginPath();trace(ring);ink.closePath();
    for(const hole of holes){trace(hole);ink.closePath();}
    ink.fillStyle=color;ink.fill('evenodd');
  }
  fill(points,'#e3e7d7');
  for(const p of campus.greens)fill(p,'#bccda5');
  for(const [kind,p,holes] of campus.grounds)fill(p,kind==='parking'?'#ccd0ca':kind==='water'?'#81b3bd':'#afd0ae',holes);
  for(const [,p,surface] of campus.paths){
    ink.beginPath();trace(p);ink.lineWidth=3;ink.strokeStyle=surface==='asphalt'?'#a8acab':'#fffdf0';ink.stroke();
  }
  for(const [,,p,holes] of campus.buildings)fill(p,'#ae9986',holes);
  const stadiumWalk = [[114,70],[70,70],[70,28.5],[41,28.5]].map(([u,v])=>stadiumPoint(u,v));
  ink.beginPath();trace(stadiumWalk);ink.strokeStyle='#fff6dd';ink.lineWidth=4;ink.stroke();
  ink.beginPath();trace(route);ink.setLineDash([6,4]);ink.strokeStyle='#60874a';ink.lineWidth=2;ink.stroke();
  return {atlas,minX,maxX,minZ,maxZ};
}

function drawPlayer(ctx, x, z, heading) {
  ctx.save();
  ctx.translate(x, z);
  ctx.rotate(heading);
  ctx.fillStyle = '#173858';
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(-8, -7);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-8, 7);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}

function drawScooter(ctx, x, z, size = 1) {
  ctx.save();
  ctx.translate(x, z);
  ctx.scale(size, size);
  ctx.fillStyle = '#fffdf2';
  ctx.strokeStyle = '#173858';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-9, 4);
  ctx.lineTo(4, 4);
  ctx.lineTo(8, -9);
  ctx.lineTo(12, -9);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-6, 8);
  ctx.arc(-9, 8, 3, 0, Math.PI * 2);
  ctx.moveTo(12, 8);
  ctx.arc(9, 8, 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function campusCompass(canvas, northMarker, { atlas, minX, minZ }) {
  const ctx = canvas.getContext('2d');
  const center = canvas.width / 2;
  const scale = 3.6;
  // The original campus projection rotates geographic north into this X/Z vector.
  const north = Math.atan2(-southZ, -southX);
  return (x, z, heading, parked) => {
    const rotation = -Math.PI / 2 - heading;
    const northOnScreen = north + rotation;
    const rim = 39;
    northMarker.style.left = `${50 - Math.cos(northOnScreen) * rim}%`;
    northMarker.style.top = `${50 + Math.sin(northOnScreen) * rim}%`;
    ctx.fillStyle = '#d0d5ce';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(center, center);
    ctx.scale(-1, 1);
    ctx.rotate(rotation);
    ctx.scale(scale, scale);
    ctx.drawImage(atlas, minX - x, minZ - z);
    ctx.restore();

    if (parked) {
      const dx = (parked.x - x) * scale;
      const dz = (parked.y - z) * scale;
      // Clamp distant scooters inside the rim while preserving their bearing.
      const reach = Math.min(1, canvas.width * 0.35 / Math.hypot(dx, dz));
      const cos = Math.cos(rotation);
      const sin = Math.sin(rotation);
      drawScooter(ctx, center - (dx * cos - dz * sin) * reach, center + (dx * sin + dz * cos) * reach);
    }

    ctx.save();
    ctx.translate(center, center);
    ctx.scale(3, 3);
    drawPlayer(ctx, 0, 0, -Math.PI / 2);
    ctx.restore();
  };
}

export function campusMap(canvas,{atlas,minX,maxX,minZ,maxZ},onCollege) {
  const ctx=canvas.getContext('2d');
  const collegeMarkers=[];
  function collegeAt(event){
    const rect=canvas.getBoundingClientRect();
    const x=(event.clientX-rect.left)*canvas.width/rect.width;
    const z=(event.clientY-rect.top)*canvas.height/rect.height;
    let nearest, distance=20;
    for(const marker of collegeMarkers){
      const offset=Math.hypot(x-marker.x,z-marker.z);
      if(offset<distance){distance=offset;nearest=marker;}
    }
    return nearest?.college;
  }
  canvas.addEventListener('pointermove',event=>{
    const college=collegeAt(event);
    canvas.title=college?`${college.name} · ${college.visited?'Stamped':'Set waypoint'}`:'';
    canvas.style.cursor=college?'pointer':'';
  });
  canvas.addEventListener('click',event=>{
    const college=collegeAt(event);
    if(college)onCollege(college);
  });
  const fullScale=Math.min(canvas.width/atlas.width,canvas.height/atlas.height);
  return (x,z,heading,gate,wide,walkStop,stamped,waypoint)=>{
    const scale=wide?fullScale:1.45;
    const [east,south]=northUpPoint(x,z);
    const centerX=wide?(minX+maxX)/2:east, centerZ=wide?(minZ+maxZ)/2:south;
    const mx=v=>(v-centerX)*scale+canvas.width/2,mz=v=>(v-centerZ)*scale+canvas.height/2;
    const plot=(a,b)=>{
      const [e,s]=northUpPoint(a,b);
      return [mx(e),mz(s)];
    };
    ctx.fillStyle='#d0d5ce';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(atlas,mx(minX),mz(minZ),atlas.width*scale,atlas.height*scale);
    collegeMarkers.length=0;
    ctx.font='600 14px system-ui';ctx.textAlign='center';ctx.lineJoin='round';
    for(const [name,kind,a,b] of destinations){
      if(kind!=='college'&&name!=='Rice Village')continue;
      const [sx,sz]=plot(a,b);
      const visited=stamped.has(name);
      if(kind==='college'&&sx>=0&&sx<=canvas.width&&sz>=0&&sz<=canvas.height){
        collegeMarkers.push({x:sx,z:sz,college:{name,position:[a,b],visited}});
      }
      const radius=wide?5:6;
      ctx.fillStyle=visited?'#286142':kind==='college'?'#f6f5e8':'#254b68';
      ctx.strokeStyle=visited?'#f6f5e8':'#254b68';
      ctx.lineWidth=1.5;
      ctx.beginPath();ctx.arc(sx,sz,kind==='college'?radius:4,0,Math.PI*2);ctx.fill();ctx.stroke();
      if(visited){
        ctx.beginPath();ctx.moveTo(sx-2.6,sz);ctx.lineTo(sx-.65,sz+2);ctx.lineTo(sx+2.9,sz-2.1);ctx.stroke();
      }
      if(!wide||name==='Rice Village'){
        const short=name.replace(' College','');
        ctx.strokeStyle='#f6f5e8';ctx.lineWidth=3;ctx.strokeText(short,sx,sz-7);ctx.fillText(short,sx,sz-7);
      }
    }
    if(gate){
      ctx.fillStyle='#7e9f36';ctx.beginPath();ctx.arc(...plot(gate[0],gate[1]),7,0,Math.PI*2);ctx.fill();
    }
    if(walkStop){
      const [a,b]=walkStop.position;
      ctx.fillStyle='#22486a';ctx.strokeStyle='#fffdf2';ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(...plot(a,b),wide?6:9,0,Math.PI*2);ctx.fill();ctx.stroke();
    }
    if(waypoint){
      const [a,b]=waypoint.position;
      const [px,pz]=plot(x,z), [wx,wz]=plot(a,b);
      const dx=wx-px, dz=wz-pz;
      // Keep the pointer on the nearby map when the target is beyond its edge.
      const margin=12;
      const fraction=wide?1:Math.min(1,
        dx===0?Infinity:(canvas.width/2-margin)/Math.abs(dx),
        dz===0?Infinity:(canvas.height/2-margin)/Math.abs(dz));
      const tx=px+dx*fraction, tz=pz+dz*fraction;
      ctx.save();
      ctx.strokeStyle='#755018';ctx.lineWidth=2;ctx.setLineDash([5,4]);
      ctx.beginPath();ctx.moveTo(px,pz);ctx.lineTo(tx,tz);ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle='#ffdb90';
      ctx.beginPath();ctx.moveTo(tx,tz-9);ctx.lineTo(tx+9,tz);ctx.lineTo(tx,tz+9);ctx.lineTo(tx-9,tz);ctx.closePath();
      ctx.fill();ctx.stroke();ctx.restore();
    }
    const [headingEast,headingSouth]=northUpPoint(Math.cos(heading),Math.sin(heading));
    ctx.save();ctx.translate(...plot(x,z));ctx.rotate(Math.atan2(headingSouth,headingEast));
    ctx.fillStyle='#173858';ctx.strokeStyle='#fff';ctx.lineWidth=2.5;
    ctx.beginPath();ctx.moveTo(11,0);ctx.lineTo(-8,-7);ctx.lineTo(-4,0);ctx.lineTo(-8,7);ctx.closePath();ctx.stroke();ctx.fill();ctx.restore();
  };
}
