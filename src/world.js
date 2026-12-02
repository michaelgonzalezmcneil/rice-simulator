import * as T from 'three';
import campus from './campus.json';
import { inside, blocked, polygonIndex } from './geography.js';
import landmarks from './landmarks.json';
import { elevation, terrainMesh } from './terrain.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const route = [
  [30, 10, 'Start'], [56, 22, 'Sewall Hall'], [145, 20, 'South Walk'],
  [191, 7, 'Fondren Library'], [181, -35, 'Library Walk'],
  [105, -40, 'North Walk'], [39, -23, 'Lovett Hall'], [30, 10, 'Finish']
];
export const spawn = [-44, 0];
const material = (color) => new T.MeshStandardMaterial({ color, roughness: 0.9 });
const sand = material(0xe5c9a0), trim = material(0xf6ddba), tile = material(0x934e43);
const dark = material(0x374451), glass = material(0x334b53);
const brick = [0xad7562, 0xc79076, 0xc68a74, 0xba836d].map(material);
const residentialGlass = material(0x536475);
const litWindow = material(0xd8bd8e);
litWindow.emissive.setHex(0xa97a46);
const buffBrick = material(0xc9ad8e);
const warmBrick = material(0xb67c65);
residentialGlass.emissive.setHex(0x302818);
const bark = material(0x625248);
const grass = new T.Color(0x8da858), garden = new T.Color(0x779a53);
const backdrop = material(0x829450);
const blue = material(0x046bff);
const cube = new T.BoxGeometry(1, 1, 1);
const foliage = new T.IcosahedronGeometry(1, 1);
const leaf = [0x628b42, 0x446939, 0x7c9d4b, 0x9ca956].map(material);
// World-space masonry keeps the pattern the same size on the arch and wings.
function addMasonry(material) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 masonryPoint; varying vec3 masonryNormal;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
      vec4 masonryPosition=vec4(transformed,1.);
      vec3 masonryDirection=normal;
      #ifdef USE_INSTANCING
        masonryPosition=instanceMatrix*masonryPosition;
        masonryDirection=mat3(instanceMatrix)*masonryDirection;
      #endif
      masonryPoint=(modelMatrix*masonryPosition).xyz;
      masonryNormal=normalize(mat3(modelMatrix)*masonryDirection);
      #include <project_vertex>
    `);
    shader.fragmentShader = 'varying vec3 masonryPoint; varying vec3 masonryNormal;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 wall=vec2(abs(masonryNormal.x)>abs(masonryNormal.z)?masonryPoint.z:masonryPoint.x,masonryPoint.y);
      vec2 grid=wall/vec2(.43,.17);
      grid.x+=mod(floor(grid.y),2.)*.5;
      vec2 cell=fract(grid);
      float variation=fract(sin(dot(floor(grid),vec2(12.9898,78.233)))*43758.5453);
      vec2 edge=min(cell,1.-cell);
      vec2 width=max(fwidth(grid),vec2(.001));
      float joint=(1.-smoothstep(.032-width.y,.032+width.y,edge.y))+
                  (1.-smoothstep(.014-width.x,.014+width.x,edge.x));
      float visible=(1.-smoothstep(.07,.28,max(width.x,width.y)))*(1.-abs(masonryNormal.y));
      vec3 blocks=diffuseColor.rgb*mix(.84,1.13,variation);
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(blocks,vec3(.57,.45,.34),min(joint,1.)*.65),visible);
    `);
  };
}
[...brick,buffBrick,warmBrick].forEach(addMasonry);

