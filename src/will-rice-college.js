import * as T from 'three';
import { addMasonry } from './masonry.js';
import { mergeBuildingMeshes } from './merge-building-meshes.js';

const finish = (color, roughness = .83) => new T.MeshStandardMaterial({ color, roughness });
const oldBrick = finish(0xb1775b);
const pierBrick = finish(0xa6654d);
const stucco = finish(0xd6c7ae);
const newBrick = finish(0xb48b77);
const stone = finish(0xe0cbb0);
const shadowStone = finish(0xb5a086);
const terracotta = finish(0x975a47);
const seamMetal = finish(0x829592, .64);
const commonsRoof = finish(0xc8cdc4);
const surround = finish(0x644e44);
const warmGlass = finish(0x4e5051, .41);
const courtGlass = finish(0x506467, .41);
const bronze = finish(0x625747, .57);
const tiles = [finish(0x365463), finish(0x727452), finish(0xc0a06f), finish(0x985e49)];
for (const material of [oldBrick, pierBrick, newBrick]) addMasonry(material, true);

function ringSign(ring) {
  const area = ring.reduce((sum, [x, z], i) => {
    const [nextX, nextZ] = ring[(i + 1) % ring.length];
    return sum + x * nextZ - nextX * z;
  }, 0);
  return area > 0 ? -1 : 1;
}

function frame(a, b, sign) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const dx = (b[0] - a[0]) / length, dz = (b[1] - a[1]) / length;
  return {
    length, angle: -Math.atan2(dz, dx), sign,
    point: (u, d = 0) => [a[0] + dx * u - dz * sign * d, a[1] + dz * u + dx * sign * d]
  };
}

function member(group, box, side, u, y, d, width, height, depth, material) {
  const [x, z] = side.point(u, d);
  box(group, x, y, z, width, height, depth, material).rotation.y = side.angle;
}

function wallStrip(group, box, side, y, height, offset, depth, material) {
  member(group, box, side, side.length / 2, y, offset, side.length + .025, height, depth, material);
}

function profile(group, side, station, y, d, shape, depth, material) {
  const geometry = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 7 });
  if (side.sign < 0) geometry.translate(0, 0, -depth);
  const mesh = new T.Mesh(geometry, material);
  const [x, z] = side.point(station, d);
  mesh.position.set(x, y, z);
  mesh.rotation.y = side.angle;
  group.add(mesh);
}

function openingPath(shape, left, right, bottom, top, arched) {
  shape.moveTo(left, bottom);
  if (arched) {
    const radius = (right - left) / 2;
    shape.lineTo(left, top - radius);
    shape.absarc((left + right) / 2, top - radius, radius, Math.PI, 0, true);
  } else {
    shape.lineTo(left, top);
    shape.lineTo(right, top);
  }
  shape.lineTo(right, bottom);
  shape.closePath();
  return shape;
}

function wall(group, side, top, finish, openings, lower = -.7) {
  const face = new T.Shape();
  openingPath(face, 0, side.length, lower, top, false);
  for (const { u, width, bottom, head, arched } of openings) {
    face.holes.push(openingPath(new T.Path(), u - width / 2, u + width / 2, bottom, head, arched));
  }
  profile(group, side, 0, 0, -.46, face, .46, finish);
}

function finishOpening(group, box, side, opening, options = {}) {
  const { u, width, bottom, head, arched } = opening;
  const { inset = .37, trim = stone, glass = warmGlass, mullions = true } = options;
  const height = head - bottom;
  const y = (head + bottom) / 2;
  const frameHeight = arched ? height - width / 2 : height;
  const archBottom = arched ? head - width / 2 : head;
  if (arched) {
    const archGlass = openingPath(new T.Shape(), -width / 2 + .015, width / 2 - .015, bottom + .015, head - .015, true);
    profile(group, side, u, 0, -inset, archGlass, .035, glass);
    const band = new T.Shape();
    const r = width / 2;
    band.absarc(0, 0, r + .15, Math.PI, 0, true);
    band.absarc(0, 0, r, 0, Math.PI, false);
    band.closePath();
    profile(group, side, u, archBottom, -.05, band, .18, trim);
    member(group, box, side, u, head + .075, .094, Math.min(.20, width * .18), .23, .17, shadowStone);
  } else {
    member(group, box, side, u, y, -inset, width, height, .07, glass);
    member(group, box, side, u, head + .095, .04, width + .23, .19, .21, trim);
  }
  for (const dx of [-width / 2, width / 2]) {
    member(group, box, side, u + dx, bottom + frameHeight / 2, .025, .12, frameHeight, .18, trim);
  }
  member(group, box, side, u, bottom - .035, .055, width + .29, .13, .38, trim);
  if (mullions) {
    member(group, box, side, u, y, -inset + .055, .047, height, .035, surround);
    member(group, box, side, u, archBottom - .10, -inset + .065, width - .05, .065, .035, surround);
  }
}

function bayCenters(length, spacing, end = .75) {
  const count = Math.max(0, Math.round((length - end * 2) / spacing));
  return Array.from({ length: count }, (_, i) => end + (length - end * 2) * (i + .5) / count);
}

