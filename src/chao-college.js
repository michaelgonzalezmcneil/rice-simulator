import * as T from 'three';
import { addMasonry } from './masonry.js';
import { mergeBuildingMeshes } from './merge-building-meshes.js';
import { addSouthCollege } from './south-colleges.js';

const finish = (color, roughness = .88) => new T.MeshStandardMaterial({ color, roughness });
const sandstoneBrick = finish(0xb99172);
const blondBrick = finish(0xc3a181);
const bandBrick = finish(0xa68065);
const reclaimedBrick = finish(0x9f765a);
const darkGlass = finish(0x35525c, .35);
const brightGlass = finish(0x466067, .38);
const frameMetal = finish(0x303938, .54);
const timber = finish(0x9f7752);
const concrete = finish(0xcac1ae);
const roofCover = finish(0xa9a7a1);
const screenMetal = finish(0x696660);
const foliage = finish(0x687147);
const solarGlass = finish(0x36454c, .49);
for (const material of [sandstoneBrick, blondBrick, bandBrick, reclaimedBrick]) addMasonry(material, true);

const lerp = ([x, z], [xx, zz], t) => [T.MathUtils.lerp(x, xx, t), T.MathUtils.lerp(z, zz, t)];

function clockwise(ring) {
  return ring.reduce((area, [x, z], i) => {
    const [u, v] = ring[(i + 1) % ring.length];
    return area + x * v - u * z;
  }, 0) < 0;
}

function edgeFrame(a, b) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const dx = (b[0] - a[0]) / length, dz = (b[1] - a[1]) / length;
  return {
    length,
    angle: -Math.atan2(dz, dx),
    point: (u, d = 0) => [a[0] + dx * u - dz * d, a[1] + dz * u + dx * d],
  };
}

function edgeAt(ring, index) {
  const first = ring[index], second = ring[(index + 1) % ring.length];
  return clockwise(ring) ? edgeFrame(first, second) : edgeFrame(second, first);
}

function member(group, box, edge, from, to, bottom, top, offset, depth, material) {
  const [x, z] = edge.point((from + to) / 2, offset);
  box(group, x, (bottom + top) / 2, z, to - from, top - bottom, depth, material)
    .rotation.y = edge.angle;
}

function meshAt(group, edge, geometry, material, offset) {
  const mesh = new T.Mesh(geometry, material);
  const [x, z] = edge.point(0, offset);
  mesh.position.set(x, 0, z);
  mesh.rotation.y = edge.angle;
  group.add(mesh);
}

// Use actual masonry reveals rather than placing colored planes over a solid wall.
function outline(path, left, right, bottom, top, radius = 0) {
  path.moveTo(left, bottom);
  path.lineTo(right, bottom);
  path.lineTo(right, top - radius);
  if (radius) {
    const center = (left + right) / 2;
    path.absellipse(center, top - radius, (right - left) / 2, radius, 0, Math.PI, false, 0);
  } else {
    path.lineTo(left, top);
  }
  path.closePath();
  return path;
}

function facade(group, box, edge, bottom, top, openings, material, thickness) {
  const shell = outline(new T.Shape(), 0, edge.length, bottom, top);
  for (const window of openings) {
    const { u, width, sill, head, arch, entry } = window;
    const left = u - width / 2, right = u + width / 2;
    shell.holes.push(outline(new T.Path(), left, right, sill, head, arch));
    const glassShape = outline(new T.Shape(), left, right, sill, head, arch);
    const pane = new T.ShapeGeometry(glassShape, 6);
    meshAt(group, edge, pane, entry ? brightGlass : darkGlass, -thickness + .035);
    member(group, box, edge, left - .06, right + .06, sill - .08, sill + .032,
      -.07, .26, entry ? concrete : bandBrick);
    if (entry || width > 1.05) {
      member(group, box, edge, u - .027, u + .027, sill, head - arch * .1,
        -thickness + .066, .08, frameMetal);
    }
    if (entry) {
      const transom = head - arch;
      member(group, box, edge, left, right, transom - .025, transom + .025,
        -thickness + .065, .078, frameMetal);
      if (sill < .4) {
        for (const side of [-1, 1]) {
          const handle = u + side * .18;
          member(group, box, edge, handle - .02, handle + .02, 1.02, 1.35,
            -thickness + .114, .071, screenMetal);
        }
      }
    }
  }
  const wall = new T.ExtrudeGeometry(shell, { depth: thickness, bevelEnabled: false, curveSegments: 6 });
  meshAt(group, edge, wall, material, -thickness);
}

