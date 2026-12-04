import * as T from 'three';
import { addMasonry } from './masonry.js';

const finish = (color, roughness = .84, options = {}) =>
  new T.MeshStandardMaterial({ color, roughness, ...options });
const brick = finish(0xad7860);
const deepBrick = finish(0x93634f);
for (const material of [brick, deepBrick]) addMasonry(material, true);
const concrete = finish(0xb9aea0);
const lightConcrete = finish(0xcdc4b7);
const cypress = finish(0xb78c64);
const darkCypress = finish(0x805d40);
const metal = finish(0x555e61, .55, { metalness: .24 });
const roofMetal = finish(0x9ea6a4, .68, { metalness: .10, side: T.DoubleSide });
const roofSeams = finish(0x818d8e);
const rail = finish(0x6d777a, .55);
const roomGlass = finish(0x426476, .28);
const roomShade = finish(0x617879, .45);
const loungeGlass = finish(0x4d6f77, .4, { emissive: 0x806040, emissiveIntensity: .12 });
const yurtGlass = finish(0xb5c4bb, .18, { transparent: true, opacity: .30, depthWrite: false });
const lanternGlass = finish(0x537076, .32, { emissive: 0xbc8042, emissiveIntensity: .20 });
const felt = [finish(0xa94533), finish(0xd3a14e), finish(0x789391)];
const planting = finish(0x657747);
const gravel = finish(0xa8a69a);

const glassQuad = new T.PlaneGeometry(1, 1);
const round = new T.CylinderGeometry(.5, .5, 1, 12);
const longitudinal = new T.Vector3(1, 0, 0);
const firstFloor = 3.22;
const terraceLevel = 12.65;
const loftEave = 15.82;

function edgeFrame(a, b) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const dx = (b[0] - a[0]) / length;
  const dz = (b[1] - a[1]) / length;
  return {
    length, yaw: -Math.atan2(dz, dx),
    point: (u, v) => [a[0] + u * dx - v * dz, a[1] + u * dz + v * dx],
  };
}

function atBox(scene, box, frame, u, y, v, w, h, d, material) {
  const [x, z] = frame.point(u, v);
  const mesh = box(scene, x, y, z, w, h, d, material);
  mesh.rotation.y = frame.yaw;
  return mesh;
}

function atMesh(scene, frame, geometry, material, u, y, v) {
  const [x, z] = frame.point(u, v);
  const mesh = new T.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = frame.yaw;
  scene.add(mesh);
  return mesh;
}

function beam(scene, box, a, b, width, depth, material) {
  const direction = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const mesh = box(scene, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2,
    direction.length(), width, depth, material);
  mesh.quaternion.setFromUnitVectors(longitudinal, direction.normalize());
  return mesh;
}

function planeRing(scene, frame, vertices, material) {
  const positions = vertices.flatMap(([u, v, y]) => {
    const [x, z] = frame.point(u, v);
    return [x, y, z];
  });
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  const front = (positions[5] - positions[2]) * (positions[6] - positions[0])
     - (positions[3] - positions[0]) * (positions[8] - positions[2]) > 0;
  geometry.setIndex(vertices.length === 3
    ? (front ? [0, 1, 2] : [0, 2, 1])
    : (front ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]));
  geometry.computeVertexNormals();
  scene.add(new T.Mesh(geometry, material));
}

function loftRoof(scene, box, frame, [left, right, front, back], rise) {
  const isLongU = right - left > back - front;
  // Work along the ridge, regardless of each wing's world-space orientation.
  const [u0, u1, v0, v1] = isLongU ? [left, right, front, back] : [front, back, left, right];
  const cross = (v0 + v1) / 2;
  const hip = (v1 - v0) / 2;
  const vertex = (u, v, y) => isLongU ? [u, v, y] : [v, u, y];
  const a = vertex(u0, v0, loftEave), b = vertex(u1, v0, loftEave);
  const c = vertex(u1, v1, loftEave), d = vertex(u0, v1, loftEave);
  const r0 = vertex(u0 + hip, cross, loftEave + rise), r1 = vertex(u1 - hip, cross, loftEave + rise);
  for (const face of [[a, b, r1, r0], [r0, r1, c, d], [a, r0, d], [b, c, r1]]) {
    planeRing(scene, frame, face, roofMetal);
  }
  // Light standing seams on the broad roof faces visible from orbit view.
  const point = (u, v, y) => {
    const [x, z] = frame.point(...(isLongU ? [u, v] : [v, u]));
    return [x, y, z];
  };
  for (let u = u0 + hip + .7; u < u1 - hip; u += 1.65) {
    beam(scene, box, point(u, v0, loftEave + .022), point(u, cross, loftEave + rise + .022),
      .028, .055, roofSeams);
    beam(scene, box, point(u, v1, loftEave + .022), point(u, cross, loftEave + rise + .022),
      .028, .055, roofSeams);
  }
}

