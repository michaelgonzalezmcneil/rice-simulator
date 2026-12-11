import * as T from 'three';
import { addClayTile, addLimestone, addMasonry } from './masonry.js';
import { mergeBuildingMeshes } from './merge-building-meshes.js';

const finish = (color, roughness = .87) => new T.MeshStandardMaterial({ color, roughness });
const oldBrick = finish(0xad7966);
const newBrick = finish(0xa56e5f);
const lightBrick = finish(0xc1927a);
const lime = finish(0xd9c9b2);
const plaster = finish(0xe2d7c5);
const roofTile = finish(0x94574b);
const membrane = finish(0xb8b7ad);
const slate = finish(0x665e54);
const bronze = finish(0x4a4841);
const glass = finish(0x485c63, .36);
const timber = finish(0xad835e);
const mosaic = [0x325766, 0x437472, 0x698885, 0x91a290, 0xcaab7c].map(color => finish(color, .47));
for (const material of [oldBrick, newBrick, lightBrick]) addMasonry(material, true);
addLimestone(lime);
addClayTile(roofTile);

const disc = new T.CylinderGeometry(.5, .5, 1, 14);
const between = ([ax, az], [bx, bz], t) => [T.MathUtils.lerp(ax, bx, t), T.MathUtils.lerp(az, bz, t)];

function edge(a, b) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const tx = (b[0] - a[0]) / length, tz = (b[1] - a[1]) / length;
  return {
    length, yaw: -Math.atan2(tz, tx),
    point: (u, d = 0) => [a[0] + tx * u - tz * d, a[1] + tz * u + tx * d],
    station: x => (x - a[0]) / tx,
  };
}

function detail(group, box, face, u, y, depth, width, height, thickness, material) {
  const [x, z] = face.point(u, depth);
  box(group, x, y, z, width, height, thickness, material).rotation.y = face.yaw;
}

function mount(group, face, geometry, material, depth = 0) {
  const mesh = new T.Mesh(geometry, material);
  const [x, z] = face.point(0, depth);
  mesh.position.set(x, 0, z);
  mesh.rotation.y = face.yaw;
  group.add(mesh);
}

function profile(shape, slot, margin = 0) {
  const { u, width, bottom, head, arch = 0 } = slot;
  const half = width / 2 + margin;
  shape.moveTo(u - half, bottom - margin);
  shape.lineTo(u - half, head + (arch ? 0 : margin));
  if (arch) shape.absellipse(u, head, half, arch + margin, Math.PI, 0, true, 0);
  else shape.lineTo(u + half, head + margin);
  shape.lineTo(u + half, bottom - margin);
  shape.closePath();
  return shape;
}

function rim(group, face, slot, margin, material, depth = .01) {
  const shape = profile(new T.Shape(), slot, margin);
  shape.holes.push(profile(new T.Path(), slot));
  mount(group, face, new T.ExtrudeGeometry(shape, {
    depth: .062, bevelEnabled: false, curveSegments: 9,
  }), material, depth);
}

