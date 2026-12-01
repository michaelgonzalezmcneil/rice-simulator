import * as T from 'three';
import campus from './campus.json';
import { elevation, terrainMesh } from './terrain.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const route = [
  [30, 10, 'Start'], [56, 22, 'Sewall Hall'], [145, 20, 'South Walk'],
  [191, 7, 'Fondren Library'], [181, -35, 'Library Walk'],
  [105, -40, 'North Walk'], [39, -23, 'Lovett Hall'], [30, 10, 'Finish']
];
export const spawn = [-23, 0];
const material = (color) => new T.MeshStandardMaterial({ color, roughness: 0.9 });
const sand = material(0xe5c9a0), trim = material(0xf6ddba), tile = material(0x934e43);
const dark = material(0x374451), glass = material(0x334b53);
const brick = [0xad7562, 0xc79076, 0xc68a74, 0xba836d].map(material);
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
brick.forEach(addMasonry);

const obstacles = campus.buildings.filter(([name]) => name !== 'Lovett Hall').map(([, , p]) => p);
const hitRect = (x,z,a,b,c,d) => x>a && x<b && z>c && z<d;

function inside(x, z, polygon) {
  let hit = false;
  for (let i=0,j=polygon.length-1; i<polygon.length; j=i++) {
    const [ax,az]=polygon[i], [bx,bz]=polygon[j];
    if ((az>z)!==(bz>z) && x<(bx-ax)*(z-az)/(bz-az)+ax) hit=!hit;
  }
  return hit;
}
export function blocked(x,z) {
  if (!hitRect(x,z,-65,201,-58,80)) return true;
  if (hitRect(x,z,-10.8,9.3,-44.5,-3.2)||hitRect(x,z,-10.8,9.3,3.2,42.5)) return true;
  return obstacles.some(p => inside(x,z,p));
}
export function box(parent, x,y,z,w,h,d,mat) {
  const mesh = new T.Mesh(cube,mat);
  mesh.position.set(x,y,z); mesh.scale.set(w,h,d); parent.add(mesh);
  return mesh;
}
function surface(parent, polygon, mat, height=0, y=0) {
  const shape = new T.Shape(polygon.map(([x,z])=>new T.Vector2(x,-z)));
  const geometry = height ? new T.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false}) : new T.ShapeGeometry(shape);
  geometry.rotateX(-Math.PI/2);
  const mesh = new T.Mesh(geometry,mat);
  mesh.position.y=y; parent.add(mesh); return mesh;
}
function walkway(a,b,width,offset) {
  const dx=b[0]-a[0], dz=b[1]-a[1];
  const length=Math.hypot(dx,dz);
  if(length<.01)return null;
  const geometry=new T.PlaneGeometry(length+width*.63,width,Math.ceil(length)+1,Math.ceil(width));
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
function facade(scene) {
  for (const [a,b] of [[-44.4,-3.25],[3.25,42.2]]) {
    const center=(a+b)/2, w=b-a;
    box(scene,0,5.7,center,15.2,11.4,w,brick[1]);
    box(scene,0,11.35,center,16.1,0.65,w+0.4,trim);
    box(scene,0,12.05,center,15.5,0.7,w+0.25,tile);
    box(scene,0,3.1,center,15.4,0.32,w,trim);
    box(scene,0,7.4,center,15.5,0.23,w,trim);
    for(let z=a+3;z<b-1;z+=4) {
      for(const x of [-7.65,7.65]) {
        for(const y of [2.0,5.2,9.1]) {
          box(scene,x,y,z,.18,2.05,1.35,trim);
          box(scene,x*1.016,y,z,.17,1.76,1.04,glass);
          box(scene,x*1.033,y,z,.12,1.77,.09,trim);
        }
      }
    }
  }
  const shape=new T.Shape();
  shape.moveTo(-3.26,3.15); shape.absarc(0,3.15,3.26,Math.PI,0,true);
  shape.lineTo(3.26,12.2); shape.lineTo(-3.26,12.2);shape.closePath();
  const geo=new T.ExtrudeGeometry(shape,{depth:15.3,bevelEnabled:false});
  geo.rotateY(Math.PI/2);
  const arch=new T.Mesh(geo,brick[1]);arch.position.x=-7.65;scene.add(arch);
  for(const x of [-7.83,7.83]) {
    const ring=new T.Mesh(new T.RingGeometry(3.26,3.78,30,1,0,Math.PI),new T.MeshStandardMaterial({color:0xf6ddba,side:T.DoubleSide}));
    ring.rotation.y=Math.PI/2;ring.position.set(x,3.15,0);scene.add(ring);
    for(const z of [-3.51,3.51]) box(scene,x,1.58,z,.32,3.16,.5,trim);
  }
  box(scene,0,12.4,0,16.4,.65,9.5,trim);
  for(const z of [-10,10]) {
    box(scene,0,12.9,z,15.7,3.9,6.8,brick[0]);
    box(scene,0,14.95,z,16.2,.55,7.25,tile);
    for(const x of [-7.9,7.9]) box(scene,x,13.1,z,.2,2.0,1.5,glass);
  }
}
function batchWorld(group,pavingGeometry) {
  const batches = new Map();
  group.updateMatrixWorld(true);
  for (const mesh of group.children) {
    mesh.receiveShadow = true;
    mesh.castShadow = (mesh.geometry !== pavingGeometry && mesh.geometry.type !== 'PlaneGeometry')
      && (mesh.position.y > .2 || mesh.geometry.type === 'ExtrudeGeometry');
    const key = [mesh.geometry.id,mesh.material.id,mesh.castShadow].join(':');
    if (!batches.has(key)) batches.set(key,[]);
    batches.get(key).push(mesh);
  }
  for (const meshes of batches.values()) {
    if (meshes.length < 3) continue;
    const first = meshes[0];
    const batch = new T.InstancedMesh(first.geometry,first.material,meshes.length);
    batch.receiveShadow = true;
    batch.castShadow = first.castShadow;
    meshes.forEach((mesh,index)=>batch.setMatrixAt(index,mesh.matrixWorld));
    group.remove(...meshes);
    group.add(batch);
  }
}
export function createWorld(parent) {
  const scene = new T.Group();
  parent.add(scene);
  box(scene,92,-6,0,600,1,450,backdrop);
  scene.add(terrainMesh((x,z)=>{
    const color=campus.greens.some(p=>inside(x,z,p))?garden:grass;
    const dapple=Math.sin(x*.17+z*.11)*Math.cos(z*.24)+.45*Math.sin(x*.81-z*.43);
    return color.clone().multiplyScalar(1+dapple*.09);
  }));
  const paths=[];
  for(const [type,points] of campus.paths)for(let i=1;i<points.length;i++){
    const path=walkway(points[i-1],points[i],type==='service'?5.4:2.6,.07);
    if(path)paths.push(path);
  }
  paths.push(walkway([-63,0],[198,-5],6.6,.10));
  for(let i=1;i<route.length;i++)paths.push(walkway(route[i-1],route[i],3.05,.13));
  const paving=mergeGeometries(paths);paving.computeVertexNormals();
  scene.add(new T.Mesh(paving,sand));

  for(const [name,height,p] of campus.buildings) {
    if(name==='Lovett Hall') continue;
    const first=scene.children.length;
    const isLibrary=name==='Fondren Library';
    const h=isLibrary?17:Math.min(height,20);
    surface(scene,p,brick[2],h+2,-2);
    surface(scene,p,trim,.32,h);
    const minX=Math.min(...p.map(q=>q[0])), maxX=Math.max(...p.map(q=>q[0]));
    const minZ=Math.min(...p.map(q=>q[1])), maxZ=Math.max(...p.map(q=>q[1]));
    if(isLibrary) {
      box(scene,204,2.4,-5,3.4,4.8,13.3,trim);
      box(scene,202.25,2.05,-5,.18,3.6,9.8,glass);
      for(let z=-10;z<=0;z+=2) box(scene,202.08,2.05,z,.24,3.8,.18,trim);
    }
    for(let z=minZ+3;z<maxZ-2;z+=3.4) {
      let x=minX;
      while(x<maxX&&!inside(x,z,p)) x+=.13;
      if(x>=maxX) continue;
      for(let y=isLibrary?7.2:2.8;y<h-1;y+=3.8) {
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
  const avenue = [[-34,-11],[-34,11],[-23,-13],[-23,13],[-14,-13],[-14,13],[20,-17],[20,19],[54,-11],[75,10],[108,9],[125,-17],[158,-13],[184,-15]];
  for(let i=0;i<128;i++) {
    const [x,z]=avenue[i] ?? [-63+270*random(),-82+166*random()];
    const course=route.some(([a,b],idx)=>{
      if(!idx)return false;
      const [c,d]=route[idx-1],dx=a-c,dz=b-d;
      const t=T.MathUtils.clamp(((x-c)*dx+(z-d)*dz)/(dx*dx+dz*dz),0,1);
      return Math.hypot(x-c-dx*t,z-d-dz*t)<5.5;
    });
    if(i>=avenue.length&&(course||Math.abs(z)<6||x>-14&&x<15||obstacles.some(p=>inside(x,z,p))))continue;
    const s=1.05+random()*1.45;
    const base=elevation(x,z);
    box(scene,x,base+1.15*s,z,.43*s,2.4*s,.43*s,bark);
    for(let n=0;n<6;n++) {
      const crown=new T.Mesh(foliage,leaf[(i+n)%leaf.length]);
      crown.position.set(x+Math.cos(n*2.4)*s*1.2,base+(2.42+random())*s,z+Math.sin(n*2.4)*s*1.15);
      crown.scale.set((1.27+random()*.45)*s,(.90+random()*.30)*s,(1.2+random()*.55)*s);crown.rotation.y=random()*7;scene.add(crown);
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
  batchWorld(scene,paving);
}
export function avatar() {
  const group=new T.Group(), coat=material(0x24548b), jeans=material(0x232d40), skin=material(0xd7a17b);
  const left=new T.Group(), right=new T.Group();
  for(const [leg,z] of [[left,-.16],[right,.16]]) {
    leg.position.set(0,.84,z);group.add(leg);
    box(leg,0,-.345,0,.23,.72,.27,jeans);
    box(leg,.045,-.735,0,.38,.16,.29,trim);
  }
  box(group,0,1.17,0,.43,.61,.64,coat);
  box(group,-.25,1.15,0,.16,.47,.39,material(0x9c5237));
  const head=new T.Mesh(new T.SphereGeometry(1,12,8),skin);
  head.position.set(.02,1.72,0);head.scale.set(.175,.205,.168);group.add(head);
  const cap=new T.Mesh(new T.SphereGeometry(1,12,5,0,Math.PI*2,0,Math.PI*.48),jeans);
  cap.position.set(-.012,1.78,0);cap.scale.set(.197,.174,.187);group.add(cap);
  box(group,.17,1.8,0,.19,.035,.31,jeans);
  const arms=[-.36,.36].map(z=>{
    const arm=new T.Group();
    arm.position.set(.015,1.39,z);group.add(arm);
    box(arm,0,-.18,0,.19,.36,.15,coat);
    box(arm,0,-.39,0,.145,.15,.13,skin);
    return arm;
  });
  return {group,left,right,arms};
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