function loungeLoft(scene, box, surface, frame, bounds) {
  const [left, right, front, back] = bounds;
  const ring = [[left, front], [left, back], [right, back], [right, front]]
    .map(([u, v]) => frame.point(u, v));
  surface(scene, ring, brick, loftEave - terraceLevel, terraceLevel);
  for (const [i, a] of ring.entries()) {
    const wall = edgeFrame(a, ring[(i + 1) % ring.length]);
    const bays = Math.floor(wall.length / 3.15);
    atBox(scene, box, wall, wall.length / 2, loftEave - .12, .11,
      wall.length + .19, .25, .34, metal);
    for (let j = 0; j < bays; j++) {
      const u = (j + .5) * wall.length / bays;
      atBox(scene, box, wall, u, 14.33, .014, 1.54, 1.85, .105, metal);
      atBox(scene, box, wall, u, 14.33, .079, 1.36, 1.66, .06, roomGlass);
      atBox(scene, box, wall, u, 14.02, .115, 1.39, .041, .032, rail);
    }
  }
  loftRoof(scene, box, frame, [left - .16, right + .16, front - .16, back + .16], 1.03);
}

function residenceElevation(scene, box, a, b, index) {
  const wall = edgeFrame(a, b);
  const { length } = wall;
  const court = [0, 2, 4, 5, 6, 8, 10].includes(index);
  const bays = Math.max(0, Math.floor(length / (court ? 3.06 : 2.79)));
  atBox(scene, box, wall, length / 2, 1.37, -.44, length + .15, 3.55, .52,
    court && bays > 1 ? darkCypress : deepBrick);
  atBox(scene, box, wall, length / 2, firstFloor - .24, -.01, length + .09, .53,
    court ? 1.01 : .61, concrete);
  atBox(scene, box, wall, length / 2, .15, -.06, length + .06, .31, .43, concrete);

  const face = new T.Shape([
    new T.Vector2(0, firstFloor), new T.Vector2(length, firstFloor),
    new T.Vector2(length, terraceLevel), new T.Vector2(0, terraceLevel),
  ]);
  for (let bay = 0; bay < bays; bay++) {
    const u = (bay + .5) * length / bays;
    const broad = court && (bay % 7 === 2 || index === 5 && bay % 4 === 2);
    const width = broad ? 1.67 : 1.22;
    for (const bottom of [3.92, 6.85, 9.79]) {
      const head = bottom + 1.80;
      face.holes.push(new T.Path([
        new T.Vector2(u - width / 2, bottom), new T.Vector2(u - width / 2, head),
        new T.Vector2(u + width / 2, head), new T.Vector2(u + width / 2, bottom),
      ]));
      atBox(scene, box, wall, u, bottom + .9, -.31, width + .04, 1.84, .068,
        (bay + index) % 6 === 1 ? roomShade : roomGlass);
      atBox(scene, box, wall, u, bottom + .9, -.253, .038, 1.79, .05, metal);
      atBox(scene, box, wall, u, bottom + .68, -.253, width, .037, .05, metal);
      atBox(scene, box, wall, u, bottom + .015, .018, width + .22, .127, .50, lightConcrete);
      atBox(scene, box, wall, u, head + .042, .045, width + .22, .105, .15, concrete);
    }
  }
  atMesh(scene, wall, new T.ExtrudeGeometry(face, {
    depth: .42, bevelEnabled: false, curveSegments: 1,
  }), brick, 0, 0, -.42);

  if (!court || bays < 2) {
    for (let bay = 0; bay < bays; bay++) {
      const u = (bay + .5) * length / bays;
      atBox(scene, box, wall, u, 1.76, -.137, 1.18, 1.82, .13, roomShade);
      atBox(scene, box, wall, u, .80, -.12, 1.35, .12, .22, concrete);
    }
    return;
  }

  const arcade = Math.max(2, Math.round(length / 4.25));
  const span = length / arcade;
  atBox(scene, box, wall, length / 2, .157, -.10, length + .05, .32, 1.48, concrete);
  for (let i = 0; i < arcade; i++) {
    const u = (i + .5) * span;
    const pier = (i + .04) * span;
    atBox(scene, box, wall, pier, 1.64, .25, .31, 2.99, .49, concrete);
    atBox(scene, box, wall, pier, 2.89, .25, .45, .24, .61, lightConcrete);
    atBox(scene, box, wall, u, 1.56, -.154, span - .76, 2.30, .115, loungeGlass);
    for (const offset of [-.23, .23]) {
      atBox(scene, box, wall, u + span * offset, 1.61, -.072, .07, 2.42, .065, cypress);
    }
    atBox(scene, box, wall, u, 2.80, -.03, span - .62, .17, .19, cypress);
  }
  if (![4, 5, 6].includes(index)) return;
  // The inward-facing covered walks carry angular metal and timber awnings.
  atBox(scene, box, wall, length / 2, 3.49, .96, length - .72, .15, 1.77, metal).rotateX(-.075);
  atBox(scene, box, wall, length / 2, 3.34, .96, length - .72, .12, 1.69, cypress).rotateX(-.075);
  for (let i = 1; i < arcade; i++) {
    const [x0, z0] = wall.point(i * span, .15);
    const [x1, z1] = wall.point(i * span, 1.67);
    beam(scene, box, [x0, 2.61, z0], [x1, 3.47, z1], .08, .07, metal);
  }
}

