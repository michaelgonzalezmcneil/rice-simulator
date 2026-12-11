import {
  BufferAttribute, Color, CylinderGeometry, Group, IcosahedronGeometry,
  InstancedMesh, MeshStandardMaterial, Object3D, Quaternion, Vector3
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { treeTileKey } from './tree-tile-grid.mjs';

const up = new Vector3(0,1,0);
const bark = new MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.98});
const foliage = new MeshStandardMaterial({vertexColors:true,roughness:.96});
const barkColor = new Color(0x635a4e);
const greens = [0x425a34,0x4c633a,0x536b3d,0x5b7343].map(color => new Color(color));

function tint(geometry, color, shadeAt) {
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  for (let i = 0; i < positions.count; i++) {
    const shade = shadeAt(positions.getX(i), positions.getY(i), positions.getZ(i));
    colors.set([color.r * shade, color.g * shade, color.b * shade], i * 3);
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
}

// Each prototype has a low branching crown and exposed scaffold limbs.
// The instance scale comes from the surveyed crown envelope.
function liveOakPrototype(variant, detail) {
  const wood = [], leaves = [];
  const cluster = new IcosahedronGeometry(1,detail);
  function lobe(at, angle, radius, depth, index) {
    const geometry = cluster.clone();
    tint(geometry, greens[index % greens.length], (x,y,z) =>
      .78 + .23 * y + .16 * Math.sin(x * 13 + z * 17 + index));
    const points = geometry.attributes.position;
    for (let i=0;i<points.count;i++) {
      const x=points.getX(i), y=points.getY(i), z=points.getZ(i);
      const r = 1 + .14*Math.sin(x*9+z*5+index)*Math.cos(y*8-z*7);
      points.setXYZ(i,x*r,y*r,z*r);
    }
    geometry.scale(radius * (1 + .13 * Math.sin(index)), depth, radius * .77);
    geometry.rotateY(angle);
    geometry.translate(...at);
    leaves.push(geometry);
  }
  function limb(a,b,start,end) {
    const direction = b.clone().sub(a);
    const middle = a.clone().lerp(b,.5);
    const geometry = new CylinderGeometry(end,start,direction.length()+.8*(start+end),7).toNonIndexed();
    tint(geometry, barkColor, (x,y,z) => .87 + .19 * Math.sin(Math.atan2(z,x) * 3 + variant));
    geometry.applyQuaternion(new Quaternion().setFromUnitVectors(up,direction.normalize()));
    geometry.translate(...middle);
    wood.push(geometry);
  }
  const base = new Vector3(0,-.018,0);
  const fork = new Vector3(.07,.29,-.04);
  const trunk = new Vector3(-.025,.13,-.015);
  limb(base,trunk,.083,.053);
  limb(trunk,fork,.055,.039);
  lobe(new Vector3(.03,.79,0), variant, .38, .22, variant + 1);
  lobe(new Vector3(-.16,.69,.16), variant, .35, .21, variant + 2);
  for(let arm=0;arm<5;arm++) {
    const angle = arm*2.399 + variant*.57;
    const low = arm%3!==1;
    const spread = low ? .52 : .34;
    const elbow = new Vector3(Math.cos(angle)*spread,low?.41:.64,Math.sin(angle)*spread);
    const rise = new Vector3(Math.cos(angle+.34)*.69,low?.49:.78,Math.sin(angle+.34)*.69);
    limb(fork,elbow,.049,.028);
    limb(elbow,rise,.03,.01);
    for(let twig=0;twig<3;twig++) {
      const bearing = angle + (twig-1)*.61;
      const distance = twig===1 ? .81 : .60;
      const top = new Vector3(Math.cos(bearing)*distance,(low?.62:.79)+.047*twig,Math.sin(bearing)*distance);
      limb(twig === 1 ? rise : elbow,top,.016,.004);
      lobe(top, bearing, .31 + .043 * Math.sin(arm + twig + variant), .15 + .025 * twig, arm + twig + variant);
      if (twig !== 1) {
        top.x += Math.cos(bearing + .9) * .22;
        top.z += Math.sin(bearing + .9) * .22;
        top.y += .1;
        lobe(top, bearing + 1.5, .21, .12, arm + twig + variant + 1);
      }
    }
  }
  cluster.dispose();
  return [wood, leaves].map(parts => {
    const geometry = mergeGeometries(parts);
    parts.forEach(part=>part.dispose());
    geometry.computeBoundingBox();
    return geometry;
  });
}

export function campusLiveOaks(crowns, elevation) {
  const group = new Group();
  group.name = 'Campus live oaks';
  if (!crowns.length) return group;
  const prototypes = [0,1].map(detail => [0,1,2].map(variant => liveOakPrototype(variant,detail)));
  const batches = new Map();
  const transform = new Object3D();
  for (const [x,z,height,rx,rz] of crowns) {
    const hash = Math.abs(Math.round(x*1301 + z*701));
    const variant = hash % prototypes[0].length;
    const mature = Number(Math.min(rx,rz)>=5);
    const [wood, leaves] = prototypes[mature][variant];
    const { min, max } = leaves.boundingBox;
    const width = Math.max(max.x,-min.x)*2;
    const depth = Math.max(max.z,-min.z)*2;
    const spread = mature ? 1 : 1.26;
    const key = treeTileKey(x*2,z*2) + ':' + variant + ':' + mature;
    if (!batches.has(key)) batches.set(key,{wood,leaves,matrices:[]});
    transform.position.set(x,elevation(x,z),z);
    transform.scale.set(spread*2*rx/width,height/max.y,spread*2*rz/depth);
    transform.updateMatrix();
    batches.get(key).matrices.push(transform.matrix.clone());
  }
  for (const {wood,leaves,matrices} of batches.values()) {
    for (const [geometry, material] of [[wood,bark],[leaves,foliage]]) {
      const mesh = new InstancedMesh(geometry,material,matrices.length);
      matrices.forEach((matrix,index) => mesh.setMatrixAt(index,matrix));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
  return group;
}