export function box(parent, x,y,z,w,h,d,mat) {
  const mesh = new T.Mesh(cube,mat);
  mesh.position.set(x,y,z); mesh.scale.set(w,h,d); parent.add(mesh);
  return mesh;
}
function surface(parent, polygon, mat, height=0, y=0, holes=[]) {
  const shape = new T.Shape(polygon.map(([x,z])=>new T.Vector2(x,-z)));
  for(const ring of holes)shape.holes.push(new T.Path(ring.map(([x,z])=>new T.Vector2(x,-z))));
  const geometry = height ? new T.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false}) : new T.ShapeGeometry(shape);
  geometry.rotateX(-Math.PI/2);
  const mesh = new T.Mesh(geometry,mat);
  mesh.position.y=y; parent.add(mesh); return mesh;
}
function walkway(a,b,width,offset) {
  const dx=b[0]-a[0], dz=b[1]-a[1];
  const length=Math.hypot(dx,dz);
  if(length<.01)return null;
  const geometry=new T.PlaneGeometry(length+width*.63,width,Math.ceil(length/2.5),Math.ceil(width/2));
  geometry.rotateX(-Math.PI/2);
  geometry.rotateY(-Math.atan2(dz,dx));
  geometry.translate((a[0]+b[0])/2,0,(a[1]+b[1])/2);
  const points=geometry.attributes.position;
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),z=points.getZ(i);
    points.setY(i,elevation(x,z)+offset);
  }
  return geometry;
}
function liftSince(group,index,offset) {
  for(let i=index;i<group.children.length;i++)group.children[i].position.y+=offset;
}
const limestone=material(0xe9d7b7), granite=material(0xd3afa1), recess=material(0x303333);
const archShape=new T.Shape();
archShape.moveTo(-1,0);archShape.absarc(0,0,1,Math.PI,0,true);
archShape.lineTo(1,1.14);archShape.lineTo(-1,1.14);archShape.closePath();
const spandrel=new T.ExtrudeGeometry(archShape,{depth:1,bevelEnabled:false,curveSegments:15});
spandrel.rotateY(Math.PI/2);
function arcade(scene,x,z,base,pitch,count,spring,depth,stone){
  const radius=pitch*.46;
  for(let i=0;i<count;i++){
    const center=z+pitch*i;
    const panel=new T.Mesh(spandrel,stone);
    panel.position.set(x,base+spring,center);
    panel.scale.set(depth,radius,radius);scene.add(panel);
    box(scene,x+depth*.5,base+spring*.5,center-pitch*.5,depth,spring,pitch*.1,stone);
    box(scene,x+depth*.5,base+spring-.08,center-pitch*.5,depth+.12,.18,pitch*.18,limestone);
  }
  box(scene,x+depth*.5,base+spring*.5,z+(count-.5)*pitch,depth,spring,pitch*.1,stone);
}
function facade(scene) {
  const wing=landmarks.lovettWing, tower=landmarks.lovettCenter;
  for(const [a,b] of [[-44,-6],[6,42]]){
    const mid=(a+b)/2, width=b-a;
    box(scene,0,wing*.5-.5,mid,12.9,wing+1,width,brick[1]);
    for(const side of [-1,1]){
      const x=side*7.5;
      box(scene,x,5.2,mid,2.3,.28,width,limestone);
      box(scene,x,wing-.4,mid,2.2,.65,width,limestone);
      const pitch=width/8;
      if(side===1){
        arcade(scene,7, a+pitch/2,0,pitch,8,2.2,.9,limestone);
        box(scene,7.5,(wing+5)/2,mid,1,wing-5,width,brick[1]);
      }else{
        arcade(scene,-8.2,a+pitch/2,5.3,pitch,8,5.8,.75,brick[0]);
        box(scene,-7.4,2.55,mid,1.5,5.1,width,limestone);
      }
      for(let i=0;i<8;i++){
        const z=a+(i+.5)*pitch;
        for(const y of side===1?[7.6,12.4]:[2.5,8.3]){
          const face=side===1?8.03:(y<4?-8.2:-6.48);
          box(scene,face,y,z,.13,2.65,1.55,trim);
          box(scene,face+side*.1,y,z,.12,2.39,1.29,glass);
          box(scene,face+side*.2,y,z,.08,2.4,.09,limestone);
        }
      }
    }
  }
  const opening=3.28,spring=5.1;
  for(const sign of [-1,1])box(scene,0,tower/2-.4,sign*4.64,15.6,tower+.8,2.72,brick[0]);
  const portal=new T.Mesh(spandrel,brick[0]);
  portal.position.set(-7.8,spring,0);portal.scale.set(15.6,opening,opening);scene.add(portal);
  const top=spring+1.14*opening;
  box(scene,0,(top+tower)/2,0,15.6,tower-top,opening*2,brick[0]);
  box(scene,0,tower-.06,0,16.4,.44,12.5,limestone);
  for(const side of [-1,1]){
    const x=side*7.8;
    for(let k=0;k<3;k++){
      const radius=opening+k*.19;
      const ring=new T.Mesh(new T.RingGeometry(radius,radius+.21,40,1,0,Math.PI),
        new T.MeshStandardMaterial({color:[0xc9ac9f,0xf0dec4,0xcfae92][k],side:T.DoubleSide}));
      ring.rotation.y=Math.PI/2;ring.position.set(x+side*(.26-k*.07),spring,0);scene.add(ring);
      for(const sign of [-1,1])box(scene,ring.position.x,spring/2,sign*(radius+.10),.17,spring,.21,granite);
    }
    for(let y=.35;y<10;y+=.84){
      for(const sign of [-1,1])box(scene,x+side*.1,y,sign*4.96,.24,.34,1.99,trim);
    }
    box(scene,x+side*.12,tower-3.65,0,.27,3.45,7.6,recess);
    arcade(scene,side<0?-8.3:7.98,-3,tower-5.35,1.2,6,2.55,.32,limestone);
    for(const y of [10.1,tower-5.6,tower-.65])box(scene,x+side*.16,y,0,.35,.28,12,limestone);
  }
}
function batchWorld(group) {
  const batches = new Map();
  group.updateMatrixWorld(true);
  for (const mesh of group.children) {
    mesh.receiveShadow = true;
    mesh.castShadow = (mesh.geometry.type !== 'PlaneGeometry')
      && (mesh.position.y > .2 || mesh.geometry.type === 'ExtrudeGeometry');
    const key = [mesh.geometry.id,mesh.material.id,mesh.castShadow,Math.floor(mesh.position.x/150),Math.floor(mesh.position.z/150)].join(':');
    if (!batches.has(key)) batches.set(key,[]);
    batches.get(key).push(mesh);
  }
  const originals = new Set();
  for (const meshes of batches.values()) {
    if (meshes.length < 3) continue;
    const first = meshes[0];
    const batch = new T.InstancedMesh(first.geometry,first.material,meshes.length);
    batch.receiveShadow = true;
    batch.castShadow = first.castShadow;
    meshes.forEach((mesh,index)=>batch.setMatrixAt(index,mesh.matrixWorld));
    for(const mesh of meshes){ originals.add(mesh); mesh.parent=null; }
    group.add(batch);
  }
  group.children = group.children.filter(child=>!originals.has(child));
}
function pathLamps(scene, parent) {
  const posts = [[-17,-4.8],[-15,4.8],[14,-6],[18,6],[44,-6],[73,3.5],
    [97,-7.3],[125,2.4],[153,-8.3],[180,1.4],[196,-9.8],[195,5]];
  for(const [,kind,x,z,angle] of campus.destinations){
    if(kind!=='college')continue;
    const lx=x+Math.cos(angle)*6+Math.sin(angle)*3, lz=z+Math.sin(angle)*6-Math.cos(angle)*3;
    if(!blocked(lx,lz))posts.push([lx,lz]);
  }
  const lantern = new T.MeshBasicMaterial({color:0xffe5aa});
  const cap = new T.ConeGeometry(.38,.28,4);
  cap.rotateY(Math.PI / 4);
  const glow = document.createElement('canvas');
  glow.width = glow.height = 64;
  const ink = glow.getContext('2d');
  const falloff = ink.createRadialGradient(32,32,0,32,32,32);
  falloff.addColorStop(0,'rgba(255,218,157,.7)');
  falloff.addColorStop(.25,'rgba(255,186,109,.24)');
  falloff.addColorStop(1,'rgba(255,166,92,0)');
  ink.fillStyle = falloff;
  ink.fillRect(0,0,64,64);
  const texture = new T.CanvasTexture(glow);
  texture.colorSpace = T.SRGBColorSpace;
  const halo = new T.SpriteMaterial({map:texture,blending:T.AdditiveBlending,depthWrite:false});
  const positions = posts.map(([x,z]) => {
    const base = elevation(x,z);
    box(scene,x,base+.15,z,.32,.3,.32,dark);
    box(scene,x,base+1.73,z,.105,3.35,.105,dark);
    box(scene,x,base+3.38,z,.42,.13,.42,dark);
    box(scene,x,base+3.67,z,.34,.48,.34,lantern);
    const roof = new T.Mesh(cap,dark);
    roof.position.set(x,base+4,z);scene.add(roof);
    const sprite = new T.Sprite(halo);
    sprite.position.set(x,base+3.67,z);sprite.scale.setScalar(2.1);
    parent.add(sprite);
    return sprite.position;
  });
  // Keep the lighting cost independent of the number of fixtures across campus.
  const lights = Array.from({length:4}, () => {
    const light = new T.PointLight(0xffbd79,88,22,2);
    parent.add(light);
    return light;
  });
  let lastX = Infinity, lastZ = Infinity;
  return (x,z,daylight) => {
    halo.opacity=1-daylight;
    for(const light of lights)light.intensity=88*(1-daylight);
    if (Math.hypot(x-lastX,z-lastZ)<2) return;
    lastX=x;lastZ=z;
    const distance = p => (p.x-x)**2+(p.z-z)**2;
    positions.sort((a,b) => distance(a)-distance(b));
    lights.forEach((light,i) => light.position.copy(positions[i]));
  };
}
function collegeSigns(parent) {
  const panel=new T.PlaneGeometry(3.2,1.2);
  for(const [name,kind,x,z,angle] of campus.destinations){
    if(kind!=='college')continue;
    const sx=x+Math.cos(angle)*5.5-Math.sin(angle)*2.7;
    const sz=z+Math.sin(angle)*5.5+Math.cos(angle)*2.7;
    const label=document.createElement('canvas');label.width=512;label.height=192;
    const ink=label.getContext('2d');
    ink.fillStyle='#183454';ink.fillRect(0,0,512,192);
    ink.fillStyle='#d8c796';ink.fillRect(20,19,472,3);
    ink.font='19px system-ui';ink.fillStyle='#e7dcc4';ink.fillText('R I C E   U N I V E R S I T Y',24,62);
    ink.fillStyle='#fffdf7';ink.font='42px Georgia';ink.fillText(name,22,133,468);
    const map=new T.CanvasTexture(label);map.colorSpace=T.SRGBColorSpace;
    const mesh=new T.Mesh(panel,new T.MeshBasicMaterial({map,side:T.DoubleSide}));
    const base=elevation(sx,sz);
    mesh.position.set(sx,base+1.48,sz);
    mesh.rotation.y=Math.atan2(-Math.cos(angle),-Math.sin(angle));parent.add(mesh);
    for(const side of [-1,1]){
      box(parent,sx+side*Math.sin(angle)*1.15,base+.52,sz-side*Math.cos(angle)*1.15,.10,1.04,.10,dark);
    }
  }
}
export function createWorld(parent) {
  const scene = new T.Group();
  parent.add(scene);
  box(scene,480,-9,0,3000,1,2300,backdrop);
  const turf = {
    water:new T.Color(0x508f9e), grass:garden, pitch:new T.Color(0x668d52), track:new T.Color(0x926e5d),
    stadium:new T.Color(0x929589), parking:new T.Color(0x787c7e)
  };
  const grounds=polygonIndex([
    ...campus.grounds.filter(([kind])=>kind!=='stadium').map(([kind,p])=>[p,[],kind]),
    ...campus.greens.map(p=>[p,[],'grass']),
    ...campus.grounds.filter(([kind])=>kind==='stadium').map(([kind,p])=>[p,[],kind])
  ]);
  parent.add(terrainMesh((x,z)=>{
    const color=turf[grounds(x,z)?.[2]]??grass;
    const dapple=Math.sin(x*.17+z*.11)*Math.cos(z*.24)+.45*Math.sin(x*.81-z*.43);
    return color.clone().multiplyScalar(1+dapple*.09);
  }));
  const pathTiles=new Map();
  const pavement = {asphalt:material(0x60626a), concrete:material(0xcac5b8),
    paving_stones:material(0xb2856c), wood:material(0x9c846a), gravel:material(0xb7ab91),
    grass:material(0x839b64), sand};
  function pave(a,b,width,offset,finish=sand){
    const geometry=walkway(a,b,width,offset);
    if(!geometry)return;
    const key=Math.floor((a[0]+b[0])/256)+','+Math.floor((a[1]+b[1])/256)+','+finish.id;
    if(!pathTiles.has(key))pathTiles.set(key,{geometries:[],finish});
    pathTiles.get(key).geometries.push(geometry);
  }
  for(const [type,points,surfaceTag] of campus.paths)for(let i=1;i<points.length;i++){
    const road=['service','residential','unclassified','living_street'].includes(type);
    const finish=pavement[surfaceTag]??(['fine_gravel','unpaved','dirt'].includes(surfaceTag)?pavement.gravel:road?pavement.asphalt:sand);
    pave(points[i-1],points[i],road?5.4:2.6,.07,finish);
  }
  pave([10,0],[30,-1.6],17,.095);
  pave([-63,0],[198,-5],6.6,.10);
  for(let i=1;i<route.length;i++)pave(route[i-1],route[i],3.05,.13);
  for(const {geometries,finish} of pathTiles.values()){
    const paving=mergeGeometries(geometries);paving.computeVertexNormals();
    const mesh=new T.Mesh(paving,finish);
    mesh.receiveShadow=true;parent.add(mesh);
  }

  const roofByBuilding=new Map(campus.roofs.map(([id,points,indices])=>[id,{points,indices}]));
  for(const [index,[name,height,p,holes]] of campus.buildings.entries()) {
    if(name==='Lovett Hall') continue;
    const first=scene.children.length;
    const isLibrary=name==='Fondren Library';
    const h=isLibrary?landmarks.libraryBase:height;
    const dorm = /college|hanszen|dorm|residence/i.test(name);
    const modern = /^(Lovett College|Chao College|Sid Richardson College)$/.test(name);
    const wall = modern?buffBrick:dorm?warmBrick:brick[2];
    surface(scene,p,wall,h+3,-3,holes);
    surface(scene,p,trim,.32,h,holes);
    const roof=roofByBuilding.get(index);
    if(roof){
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(roof.points.flat(),3));
      const faces=[];
      for(let i=0;i<roof.indices.length;i+=3){
        const [a,b,c]=roof.indices.slice(i,i+3);
        const [u,,v]=roof.points[a],[m,,n]=roof.points[b],[q,,r]=roof.points[c];
        if((n-v)*(q-u)-(m-u)*(r-v)>0)faces.push(a,b,c);
        else faces.push(a,c,b);
      }
      geometry.setIndex(faces);geometry.computeVertexNormals();
      const mesh=new T.Mesh(geometry,tile);mesh.position.y=h+.33;scene.add(mesh);
    }
    const minX=Math.min(...p.map(q=>q[0])), maxX=Math.max(...p.map(q=>q[0]));
    const minZ=Math.min(...p.map(q=>q[1])), maxZ=Math.max(...p.map(q=>q[1]));
    if(isLibrary) {
      for(const [rise,outline] of landmarks.libraryTiers)
        surface(scene,outline,brick[1],2,h+rise-2);
      // The east arcade follows the angled Quad frontage, with the tall reading-room windows behind.
      for(let i=0;i<12;i++){
        const z=-43+i*4.65, x=204.4+.08*z;
        box(scene,x+1,3.05,z,2.4,6.1,4.65,recess);
        arcade(scene,x-1.8,z,0,4.65,1,3.45,.85,limestone);
        box(scene,x-1.3,5.95,z,1.1,.4,4.73,granite);
      }
      box(scene,206.4,10.7,-16,4.7,9.4,10,brick[0]);
      box(scene,206.4,15.48,-16,4.9,.25,10.3,limestone);
      for(let i=-1;i<=1;i++){
        const z=-16+i*1.85;
        box(scene,204.05,10.7,z,1.3,8.4,1.43,limestone);
        box(scene,203.32,10.7,z,.16,8.02,1.14,glass);
        for(const y of [8.4,10.7,13])box(scene,203.19,y,z,.12,.1,1.18,trim);
      }
    }
    if(!isLibrary) {
      const facadeGlass = dorm ? residentialGlass : glass;
      for(const ring of [p,...holes])for(let i=0;i<ring.length;i++){
        const [a,b]=ring[i],[c,d]=ring[(i+1)%ring.length];
        const length=Math.hypot(c-a,d-b), bays=Math.floor(length/(dorm?4.1:5.8));
        const angle=-Math.atan2(d-b,c-a);
        for(let bay=0;bay<bays;bay++){
          const t=(bay+.5)/bays;
          for(let y=2.3;y<h-.7;y+=3.6){
            const x=a+(c-a)*t,z=b+(d-b)*t;
            const lit=dorm&&Math.cos(x*71.39+y*23.17+z*19.1)>.82;
            box(scene,x,y,z,modern?2.45:dorm?1.5:2.2,modern?2.05:1.65,.26,lit?litWindow:facadeGlass).rotation.y=angle;
            if(dorm)box(scene,x,y-(modern?1.05:.85),z,modern?2.72:1.82,.12,.46,trim).rotation.y=angle;
          }
        }
      }
    }
    if(isLibrary)for(let z=minZ+3;z<maxZ-2;z+=3.4) {
      let x=minX;
      while(x<maxX&&!inside(x,z,p)) x+=.13;
      if(x>=maxX) continue;
      for(let y=isLibrary?8.8:2.8;y<(isLibrary?13:h-1);y+=3.8) {
        if(isLibrary){
          const row=landmarks.libraryTiers.filter(([rise,p])=>h+rise>=y+1.15&&inside(x+2,z,p));
          if(!row.length)continue;
          box(scene,x+1.36,y,z,3.2,3.85,3.45,brick[1]);
        }
        box(scene,x-.04,y,z,.23,2.22,1.62,trim);
        box(scene,x-.17,y,z,.18,1.9,1.26,glass);
      }
    }
    const center=p.reduce(([x,z],[a,b])=>[x+a/p.length,z+b/p.length],[0,0]);
    liftSince(scene,first,elevation(...center));
  }
  const first=scene.children.length;
  facade(scene);
  liftSince(scene,first,elevation(0,0));
  for(const z of [-23,21])box(scene,0,elevation(0,z)-.4,z,15.1,1.5,36,brick[1]);
  let seed=3427;
  const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
  const crowns=[...landmarks.crowns];
  for(const [x,z] of campus.trees){
    if(x>-65&&x<270&&Math.abs(z)<70)continue;
    crowns.push([x,z,8+random()*3,3.8,4.2]);
  }
  // OSM maps the alignment of a row. Individual crown spacing is estimated.
  for(const row of campus.treeRows){
    let next=4;
    for(let i=1;i<row.length;i++){
      const [ax,az]=row[i-1],[bx,bz]=row[i];
      const length=Math.hypot(bx-ax,bz-az);
      while(next<length){
        const x=ax+(bx-ax)*next/length,z=az+(bz-az)*next/length;
        if(!blocked(x,z)&&!crowns.some(c=>Math.hypot(x-c[0],z-c[1])<5))
          crowns.push([x,z,7+random()*3,3.4+random(),3.5+random()]);
        next+=10;
      }
      next-=length;
    }
  }
  // Stylized shade trees along walks outside the lidar canopy survey.
  for(const [kind,points] of campus.paths){
    if(kind!=='footway')continue;
    for(let i=1;i<points.length;i++){
      const [ax,az]=points[i-1],[bx,bz]=points[i],length=Math.hypot(bx-ax,bz-az);
      for(let t=12;t<length;t+=24){
        const side=random()>.5?5:-5, x=ax+((bx-ax)*t-(bz-az)*side)/length;
        const z=az+((bz-az)*t+(bx-ax)*side)/length;
        if((x>-70&&x<275&&Math.abs(z)<80)||blocked(x,z)||grounds(x,z)?.[2]==='pitch')continue;
        if(crowns.some(c=>Math.hypot(x-c[0],z-c[1])<10))continue;
        crowns.push([x,z,6+random()*4,2.6+random(),3.1+random()]);
      }
    }
  }
  // Young trees in the redesigned planting beds postdate the point survey.
  for(const [x,z] of [[52,-19],[68,-23],[87,-16],[103,-8],[124,2],[135,10],[149,15],[165,-22],[172,-30]])
    crowns.push([x,z,3.8,1.65,1.55]);
  const branchGeometry=new T.CylinderGeometry(.65,1,1,8);
  for(const [x,z,height,rx,rz] of crowns){
    const base=elevation(x,z), trunkHeight=height*.43;
    const trunk=new T.Mesh(branchGeometry,bark);
    trunk.position.set(x,base+trunkHeight*.5,z);
    trunk.scale.set(height*.025,trunkHeight,height*.025);scene.add(trunk);
    for(let n=0;n<8;n++){
      const angle=n*2.4+random()*.35;
      const lateral=n===0?0:.56+random()*.13;
      const dx=Math.cos(angle)*lateral*rx,dz=Math.sin(angle)*lateral*rz;
      const top=n===0?height:height*(.78+random()*.18);
      const depth=height*.22;
      const limb=new T.Vector3(dx,height*.29,dz);
      const branch=new T.Mesh(branchGeometry,bark);
      branch.position.set(x+dx*.5,base+height*.31+limb.y*.5,z+dz*.5);
      branch.scale.set(height*.012,limb.length(),height*.012);
      branch.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),limb.normalize());scene.add(branch);
      const crown=new T.Mesh(foliage,leaf[Math.floor(random()*leaf.length)]);
      crown.position.set(x+dx,base+top-depth,z+dz);
      crown.scale.set(rx*.53,depth,rz*.53);crown.rotation.y=random()*.4;scene.add(crown);
    }
  }
  const tuftGeometry = new T.ConeGeometry(.19,.42,3);
  const tuftMaterial = material(0x8ca34f);
  const tufts = new T.InstancedMesh(tuftGeometry,tuftMaterial,1500);
  const dummy = new T.Object3D();
  let count = 0;
  for(let i=0;i<3600 && count<1500;i++){
    const x=-48+246*random(),z=-53+78*random();
    if(Math.abs(z)<7||blocked(x,z)||x<15&&x>-13)continue;
    if(campus.paths.some(([,points])=>points.slice(1).some(([u,v],j)=>{
      const [a,b]=points[j], dx=u-a,dz=v-b;
      const t=T.MathUtils.clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1),0,1);
      return Math.hypot(x-a-dx*t,z-b-dz*t)<2;
    })))continue;
    const size=.33+random()*.8;
    dummy.position.set(x,elevation(x,z)+.11*size,z);dummy.rotation.set(.25,random()*Math.PI*2,.15);
    dummy.scale.set(size,size,size);dummy.updateMatrix();
    tufts.setMatrixAt(count++,dummy.matrix);
  }
  tufts.count=count;tufts.receiveShadow=true;parent.add(tufts);
  for(const [x,z] of [[20,-6],[56,8],[100,-8],[187,4],[145,11]]) {
    const base=elevation(x,z);
    box(scene,x,base+.54,z,2.2,.17,.58,bark);
    for(const u of [-.8,.8])box(scene,x+u,base+.25,z,.17,.5,.47,dark);
  }
  const rackRail=new T.TorusGeometry(.41,.035,6,14,Math.PI);
  const steel=material(0x83949c);
  for(const [kind,x,z] of campus.fixtures){
    const base=elevation(x,z);
    if(kind==='bench'){
      box(scene,x,base+.49,z,1.7,.12,.46,bark);
      box(scene,x,base+.82,z+.2,1.7,.28,.08,bark);
      for(const side of [-.58,.58])box(scene,x+side,base+.23,z,.1,.46,.28,dark);
    }else{
      for(const offset of [-.7,0,.7]){
        const hoop=new T.Mesh(rackRail,steel);
        hoop.position.set(x,base+.32,z+offset);scene.add(hoop);
        for(const side of [-.41,.41])box(scene,x+side,base+.16,z+offset,.07,.32,.07,steel);
      }
    }
  }
  collegeSigns(scene);
  const updateLamps = pathLamps(scene,parent);
  batchWorld(scene);
  return updateLamps;
}
export function avatar() {
  const group=new T.Group(), coat=material(0x304b78), jeans=material(0x263346);
  const skin=material(0xd7a17b), hair=material(0x35271f), sole=material(0xe2d6bd);
  function oval(parent,mat,x,y,z,rx,ry,rz) {
    const mesh=new T.Mesh(new T.SphereGeometry(1,12,9),mat);
    mesh.scale.set(rx,ry,rz);mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  }
  const left=new T.Group(),right=new T.Group();
  for(const [leg,z] of [[left,-.16],[right,.16]]){
    leg.position.set(0,.84,z);group.add(leg);
    oval(leg,jeans,0,-.29,0,.128,.38,.13);
    oval(leg,jeans,-.008,-.57,0,.105,.23,.107);
    oval(leg,sole,.048,-.749,0,.173,.087,.114);
  }
  const torso=new T.Group();group.add(torso);
  const shape=new T.LatheGeometry([
    new T.Vector2(.82,.83),new T.Vector2(.95,.89),new T.Vector2(1,1.26),
    new T.Vector2(1.06,1.38),new T.Vector2(.76,1.46),new T.Vector2(.38,1.48)
  ],16);
  const shirt=new T.Mesh(shape,coat);shirt.scale.set(.2,1,.31);torso.add(shirt);
  oval(group,skin,0,1.48,0,.105,.14,.105);
  const head=oval(group,skin,.014,1.69,0,.165,.213,.152);
  const eyes=material(0x302627);
  for(const z of [-.065,.065])oval(head,eyes,.85,.07,z/.152,.09,.055,.095);
  oval(head,skin,1,-.08,0,.19,.13,.15);
  const scalp=new T.Mesh(new T.SphereGeometry(1,14,8,0,Math.PI*2,0,1.5),hair);
  scalp.position.set(-.014,1.744,0);scalp.scale.set(.177,.177,.162);group.add(scalp);
  const longHair=oval(group,hair,-.104,1.61,0,.112,.18,.163);
  const hood=oval(torso,coat,-.12,1.415,0,.15,.105,.23);
  const cords=[-.062,.062].map(z=>box(torso,.170,1.397,z,.012,.083,.009,sole));
  const label=document.createElement('canvas');label.width=384;label.height=128;
  const ink=label.getContext('2d');ink.fillStyle='white';ink.textAlign='center';ink.font='bold 105px Georgia';ink.fillText('RICE',192,103);
  const logoMat=new T.MeshBasicMaterial({map:new T.CanvasTexture(label),transparent:true,depthWrite:false});
  const logo=new T.Mesh(new T.PlaneGeometry(.41,.137),logoMat);
  logo.position.set(.215,1.276,0);logo.rotation.y=Math.PI/2;torso.add(logo);
  const sleeves=[];
  const arms=[-.36,.36].map(z=>{
    const arm=new T.Group();arm.position.set(.01,1.38,z);group.add(arm);
    oval(arm,skin,.005,-.245,0,.079,.246,.075);
    const sleeve=oval(arm,coat,0,-.17,0,.104,.23,.097);sleeves.push(sleeve);return arm;
  });
  function dress(profile){
    const hoodie=profile.top==='Hoodie',female=profile.body==='Female';
    coat.color.set(profile.color);hair.color.set(profile.hair);
    logoMat.color.set(coat.color.getHSL({}).l>.48?0x162c49:0xfff5e1);
    torso.scale.z=female?.87:1;group.scale.y=female?.96:1;
    longHair.visible=female;hood.visible=hoodie;cords.forEach(c=>c.visible=hoodie);
    sleeves.forEach(s=>{s.scale.y=hoodie?.23:.133;s.position.y=hoodie?-.17:-.072;});
  }
  return {group,left,right,arms,dress};
}
export function scooter() {
  const vehicle=new T.Group();
  const rubber=material(0x202a30), metal=material(0xbacbcf), grip=material(0x354249);
  const reflector=material(0xf1b85e), lamp=new T.MeshBasicMaterial({color:0xf8edc8});
  const wheelRadius=.16;
  const tire=new T.TorusGeometry(.125,.035,10,24);
  const hub=new T.CylinderGeometry(.083,.083,.083,16);
  hub.rotateX(Math.PI/2);
  const wheels=[];
  for(const x of [-.56,.61]) {
    const wheel=new T.Group();
    wheel.position.set(x,wheelRadius,0);vehicle.add(wheel);wheels.push(wheel);
    wheel.add(new T.Mesh(tire,rubber),new T.Mesh(hub,metal));
    box(wheel,0,.058,.047,.074,.028,.012,reflector);
  }
  box(vehicle,-.065,.18,0,.91,.085,.25,blue);
  box(vehicle,-.065,.231,0,.89,.032,.22,grip);
  box(vehicle,.52,.64,0,.072,1.01,.077,blue).rotation.z=.16;
  box(vehicle,.435,1.14,0,.075,.06,.56,metal);
  for(const z of [-.235,.235])box(vehicle,.435,1.14,z,.085,.073,.13,rubber);
  box(vehicle,.494,1.075,0,.06,.068,.12,lamp);
  box(vehicle,-.55,.28,0,.14,.062,.15,grip);
  box(vehicle,-.625,.27,0,.028,.04,.075,material(0xe34b3d));
  vehicle.userData.wheels=wheels;
  vehicle.userData.wheelRadius=wheelRadius;
  return vehicle;
}
