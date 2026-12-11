import {
  BufferGeometry, CatmullRomCurve3, Color, DataTexture, Float32BufferAttribute,
  Group, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, MeshLambertMaterial,
  Object3D, RepeatWrapping, SRGBColorSpace, Vector3
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { isQuadCypress } from './route-oaks.mjs';
import { treeTileKey } from './tree-tile-grid.mjs';

const up = new Vector3(0,1,0);
const bark = new MeshLambertMaterial({vertexColors:true});
const foliage = new MeshLambertMaterial({vertexColors:true});
const barkColor = new Color(0x908578);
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

function crown(variant, mature, cypress = false) {
  const points = [], colors = [], indices = [], uv = [];
  const meridians = mature ? 28 : 16, parallels = mature ? 10 : 6;
  for (let row=0;row<=parallels;row++) {
    const t = row/parallels*Math.PI;
    const c = Math.cos(t), s = Math.sin(t);
    for (let col=0;col<=meridians;col++) {
      const a = col%meridians/meridians*turn;
      const ripple = Math.sin(a*5+variant) + .38*Math.cos(a*8-t*3+variant);
      const notch = Math.pow(Math.max(0,Math.cos(a*3-variant)),8)*s;
      const shape = cypress ? Math.pow(row/parallels,.60) : 1;
      const reach = shape*s*(1+.13*ripple-.26*notch+.045*Math.sin(a*11+t*5));
      const upper = .60 + .39*Math.pow(Math.max(c,0),.78);
      const lower = .60 - .14*Math.pow(Math.max(-c,0),.42);
      const height = (cypress ? .61+.39*c : c>=0 ? upper : lower)
        + s*(.069*ripple+.036*Math.sin(a*11+t*8+variant));
      points.push(reach*Math.cos(a),height,reach*Math.sin(a));
      uv.push(col/meridians*7,row/parallels*2);
      const light = .79+.34*(1-row/parallels)+.17*Math.sin(a*7+t*23)*s+.13*Math.cos(a*19-t*15);
      colors.push(olive.r*light,olive.g*light,olive.b*light);
      if (row && col) {
        const i = row*(meridians+1)+col;
        const valley = Math.cos((a-Math.PI/meridians)*3-variant) > .95;
        if (!mature || !valley || row < 4 || row > 7) {
          indices.push(i-meridians-2,i-meridians-1,i-1,i-meridians-1,i,i-1);
        }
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
      const radius = .63*width*(1+.095*ridge);
      const point = center.clone().addScaledVector(frames.normals[row],Math.cos(a)*radius)
        .addScaledVector(frames.binormals[row],Math.sin(a)*radius);
      points.push(...point);
      const tint = .87+.14*ridge+.11*Math.cos(a*5-t*3+seed);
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
  const paths = mature ? 5 : 3, sides = mature ? 12 : 9;
  const fork = new Vector3(.021,.19,-.026);
  wood.push(branch([up.clone().multiplyScalar(-.045),new Vector3(-.018,.077,.012),fork,new Vector3(.052,.32,-.032)],
    [.106,.074,.056,.002],7,sides,variant));
  for (let arm=0;arm<paths;arm++) {
    const a = arm*turn/paths + variant*.77;
    const p = (r,y,bend=0) => new Vector3(r*Math.cos(a+bend),y,r*Math.sin(a+bend));
    const dip = (arm+variant)%5===0 ? -.09 : (arm+variant)%3===1 ? -.02 : .07;
    const elbow = p(.37,.33+dip*.56,.22);
    const reach = p(.67,.43+dip,-.12);
    wood.push(branch([fork,p(.15,.27,-.12),elbow,reach,p(.95,.61,.13)],
      [.062,.049,.029,.015,.002],mature ? 8 : 5,sides,variant+arm));
    wood.push(branch([elbow,p(.53,.41,.40),p(.73,.48+dip*.3,.49),p(.83,.60,.54)],
      [.028,.020,.011,.002],5,6,variant-arm));
    if (mature && arm%2===0) wood.push(branch([reach,p(.76,.46+dip,-.30),p(.90,.61,-.39)],
      [.023,.012,.002],4,5,variant+arm+2));
  }
  const trunk = mergeGeometries(wood);
  wood.forEach(geometry => geometry.dispose());
  return [trunk,crown(variant,mature)];
}

function cypressPrototype() {
  const trunk = branch([new Vector3(0,-.03,0),new Vector3(0,.28,0),new Vector3(.02,.76,.01)],
    [.16,.13,.01],5,9,1);
  return [trunk,crown(1,false,true)];
}

export function campusLiveOaks(crowns, elevation) {
  const group = new Group();
  group.name = 'Campus live oaks';
  if (!crowns.length) return group;
  foliage.map ??= leafTexture();
  const prototypes = [false,true].map(mature => [0,1,2].map(variant => liveOakPrototype(variant,mature)));
  const cypress = cypressPrototype();
  const batches = new Map();
  const transform = new Object3D();
  for (const [x,z,height,rx,rz] of crowns) {
    const hash = Math.abs(Math.round(x*1301+z*701));
    const variant = hash%3, mature = Number(Math.max(rx,rz)>=7);
    const isCypress = isQuadCypress([x,z,height]);
    const [wood,leaves] = isCypress ? cypress : prototypes[mature][variant];
    const spread = x>160 && z>12 && z<35 ? .97 : mature ? 1.12 : 1.20;
    const top = isCypress ? height : Math.min(height,Math.max(3.1,1.2*Math.max(rx,rz)),13.1);
    const key = treeTileKey(x*1.5,z*1.5)+':'+(isCypress ? 'cypress' : variant+':'+mature);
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
      mesh.castShadow = material === foliage;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
  return group;
}
