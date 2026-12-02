import {
  BufferAttribute, Color, CylinderGeometry, Group, IcosahedronGeometry,
  Mesh, MeshStandardMaterial, Quaternion, Vector3
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const up = new Vector3(0,1,0);
const bark = new MeshStandardMaterial({color:0x66584a,roughness:.98});
const foliage = new MeshStandardMaterial({vertexColors:true,roughness:.96});

// Each prototype has a low branching crown and exposed scaffold limbs.
// The instance scale comes from the surveyed crown envelope.
export function liveOakPrototype(variant) {
  const wood = [], leaves = [];
  const cluster = new IcosahedronGeometry(1,2);
  function limb(a,b,start,end) {
    const direction = b.clone().sub(a);
    const middle = a.clone().lerp(b,.5);
    const geometry = new CylinderGeometry(end,start,direction.length(),7).toNonIndexed();
    geometry.applyQuaternion(new Quaternion().setFromUnitVectors(up,direction.normalize()));
    geometry.translate(...middle);
    wood.push(geometry);
  }
  const base = new Vector3(0,-.018,0);
  const fork = new Vector3(.07,.31,-.04);
  limb(base,new Vector3(.028,.12,-.01),.085,.043);
  limb(new Vector3(.028,.12,-.01),fork,.043,.03);
  for(let arm=0;arm<5;arm++) {
    const angle = arm*2.399 + variant*.57;
    const low = arm%3===0;
    const spread = low ? .57 : .4;
    const elbow = new Vector3(Math.cos(angle)*spread,low?.43:.59,Math.sin(angle)*spread);
    const rise = new Vector3(Math.cos(angle+.43)*.74,low?.59:.76,Math.sin(angle+.43)*.74);
    limb(fork,elbow,.049,.028);
    limb(elbow,rise,.03,.01);
    for(let twig=0;twig<3;twig++) {
      const bearing = angle + (twig-1)*.82;
      const distance = twig===1 ? .7 : .49;
      const top = new Vector3(Math.cos(bearing)*distance,(low?.61:.79)+.05*twig,Math.sin(bearing)*distance);
      limb(elbow,top,.018,.006);
      const lobe = cluster.clone();
      lobe.rotateY(angle+twig);
      lobe.scale(.30+twig*.023,.13+twig*.021,.32);
      lobe.translate(...top);
      const colors = [];
      const positions = lobe.attributes.position;
      const tint = new Color([0x4a603d,0x596f43,0x64784a][(arm+twig+variant)%3]);
      for(let i=0;i<positions.count;i++) {
        const shade = tint.clone().multiplyScalar(.82 + .22*positions.getY(i));
        colors.push(shade.r,shade.g,shade.b);
      }
      lobe.setAttribute('color',new BufferAttribute(new Float32Array(colors),3));
      leaves.push(lobe);
    }
  }
  cluster.dispose();
  const group = new Group();
  for(const [parts, material] of [[wood,bark],[leaves,foliage]]) {
    group.add(new Mesh(mergeGeometries(parts),material));
    parts.forEach(part=>part.dispose());
  }
  return group;
}
