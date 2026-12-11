import { CanvasTexture, RepeatWrapping, SRGBColorSpace, Vector3, Float32BufferAttribute, MeshStandardMaterial } from 'three';
import { onFoundersWalk } from './founders-walk.js';

const patterns = {
  brick: { width:1.44, depth:.8, columns:6, rows:8, mortar:'#9b8471', base:[162,113,92], variation:19, joint:3 },
  stone: { width:3.2, depth:2.4, columns:4, rows:4, mortar:'#ada492', base:[193,184,166], variation:10, joint:2 },
  walk: { width:7.2, depth:7.2, columns:6, rows:6, mortar:'#aaa294', base:[184,178,164], variation:6, joint:2 },
  aggregate: { width:2.8, depth:2.8, columns:1, rows:1, mortar:'#c5b99f', base:[211,199,175], variation:0, joint:0 }
};
patterns.ribbon = patterns.walk;

export function createRoutePaving(renderer) {
  const finishes = new Map();
  function finish(kind) {
    if (finishes.has(kind)) return finishes.get(kind);
    if (kind === 'ribbon') {
      const material = finish('walk').clone();
      material.vertexColors = true;
      finishes.set(kind,material);
      return material;
    }
    const { columns, rows, mortar, base, variation, joint } = patterns[kind];
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ink = canvas.getContext('2d');
    const width = 256 / columns, height = 256 / rows;
    const noise = (x,y) => (Math.sin(x*127.1+y*311.7)*43758.5453 % 1 + 1) % 1;
    ink.fillStyle = mortar;
    ink.fillRect(0,0,256,256);
    for (let row=0; row<rows; row++) {
      for (let col=-1; col<columns; col++) {
        const shift = kind === 'brick' && row % 2 ? width/2 : 0;
        const x = col*width + shift, y = row*height;
        const tone = (noise((col+columns)%columns,row)-.5)*variation;
        ink.fillStyle = `rgb(${base.map(channel => Math.round(channel+tone)).join(' ')})`;
        ink.fillRect(x+joint/2,y+joint/2,width-joint,height-joint);
        if (kind === 'brick') {
          ink.fillStyle = '#f0d9bd35';
          ink.fillRect(x+joint/2,y+joint/2,width-joint,1);
        }
      }
    }
    for (let i=0; i<7500; i++) {
      ink.fillStyle = i%2 ? '#271e1923' : '#fff9ea25';
      ink.fillRect(noise(i,7)*256,noise(i,4)*256,1,1);
    }
    const map = new CanvasTexture(canvas);
    map.wrapS = map.wrapT = RepeatWrapping;
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = Math.min(8,renderer.capabilities.getMaxAnisotropy());
    const material = new MeshStandardMaterial({ map, roughness:.94 });
    finishes.set(kind,material);
    return material;
  }

  function project(geometry, kind, transform = null) {
    const { width, depth } = patterns[kind];
    const position = geometry.attributes.position;
    const uv = new Float32Array(position.count*2);
    const point = new Vector3();
    for (let i=0; i<position.count; i++) {
      point.fromBufferAttribute(position,i);
      if (transform) point.applyMatrix4(transform);
      uv[i*2] = point.x/width;
      uv[i*2+1] = point.z/depth;
    }
    geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  }

  return { finish, project };
}

// The release has unnamed materials. Match the published colors for these
// particular surfaces and leave unrelated materials and future colors alone.
const releasedSurfaces = new Map([
  [0xe5c9a0,'walk'],
  [0xcac5b8,'walk'],
  [0xd5c2a5,'stone'],
  [0xc5aa8a,'stone']
]);

export function finishReleasedPaths(layer, paving) {
  layer.parent.updateMatrixWorld(true);
  layer.traverse(mesh => {
    if (!mesh.isMesh) return;
    const color = mesh.material.color?.getHex();
    if (color === 0x605243) {
      mesh.visible = false;
      return;
    }
    if (color === 0x60626a && mesh.geometry.index) {
      const { index, attributes } = mesh.geometry;
      const center = new Vector3(), point = new Vector3();
      const kept = [];
      for (let i=0;i<index.count;i+=3) {
        center.set(0,0,0);
        for (let j=0;j<3;j++) center.add(point.fromBufferAttribute(attributes.position,index.getX(i+j)));
        center.multiplyScalar(1/3).applyMatrix4(mesh.matrixWorld);
        if (!onFoundersWalk(center.x,center.z,3.03)) kept.push(index.getX(i),index.getX(i+1),index.getX(i+2));
      }
      if (kept.length !== index.count) mesh.geometry.setIndex(kept);
    }
    const kind = releasedSurfaces.get(color);
    if (!kind) return;
    paving.project(mesh.geometry,kind,mesh.matrixWorld);
    mesh.material = paving.finish(kind);
  });
}
