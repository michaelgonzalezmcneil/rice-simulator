import * as T from 'three';
import terrain from './terrain.json';
import { inside } from './geography.js';
import { elevation } from './terrain.js';

const matte = color => new T.MeshStandardMaterial({ color, roughness: .91 });
const limestonePaving = matte(0xd5c2a5);
const warmPaving = matte(0xc5aa8a);
const plantingSoil = matte(0x605243);
const steel = matte(0x494842);
const stone = matte(0xb9ae99);
const wood = matte(0x8d654a);
const canvas = matte(0x823e3b);
const water = new T.MeshStandardMaterial({ color: 0x4a7175, roughness: .27, metalness: .16 });

const plaza = [
  [81,-4], [83,-13], [89,-22], [99,-28], [111,-29], [122,-25],
  [137,-16], [148,-7], [139,1], [121,7], [103,7], [90,3]
];
const axis = [[-63,-2.4],[-8,-2.35],[22,-3.9],[77,-6.1],[137,-9.5],[202,-11.5],
  [202,-5.5],[137,-3.4],[77,.2],[22,2.4],[-8,2.35],[-63,2.4]];
const forecourts = [-25,10].map(z => [[168.5,z-5.3],[194.5,z-5.3],[194.5,z+5.3],[168.5,z+5.3]]);
const beds = [
  [[14,-8],[19,-8],[25,-13],[44,-18],[56,-23],[58,-27],[47,-26],[32,-23],[20,-19],[14,-14]],
  [[15,8],[22,8],[29,12],[42,15],[55,19],[57,22],[49,25],[35,22],[20,17],[15,13]],
  [[85,-31],[101,-37],[117,-36],[129,-31],[141,-25],[143,-21],[134,-22],[120,-29],[104,-32],[91,-29]],
  [[141,13],[151,14],[169,22],[178,28],[173,30],[159,26],[148,23],[138,18]]
];

export function onQuadLandscape(x,z) {
  return [axis, plaza, ...forecourts, ...beds].some(outline => inside(x,z,outline));
}

function clipToEdge(points, [ax,az], [bx,bz]) {
  const side = ([x,z]) => (bx-ax)*(z-az) - (bz-az)*(x-ax);
  const clipped = [];
  for (const [i,current] of points.entries()) {
    const previous = points[(i+points.length-1)%points.length];
    const u = side(previous), v = side(current);
    if ((u>=0)!==(v>=0)) {
      const t = u/(u-v);
      clipped.push([T.MathUtils.lerp(previous[0],current[0],t),T.MathUtils.lerp(previous[1],current[1],t)]);
    }
    if (v>=0) clipped.push(current);
  }
  return clipped;
}

