import campus from './campus.json';

export function campusMap(canvas,route) {
  const ctx=canvas.getContext('2d');
  const points=campus.boundary;
  const minX=Math.min(...points.map(p=>p[0]))-40, maxX=Math.max(...points.map(p=>p[0]))+40;
  const minZ=Math.min(...points.map(p=>p[1]))-40, maxZ=Math.max(...points.map(p=>p[1]))+40;
  const atlas=document.createElement('canvas');
  atlas.width=Math.ceil(maxX-minX);atlas.height=Math.ceil(maxZ-minZ);
  const ink=atlas.getContext('2d');
  ink.fillStyle='#d0d5ce';ink.fillRect(0,0,atlas.width,atlas.height);
  ink.translate(-minX,-minZ);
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
  for(const [kind,p] of campus.grounds)fill(p,kind==='parking'?'#ccd0ca':kind==='water'?'#81b3bd':'#afd0ae');
  for(const [,p,surface] of campus.paths){
    ink.beginPath();trace(p);ink.lineWidth=3;ink.strokeStyle=surface==='asphalt'?'#a8acab':'#fffdf0';ink.stroke();
  }
  for(const [,,p,holes] of campus.buildings)fill(p,'#ae9986',holes);
  ink.beginPath();trace(route);ink.setLineDash([6,4]);ink.strokeStyle='#60874a';ink.lineWidth=2;ink.stroke();
  const fullScale=Math.min(canvas.width/atlas.width,canvas.height/atlas.height);
  return (x,z,heading,gate,wide)=>{
    const scale=wide?fullScale:1.45;
    const centerX=wide?(minX+maxX)/2:x, centerZ=wide?(minZ+maxZ)/2:z;
    const mx=v=>(v-centerX)*scale+canvas.width/2,mz=v=>(v-centerZ)*scale+canvas.height/2;
    ctx.fillStyle='#d0d5ce';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(atlas,mx(minX),mz(minZ),atlas.width*scale,atlas.height*scale);
    ctx.font='600 14px system-ui';ctx.textAlign='center';ctx.lineJoin='round';
    for(const [name,kind,a,b] of campus.destinations){
      if(kind!=='college')continue;
      ctx.fillStyle='#254b68';ctx.beginPath();ctx.arc(mx(a),mz(b),wide?3:4,0,Math.PI*2);ctx.fill();
      if(!wide){
        const short=name.replace(' College','');
        ctx.strokeStyle='#f6f5e8';ctx.lineWidth=3;ctx.strokeText(short,mx(a),mz(b)-7);ctx.fillText(short,mx(a),mz(b)-7);
      }
    }
    if(gate){
      ctx.fillStyle='#7e9f36';ctx.beginPath();ctx.arc(mx(gate[0]),mz(gate[1]),7,0,Math.PI*2);ctx.fill();
    }
    ctx.save();ctx.translate(mx(x),mz(z));ctx.rotate(heading);
    ctx.fillStyle='#173858';ctx.strokeStyle='#fff';ctx.lineWidth=2.5;
    ctx.beginPath();ctx.moveTo(11,0);ctx.lineTo(-8,-7);ctx.lineTo(-4,0);ctx.lineTo(-8,7);ctx.closePath();ctx.stroke();ctx.fill();ctx.restore();
  };
}
