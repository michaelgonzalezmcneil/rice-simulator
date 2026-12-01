import * as T from 'three';
import campus from './campus.json';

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
const grass = material(0x8da858), garden = material(0x779a53);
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
function walk(parent,a,b,width,mat,y=0.03) {
  const [x,z]=a, [u,v]=b;
  const mesh=box(parent,(x+u)/2,y,(z+v)/2,Math.hypot(x-u,z-v)+width*0.65,0.045,width,mat);
  mesh.rotation.y=-Math.atan2(v-z,u-x);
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
function batchWorld(group) {
  const batches = new Map();
  group.updateMatrixWorld(true);
  for (const mesh of group.children) {
    mesh.receiveShadow = true;
    mesh.castShadow = mesh.position.y > .2 || mesh.geometry.type === 'ExtrudeGeometry';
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
  box(scene,92,-.48,0,600,.95,450,grass);
  for(const p of campus.greens) surface(scene,p,garden,0,.012);
  for(const [type,points] of campus.paths) for(let i=1;i<points.length;i++) {
    walk(scene,points[i-1],points[i],type==='service'?5.4:2.6,sand);
  }
  walk(scene,[-63,0],[198,-5],6.6,sand,.044);
  for(const [name,height,p] of campus.buildings) {
    if(name==='Lovett Hall') continue;
    const isLibrary=name==='Fondren Library';
    const h=isLibrary?17:Math.min(height,20);
    surface(scene,p,brick[2],h);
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
  }
  facade(scene);
  for(let i=1;i<route.length;i++) walk(scene,route[i-1],route[i],3.05,sand,.057);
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
    box(scene,x,1.2*s,z,.38*s,2.4*s,.38*s,bark);
    for(let n=0;n<6;n++) {
      const crown=new T.Mesh(foliage,leaf[(i+n)%leaf.length]);
      crown.position.set(x+Math.cos(n*2.4)*s*1.2,(2.42+random())*s,z+Math.sin(n*2.4)*s*1.15);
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
    dummy.position.set(x,.11*size,z);dummy.rotation.set(.25,random()*Math.PI*2,.15);
    dummy.scale.set(size,size,size);dummy.updateMatrix();
    tufts.setMatrixAt(count++,dummy.matrix);
  }
  tufts.count=count;tufts.receiveShadow=true;parent.add(tufts);
  for(const [x,z] of [[20,-6],[56,8],[100,-8],[187,4],[145,11]]) {
    box(scene,x,.54,z,2.2,.17,.58,bark);
    for(const u of [-.8,.8])box(scene,x+u,.25,z,.17,.5,.47,dark);
  }
  batchWorld(scene);
}
export function avatar() {
  const group=new T.Group(), coat=material(0x24548b), jeans=material(0x232d40), skin=material(0xd7a17b);
  const left=new T.Group(), right=new T.Group();
  for(const [leg,x] of [[left,-.18],[right,.18]]) {
    leg.position.set(x,.84,0);group.add(leg);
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
  for(const z of [-.38,.38])box(group,.025,1.18,z,.22,.5,.16,coat);
  return {group,left,right};
}
export function bicycle() {
  const bike=new T.Group(), rubber=material(0x252829), steel=material(0xd5d9cb);
  const tire=new T.TorusGeometry(.39,.065,8,24);
  const wheels=[];
  for(const x of [-.66,.66]) {
    const wheel=new T.Group();wheel.position.set(x,.43,0);bike.add(wheel);wheels.push(wheel);
    wheel.add(new T.Mesh(tire,rubber));
    for(let i=0;i<6;i++)box(wheel,0,0,0,.7,.017,.023,steel).rotation.z=i*Math.PI/6;
  }
  bike.userData.wheels=wheels;
  for(const [ax,ay,bx,by] of [[-.66,.43,-.31,1.02],[-.31,1.02,.46,.98],[.46,.98,0,.46],[0,.46,-.66,.43],[0,.46,-.31,1.02],[.46,.98,.66,.43]]) {
    box(bike,(ax+bx)/2,(ay+by)/2,0,Math.hypot(bx-ax,by-ay),.075,.075,blue).rotation.z=Math.atan2(by-ay,bx-ax);
  }
  box(bike,-.31,1.06,0,.24,.08,.19,rubber);box(bike,.46,1.16,0,.1,.06,.53,steel);
  return bike;
}