function tiledFrieze(group, box, side, y) {
  wallStrip(group, box, side, y, .43, .02, .19, tiles[0]);
  wallStrip(group, box, side, y + .28, .12, .07, .31, stone);
  wallStrip(group, box, side, y - .28, .12, .07, .31, stone);
  for (let u = .45; u < side.length - .25; u += .57) {
    member(group, box, side, u, y, .126, .28, .23, .034, tiles[1]);
    member(group, box, side, u, y, .151, .13, .13, .028, tiles[2]);
    member(group, box, side, u + .20, y - .102, .122, .09, .064, .028, tiles[3]);
    member(group, box, side, u + .20, y + .102, .122, .09, .064, .028, tiles[2]);
  }
}

function bandedPier(group, box, side, u, from, to, size) {
  member(group, box, side, u, (from + to) / 2, .155, size, to - from, .46, pierBrick);
  for (let y = from + .55; y < to - .25; y += .66) {
    member(group, box, side, u, y, .166, size + .034, .14, .48, stone);
  }
  for (const [y, factor, height] of [[from + .15, 1.57, .28], [to - .21, 1.18, .22], [to - .075, 1.48, .15]]) {
    member(group, box, side, u, y, .16, size * factor, height, .54, stone);
  }
}

function roofMesh(group, surface, shell, top, roof, covering, holes) {
  if (!roof) {
    surface(group, shell, covering, .24, top, holes);
    return;
  }
  const { points, indices } = roof;
  const geometry = new T.BufferGeometry();
  const pos = new T.Float32BufferAttribute(points.flat(), 3);
  const faces = [];
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2];
    const [x,,z] = points[a], [mx,,mz] = points[b], [qx,,qz] = points[c];
    const upward = (mz - z) * (qx - x) - (mx - x) * (qz - z);
    if (Math.abs(upward) > .00001) faces.push(...(upward > 0 ? [a, b, c] : [a, c, b]));
  }
  geometry.setAttribute('position', pos);
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(geometry, covering);
  mesh.position.y = top;
  group.add(mesh);
}

function addOldTower(group, box, surface, shell, eave) {
  // The October 2024 aerial shows the pale tower roof between the tiled wings.
  // The projecting south stair bay remains below it on the measured roof mesh.
  const north = frame(shell[2], shell[3], ringSign(shell));
  const tower = [north.point(.13, -.24), north.point(north.length - .13, -.24),
    north.point(north.length - .13, -7.4), north.point(.13, -7.4)];
  const top = eave + 3.65;
  surface(group, tower, stucco, 3.68, eave - .02);
  surface(group, tower, stone, .16, top);
  const sign = ringSign(tower);
  for (const [index, start] of tower.entries()) {
    const side = frame(start, tower[(index + 1) % tower.length], sign);
    wallStrip(group, box, side, top - 3.34, .17, .06, .22, stone);
    wallStrip(group, box, side, top + .165, .18, .05, .27, stone);
    tiledFrieze(group, box, side, top - .50);
    for (const u of bayCenters(side.length, 1.65, .8)) {
      member(group, box, side, u, top - 1.94, .018, .64, 1.76, .10, shadowStone);
      member(group, box, side, u, top - 1.94, .077, .50, 1.60, .035, warmGlass);
      member(group, box, side, u, top - 2.81, .055, .86, .15, .24, stone);
    }
  }
}

function addOldDorm(group, box, surface, shell, roof, holes) {
  const eave = 11.38;
  const sign = ringSign(shell);
  surface(group, shell, shadowStone, .68, -.79, holes);
  surface(group, shell, stucco, 0, eave - .02, holes);
  roofMesh(group, surface, shell, eave, roof, terracotta, holes);
  for (const [i, start] of shell.entries()) {
    const side = frame(start, shell[(i + 1) % shell.length], sign);
    const entrance = i === 2 || i === 10;
    const longitudinal = [0, 4, 8, 12, 15].includes(i);
    const centers = side.length < 2.7 ? [] : bayCenters(side.length, longitudinal ? 2.62 : 2.33);
    const openings = centers.flatMap(u => [
      { u, width: .96, bottom: 1.06, head: 3.22, arched: longitudinal && i !== 0 },
      { u, width: .91, bottom: 4.56, head: 6.58, arched: false },
      { u, width: .83, bottom: 7.90, head: 10.18, arched: longitudinal }
    ]);
    if (entrance) {
      const u = side.length / 2;
      const wideDoor = { u, width: 2.18, bottom: .30, head: 3.63, arched: true };
      const keep = openings.filter(o => Math.abs(o.u - u) > 1.62 || o.bottom > 3.65);
      openings.splice(0, openings.length, ...keep, wideDoor);
    }
    wall(group, side, eave, stucco, openings);
    wallStrip(group, box, side, .32, .59, .02, .19, shadowStone);
    wallStrip(group, box, side, 3.78, .27, .041, .25, oldBrick);
    wallStrip(group, box, side, 7.20, .21, .052, .26, stone);
    wallStrip(group, box, side, eave - .42, .22, .056, .34, stone);
    wallStrip(group, box, side, eave + .02, .15, .058, .32, terracotta);
    for (const opening of openings) finishOpening(group, box, side, opening);
    if (longitudinal) {
      for (const u of centers.slice(1).map((u, n) => (u + centers[n]) / 2)) {
        bandedPier(group, box, side, u, .68, 3.60, .31);
        bandedPier(group, box, side, u, 7.38, 10.72, .24);
      }
    }
    if (entrance) {
      for (const dx of [-1.34, 1.34]) bandedPier(group, box, side, side.length / 2 + dx, .25, 3.77, .42);
      member(group, box, side, side.length / 2, .074, .30, 2.98, .15, .68, stone);
    }
  }
  addOldTower(group, box, surface, shell, eave);
}

