import * as T from 'three';
import { addMasonry } from './masonry.js';
import { mergeBuildingMeshes } from './merge-building-meshes.js';

const finish = (color, roughness = .86) => new T.MeshStandardMaterial({ color, roughness });
const roseBrick = finish(0xb68271);
const deepBrick = finish(0x9b6658);
const mortarBrick = finish(0xbb9380);
const castStone = finish(0xd7c6ac);
const cipollino = finish(0x999d8a, .54);
const redFrame = finish(0x82483f, .6);
const darkGlass = finish(0x42575b, .38);
const roofCover = finish(0x9e9e95);
const shadedPaving = finish(0xa9a39a);
const stairRail = finish(0x4c4f48, .57);
for (const material of [roseBrick, deepBrick, mortarBrick]) addMasonry(material, true);

const column = new T.CylinderGeometry(.5, .5, 1, 12);
const eave = 14.15;
const porchHeight = 3.64;
const archWidth = 5.62;
const spring = 3.9;

function elevation(a, b) {
  const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const tx = (b[0] - a[0]) / span;
  const tz = (b[1] - a[1]) / span;
  return {
    a, b, span, angle: -Math.atan2(tz, tx),
    point: (u, out = 0) => [a[0] + tx * u - tz * out, a[1] + tz * u + tx * out],
    project: ([x, z]) => tx * (x - a[0]) + tz * (z - a[1]),
  };
}

function member(scene, box, side, u, y, out, width, height, depth, material) {
  const [x, z] = side.point(u, out);
  const mesh = box(scene, x, y, z, width, height, depth, material);
  mesh.rotation.y = side.angle;
  return mesh;
}

function profile(scene, side, shape, material, u = 0, y = 0, out = 0, depth = .32) {
  const geometry = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 });
  const mesh = new T.Mesh(geometry, material);
  const [x, z] = side.point(u, out);
  mesh.position.set(x, y, z);
  mesh.rotation.y = side.angle;
  scene.add(mesh);
}

function rectangle(u, bottom, right, top, shape = new T.Shape()) {
  shape.moveTo(u, bottom);
  shape.lineTo(right, bottom);
  shape.lineTo(right, top);
  shape.lineTo(u, top);
  shape.closePath();
  return shape;
}

function windows(scene, box, side, openings, out) {
  for (const [u, y, width, height] of openings) {
    // The panes sit behind the reveal and rust-red sash.
    member(scene, box, side, u, y, out - .27, width + .025, height + .025, .036, redFrame);
    member(scene, box, side, u, y, out - .242, width - .13, height - .13, .025, darkGlass);
    member(scene, box, side, u, y, out - .22, .05, height - .095, .036, redFrame);
    member(scene, box, side, u, y - height / 2 - .015, out + .015, width + .3, .115, .24, castStone);
  }
}

function windowRows(length, rows, portal) {
  const count = Math.floor(length / 2.48);
  if (!count) return [];
  const spacing = length / count;
  const width = Math.min(1.52, spacing * .53);
  const openings = [];
  for (let index = 0; index < count; index++) {
    const u = (index + .5) * spacing;
    for (const [center, height] of rows) {
      const underArch = center - height / 2 < spring + archWidth / 2 + .6
        && Math.abs(u - portal) < archWidth / 2 + 1.05;
      if (!underArch) openings.push([u, center, width, height]);
    }
  }
  return openings;
}

function archWall(length, bottom, top, portal) {
  if (!Number.isFinite(portal)) return rectangle(0, bottom, length, top);
  const radius = archWidth / 2;
  const shape = new T.Shape();
  shape.moveTo(0, bottom);
  shape.lineTo(portal - radius, bottom);
  shape.lineTo(portal - radius, spring);
  shape.absarc(portal, spring, radius, Math.PI, 0, true);
  shape.lineTo(portal + radius, bottom);
  shape.lineTo(length, bottom);
  shape.lineTo(length, top);
  shape.lineTo(0, top);
  shape.closePath();
  return shape;
}

function facade(scene, box, side, {
  bottom = -.65, top = eave, portal = Infinity, out = 0,
  rows = [[1.96, 1.8], [5.25, 1.83], [8.59, 1.83], [11.9, 1.62]],
} = {}) {
  const wall = archWall(side.span, bottom, top, portal);
  const openings = windowRows(side.span, rows, portal);
  for (const [u, y, width, height] of openings) {
    wall.holes.push(rectangle(u - width / 2, y - height / 2, u + width / 2, y + height / 2, new T.Path()));
  }
  profile(scene, side, wall, roseBrick, 0, 0, out - .34, .34);
  windows(scene, box, side, openings, out);
}