function terraceDetails(scene, box, frame) {
  const frontage = [[15.0, 51.3, -14.02], [2.0, 64.1, -.22]];
  for (const [from, to, v] of frontage) {
    atBox(scene, box, frame, (from + to) / 2, terraceLevel + .81, v,
      to - from, .073, .061, rail);
    for (let u = from; u <= to; u += 2.2) {
      atBox(scene, box, frame, u, terraceLevel + .43, v, .062, .87, .071, rail);
    }
  }
  // Raised planting and equipment silhouettes follow the 2024 aerial.
  for (const u of [7.5, 58.5]) {
    for (const v of [-52.8, -7.1]) {
      atBox(scene, box, frame, u, loftEave + 1.14, v, 3.65, .46, 3.68, roofMetal);
      atBox(scene, box, frame, u, loftEave + 1.46, v, 2.10, .48, 1.98, metal);
      atBox(scene, box, frame, u, loftEave + 1.73, v, 2.29, .09, 2.15, roofSeams);
    }
  }
  for (const u of [17.6, 22.5, 27.4, 32.3, 37.2, 42.1, 47.0]) {
    atBox(scene, box, frame, u, terraceLevel + .21, -13.02, 3.65, .43, .83, gravel);
    atBox(scene, box, frame, u, terraceLevel + .44, -13.02, 3.47, .12, .68, planting);
  }
}

function residence(scene, shell, box, surface, holes) {
  const frame = edgeFrame(shell[13], shell[16]);
  surface(scene, shell, concrete, .86, -.73, holes);
  surface(scene, shell, gravel, .24, terraceLevel - .24, holes);
  for (const [i, a] of shell.entries()) {
    residenceElevation(scene, box, a, shell[(i + 1) % shell.length], i);
  }
  // Photo-derived fifth-storey setbacks and the U visible in USDA NAIP.
  for (const bounds of [[1.03, 12.96, -59.8, -.9], [53.07, 65.2, -59.1, -.9], [13.25, 52.77, -10.1, -1.5]]) {
    loungeLoft(scene, box, surface, frame, bounds);
  }
  terraceDetails(scene, box, frame);
}

function cylinderAt(scene, geometry, material, x, y, z, width, height) {
  const mesh = new T.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(width, height, width);
  scene.add(mesh);
  return mesh;
}

function commonsRoof(scene, x, z, inner, outer, base, rise) {
  const surface = new T.CylinderGeometry(inner, outer, rise, 48, 1, true);
  const mesh = new T.Mesh(surface, roofMetal);
  mesh.position.set(x, base + rise / 2, z);
  scene.add(mesh);
}