function wall(group, box, face, height, material, windows, passages = [], terraced = []) {
  const inset = .39;
  const shell = new T.Shape([
    new T.Vector2(0, -.54), new T.Vector2(face.length, -.54),
    new T.Vector2(face.length, height), new T.Vector2(0, height),
  ]);
  for (const slot of [...windows, ...passages, ...terraced]) {
    shell.holes.push(profile(new T.Path(), slot));
  }
  mount(group, face, new T.ExtrudeGeometry(shell, { depth: inset, bevelEnabled: false, curveSegments: 9 }),
    material, -inset);
  const standard = windows.filter(slot => !slot.recess);
  if (standard.length) {
    mount(group, face, new T.ShapeGeometry(standard.map(slot => profile(new T.Shape(), slot, .01)), 9),
      glass, -inset - .035);
  }
  for (const slot of windows) {
    const { u, width, bottom, head, arch = 0, recess = inset } = slot;
    rim(group, face, slot, slot.casing ?? .078, slot.stone ?? lime);
    detail(group, box, face, u, bottom - .065, .045, width + .23, .13, .28, slot.stone ?? lime);
    if (slot.recess) {
      const depth = recess - inset;
      const middle = -(recess + inset) / 2;
      mount(group, face, new T.ShapeGeometry(profile(new T.Shape(), slot, .022), 9), glass, -recess);
      detail(group, box, face, u, bottom - .052, middle, width + .10, .12, depth + .06, lime);
      detail(group, box, face, u, head + arch + .07, middle, width + .10, .14, depth + .06, oldBrick);
      for (const side of [-1, 1]) {
        detail(group, box, face, u + side * (width + .08) / 2, (head + arch + bottom) / 2,
          middle, .12, head + arch - bottom + .04, depth + .055, oldBrick);
      }
    }
    if (slot.mullion) {
      detail(group, box, face, u, (head + bottom) / 2, -recess + .03, .043, head - bottom, .06, bronze);
      detail(group, box, face, u, head - .29, -recess + .03, width, .055, .065, bronze);
    }
    if (slot.tiles) {
      const mint = [mosaic[1], mosaic[2], mosaic[3], lightBrick];
      const count = Math.max(4, Math.round(width / .19));
      for (let i = 0; i < count; i++) {
        detail(group, box, face, u + ((i + .5) / count - .5) * width,
          bottom - .26, .018, width / count - .012, .23, .047, mint[i % mint.length]);
      }
    }
    if (arch && slot.disc) {
      const element = new T.Mesh(disc, slot.disc);
      const [x, z] = face.point(u, .04);
      element.position.set(x, head + arch + .30, z);
      element.rotation.order = 'YXZ';
      element.rotation.set(Math.PI / 2, face.yaw, 0);
      element.scale.set(.34, .07, .34);
      group.add(element);
    }
  }
}

const opening = (u, width, bottom, head, options = {}) => ({u, width, bottom, head, ...options});

function bays(length, spacing, margin) {
  const span = length - margin * 2;
  if (span < 1.4) return [];
  const count = Math.max(1, Math.round(span / spacing));
  return Array.from({ length: count }, (_, index) => margin + span * (index + .5) / count);
}

function sideAtX(a, b, x) {
  return between(a, b, (x - a[0]) / (b[0] - a[0]));
}

function clipX(ring, x, keep) {
  const section = [];
  for (const [i, a] of ring.entries()) {
    const b = ring[(i + 1) % ring.length];
    if (keep * (a[0] - x) >= 0) section.push(a);
    if ((a[0] - x) * (b[0] - x) < 0) section.push(sideAtX(a, b, x));
  }
  return section;
}

function joinFace(group, box, ring, x, low, high, material) {
  const hits = ring.flatMap((a, i) => {
    const b = ring[(i + 1) % ring.length];
    return (a[0] - x) * (b[0] - x) < 0 ? [sideAtX(a, b, x)[1]] : [];
  });
  const zMin = Math.min(...hits), zMax = Math.max(...hits);
  box(group, x, (high + low) / 2, (zMin + zMax) / 2, .32, high - low, zMax - zMin, material);
}

function roofEdges(group, box, face, y, finish = lime) {
  detail(group, box, face, face.length / 2, y - .08, .04, face.length + .17, .18, .27, finish);
}

function roofHip(group, corners, y) {
  const [a, b, c, d] = corners;
  const middleA = between(a, d, .5), middleB = between(b, c, .5);
  const ridgeA = between(middleA, middleB, .12), ridgeB = between(middleA, middleB, .88);
  const [a0, b0, c0, d0] = corners.map(([x, z]) => [x, y, z]);
  const r0 = [ridgeA[0], y + 2.55, ridgeA[1]], r1 = [ridgeB[0], y + 2.55, ridgeB[1]];
  const coords = [a0, b0, r1, a0, r1, r0, b0, c0, r1, c0, d0, r0, c0, r0, r1, d0, a0, r0];
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(coords.flat(), 3));
  geometry.computeVertexNormals();
  group.add(new T.Mesh(geometry, roofTile));
}