function courses(scene, box, side, portal = Infinity) {
  const segments = Number.isFinite(portal)
    ? [[0, portal - archWidth / 2], [portal + archWidth / 2, side.span]]
    : [[0, side.span]];
  for (const [left, right] of segments) {
    const center = (left + right) / 2, width = right - left;
    member(scene, box, side, center, .23, .022, width, .43, .14, mortarBrick);
    member(scene, box, side, center, 3.59, .031, width, .16, .15, castStone);
    member(scene, box, side, center, 6.92, .035, width, .17, .145, castStone);
  }
  for (const [y, height, material] of [[10.25, .18, castStone], [13.48, .26, deepBrick], [14.08, .24, castStone]]) {
    member(scene, box, side, side.span / 2, y, .018, side.span, height, .19, material);
  }
}

function portalTrim(scene, box, side, u, decorated) {
  const radius = archWidth / 2;
  const molding = new T.Shape();
  molding.absarc(0, 0, radius + .48, Math.PI, 0, true);
  molding.absarc(0, 0, radius, 0, Math.PI, false);
  molding.closePath();
  profile(scene, side, molding, castStone, u, spring, -.045, .43);
  for (const sign of [-1, 1]) {
    const station = u + sign * (radius + .31);
    member(scene, box, side, station, spring / 2, .085, .62, spring, .57, castStone);
    if (!decorated) continue;
    const pier = u + sign * (radius + .93);
    member(scene, box, side, pier, 2.12, .32, .83, 4.24, .90, cipollino);
    for (const y of [.24, 3.86]) member(scene, box, side, pier, y, .31, 1.12, .34, 1.22, castStone);
    member(scene, box, side, pier, .22, .68, 1.05, .38, 1.48, castStone);
  }
  if (decorated) {
    member(scene, box, side, u, spring + radius + .57, .19, 8.02, .43, .55, castStone);
    member(scene, box, side, u, spring + radius + .93, .08, 7.68, .19, .42, deepBrick);
    for (let joint = 1; joint < 13; joint++) {
      const angle = joint * Math.PI / 13;
      const x = Math.cos(angle) * (radius + .24);
      const y = Math.sin(angle) * (radius + .24) + spring;
      const seam = member(scene, box, side, u + x, y, .173, .023, .46, .033, shadedPaving);
      seam.rotateZ(angle - Math.PI / 2);
    }
  }
}

function portalReveal(scene, box, front, frontU, back, backU) {
  const radius = archWidth / 2;
  const sides = [
    elevation(front.point(frontU - radius + .03), back.point(backU + radius - .03)),
    elevation(back.point(backU - radius + .03), front.point(frontU + radius - .03)),
  ];
  for (const side of sides) {
    member(scene, box, side, side.span / 2, 2.95, -.1, side.span, 6.5, .24, mortarBrick);
    member(scene, box, side, side.span / 2, .17, -.03, side.span, .43, .3, castStone);
  }
  const cross = elevation(front.point(frontU), back.point(backU));
  member(scene, box, cross, cross.span / 2, -.04, 0, cross.span, .14, archWidth, shadedPaving);
}

function innerGallery(scene, box, side) {
  facade(scene, box, side, { bottom: porchHeight, rows: [[5.25, 1.83], [8.59, 1.83], [11.9, 1.62]] });
  facade(scene, box, side, { top: porchHeight, out: -1.55, rows: [[1.83, 2.03]] });
  member(scene, box, side, side.span / 2, .03, -.64, side.span, .19, 1.89, shadedPaving);
  member(scene, box, side, side.span / 2, porchHeight - .12, -.69, side.span, .26, 1.68, castStone);
  const bays = Math.round(side.span / 3.85);
  for (let i = 0; i <= bays; i++) {
    const u = .22 + (side.span - .44) * i / bays;
    const [x, z] = side.point(u, -.12);
    const pillar = new T.Mesh(column, castStone);
    pillar.position.set(x, 1.7, z);
    pillar.scale.set(.42, 3.4, .42);
    scene.add(pillar);
    for (const y of [.13, 3.33]) member(scene, box, side, u, y, -.12, .57, .21, .57, cipollino);
  }
  for (const y of [6.92, 10.25, 13.52, 14.08]) {
    member(scene, box, side, side.span / 2, y, .04, side.span, .19, .19, castStone);
  }
}