function commonsFurniture(scene, box, x, z) {
  const rings = [[4.4, 5], [8.35, 8]];
  for (const [radius, count] of rings) {
    for (let i = 0; i < count; i++) {
      const angle = (i + .33) * Math.PI * 2 / count;
      const px = x + Math.cos(angle) * radius;
      const pz = z + Math.sin(angle) * radius;
      cylinderAt(scene, round, cypress, px, .88, pz, 1.02, .09);
      cylinderAt(scene, round, metal, px, .53, pz, .12, .64);
      for (const side of [-1, 1]) {
        const sx = px + side * .81;
        box(scene, sx, .51, pz, .41, .12, .42, felt[i % felt.length]);
        box(scene, sx + side * .19, .72, pz, .072, .36, .39, felt[i % felt.length]);
        box(scene, sx, .32, pz, .22, .30, .20, metal);
      }
    }
  }
}

function commons(scene, shell, box, surface) {
  const xs = shell.map(([x]) => x), zs = shell.map(([, z]) => z);
  const x = (Math.min(...xs) + Math.max(...xs)) / 2;
  const z = (Math.min(...zs) + Math.max(...zs)) / 2;
  const radius = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) / 2;
  const wallRadius = radius - .30;
  const lantern = 3.92;
  const roofBase = 4.58, rise = 1.62;
  const y0 = .17;
  surface(scene, shell, concrete, .53, -.36);
  cylinderAt(scene, new T.CylinderGeometry(.5, .5, 1, 48, 1, true), roofSeams,
    x, roofBase, z, radius * 2 + .42, .17);
  commonsRoof(scene, x, z, lantern + .21, radius + .25, roofBase, rise);
  cylinderAt(scene, new T.CylinderGeometry(.5, .5, 1, 36), lanternGlass, x, 6.59, z, lantern * 2, .82);
  cylinderAt(scene, new T.CylinderGeometry(.5, .5, 1, 36), roofMetal, x, 7.09, z, (lantern + .32) * 2, .22);

  const count = 32;
  const segment = Math.PI * 2 / count;
  const point = (r, angle, y) => [x + Math.cos(angle) * r, y, z + Math.sin(angle) * r];
  const glassHeight = roofBase - y0;
  for (let i = 0; i < count; i++) {
    const theta = i * segment;
    const [ax,, az] = point(wallRadius, theta + segment, 0);
    const [bx,, bz] = point(wallRadius, theta, 0);
    const edge = edgeFrame([ax, az], [bx, bz]);
    const door = [5, 7, 23, 26].includes(i);
    const pane = atMesh(scene, edge, glassQuad, yurtGlass, edge.length / 2, y0 + glassHeight / 2, 0);
    pane.scale.set(edge.length, glassHeight, 1);
    atBox(scene, box, edge, 0, y0 + glassHeight / 2, -.083, .147, glassHeight, .22, cypress);
    atBox(scene, box, edge, edge.length / 2, 2.66, 0, edge.length, .066, .074, metal);
    atBox(scene, box, edge, edge.length / 2, roofBase - .12, -.035, edge.length, .22, .16, darkCypress);
    atBox(scene, box, edge, edge.length / 2, .21, -.015, edge.length, .17, .15, darkCypress);
    if (door) {
      atBox(scene, box, edge, edge.length / 2, 1.43, .016, .067, 2.53, .095, metal);
      for (const side of [-1, 1]) {
        atBox(scene, box, edge, edge.length / 2 + side * .24, 1.27, .102, .16, .041, .083, metal);
      }
    }
    const [lx,, lz] = point(lantern + .019, theta, 0);
    box(scene, lx, 6.59, lz, .095, .82, .095, darkCypress);
    beam(scene, box, point(wallRadius - .10, theta, 4.36), point(lantern, theta, 5.93),
      .17, .20, cypress);
    beam(scene, box, point(radius + .23, theta, roofBase + .021),
      point(lantern + .23, theta, roofBase + rise + .021), .045, .048, roofSeams);
    if (i % 4 === 1) {
      const [px,, pz] = point(wallRadius - 2.1, theta, 0);
      box(scene, px, 2.33, pz, .24, 4.35, .24, cypress);
      beam(scene, box, [px, 3.70, pz], point(wallRadius - .12, theta, 4.39), .21, .17, darkCypress);
    }
  }
  commonsFurniture(scene, box, x, z);
}

export function addMcMurtryCollege(scene, name, shell, height, box, surface, roof, holes = []) {
  if (name === 'McMurtry College' && shell.length === 19) {
    residence(scene, shell, box, surface, holes);
    return true;
  }
  if (name === 'McMurtry Commons') {
    commons(scene, shell, box, surface);
    return true;
  }
  return false;
}