function oldWing(group, box, surface, ring) {
  const corners = [ring[0], sideAtX(ring[0], ring[3], 393.75),
    sideAtX(ring[11], ring[10], 393.75), ring[11]];
  const eave = 10.37, towerTop = 16.22, towerStart = 393.75;
  const ordered = [ring[0], ring[3], ring[5], ring[6], ring[7], ring[8], ring[9], ring[10], ring[11]];
  for (let i = 0; i < ordered.length; i++) {
    const a = ordered[i], b = ordered[(i + 1) % ordered.length];
    const splits = (a[0] - towerStart) * (b[0] - towerStart) < 0 ? [a, sideAtX(a, b, towerStart), b] : [a, b];
    for (let k = 0; k < splits.length - 1; k++) {
      const from = splits[k], to = splits[k + 1];
      const f = edge(from, to);
      const tower = (from[0] + to[0]) / 2 >= towerStart;
      const court = i <= 1;
      const openings = [];
      for (const [bay, u] of bays(f.length, court && !tower ? 3.68 : 3.14, .46).entries()) {
        if (court && !tower) {
          openings.push(opening(u, 1.95, .17, 2.17, { arch: .86, mullion: true,
            recess: 1.62, casing: .135, disc: mosaic[bay % 3] }));
        } else {
          openings.push(opening(u, 1.20, .82, 2.49, { arch: tower ? .19 : 0, mullion: true }));
        }
        for (const low of tower ? [3.93, 7.01, 10.17, 13.02] : [4.02, 7.14]) {
          openings.push(opening(u, tower ? 1.12 : 1.16, low, low + 1.65, { mullion: true }));
        }
      }
      wall(group, box, f, tower ? towerTop : eave, oldBrick, openings);
      roofEdges(group, box, f, tower ? towerTop : eave);
      detail(group, box, f, f.length / 2, .12, .017, f.length, .33, .20, lime);
      if (court && !tower) {
        detail(group, box, f, f.length / 2, 3.81, .035, f.length, .14, .22, lime);
      }
    }
  }
  joinFace(group, box, ordered, towerStart, eave + .04, towerTop, oldBrick);
  surface(group, corners, oldBrick, .14, eave - .19);
  roofHip(group, corners, eave);
  const cap = clipX(ordered, towerStart, 1);
  surface(group, cap, slate, .16, towerTop - .70);
  // The Old Section's roof terrace is screened by a masonry parapet.
  const terrace = clipX(cap, 400.5, -1);
  surface(group, terrace, lime, .14, towerTop - .39);
}

function terrace(group, box, face, slot) {
  const {u, bottom, head, width} = slot;
  const inset = 1.66;
  detail(group, box, face, u, bottom + .041, -inset / 2, width, .21, inset + .28, timber);
  detail(group, box, face, u, head - .08, -inset / 2, width, .15, inset + .23, timber);
  const panels = Math.ceil(width / .54);
  for (let i = 1; i < panels; i++) {
    const seam = u - width / 2 + i * width / panels;
    detail(group, box, face, seam, head - .159, -inset / 2, .025, .04, inset + .12, bronze);
  }
  for (const side of [-1, 1]) {
    detail(group, box, face, u + side * (width / 2 - .06), (bottom + head) / 2,
      -inset / 2, .15, head - bottom, inset, timber);
  }
  detail(group, box, face, u, (bottom + head) / 2, -inset, width, head - bottom, .10, glass);
  for (const side of [-1.67, 0, 1.67]) {
    detail(group, box, face, u + side, (bottom + head) / 2, -inset + .06, .065, head - bottom, .07, bronze);
  }
  detail(group, box, face, u, bottom + .44, .11, width + .36, .77, .31, newBrick);
  detail(group, box, face, u, bottom + .87, .12, width + .41, .12, .34, lime);
}

function passage(group, box, surface) {
  const south = [399.99, 236.87], north = [399, 220.19];
  const axis = edge(south, north);
  const radius = 2.31, rise = 1.80, spring = 2.6;
  const footprint = [axis.point(0, -radius), axis.point(axis.length, -radius),
    axis.point(axis.length, radius), axis.point(0, radius)];
  surface(group, footprint, lime, .17, -.04);
  for (const side of [-1, 1]) {
    detail(group, box, axis, axis.length / 2, 1.46, side * radius, axis.length - .36, 3.01, .22, lightBrick);
    for (const track of [.34, .47, .61]) {
      const plaque = .89;
      detail(group, box, axis, axis.length * track, 1.72, side * (radius - .165), plaque, 1.03, .05, timber);
      detail(group, box, axis, axis.length * track, 1.72, side * (radius - .205), .62, .75, .04, newBrick);
    }
  }
  // Narrow colored strips describe the salvaged mosaic across the curved soffit.
  const width = 16;
  for (let i = 0; i < width; i++) {
    const a = Math.PI * i / width, b = Math.PI * (i + 1) / width;
    const d0 = Math.cos(a) * radius, d1 = Math.cos(b) * radius;
    const y0 = spring + Math.sin(a) * rise, y1 = spring + Math.sin(b) * rise;
    const [x, z] = axis.point(axis.length / 2, (d0 + d1) / 2);
    const strip = box(group, x, (y0 + y1) / 2, z, axis.length - .26, .10,
      Math.hypot(d1 - d0, y1 - y0) + .025, mosaic[(i * 3) % mosaic.length]);
    strip.rotation.set(Math.atan2(y0 - y1, d1 - d0), axis.yaw, 0, 'YXZ');
  }
}

