import {
  BufferGeometry, CatmullRomCurve3, Color, DataTexture, Float32BufferAttribute,
  Group, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial,
  Object3D, RepeatWrapping, SRGBColorSpace, Vector3
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { treeTileKey } from './tree-tile-grid.mjs';

const up = new Vector3(0,1,0);
const bark = new MeshStandardMaterial({vertexColors:true,roughness:.98});
const foliage = new MeshStandardMaterial({vertexColors:true,roughness:.96});
const barkColor = new Color(0x7b7060);
const olive = new Color(0x5b6a3c);
const turn = 2*Math.PI;

function leafTexture() {
  const side = 128;
  const pixels = new Uint8Array(side*side*4).fill(255);
  let state = 19435;
  const random = () => ((state = (Math.imul(state,1664525)+1013904223)>>>0) / 2**32);
  for (let leaf=0;leaf<5200;leaf++) {
    const x = Math.floor(random()*side), y = Math.floor(random()*side);
    const tilt = random()<.5 ? -1 : 1, shade = Math.round(153+random()*102);
    for (const [u,v] of [[0,0],[1,0],[1,tilt],[2,tilt]]) {
      const i = (((y+v+side)%side)*side+(x+u)%side)*4;
      pixels.set([shade,shade,Math.round(shade*.96),255],i);
    }
  }
  const texture = new DataTexture(pixels,side,side);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function coloredGeometry(points, colors, indices, uv) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(points,3));
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
  if (uv) geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function crown(variant, mature) {
  const points = [], colors = [], indices = [], uv = [];
  const meridians = mature ? 40 : 24, parallels = mature ? 14 : 9;
  for (let row=0;row<=parallels;row++) {
    const t = row/parallels*Math.PI;
    const c = Math.cos(t), s = Math.sin(t);
    for (let col=0;col<=meridians;col++) {
      const a = col%meridians/meridians*turn;
      const ripple = Math.sin(a*5+variant) + .55*Math.cos(a*9-t*3+variant);
      const reach = s*(1+.10*ripple+.036*Math.sin(a*17+t*5));
      const upper = .60 + .39*Math.pow(Math.max(c,0),.78);
      const lower = .60 - .14*Math.pow(Math.max(-c,0),.42);
      const height = (c>=0 ? upper : lower) + s*(.041*ripple+.025*Math.sin(a*13+t*8+variant));
      points.push(reach*Math.cos(a),height,reach*Math.sin(a));
      uv.push(col/meridians*7,row/parallels*2);
      const light = .79+.34*(1-row/parallels)+.17*Math.sin(a*7+t*23)*s+.13*Math.cos(a*19-t*15);
      colors.push(olive.r*light,olive.g*light,olive.b*light);
      if (row && col) {
        const i = row*(meridians+1)+col;
        indices.push(i-meridians-2,i-meridians-1,i-1,i-meridians-1,i,i-1);
      }
    }
  }
  return coloredGeometry(points,colors,indices,uv);
}

function branch(guide, widths, lengthSteps, sides, seed) {
  const centerline = new CatmullRomCurve3(guide);
  const frames = centerline.computeFrenetFrames(lengthSteps,false);
  const points = [], colors = [], indices = [];
  for (let row=0;row<=lengthSteps;row++) {
    const t = row/lengthSteps;
    const center = centerline.getPointAt(t);
    const u = t*(widths.length-1), i = Math.min(widths.length-2,Math.floor(u));
    const width = widths[i]+(widths[i+1]-widths[i])*(u-i);
    for (let col=0;col<sides;col++) {
      const a = col/sides*turn;
      const ridge = Math.sin(a*3+seed+t*1.4);
      const radius = width*(1+.16*ridge);
      const point = center.clone().addScaledVector(frames.normals[row],Math.cos(a)*radius)
        .addScaledVector(frames.binormals[row],Math.sin(a)*radius);
      points.push(...point);
      const tint = .82+.15*ridge+.12*Math.cos(col*2.4+seed);
      colors.push(barkColor.r*tint,barkColor.g*tint,barkColor.b*tint);
      if (row) {
        const a = (row-1)*sides+col;
        const b = (row-1)*sides+(col+1)%sides;
        indices.push(a,b,a+sides,b,b+sides,a+sides);
      }
    }
  }
  return coloredGeometry(points,colors,indices);
}

function liveOakPrototype(variant, mature) {
  const wood = [];
  const paths = mature ? 5 : 4, sides = mature ? 9 : 7;
  const fork = new Vector3(.021,.19,-.026);
  wood.push(branch([up.clone().multiplyScalar(-.045),new Vector3(-.018,.077,.012),fork,new Vector3(.052,.32,-.032)],
    [.106,.079,.064,.003],10,sides,variant));
  for (let arm=0;arm<paths;arm++) {
    const a = arm*turn/paths + variant*.77;
    const p = (r,y,bend=0) => new Vector3(r*Math.cos(a+bend),y,r*Math.sin(a+bend));
    const dip = (arm+variant)%5===0 ? -.09 : (arm+variant)%3===1 ? -.02 : .07;
    const elbow = p(.37,.33+dip*.56,.22);
    const reach = p(.67,.43+dip,-.12);
    wood.push(branch([fork,p(.15,.27,-.12),elbow,reach,p(.95,.61,.13)],
      [.062,.052,.033,.021,.003],mature ? 12 : 9,sides,variant+arm));
    wood.push(branch([elbow,p(.53,.41,.40),p(.73,.48+dip*.3,.49),p(.83,.60,.54)],
      [.028,.021,.014,.002],7,6,variant-arm));
    if (mature) wood.push(branch([reach,p(.76,.46+dip,-.30),p(.90,.61,-.39)],
      [.023,.014,.002],6,6,variant+arm+2));
  }
  const trunk = mergeGeometries(wood);
  wood.forEach(geometry => geometry.dispose());
  return [trunk,crown(variant,mature)];
}

export function campusLiveOaks(crowns, elevation) {
  const group = new Group();
  group.name = 'Campus live oaks';
  if (!crowns.length) return group;
  foliage.map ??= leafTexture();
  const prototypes = [false,true].map(mature => [0,1,2].map(variant => liveOakPrototype(variant,mature)));
  const batches = new Map();
  const transform = new Object3D();
  for (const [x,z,height,rx,rz] of crowns) {
    const hash = Math.abs(Math.round(x*1301+z*701));
    const variant = hash%3, mature = Number(Math.max(rx,rz)>=7);
    const [wood,leaves] = prototypes[mature][variant];
    const spread = x>160 && z>12 && z<35 ? .97 : mature ? 1.12 : 1.20;
    const top = Math.min(height,1.2*Math.max(rx,rz),13.1);
    const key = treeTileKey(x*2,z*2)+':'+variant+':'+mature;
    if (!batches.has(key)) batches.set(key,{wood,leaves,matrices:[]});
    transform.position.set(x,elevation(x,z),z);
    transform.scale.set(spread*rx,top,spread*rz);
    transform.updateMatrix();
    batches.get(key).matrices.push(transform.matrix.clone());
  }
  for (const {wood,leaves,matrices} of batches.values()) {
    for (const [geometry,material] of [[wood,bark],[leaves,foliage]]) {
      const mesh = new InstancedMesh(geometry,material,matrices.length);
      matrices.forEach((matrix,index) => mesh.setMatrixAt(index,matrix));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
  return group;
}
