import * as T from 'three';
import { addMasonry } from './masonry.js';
import { mergeBuildingMeshes } from './merge-building-meshes.js';

const finish = (color, roughness = .84, options = {}) =>
  new T.MeshStandardMaterial({ color, roughness, ...options });
const brick = finish(0xa46e57);
const upperBrick = finish(0x956652);
addMasonry(brick, true);
addMasonry(upperBrick, true);
const concrete = finish(0xc1b9ae);
const recess = finish(0x7f8077);
const casements = finish(0xc7bfb2);
const windowGlass = finish(0x536772, .35);
const louver = finish(0x91755e);
const metal = finish(0x949fa2, .52, { metalness: .18 });
const canopy = finish(0x658083, .55);
const timber = finish(0xa2764e);
const timberEnd = finish(0x805d40);
const ceiling = finish(0xc79865);
const steel = finish(0x5d5d57, .5);
const commonsGlass = finish(0xb3c3bc, .2, {
  side: T.DoubleSide, transparent: true, opacity: .27, depthWrite: false,
});
const pendant = finish(0xe0c593, .64, { emissive: 0xcd9c56, emissiveIntensity: .27 });
const seating = [finish(0xa25946), finish(0xab8d4a), finish(0x71827a)];

const beamAxis = new T.Vector3(1, 0, 0);
const glazing = new T.PlaneGeometry();
const arcadeHead = 3.45;
const terrace = 12.85;
const upperEave = 15.7;

function edge(a, b) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const dx = (b[0] - a[0]) / length;
  const dz = (b[1] - a[1]) / length;
  return {
    length,
    yaw: -Math.atan2(dz, dx),
    at: (u, v = 0) => [a[0] + dx * u - dz * v, a[1] + dz * u + dx * v],
  };
}

function member(group, box, face, u, y, v, width, height, depth, material) {
  const [x, z] = face.at(u, v);
  const mesh = box(group, x, y, z, width, height, depth, material);
  mesh.rotation.y = face.yaw;
  return mesh;
}

function panel(group, face, geometry, x, y, offset, mat) {
  const [wx, wz] = face.at(x, offset);
  const mesh = new T.Mesh(geometry, mat);
  mesh.position.set(wx, y, wz);
  mesh.rotation.y = face.yaw;
  group.add(mesh);
}

function slot(group, box, face, u, bottom, head, width, pair) {
  const y = (bottom + head) / 2;
  const height = head - bottom;
  member(group, box, face, u, y, -.198, width, height, .09, windowGlass);
  for (const side of [-1, 1]) {
    member(group, box, face, u + side * (width / 2 + .035), y,
      -.014, .085, height + .14, .20, casements);
  }
  member(group, box, face, u, head + .055, -.004, width + .19, .14, .28, casements);
  member(group, box, face, u, bottom - .077, .035, width + .24, .15, .36, casements);
  member(group, box, face, u + (pair ? 0 : width * .165), y, -.135, .057, height, .055, steel);
}

function masonryFace(group, box, face, bottom, head, floors, spacing, width, material, pairs) {
  const { length } = face;
  const count = Math.floor(length / spacing);
  const shape = new T.Shape([
    new T.Vector2(0, bottom), new T.Vector2(length, bottom),
    new T.Vector2(length, head), new T.Vector2(0, head),
  ]);
  for (let bay = 0; bay < count; bay++) {
    const u = (bay + .5) * length / count;
    for (const [low, high] of floors) {
      const x0 = u - width / 2, x1 = u + width / 2;
      shape.holes.push(new T.Path([
        new T.Vector2(x0, low), new T.Vector2(x0, high),
        new T.Vector2(x1, high), new T.Vector2(x1, low),
      ]));
      slot(group, box, face, u, low, high, width, pairs);
    }
  }
  const wall = new T.ExtrudeGeometry(shape, { depth: .27, bevelEnabled: false });
  panel(group, face, wall, 0, 0, -.27, material);
}

function arcade(group, box, face) {
  const span = face.length;
  const count = Math.max(1, Math.round(span / 3.18));
  const step = span / count;
  member(group, box, face, span / 2, arcadeHead - .135, -.74, span, .3, 1.62, concrete);
  member(group, box, face, span / 2, 1.65, -1.53, span, 3.18, .22, recess);
  for (let i = 0; i < count; i++) {
    const u = (i + .5) * step;
    const opening = step - .42;
    member(group, box, face, u, 1.61, -1.39, opening, 2.87, .085, louver);
    member(group, box, face, u, 2.34, -1.33, opening - .19, 1.25, .075, windowGlass);
    for (const y of [.57, .90, 1.23, 1.56]) {
      member(group, box, face, u, y, -1.325, opening - .10, .044, .035, timberEnd);
    }
    member(group, box, face, u, 2.36, -1.278, .072, 1.31, .07, timberEnd);
    member(group, box, face, i * step, 1.58, -.04, .235, 3.16, .28, concrete);
  }
  member(group, box, face, span, 1.58, -.04, .235, 3.16, .28, concrete);
}

