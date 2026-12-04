import * as T from 'three';
import { addMasonry } from './masonry.js';
import { mergeBuildingMeshes } from './merge-building-meshes.js';

const finish = (color, roughness = .85) => new T.MeshStandardMaterial({ color, roughness });
const towerBrick = finish(0xa06958);
const commonsBrick = finish(0xaf7865);
const herringbone = finish(0x8e5145);
const concrete = finish(0xd0c6b4);
const stoneTrim = finish(0xe0d3bd);
const blueBrick = finish(0x2b4a63, .52);
const deepBlue = finish(0x233848);
const glass = finish(0x4c6166, .4);
const darkGlass = finish(0x344a50, .36);
const aluminum = finish(0x9c9c96, .62);
const redFrame = finish(0x81473d, .66);
const roofCover = finish(0xaeae9f);
for (const material of [towerBrick, commonsBrick, blueBrick]) addMasonry(material, true);
const roundColumn = new T.CylinderGeometry(.5, .5, 1, 12);

function normalSign(ring) {
  return ring.reduce((area, [x, z], i) => {
    const [nextX, nextZ] = ring[(i + 1) % ring.length];
    return area + x * nextZ - nextX * z;
  }, 0) > 0 ? -1 : 1;
}

function face(a, b, sign) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const dx = (b[0] - a[0]) / length, dz = (b[1] - a[1]) / length;
  return {
    length,
    yaw: -Math.atan2(dz, dx),
    point: (u, v = 0) => [a[0] + dx * u - sign * dz * v, a[1] + dz * u + sign * dx * v],
  };
}

function member(group, box, f, u, y, out, width, height, depth, material) {
  const [x, z] = f.point(u, out);
  box(group, x, y, z, width, height, depth, material).rotation.y = f.yaw;
}

function cylinder(group, f, u, y, out, diameter, height, material) {
  const [x, z] = f.point(u, out);
  const column = new T.Mesh(roundColumn, material);
  column.position.set(x, y, z);
  column.scale.set(diameter, height, diameter);
  group.add(column);
}

function panel(group, box, f, u, y, d, width, height, frame, glazing = darkGlass) {
  member(group, box, f, u, y, d, width + .12, height + .12, .15, frame);
  member(group, box, f, u, y, d + .085, width, height, .045, glazing);
  member(group, box, f, u, y, d + .121, .037, height, .029, frame);
}

function flatRoof(group, box, surface, ring, top, wall, holes = []) {
  surface(group, ring, roofCover, .10, top - .19, holes);
  for (const [index, point] of ring.entries()) {
    const f = face(point, ring[(index + 1) % ring.length], 1);
    member(group, box, f, f.length / 2, top - .12, 0, f.length, .45, .22, wall);
    member(group, box, f, f.length / 2, top + .12, 0, f.length, .07, .29, concrete);
  }
}

function notch(f, inset) {
  return [f.point(f.length * .30), f.point(f.length * .30, -inset),
    f.point(f.length * .70, -inset), f.point(f.length * .70)];
}

function wingWindows(group, box, f, count, skipGround = false) {
  const step = f.length / count;
  for (const [level, y] of [1.76, 4.98, 7.96, 10.94].entries()) {
    if (!level && skipGround) continue;
    for (let i = 0; i < count; i++) {
      const u = (i + .5) * step;
      const width = Math.min(step * .64, 2.15);
      panel(group, box, f, u, y, .035, width, level ? 1.56 : 2.38, redFrame, glass);
      member(group, box, f, u, y - (level ? .84 : 1.23), .085, width + .26, .14, .25, concrete);
    }
  }
}

function addCommons(group, shell, box, surface, sign, holes) {
  const frontStart = 37;
  const commons = [...shell.slice(0, 8), ...shell.slice(32)];
  const commonsTop = 13.27;
  const front = face(shell[frontStart], shell[frontStart + 1], sign);
  const start = front.length * .12, end = front.length * .91;
  const courtDepth = 2.18, below = 3.76, length = end - start;
  const center = (start + end) / 2;
  const courtWall = [...commons.slice(0, -1), front.point(start), front.point(start, -courtDepth),
    front.point(end, -courtDepth), front.point(end), commons.at(-1)];
  surface(group, courtWall, commonsBrick, below + .95, -.95, holes);
  surface(group, commons, commonsBrick, commonsTop - below - .2, below, holes);
  flatRoof(group, box, surface, commons, commonsTop, commonsBrick, holes);
  member(group, box, front, center, 3.61, -courtDepth / 2, length, .44, courtDepth + .38, concrete);
  member(group, box, front, center, .07, -courtDepth / 2, length, .14, courtDepth + .45, stoneTrim);

  // Brown Commons has a shallow covered walk with cast concrete columns and blue glazed brick.
  const spacing = length / 9;
  for (let i = 0; i <= 9; i++) {
    const u = start + spacing * i;
    cylinder(group, front, u, 1.78, -.22, .55, 3.54, stoneTrim);
    cylinder(group, front, u, .12, -.22, .67, .23, concrete);
    if (i === 9) continue;
    const mid = u + spacing / 2;
    panel(group, box, front, mid, 1.57, -courtDepth + .12, spacing - .47, 2.7, redFrame, glass);
    member(group, box, front, mid, .19, -courtDepth + .18, spacing - .08, .26, .23, blueBrick);
    member(group, box, front, mid, 2.33, -courtDepth + .246, spacing - .47, .055, .027, redFrame);
    const entry = i === 4 || i === 5;
    if (entry) {
      member(group, box, front, mid, 1.26, -courtDepth + .26, .047, 2.11, .072, redFrame);
      for (const side of [-1, 1]) {
        member(group, box, front, mid + side * .18, 1.05, -courtDepth + .31, .042, .29, .065, aluminum);
      }
    } else {
      member(group, box, front, mid, .67, -courtDepth + .24, spacing - .32, .053, .12, blueBrick);
    }
    member(group, box, front, mid, 3.36, -courtDepth / 2, .67, .084, .15, stoneTrim);
  }
  for (const y of [3.93, 8.62, 12.71]) {
    member(group, box, front, center, y, .045, length + .18, .17, .24, blueBrick);
  }
  for (const edge of [0, 1, 37, 38]) {
    const f = face(shell[edge], shell[(edge + 1) % shell.length], sign);
    wingWindows(group, box, f, Math.max(2, Math.round(f.length / 3.75)), edge === frontStart);
  }
}