function residentialWing(group, box, surface, ring, podium, roofY, floors, material, softenedArches) {
  const eave = roofY - .39;
  surface(group, ring, roofCover, .17, eave - .12);
  const pitch = (eave - podium) / floors;
  for (let i = 0; i < ring.length; i++) {
    const edge = edgeAt(ring, i);
    const { length } = edge;
    const corner = .73;
    const bays = length > 4.2 ? Math.max(1, Math.round((length - 2 * corner) / 2.82)) : 0;
    const bayWidth = bays ? (length - 2 * corner) / bays : 0;
    const openings = [];
    for (let floor = 0; floor < floors; floor++) {
      const y = podium + pitch * floor;
      for (let bay = 0; bay < bays; bay++) {
        const u = corner + (bay + .5) * bayWidth;
        const arch = softenedArches || floor === floors - 1 ? .37 : 0;
        openings.push({ u, width: Math.min(1.36, bayWidth * .6),
          sill: y + pitch * .22, head: y + pitch * .84, arch });
      }
      if (floor > 0 && length > 8) {
        member(group, box, edge, 0, length, y - .09, y + .055, .011, .10, bandBrick);
      }
    }
    facade(group, box, edge, podium - .015, eave, openings, material, .36);
    member(group, box, edge, 0, length, eave - .04, roofY, -.09, .31, material);
    member(group, box, edge, 0, length, roofY - .025, roofY + .045, -.09, .35, concrete);
  }
}

function podium(group, box, edge, y, index) {
  const { length } = edge;
  const centralArch = index === 4;
  const coveredGallery = index === 6;
  const frontage = centralArch || coveredGallery;
  const openings = [];
  if (frontage) {
    const start = centralArch ? 1.56 : 1.32;
    const bays = centralArch ? 5 : 6;
    const stride = (length - 2 * start) / bays;
    for (let bay = 0; bay < bays; bay++) {
      const main = centralArch && bay === 2;
      openings.push({ u: start + (bay + .5) * stride,
        width: Math.min(main ? 4.25 : 3.4, stride * .76),
        sill: main ? .23 : .52, head: main ? 4.88 : 4.43,
        arch: main ? 1.35 : 1.02, entry: true });
    }
  } else if (length >= 5.5) {
    const bays = Math.round((length - 1.25) / 4.4);
    if (bays > 0) {
      const stride = (length - 1.25) / bays;
      for (let bay = 0; bay < bays; bay++) {
        openings.push({ u: .625 + (bay + .5) * stride, width: Math.min(2.25, stride * .55),
          sill: 1.01, head: 3.72, arch: .25, entry: true });
      }
    }
  }
  facade(group, box, edge, -.52, y, openings, frontage ? reclaimedBrick : sandstoneBrick,
    frontage ? .82 : .40);
  if (frontage) {
    member(group, box, edge, 0, length, y - .18, y, .02, .31, bandBrick);
    member(group, box, edge, 0, length, -.14, .07, .01, .24, concrete);
  }
  if (centralArch) {
    const u = length / 2;
    for (let step = 0; step < 3; step++) {
      const depth = (3 - step) * .32 + .69;
      member(group, box, edge, u - 3.3, u + 3.3, -.11, .073 + step * .074,
        depth / 2 - .72, depth, concrete);
    }
  }
}

function terrace(group, box, edge, y) {
  const { length } = edge;
  member(group, box, edge, .19, length - .19, y, y + .24, -.12, .24, bandBrick);
  member(group, box, edge, .22, length - .22, y + 1.01, y + 1.06, -.14, .07, frameMetal);
  const posts = Math.ceil((length - .50) / 1.4);
  for (let i = 0; i <= posts; i++) {
    const u = .25 + (length - .50) * i / posts;
    member(group, box, edge, u - .027, u + .027, y + .15, y + 1.02, -.14, .063, frameMetal);
  }
  // The low roof opens to planting beds and timber seating above the commons.
  for (const fraction of [.19, .48, .78]) {
    const u = length * fraction;
    member(group, box, edge, u - 1.68, u + 1.68, y, y + .48, -1.24, 1.10, concrete);
    member(group, box, edge, u - 1.56, u + 1.56, y + .44, y + .67, -1.24, .92, foliage);
    for (const slat of [-.14, 0, .14]) {
      member(group, box, edge, u - 1.54, u + 1.54, y + .39, y + .48, -1.92 + slat, .112, timber);
    }
    for (let block = -2; block <= 2; block++) {
      const start = u + block * .58 - .23;
      const crown = y + (block % 2 === 0 ? .87 : .77);
      member(group, box, edge, start, start + .46, y + .61, crown, -1.24, .68, foliage);
    }
  }
}

function roofServices(group, box, eave, y, position, width) {
  member(group, box, eave, position - width / 2, position + width / 2,
    y, y + 2.2, -5.7, 4.3, screenMetal);
  for (let row = 0; row < 2; row++) {
    for (let panel = 0; panel < 6; panel++) {
      const u = position - 3.0 + panel * 1.02;
      member(group, box, eave, u, u + .93, y + .05, y + .13,
        -10 - row * 1.27, 1.15, solarGlass);
    }
  }
}