function newWing(group, box, surface, ring) {
  // NAIP locates the central volume. The through passage follows the mapped walk.
  const ordered = [ring[0], ring[2], ring[3], ring[4], ring[5], ring[9], ring[10], ring[11], ring[12]];
  const west = 383.7, east = 402.35;
  const wing = 13.36, tower = 16.72;
  for (const [points, h] of [
    [clipX(ordered, west, -1), wing],
    [clipX(clipX(ordered, west, 1), east, -1), tower],
    [clipX(ordered, east, 1), wing],
  ]) surface(group, points, membrane, .19, h - .42);
  joinFace(group, box, ordered, west, wing - .03, tower, plaster);
  joinFace(group, box, ordered, east, wing - .03, tower, newBrick);
  for (const [i, a] of ordered.entries()) {
    const b = ordered[(i + 1) % ordered.length];
    const boundaries = [west, east].filter(x => (a[0] - x) * (b[0] - x) < 0);
    if (b[0] < a[0]) boundaries.reverse();
    const points = [a, ...boundaries.map(x => sideAtX(a, b, x)), b];
    for (let k = 0; k < points.length - 1; k++) {
      const from = points[k], to = points[k + 1];
      const f = edge(from, to);
      if (f.length < .04) continue;
      const x = (from[0] + to[0]) / 2;
      const raised = x >= west && x <= east;
      const court = i === 4;
      const passageSide = raised && (i === 0 || court);
      const crown = raised ? tower : wing;
      const portal = passageSide ? opening(f.station(court ? 399 : 399.99), 4.62, -.19, 2.60,
        {arch: 1.80}) : null;
      const balconies = court && raised ? [6.45, 9.64, 12.83].map(y =>
        opening(f.station(396.9), 5.18, y, y + 2.29)) : [];
      const slots = [];
      for (const u of bays(f.length, court ? 3.23 : 3.45, .49)) {
        if (court) {
          detail(group, box, f, u, crown - .59, .012, 1.58, .49, .041, plaster);
        }
        for (let floor = 0; floor < (raised ? 5 : 4); floor++) {
          const y = .90 + floor * 3.18;
          if (portal && floor < 2 && Math.abs(u - portal.u) < 3.35) continue;
          if (floor >= 2 && balconies.length && Math.abs(u - balconies[0].u) < 3.61) continue;
          const width = court ? 1.56 : 1.52;
          slots.push(opening(u, width, y, y + 1.82, { mullion: true, tiles: court,
            casing: .096, stone: plaster }));
          if (!court || floor < 1) continue;
          const gap = Math.min(u - 1.23, f.length - .27);
          if (gap > .27 && (!balconies.length || Math.abs(gap - balconies[0].u) > 2.77)) {
            detail(group, box, f, gap, y + .62, .01, .55, 2.37, .042, plaster);
          }
        }
      }
      wall(group, box, f, crown, newBrick, slots, portal ? [portal] : [], balconies);
      if (portal) rim(group, f, portal, .24, lightBrick);
      for (const balcony of balconies) terrace(group, box, f, balcony);
      roofEdges(group, box, f, crown, plaster);
    }
  }
  passage(group, box, surface);
}

export function addHanszenCollege(scene, name, shell, height, box, surface, roof, holes) {
  if (name !== 'Hanszen Old Wing' && name !== 'Hanszen New Wing') return false;
  const group = new T.Group();
  if (name === 'Hanszen Old Wing') {
    if (shell.length !== 12) return false;
    oldWing(group, box, surface, shell);
  } else {
    if (shell.length !== 13) return false;
    newWing(group, box, surface, shell);
  }
  mergeBuildingMeshes(group, scene);
  return true;
}