function lowMetalRoof(group, outline, surface, roof, eave, riseScale) {
  if (!roof) {
    surface(group, outline, metal, .14, eave);
    return;
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(
    roof.points.flatMap(([x, y, z]) => [x, eave + y * riseScale, z]), 3));
  const triangles = [];
  for (let i = 0; i < roof.indices.length; i += 3) {
    const [a, b, c] = roof.indices.slice(i, i + 3);
    const [x, , z] = roof.points[a];
    const [u, , v] = roof.points[b];
    const [w, , q] = roof.points[c];
    if ((v - z) * (w - x) > (u - x) * (q - z)) triangles.push(a, b, c);
    else triangles.push(a, c, b);
  }
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  group.add(new T.Mesh(geometry, metal));
}

function addResidence(group, shell, box, surface, roof, holes) {
  // The aerial image places the low terrace edge around the court and the upper
  // story on three inward-set roof bars. Keep the mapped U-shaped eaves.
  const court = edge(shell[25], shell[24]);
  const wings = [
    [[3.8, 4.7], [3.8, 56.3], [11.65, 56.3], [11.65, 4.7]],
    [[11.65, 4.7], [11.65, 11.9], [55.45, 11.9], [55.45, 4.7]],
    [[55.45, 4.7], [55.45, 54], [63.4, 54], [63.4, 4.7]],
  ].map(wing => wing.map(([u, v]) => court.at(u, v)));
  const lowerRing = [25, 6, 7, 8, 9, 11, 14, 18, 19, 20, 21, 24];
  surface(group, shell, concrete, .61, -.58, holes);
  for (let i = 0; i < lowerRing.length; i++) {
    const id = lowerRing[i], end = lowerRing[(i + 1) % lowerRing.length];
    const face = edge(shell[id], shell[end]);
    const onCourt = id >= 7 && id <= 19;
    if (onCourt || id === 6 || id === 20) arcade(group, box, face);
    else {
      const bays = Math.floor(face.length / 3.5);
      member(group, box, face, face.length / 2, 1.65, -.11, face.length, 3.3, .24, concrete);
      for (let bay = 0; bay < bays; bay++) {
        const center = (bay + .5) * face.length / bays;
        member(group, box, face, center, 1.65, .015, Math.min(2.19, face.length / bays - .4),
          2.36, .075, windowGlass);
      }
    }
    masonryFace(group, box, face, arcadeHead - .1, terrace,
      [[4.33, 6.12], [7.36, 9.17], [10.40, 12.18]],
      onCourt ? 2.55 : 3.05, onCourt ? 1.28 : 1.50, brick, !onCourt);
    member(group, box, face, face.length / 2, arcadeHead - .16, .035, face.length, .23, .28, concrete);
    member(group, box, face, face.length / 2, terrace, .025, face.length, .24, .32, metal);
    if (onCourt && face.length > 9) {
      member(group, box, face, face.length / 2, terrace + .85, .05, face.length - .19, .10, .14, steel);
      const count = Math.ceil(face.length / 1.65);
      for (let i = 1; i < count; i++) {
        member(group, box, face, i * face.length / count, terrace + .46, .045, .055, .77, .07, steel);
      }
    }
  }
  lowMetalRoof(group, shell, surface, roof, terrace + .10, .085);
  for (const wing of wings) {
    surface(group, wing, upperBrick, upperEave - terrace - .12, terrace + .12);
    surface(group, wing, metal, .14, upperEave);
    for (let i = 0; i < wing.length; i++) {
      const face = edge(wing[i], wing[(i + 1) % wing.length]);
      if (face.length < 12) continue;
      member(group, box, face, face.length / 2, upperEave + .06, .16,
        face.length + .15, .13, .45, metal);
      const count = Math.floor(face.length / 3.1);
      for (let bay = 0; bay < count; bay++) {
        const center = (bay + .5) * face.length / count;
        member(group, box, face, center, terrace + 1.4, .037, 1.48, 1.58, .12, windowGlass);
        member(group, box, face, center, terrace + 2.26, .45, 1.75, .095, .97, canopy);
      }
    }
  }
}