function addQuadWing(group, shell, box, surface, sign) {
  const wing = [...shell.slice(7, 12), ...shell.slice(29, 33)];
  const top = 12.54;
  surface(group, wing, commonsBrick, top + .75, -.95);
  flatRoof(group, box, surface, wing, top, commonsBrick);
  for (const edge of [8, 31]) {
    const f = face(shell[edge], shell[edge + 1], sign);
    const count = Math.round(f.length / 3.62);
    wingWindows(group, box, f, count);
    for (const y of [3.07, 6.36, 9.36]) {
      member(group, box, f, f.length / 2, y, .023, f.length, .13, .18, concrete);
    }
  }

  // The National Register records stacked blue half-cylinders on the tower-to-addition link.
  const connection = face(shell[29], shell[30], sign);
  for (const y of [5.15, 8.19, 11.22]) {
    cylinder(group, connection, .85, y, -.75, 3.25, 2.66, blueBrick);
    cylinder(group, connection, .85, y + 1.31, -.75, 3.36, .19, concrete);
  }
}

function addTowerFace(group, box, f, base, story) {
  const bayCount = 14;
  const step = (f.length - .76) / bayCount;
  const top = base + 7 * story;
  const shade = .9;
  for (let index = 0; index <= bayCount; index++) {
    const u = .38 + index * step;
    member(group, box, f, u, base + 7 * story / 2 - .13, .09, .15, 7 * story + .26, .39, concrete);
    member(group, box, f, u, top + .35, .075, .16, .62, .25, herringbone);
    if (index === bayCount) continue;
    const x = u + step / 2;
    panel(group, box, f, x, 1.68, -shade + .11, step - .19, 2.62, aluminum, glass);
    for (let floor = 0; floor < 7; floor++) {
      const y = base + floor * story;
      member(group, box, f, x, y + .44, .042, step - .24, .74, .14, herringbone);
      panel(group, box, f, x, y + 1.71, .014, step - .24, 1.61, aluminum, glass);
      member(group, box, f, x, y + 2.62, .097, step - .24, .24, .048, darkGlass);
    }
  }
}

function addBrownTower(group, shell, box, surface, sign) {
  const [northEast, southEast, southWest, northWest] = [12, 22, 26, 28].map(i => shell[i]);
  const east = face(northEast, southEast, sign);
  const south = face(southEast, southWest, sign);
  const west = face(southWest, northWest, sign);
  const north = face(northWest, northEast, sign);
  const ring = [northEast, southEast, ...notch(south, 2.04), southWest,
    northWest, ...notch(north, 1.97)];
  const story = 3.02, base = 3.76;
  const top = base + story * 7 + .65;
  const lower = [north.point(north.length - .9), south.point(.9),
    south.point(south.length - .9), north.point(.9)];
  surface(group, lower, towerBrick, base + .58, -.58);
  surface(group, ring, towerBrick, top - base - .23, base);
  flatRoof(group, box, surface, ring, top, towerBrick);

  addTowerFace(group, box, east, base, story);
  addTowerFace(group, box, west, base, story);
  for (const f of [north, south]) {
    const mid = f.length / 2;
    for (let floor = 0; floor < 7; floor++) {
      const y = base + floor * story;
      panel(group, box, f, mid, y + 1.38, -1.91, 1.05, 1.82, aluminum);
      member(group, box, f, mid, y + .38, -1.87, 1.17, .52, .09, blueBrick);
    }
    for (const offset of [-2.7, 2.7]) cylinder(group, f, mid + offset, 1.86, -.3, .70, 3.73, blueBrick);
  }
  for (const f of [east, west]) {
    const center = f.length / 2;
    const canopyDepth = f === east ? 4.35 : 2.64;
    member(group, box, f, center, 3.13, canopyDepth / 2 - .62, 8.15, .22, canopyDepth, concrete);
    for (const dx of [-3.42, 3.42]) {
      member(group, box, f, center + dx, 1.54, canopyDepth - 1.2, .21, 3.08, .10, aluminum);
      member(group, box, f, center + dx, 1.54, canopyDepth - 1.2, .10, 3.08, .21, aluminum);
    }
  }
  const coreDepth = Math.min(7.25, north.length * .33);
  member(group, box, north, north.length / 2 + .10, top + 1.02,
    -11.28, 5.52, 2.05, coreDepth, towerBrick);
  member(group, box, north, north.length / 2 + .10, top + 2.11,
    -11.28, 5.64, .15, coreDepth + .18, concrete);
}

export function addBrownCollege(scene, name, shell, height, box, surface, roof, holes) {
  if (name !== 'Brown College') return false;
  const group = new T.Group();
  const sign = normalSign(shell);
  addCommons(group, shell, box, surface, sign, holes);
  addQuadWing(group, shell, box, surface, sign);
  addBrownTower(group, shell, box, surface, sign);
  mergeBuildingMeshes(group, scene);
  return true;
}