function patch(parent, outline, offset, material) {
  const positions = [];
  const { x: originX, z: originZ, step } = terrain;
  const triangles = T.ShapeUtils.triangulateShape(outline.map(([x,z]) => new T.Vector2(x,z)), []);
  // Clip to the same terrain triangles used by elevation(). This keeps overlapping
  // landscape layers at a consistent height above the ground without jagged seams.
  for (const ids of triangles) {
    const triangle = ids.map(id => outline[id]);
    const xs = triangle.map(([x]) => x), zs = triangle.map(([,z]) => z);
    const startX = originX + Math.floor((Math.min(...xs)-originX)/step)*step;
    const startZ = originZ + Math.floor((Math.min(...zs)-originZ)/step)*step;
    const maxX = Math.max(...xs), maxZ = Math.max(...zs);
    for (let z=startZ;z<maxZ;z+=step)for(let x=startX;x<maxX;x+=step){
      const a = [x,z], b = [x+step,z], c = [x,z+step], d = [x+step,z+step];
      for (const cell of [[a,b,c],[b,d,c]]) {
        let polygon = triangle;
        for (let i=0;i<3;i++) polygon = clipToEdge(polygon,cell[i],cell[(i+1)%3]);
        for (let j=1;j<polygon.length-1;j++){
          const [u,v,w] = [polygon[0],polygon[j],polygon[j+1]];
          const cross = (v[0]-u[0])*(w[1]-u[1]) - (v[1]-u[1])*(w[0]-u[0]);
          if (Math.abs(cross)<1e-4) continue;
          for (const [px,pz] of cross>0 ? [u,w,v] : [u,v,w]) positions.push(px,elevation(px,pz)+offset,pz);
        }
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(geometry, material);
  mesh.receiveShadow = true;
  parent.add(mesh);
}

// A flush course follows the existing edges of the ceremonial walk.
// Join each strip with a shared inset corner so seams follow the mapped bend.
export function addCeremonialEdging(parent, paving) {
  const edgeWidth = .23;
  const points = axis.map(([x,z]) => new T.Vector2(x,z));
  const inward = (a,b) => new T.Vector2(a.y-b.y, b.x-a.x).normalize();
  const inner = points.map((point,i) => {
    const previous = points[(i+points.length-1)%points.length];
    const next = points[(i+1)%points.length];
    const before = inward(previous,point), after = inward(point,next);
    const bisector = before.clone().add(after).normalize();
    return point.clone().addScaledVector(bisector, edgeWidth / bisector.dot(after));
  });
  for (const [i,a] of points.entries()) {
    const j = (i+1)%points.length;
    // The wider brick-and-stone treatment belongs to the Lovett end of the Quad.
    const kind = Math.max(a.x,points[j].x) <= 77 ? 'brick' : 'stone';
    patch(parent,[a,points[j],inner[j],inner[i]].map(point=>point.toArray()),.209,paving.finish(kind));
    paving.project(parent.children.at(-1).geometry,kind);
  }
}

export function addQuadLandscape(parent, box) {
  // Follow the mapped ceremonial axis and the curved edges seen in the 2024 gallery.
  patch(parent, axis, .205, limestonePaving);
  patch(parent, plaza, .175, warmPaving);
  for (const bed of beds) patch(parent, bed, .148, plantingSoil);

  // Low seat walls at the plaza, kept clear of the walking and scooter lines.
  for (const [[ax,az],[bx,bz]] of [
    [[87,-20],[91,-25]],[[93,-26],[99,-29]],[[102,-29],[108,-30]],
    [[116,-29],[122,-27]],[[125,-26],[131,-23]]
  ]) {
    const x=(ax+bx)/2,z=(az+bz)/2;
    box(parent,x,elevation(x,z)+.23,z,Math.hypot(bx-ax,bz-az),.46,.59,stone).rotation.y=-Math.atan2(bz-az,bx-ax);
  }

  // Two open pergolas face the library forecourt.
  for (const [index,z] of [-25,10].entries()) {
    const x = 181.5, length = 23, width = 8.5;
    patch(parent, forecourts[index], .174, warmPaving);
    const base = elevation(x,z);
    for (const side of [-1,1]) {
      const edge = z + side * width / 2;
      box(parent,x,base+3.38,edge,length,.18,.2,steel);
      for (const dx of [-11,-3.66,3.66,11]) {
        box(parent,x+dx,base+1.66,edge,.15,3.45,.15,steel);
      }
    }
    for (let i=0;i<16;i++) {
      box(parent,x-10.8+i*1.44,base+3.49,z,.16,.15,width+.55,steel);
    }
    for (const dx of [-7.3,0,7.3]) box(parent,x+dx,base+3.6,z,5.85,.08,width-.42,canvas);
    for (const dx of [-6, 4.5]) {
      box(parent,x+dx,base+.76,z,4.2,.11,1.15,wood);
      for (const side of [-1,1]) {
        box(parent,x+dx,base+.46,z+side*.91,4.2,.1,.31,wood);
        for (const leg of [-1,1]) {
          box(parent,x+dx+leg*1.62,base+.38,z+side*.43,.11,.76,.11,steel);
          box(parent,x+dx+leg*1.62,base+.22,z+side*.91,.095,.44,.095,steel);
        }
      }
    }
  }
}

export function addDuncanPool(parent, box) {
  const x = -88, z = -276.35, y = elevation(x,z);
  const angle = .039;
  const basin = (u, v, height, width, depth, thickness, finish) => {
    const dx = u * Math.cos(angle) + v * Math.sin(angle);
    const dz = -u * Math.sin(angle) + v * Math.cos(angle);
    box(parent, x + dx, y + height, z + dz, width, thickness, depth, finish).rotation.y = angle;
  };
  basin(0, 0, .09, 24, 2.35, .25, stone);
  basin(0, 0, .227, 23.45, 1.83, .025, water);
  for (const side of [-1, 1]) {
    basin(0, side * 1.043, .265, 24, .26, .16, limestonePaving);
    basin(side * 11.863, 0, .265, .275, 1.83, .16, limestonePaving);
  }
}
