import * as T from 'three';
import { addClayTile, addLimestone, addMasonry } from './masonry.js';
import { mergeBuildingMeshes } from './merge-building-meshes.js';

const finish = (color, roughness = .89) => new T.MeshStandardMaterial({ color, roughness });
const brick = finish(0xa76d59);
const paneBrick = finish(0x86594b);
const footing = finish(0xcebaa1);
const cap = finish(0xb68a72);
const tile = finish(0x976355);
const glazing = finish(0x4b6467, .38);
const metal = finish(0x8c9390, .61);
addMasonry(brick, true);
addLimestone(footing);
addClayTile(tile);

function facade(a, b) {
  const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const dx = (b[0] - a[0]) / span, dz = (b[1] - a[1]) / span;
  return {
    span,
    angle: -Math.atan2(dz, dx),
    at: (along, out = 0) => [a[0] + dx * along - dz * out, a[1] + dz * along + dx * out],
  };
}

function detail(scene, box, side, u, y, out, width, height, depth, material) {
  const [x, z] = side.at(u, out);
  box(scene, x, y, z, width, height, depth, material).rotation.y = side.angle;
}

function place(scene, side, geometry, u, y, d, material) {
  const mesh = new T.Mesh(geometry, material);
  const [x, z] = side.at(u, d);
  mesh.position.set(x, y, z);
  mesh.rotation.y = side.angle;
  scene.add(mesh);
}

function addWestEnd(scene, box, west, eave, depth) {
  const mid = west.span / 2;
  const radius = 4.65, spring = 2.12;
  const face = new T.Shape();
  face.moveTo(0, -.64);
  face.lineTo(mid - radius, -.64);
  face.absarc(mid, spring, radius, Math.PI, 0, true);
  face.lineTo(mid + radius, -.64);
  face.lineTo(west.span, -.64);
  face.lineTo(west.span, eave);
  face.lineTo(mid, eave + 2.05);
  face.lineTo(0, eave);
  face.closePath();
  const boundary = new T.ExtrudeGeometry(face, { depth, bevelEnabled: false, curveSegments: 24 });
  place(scene, west, boundary, 0, 0, -depth, brick);

  for (const [u, width] of [[(mid - radius) / 2, mid - radius], [(mid + radius + west.span) / 2, mid - radius]]) {
    detail(scene, box, west, u, .48, .012, width, 1.07, .12, footing);
    detail(scene, box, west, u, .99, .044, width, .08, .16, cap);
  }
  detail(scene, box, west, mid, .08, -depth / 2, 8.84, .16, depth + .34, footing);
  detail(scene, box, west, mid, 1.35, -depth + .12, 4.2, 2.65, .13, paneBrick);
  for (const offset of [-1.03, 1.03]) {
    detail(scene, box, west, mid + offset, 1.4, -depth + .21, 1.94, 2.4, .065, glazing);
    detail(scene, box, west, mid + offset, 1.37, -depth + .27, 1.94, .06, .045, metal);
  }
  detail(scene, box, west, mid, 1.31, -depth + .36, .21, 2.72, .22, footing);

  // Stirling and Wilford placed the round window off the portico's center line.
  const oculus = mid - 1.80, center = 4.52, r = 1.28;
  place(scene, west, new T.CircleGeometry(r + .13, 32), oculus, center, -depth + .085, paneBrick);
  place(scene, west, new T.CircleGeometry(r, 32), oculus, center, -depth + .11, glazing);
  place(scene, west, new T.RingGeometry(r + .015, r + .15, 32), oculus, center, -depth + .13, cap);
  detail(scene, box, west, oculus, center, -depth + .17, .047, 2 * r, .04, metal);
  detail(scene, box, west, oculus, center, -depth + .17, 2 * r, .047, .04, metal);

  const gable = new T.Shape([
    new T.Vector2(-.18, 0), new T.Vector2(mid, 2.05), new T.Vector2(west.span + .18, 0),
    new T.Vector2(west.span + .18, -.15), new T.Vector2(mid, 1.90), new T.Vector2(-.18, -.15),
  ]);
  place(scene, west, new T.ExtrudeGeometry(gable, { depth: 26, bevelEnabled: false }),
    0, eave + .04, -25.86, tile);
}

function addLantern(scene, x, y, z) {
  for (const [top, bottom, height, base, material] of [
    [1.34, 1.50, .73, 0, brick],
    [1.00, 1.36, .87, .73, glazing],
    [.06, 1.09, 1.88, 1.6, metal],
  ]) {
    const mesh = new T.Mesh(new T.CylinderGeometry(top, bottom, height, 16), material);
    mesh.position.set(x, y + base + height / 2, z);
    scene.add(mesh);
  }
}

function archWindow(group, side, u, y, width, rise, d, material) {
  const opening = new T.Shape();
  opening.moveTo(-width / 2, 0);
  opening.absarc(0, rise - width / 2, width / 2, Math.PI, 0, true);
  opening.lineTo(width / 2, 0);
  opening.closePath();
  place(group, side, new T.ExtrudeGeometry(opening, { depth: .055, bevelEnabled: false, curveSegments: 10 }),
    u, y, d, material);
}

export function addAndersonHall(scene, shell, height, box, surface) {
  const group = new T.Group();
  const eave = height * .79;
  const frontIndex = 4;
  const west = facade(shell[frontIndex], shell[frontIndex + 1]);
  const depth = 1.08;
  const recessed = shell.map((point, index) => {
    if (index === frontIndex) return west.at(0, -depth);
    if (index === frontIndex + 1) return west.at(west.span, -depth);
    return point;
  });
  surface(group, recessed, brick, eave + .65, -.65);
  surface(group, recessed, tile, .12, eave);

  addWestEnd(group, box, west, eave, depth);
  for (const [edge, start] of shell.entries()) {
    if (edge === frontIndex) continue;
    const side = facade(start, shell[(edge + 1) % shell.length]);
    if (side.span < 2) continue;
    const mid = side.span / 2;
    detail(group, box, side, mid, .45, .025, side.span, .92, .12, footing);
    detail(group, box, side, mid, eave - .13, .035, side.span, .20, .23, cap);
    if (side.span < 8) continue;
    const bays = Math.max(2, Math.round(side.span / 4.5));
    for (let bay = 0; bay < bays; bay++) {
      const u = side.span * (bay + .5) / bays;
      for (const floor of [2.48, 5.88]) {
        if (floor > 5 && (edge === 2 || edge === 3)) {
          archWindow(group, side, u, floor - 1.22, 1.98, 2.5, .045, paneBrick);
          archWindow(group, side, u, floor - 1.12, 1.60, 2.22, .105, glazing);
        } else {
          detail(group, box, side, u, floor, .045, 1.94, 2.46, .19, paneBrick);
          detail(group, box, side, u, floor, .15, 1.69, 2.22, .06, glazing);
        }
        detail(group, box, side, u, floor - 1.17, .16, 2.06, .13, .24, footing);
        detail(group, box, side, u, floor, .205, .05, 2.22, .04, metal);
      }
    }
  }
  addLantern(group, 165.4, eave + .12, -87.8);
  addLantern(group, 166.6, eave + .12, -64.8);
  mergeBuildingMeshes(group, scene);
}
