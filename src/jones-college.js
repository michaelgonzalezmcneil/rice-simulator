import * as T from 'three';
import { addMasonry } from './masonry.js';
import { mergeBuildingMeshes } from './merge-building-meshes.js';

const finish = (color, roughness = .86) => new T.MeshStandardMaterial({ color, roughness });
const dormBrick = finish(0xb78166);
const commonsBrick = finish(0xac715c);
const deepBrick = finish(0x8f5545);
const brickTrim = finish(0xc08f74);
const stone = finish(0xd8c6ab);
const paleStone = finish(0xdfd2b6);
const glazing = [0x4b676d, 0x526d71, 0x415c64].map(color => finish(color, .38));
const stairGlass = new T.MeshStandardMaterial({
  color: 0x759396, roughness: .27, transparent: true, opacity: .37, depthWrite: false,
});
const bronze = finish(0x514f45, .6);
const roof = finish(0xbab5a6);
const panel = finish(0x304554, .46);
const panelFrame = finish(0x647178, .53);
for (const brick of [dormBrick, commonsBrick, deepBrick, brickTrim]) addMasonry(brick, true);

function outsideSign(ring) {
  const area = ring.reduce((sum, [x, z], i) => {
    const [nx, nz] = ring[(i + 1) % ring.length];
    return sum + x * nz - nx * z;
  }, 0);
  return area > 0 ? -1 : 1;
}

function face(a, b, sign) {
  const [x, z] = a;
  const length = Math.hypot(b[0] - x, b[1] - z);
  const dx = (b[0] - x) / length, dz = (b[1] - z) / length;
  return {
    length,
    yaw: -Math.atan2(dz, dx),
    point: (u, out = 0) => [x + dx * u - sign * dz * out, z + dz * u + sign * dx * out]
  };
}

function member(group, box, f, start, end, bottom, top, out, depth, material) {
  if (end - start < .013 || top - bottom < .013) return;
  const [x, z] = f.point((start + end) / 2, out);
  box(group, x, (top + bottom) / 2, z, end - start, top - bottom, depth, material).rotation.y = f.yaw;
}

function window(group, box, f, start, end, bottom, top, inset, finish) {
  const mid = (start + end) / 2;
  member(group, box, f, start, end, bottom, top, -inset, .065, bronze);
  member(group, box, f, start + .075, end - .075, bottom + .075, top - .075, -inset + .044, .03, finish);
  member(group, box, f, mid - .039, mid + .039, bottom, top, -inset + .075, .045, bronze);
  const upper = top - (top - bottom) * .27;
  member(group, box, f, start, end, upper - .024, upper + .024, -inset + .071, .035, bronze);
}

function facade(group, box, f, top, brick, floors, { solid = false, wide = false } = {}) {
  if (f.length < .02) return;
  const wall = (start, end, bottom, head) => member(group, box, f, start, end, bottom, head, -.19, .4, brick);
  if (solid || f.length < 2.6) wall(0, f.length, -.45, top);
  else {
    const bays = Math.max(1, Math.round(f.length / (wide ? 3.2 : 3.45)));
    const step = f.length / bays;
    let base = -.45;
    for (const [level, [sill, lintel]] of floors.entries()) {
      wall(0, f.length, base, sill);
      const windowWidth = step * (wide && level === 0 ? .79 : .58);
      let previous = 0;
      for (let bay = 0; bay < bays; bay++) {
        const mid = (bay + .5) * step;
        const start = mid - windowWidth / 2, end = mid + windowWidth / 2;
        wall(previous, start, sill, lintel);
        window(group, box, f, start, end, sill, lintel, .225, glazing[(bay + level * 2) % glazing.length]);
        member(group, box, f, start - .08, end + .08, sill - .055, sill + .015, -.03, .29, stone);
        previous = end;
      }
      wall(previous, f.length, sill, lintel);
      base = lintel;
    }
    wall(0, f.length, base, top);
  }
  member(group, box, f, 0, f.length, -.15, .25, -.035, .24, brickTrim);
  member(group, box, f, 0, f.length, top - .095, top + .04, 0, .27, paleStone);
}

function solarField(group, box, f, height, start, end, rows) {
  const spacing = .91;
  const count = Math.floor((end - start) / 1.79);
  const used = count * 1.79;
  const offset = (end - start - used) / 2;
  for (let row = 0; row < rows; row++) {
    const out = -1.08 - row * spacing;
    for (let n = 0; n < count; n++) {
      const left = start + offset + n * 1.79;
      member(group, box, f, left, left + 1.70, height, height + .10, out, .78, panelFrame);
      member(group, box, f, left + .047, left + 1.653, height + .10, height + .118, out, .69, panel);
    }
  }
}

const dormFloors = [[.86, 2.59], [3.82, 5.55], [6.87, 8.61], [9.93, 11.66]];
const commonsFloors = [[.48, 3.17], [4.46, 6.4], [7.65, 9.59], [10.84, 12.78]];