function modelChao(group, shell, box, surface) {
  const [farEnd, setback, elbow, north, south, towerEnd, joint, wingEnd, extension] = shell;
  const split = lerp(north, elbow, .653);
  const deckY = 5.58;
  const annex = [joint, wingEnd, extension];
  const front = edgeFrame(joint, extension);
  // Set the short wing slightly back so the podium roof reads as an open terrace.
  const inward = [Math.sin(front.angle), Math.cos(front.angle)].map(n => -n * 3.6);
  const inset = ([x, z]) => [x + inward[0], z + inward[1]];
  const upperJoint = lerp(joint, split, .18);
  const tall = [north, split, joint, towerEnd, south];
  const short = [split, elbow, setback, farEnd, inset(extension), inset(wingEnd), upperJoint];
  surface(group, shell, concrete, .15, deckY - .15);
  for (let i = 0; i < shell.length; i++) podium(group, box, edgeAt(shell, i), deckY, i);
  residentialWing(group, box, surface, tall, deckY, 36.9, 9, sandstoneBrick, false);
  residentialWing(group, box, surface, short, deckY, 19.2, 4, blondBrick, true);
  for (let i = 0; i < annex.length - 1; i++) {
    const a = annex[i], b = annex[i + 1];
    const edge = clockwise(shell) ? edgeFrame(a, b) : edgeFrame(b, a);
    if (edge.length > 8) terrace(group, box, edge, deckY);
  }
  const tallFace = edgeAt(tall, 3);
  const shortFace = edgeAt(short, 5);
  roofServices(group, box, tallFace, 36.56, tallFace.length * .5, 8.3);
  roofServices(group, box, shortFace, 18.86, shortFace.length * .55, 6.5);
}

const sportBlue = finish(0x426582);
const courtLine = finish(0xe5ded2);
const fence = finish(0x3a4852);
const fenceMesh = new T.MeshStandardMaterial({
  color: 0x3a4852, transparent: true, opacity: .19, depthWrite: false, side: T.DoubleSide,
});

function addSkyQuad(group, shell, box) {
  // The shared Servery already supplies the slab, canopy and glazing below.
  const court = edgeAt(shell, 2);
  const u = court.length * .52, offset = -8.6, y = 5.62;
  const halfLength = 6.70, halfWidth = 3.05;
  member(group, box, court, u - halfLength - .85, u + halfLength + .85,
    y - .01, y + .06, offset, 2 * (halfWidth + .71), sportBlue);
  for (const side of [-1, 1]) {
    const edge = offset + side * halfWidth;
    member(group, box, court, u - halfLength, u + halfLength, y + .06, y + .071,
      edge, .054, courtLine);
    for (const mark of [2.13, halfLength]) {
      member(group, box, court, u + side * mark - .026, u + side * mark + .026,
        y + .06, y + .071, offset, 2 * halfWidth, courtLine);
    }
    member(group, box, court, u + side * 2.13, u + side * halfLength,
      y + .06, y + .071, offset, .054, courtLine);
    const fenceEdge = offset + side * (halfWidth + .50);
    for (const p of [-7.35, -3.65, 0, 3.65, 7.35]) {
      member(group, box, court, u + p - .048, u + p + .048,
        y + .05, y + 2.25, fenceEdge, .096, fence);
    }
    member(group, box, court, u - 7.35, u + 7.35, y + 2.18, y + 2.25, fenceEdge, .07, fence);
    member(group, box, court, u - 7.35, u + 7.35, y + .19, y + 2.19, fenceEdge, .018, fenceMesh);
    const end = u + side * 7.35;
    member(group, box, court, end - .039, end + .039,
      y + 2.18, y + 2.25, offset, 2 * halfWidth + 1, fence);
    member(group, box, court, end - .010, end + .010,
      y + .19, y + 2.19, offset, 2 * halfWidth + 1, fenceMesh);
  }
  member(group, box, court, u - .024, u + .024, y + .18, y + .92, offset, 2 * halfWidth, fenceMesh);
  member(group, box, court, u - .045, u + .045, y + .905, y + .925, offset, 2 * halfWidth, courtLine);
}

export function addChaoCollege(scene, name, shell, height, box, surface, roof, holes) {
  if (shell.length !== 9 || (name !== 'Chao College' && name !== 'South Main Servery')) return false;
  if (name === 'Chao College' && shell[0][0] !== 409.27) return false;
  if (name === 'South Main Servery' && shell[0][0] !== 341.85) return false;
  const group = new T.Group();
  if (name === 'Chao College') modelChao(group, shell, box, surface);
  else {
    addSouthCollege(group, name, shell, box, surface);
    surface(group, shell, concrete, 1.5, -1.5, holes);
    addSkyQuad(group, shell, box);
  }
  mergeBuildingMeshes(group, scene);
  return true;
}