function diningLeaf(group, box, face, u, v) {
  member(group, box, face, u, 1.2, v, .28, 2.25, .28, timber);
  const [x, z] = face.at(u, v);
  for (const [du, dv] of [[-1.23, -.87], [-1.23, .87], [1.23, -.87], [1.23, .87]]) {
    const [a, b] = face.at(u + du, v + dv);
    const direction = new T.Vector3(a - x, 1.65, b - z);
    const branch = box(group, (x + a) / 2, 3.04, (z + b) / 2, direction.length(), .19, .18, timber);
    branch.quaternion.setFromUnitVectors(beamAxis, direction.normalize());
    member(group, box, face, u + du, 3.9, v + dv, .22, .16, .28, timberEnd);
  }
}

function diningTable(group, box, face, u, v, i) {
  member(group, box, face, u, .79, v, 1.16, .065, .84, timber);
  member(group, box, face, u, .37, v, .082, .73, .082, steel);
  for (const side of [-1, 1]) {
    const seat = seating[(i + (side > 0 ? 1 : 0)) % seating.length];
    member(group, box, face, u, .45, v + side * .66, .48, .085, .46, seat);
    member(group, box, face, u, .665, v + side * .85, .45, .41, .085, seat);
    member(group, box, face, u, .23, v + side * .66, .047, .46, .047, steel);
  }
}

function addCommons(group, shell, box, surface, roof) {
  const north = edge(shell[2], shell[3]);
  const depth = Math.hypot(shell[1][0] - shell[2][0], shell[1][1] - shell[2][1]);
  const roofBase = 4.83, ceilingY = 4.35;
  const walls = shell.filter((_, i) => i !== 0);
  surface(group, shell, concrete, .23, -.16);
  surface(group, shell, ceiling, .29, ceilingY);
  lowMetalRoof(group, shell, surface, roof, roofBase, .25);

  for (let i = 0; i < walls.length; i++) {
    const face = edge(walls[i], walls[(i + 1) % walls.length]);
    const count = Math.round(face.length / 2.34);
    const width = face.length / count;
    member(group, box, face, face.length / 2, roofBase - .15, -.045, face.length, .25, .27, metal);
    member(group, box, face, face.length / 2, ceilingY - .05, -.43, face.length, .18, .78, timberEnd);
    member(group, box, face, face.length / 2, .13, -.16, face.length, .19, .24, concrete);
    for (let bay = 0; bay < count; bay++) {
      const u = (bay + .5) * width;
      const door = i === 2 && (bay === 5 || bay === 6);
      const postU = bay * width;
      member(group, box, face, postU, 2.27, -.64, .171, 4.26, .25, timber);
      member(group, box, face, postU, 4.24, -.36, .148, .24, .81, timber);
      member(group, box, face, u, 2.54, -.65, width - .12, .074, .087, steel);
      const [x, z] = face.at(u, -.67);
      const window = new T.Mesh(glazing, commonsGlass);
      window.position.set(x, 2.28, z);
      window.rotation.y = face.yaw;
      window.scale.set(width - .12, 4.11, 1);
      group.add(window);
      if (door) for (const v of [-.17, .17]) {
        member(group, box, face, u + v, 1.04, -.58, .04, .35, .09, steel);
      }
    }
  }
  // The independent glazed pavilion exposes bolted, tree-shaped Douglas fir columns.
  for (const u of [5.9, 14.5, 23.2]) {
    for (const v of [-4.8, -depth + 4.8]) diningLeaf(group, box, north, u, v);
    member(group, box, north, u, 4.16, -depth / 2, .26, .32, depth - 1.2, timber);
    for (let joint = 1; joint < 7; joint++) {
      const v = -.6 - joint * (depth - 1.2) / 7;
      member(group, box, north, u, 4.02, v, 4.7, .085, .11, timberEnd);
    }
  }
  for (let i = 0; i < 10; i++) {
    const u = 3.4 + i % 5 * 5.5;
    const v = i < 5 ? -6.95 : -depth + 5.7;
    diningTable(group, box, north, u, v, i);
    member(group, box, north, u, 4.14, v, .32, .12, .31, pendant);
  }
}

export function addDuncanCollege(scene, name, shell, height, box, surface, roof, holes) {
  if (name !== 'Duncan College' && name !== 'Duncan Commons') return false;
  const group = new T.Group();
  if (name === 'Duncan Commons') addCommons(group, shell, box, surface, roof);
  else addResidence(group, shell, box, surface, roof, holes);
  mergeBuildingMeshes(group, scene);
  return true;
}