function addNewDorm(group, box, surface, shell, roof, holes) {
  const eave = 13.32;
  const sign = ringSign(shell);
  surface(group, shell, shadowStone, .63, -.74, holes);
  surface(group, shell, seamMetal, 0, eave - .02, holes);
  roofMesh(group, surface, shell, eave, roof, seamMetal, holes);
  for (const [i, start] of shell.entries()) {
    const side = frame(start, shell[(i + 1) % shell.length], sign);
    const centers = bayCenters(side.length, 3.1, .85);
    const court = i === 3;
    const openings = centers.flatMap((u, index) => {
      const atEnd = index === 0 || index === centers.length - 1;
      const entry = court && (index === 4 || index === centers.length - 5);
      return [
        { u, width: entry ? 1.98 : 1.34, bottom: entry ? .23 : .76, head: 3.06, arched: false },
        { u, width: 1.35, bottom: 4.18, head: 6.18, arched: false },
        { u, width: 1.35, bottom: 7.42, head: 9.43, arched: false },
        { u, width: court && atEnd ? 2.30 : 1.35, bottom: court && atEnd ? 10.34 : 10.65,
          head: 12.65, arched: false, balcony: court && atEnd }
      ];
    });
    wall(group, side, eave, newBrick, openings);
    wallStrip(group, box, side, .34, .61, .026, .17, shadowStone);
    wallStrip(group, box, side, 3.43, .18, .039, .24, stone);
    wallStrip(group, box, side, eave -.06, .29, .07, .36, seamMetal);
    for (const opening of openings) {
      finishOpening(group, box, side, opening, { glass: courtGlass, trim: shadowStone });
      if (opening.balcony) {
        const { u, bottom, width } = opening;
        member(group, box, side, u, bottom - .02, .37, width + .22, .18, .82, stone);
        member(group, box, side, u, bottom + .91, .74, width + .10, .069, .084, bronze);
        for (let picket = -5; picket <= 5; picket++) {
          const dx = picket * width / 11;
          member(group, box, side, u + dx, bottom + .46, .74, .036, .90, .046, bronze);
        }
        for (const end of [-1, 1]) {
          member(group, box, side, u + end * width / 2, bottom + .91, .41, .069, .069, .68, bronze);
          member(group, box, side, u + end * width / 2, bottom + .46, .74, .065, .90, .065, bronze);
        }
      }
    }
  }
}

function addCommons(group, box, surface, shell, roof, holes) {
  const sign = ringSign(shell);
  const eave = 4.62;
  surface(group, shell, shadowStone, .55, -.63, holes);
  surface(group, shell, commonsRoof, .23, eave, holes);
  const x = shell.reduce((sum, [x]) => sum + x / shell.length, 0);
  const z = shell.reduce((sum, [, z]) => sum + z / shell.length, 0);
  const upperRoof = shell.map(([px, pz]) => [x + (px - x) * .77, z + (pz - z) * .83]);
  surface(group, upperRoof, commonsRoof, .42, eave + .22);
  for (const [i, start] of shell.entries()) {
    const side = frame(start, shell[(i + 1) % shell.length], sign);
    const court = i === 5;
    const centers = bayCenters(side.length, court ? 3.3 : 3.6, .54);
    const widths = court ? 2.50 : 1.94;
    const openings = centers.map((u, index) => ({
      u, width: widths, bottom: court && index < 2 ? .22 : .66, head: 3.51, arched: false
    }));
    wall(group, side, eave, newBrick, openings);
    wallStrip(group, box, side, eave - .04, .29, .09, .40, commonsRoof);
    wallStrip(group, box, side, .19, .34, .05, .27, shadowStone);
    for (const opening of openings) finishOpening(group, box, side, opening, { glass: courtGlass, trim: stone });
    if (court) {
      const u = side.length * .76;
      member(group, box, side, u, 3.76, .46, 6.9, .20, .96, seamMetal);
    }
  }
}

const models = new Map([
  ['Will Rice College Old Dorm', addOldDorm],
  ['Will Rice College New Dorm', addNewDorm],
  ['Will Rice College Commons', addCommons]
]);

export function addWillRiceCollege(scene, name, shell, height, box, surface, roof, holes) {
  const model = models.get(name);
  if (!model) return false;
  const group = new T.Group();
  model(group, box, surface, shell, roof, holes);
  mergeBuildingMeshes(group, scene);
  return true;
}