function addResidence(scene, shell, box, surface, holes) {
  // The 2024 aerial establishes the U-shaped flat roof and the separate angled wing.
  surface(scene, shell, roofCover, .12, eave - .09, holes);
  const front = elevation(shell[0], shell[4]);
  const back = elevation(shell[66], shell[68]);
  const frontU = front.span * .5;
  const backU = T.MathUtils.clamp(back.project(front.point(frontU)), 6, back.span - 6);
  facade(scene, box, front, { portal: frontU });
  facade(scene, box, back, { portal: backU });
  courses(scene, box, front, frontU);
  courses(scene, box, back, backU);
  portalTrim(scene, box, front, frontU, true);
  portalTrim(scene, box, back, backU, false);
  portalReveal(scene, box, front, frontU, back, backU);
  for (let i = 4; i < shell.length; i++) {
    if (i === 66 || i === 67) continue;
    const side = elevation(shell[i], shell[(i + 1) % shell.length]);
    if ([61, 62, 63].includes(i)) innerGallery(scene, box, side);
    else {
      facade(scene, box, side);
      courses(scene, box, side);
    }
  }
  // Roof-mounted ventilation blocks sit well back from the parapet.
  for (const [x, z, width, depth] of [[-211.4, -285.4, 3.1, 3.02], [-141.3, -300, 3.1, 3.7], [-177.8, -322.1, 4.2, 3.3]]) {
    box(scene, x, eave + .35, z, width, .67, depth, mortarBrick);
    box(scene, x, eave + .74, z, width + .16, .12, depth + .16, roofCover);
  }
}

export function addMartelCollege(scene, name, shell, height, box, surface, roof, holes = []) {
  if (name !== 'Martel College' || shell.length !== 73) return false;
  const details = new T.Group();
  addResidence(details, shell, box, surface, holes);
  mergeBuildingMeshes(details, scene);
  return true;
}

function roundBand(scene, x, z, radius, start, sweep, height, center, material, openEnded = true) {
  const mesh = new T.Mesh(new T.CylinderGeometry(radius, radius, height, 48, 1, openEnded, start, sweep), material);
  mesh.position.set(x, center, z);
  scene.add(mesh);
}

export function addMartelStairTower(scene, name, shell, height, box) {
  // The rounded base is already encoded in the shared North Servery mapping.
  if (name !== 'North Servery' || shell.length !== 81 || shell[40][0] !== -188.58) return;
  const details = new T.Group();
  const [x, z] = [-197.0, -277.3];
  const radius = 4.95;
  roundBand(details, x, z, radius + .28, 0, Math.PI * 2, .52, height + .48, castStone, false);
  roundBand(details, x, z, radius, 0, Math.PI * 2, 3.04, height + 2.23, deepBrick, false);
  roundBand(details, x, z, radius + .22, 0, Math.PI * 2, .16, height + 3.21, castStone);
  roundBand(details, x, z, radius + .34, 0, Math.PI * 2, .31, height + 3.84, roofCover, false);
  for (let index = 0; index < 12; index++) {
    const angle = .42 + index * 2.47 / 11;
    const px = x + Math.sin(angle) * radius;
    const pz = z + Math.cos(angle) * radius;
    box(details, px, height + 2.11, pz, .37, 1.82, .22, redFrame).rotation.y = angle;
    box(details, px + .135 * Math.sin(angle), height + 2.12, pz + .135 * Math.cos(angle),
      .26, 1.68, .07, darkGlass).rotation.y = angle;
  }
  // The courtyard side continues the perimeter bands and low terrace balustrade.
  const segments = shell.slice(34, 48);
  for (let i = 0; i < segments.length - 1; i++) {
    const side = elevation(segments[i], segments[i + 1]);
    for (const y of [3.41, 6.87, height - .24, height + .06]) {
      member(details, box, side, side.span / 2, y, .022, side.span + .07, .16, .29, castStone);
    }
    if (side.span > 1) {
      const center = side.span / 2;
      member(details, box, side, center, height + .78, .015, side.span + .11, .07, .085, stairRail);
      member(details, box, side, center, height + .47, .015, .075, .69, .084, stairRail);
      for (const y of [2.05, 5.25, 8.64]) {
        const width = Math.min(1.48, side.span * .66);
        member(details, box, side, center, y, .135, width + .22, 1.49, .27, redFrame);
        member(details, box, side, center, y, .244, width, 1.35, .11, darkGlass);
      }
    }
  }
  mergeBuildingMeshes(details, scene);
}