function addDorm(group, shell, box, surface, roofSpan, solarRanges, holes = []) {
  const sign = outsideSign(shell);
  const top = 12.61;
  surface(group, shell, roof, .16, top - .27, holes);
  const roofFace = face(shell[roofSpan[0]], shell[roofSpan[1]], sign);
  for (const [start, end, rows] of solarRanges) {
    solarField(group, box, roofFace, top - .055, roofFace.length * start, roofFace.length * end, rows);
  }
  const midpoint = roofFace.length / 2;
  member(group, box, roofFace, midpoint - 3.2, midpoint + 3.2, top - .12, top + .83, -7.46, 3.8, brickTrim);
  member(group, box, roofFace, midpoint - 3.38, midpoint + 3.38, top + .83, top + .98, -7.46, 4.1, roof);
  for (let i = 0; i < shell.length; i++) {
    const f = face(shell[i], shell[(i + 1) % shell.length], sign);
    facade(group, box, f, top, dormBrick, dormFloors, { solid: f.length < 8 });
    for (const [sill] of dormFloors) {
      member(group, box, f, 0, f.length, sill - .24, sill - .155, -.03, .22, brickTrim);
    }
  }
}

export function addJonesCollege(scene, name, shell, height, box, surface, mappedRoof, holes) {
  if (name !== 'Jones College') return false;
  if (shell.length !== 6) return false;
  const group = new T.Group();
  // The separately mapped six-point building is the Lloyd & Morgan north dorm.
  // The later east-side Commons belongs to the shared North Servery footprint.
  addDorm(group, shell, box, surface, [3, 4], [[.06, .47, 8], [.72, .88, 8]], holes);
  mergeBuildingMeshes(group, scene);
  return true;
}

export function splitJonesServery(name, shell) {
  // October 2024 NAIP separates the U-shaped Jones court's south and east
  // roofs from the remainder of this shared map outline.
  if (name !== 'North Servery' || shell.length !== 81
    || shell[0][0] !== -220.17 || shell[26][1] !== -220.23) return undefined;
  return {
    south: [...shell.slice(0, 9), ...shell.slice(74)],
    commons: [...shell.slice(8, 27), ...shell.slice(68, 75)],
    remainder: shell.slice(26, 69)
  };
}

function stairTower(group, box, f, top) {
  const length = f.length;
  member(group, box, f, 0, length, 0, .63, -.12, .31, deepBrick);
  for (const [low, high] of [[.63, 3.43], [3.68, 6.74], [6.99, 10.05], [10.30, 13.27]]) {
    member(group, box, f, 0, length, low + .034, high - .035, -.116, .038, stairGlass);
    member(group, box, f, 0, .044, low, high, -.08, .096, bronze);
    member(group, box, f, 0, length, low, low + .067, -.08, .085, bronze);
    member(group, box, f, 0, length, low + .10, low + .22, -.72, 1.2, stone);
    member(group, box, f, 0, length, low + 1.06, low + 1.12, -.35, .057, bronze);
    member(group, box, f, length / 2 - .022, length / 2 + .022,
      low + .20, low + 1.09, -.35, .055, bronze);
    member(group, box, f, 0, length, high, high + .24, -.09, .31, stone);
  }
  member(group, box, f, 0, length, 13.51, top, -.12, .34, deepBrick);
  member(group, box, f, 0, length, top - .14, top + .1, -.035, .41, paleStone);
}

function addCommons(group, ring, box, surface) {
  const top = 13.84;
  const towerTop = 15.08;
  const sign = outsideSign(ring);
  surface(group, ring, roof, .17, top - .25);
  // Keep the distinct curved stair bay at the covered entrance. The top
  // cap follows the mapped curve and closes back into the main Commons.
  const stairRing = ring.slice(8, 19);
  surface(group, stairRing, roof, .17, towerTop - .16);
  for (let i = 0; i < ring.length; i++) {
    const f = face(ring[i], ring[(i + 1) % ring.length], sign);
    if (i >= 8 && i < 18) {
      stairTower(group, box, f, towerTop);
      continue;
    }
    const courtFacing = [0, 1, 7].includes(i);
    facade(group, box, f, top, commonsBrick, commonsFloors, { wide: courtFacing, solid: i === 18 });
    if (courtFacing) {
      member(group, box, f, 0, f.length, 3.37, 3.61, .47, 1.33, stone);
      member(group, box, f, 0, f.length, 3.64, 3.72, -.025, .21, deepBrick);
    }
    if (f.length > 6) for (const band of [4.13, 7.3, 10.54]) {
      member(group, box, f, 0, f.length, band, band + .095, -.028, .23, brickTrim);
    }
  }
  // The tall element reads from the court above the curved glazing.
  const f = face(ring[8], ring[18], sign);
  member(group, box, f, .12, f.length - .12, top - .4, towerTop, -.58, .26, deepBrick);
}

export function addJonesCentralSouth(scene, model, box, surface) {
  const group = new T.Group();
  addDorm(group, model.south, box, surface, [0, 2], [[.12, .91, 6]]);
  addCommons(group, model.commons, box, surface);
  mergeBuildingMeshes(group, scene);
}
