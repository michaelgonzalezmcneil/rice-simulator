import * as T from 'three';
import { addClayTile, addLimestone, addMasonry } from './masonry.js';

const finish = (color, roughness = .9) => new T.MeshStandardMaterial({ color, roughness });
const plaster = finish(0xd8cdb6);
const cream = finish(0xe2d5bd);
const stone = finish(0xbfa88a);
const brick = finish(0xad7960);
const darkBrick = finish(0x95634c);
const roseBrick = finish(0xb68d76);
const blendBrick = finish(0xc2a186);
const tile = finish(0x9e5944);
const slate = finish(0x536766);
const roofDeck = finish(0x8a8680);
const bronze = finish(0x514233);
const glass = finish(0x385256, .38);
for (const material of [brick, darkBrick, roseBrick, blendBrick]) addMasonry(material, true);
[cream, stone].forEach(addLimestone);
addClayTile(tile);

function facadeFrame(ring, index) {
  const area = ring.reduce((sum, [x, z], i) => {
    const [nextX, nextZ] = ring[(i + 1) % ring.length];
    return sum + x * nextZ - nextX * z;
  }, 0);
  const a = ring[index], b = ring[(index + 1) % ring.length];
  const [start, end] = area > 0 ? [b, a] : [a, b];
  const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
  const dx = (end[0] - start[0]) / length;
  const dz = (end[1] - start[1]) / length;
  return {
    length,
    yaw: -Math.atan2(dz, dx),
    at: (u, depth) => [start[0] + dx * u - dz * depth, start[1] + dz * u + dx * depth]
  };
}

function mounted(scene, frame, geometry, material, depth = 0) {
  const mesh = new T.Mesh(geometry, material);
  const [x, z] = frame.at(0, depth);
  mesh.position.set(x, 0, z);
  mesh.rotation.y = frame.yaw;
  scene.add(mesh);
}

function trimBox(scene, box, frame, u, y, offset, w, h, d, material) {
  const [x, z] = frame.at(u, offset);
  box(scene, x, y, z, w, h, d, material).rotation.y = frame.yaw;
}

function course(scene, box, frame, y, height, depth, material) {
  trimBox(scene, box, frame, frame.length / 2, y, .025, frame.length + depth * .54, height, depth, material);
}

function opening(u, width, bottom, head, radius = 0) {
  return { u, width, bottom, head, radius };
}

function openingOutline(path, { u, width, bottom, head, radius }, rim = 0) {
  const r = width / 2 + rim;
  path.moveTo(u - r, bottom - rim);
  path.lineTo(u - r, head + (radius ? 0 : rim));
  if (radius) {
    path.absellipse(u, head, r, radius + rim, Math.PI, 0, true, 0);
  } else {
    path.lineTo(u + r, head + rim);
  }
  path.lineTo(u + r, bottom - rim);
  path.closePath();
  return path;
}

function wall(scene, box, frame, height, material, slots, { inset = .28, casing = .082, casingFinish = stone } = {}) {
  const shape = new T.Shape([
    new T.Vector2(0, -.5), new T.Vector2(frame.length, -.5),
    new T.Vector2(frame.length, height), new T.Vector2(0, height)
  ]);
  shape.holes = slots.map(slot => openingOutline(new T.Path(), slot));
  mounted(scene, frame,
    new T.ExtrudeGeometry(shape, { depth: inset, bevelEnabled: false, curveSegments: 7 }),
    material, -inset);
  if (!slots.length) return;

  const frames = slots.map(slot => {
    const outline = openingOutline(new T.Shape(), slot, casing);
    outline.holes.push(openingOutline(new T.Path(), slot));
    return outline;
  });
  mounted(scene, frame,
    new T.ExtrudeGeometry(frames, { depth: .055, bevelEnabled: false, curveSegments: 7 }),
    casingFinish);
  mounted(scene, frame,
    new T.ShapeGeometry(slots.map(slot => openingOutline(new T.Shape(), slot, .012)), 7),
    glass, -inset + .013);
  for (const { u, width, bottom, head, radius } of slots) {
    const windowHeight = head + radius - bottom;
    trimBox(scene, box, frame, u, bottom - .040, .025, width + casing * 2.75, .105, .205, cream);
    trimBox(scene, box, frame, u, bottom + windowHeight * .5, .04 - inset, .076, windowHeight, .061, bronze);
    trimBox(scene, box, frame, u, head - windowHeight * .2, .04 - inset, width, .058, .06, bronze);
  }
}

function bayCenters(length, spacing, margin) {
  if (length < 2 * margin + 1.4) return [];
  const count = Math.max(1, Math.round((length - 2 * margin) / spacing));
  return Array.from({ length: count }, (_, i) => margin + (length - 2 * margin) * (i + .5) / count);
}

// Four eave points follow the photographed roof plan. The hip has separate
// planes, so the slope changes read in the orbit camera under directional light.
function hip(scene, rectangle, eave, rise, inset, material = tile) {
  const [a, b, c, d] = rectangle;
  const lerp = (p, q, t) => p.map((x, i) => T.MathUtils.lerp(x, q[i], t));
  const start = lerp(a, d, .5), end = lerp(b, c, .5);
  const vertices = [...rectangle, lerp(start, end, inset), lerp(start, end, 1 - inset)];
  const faces = [[0, 1, 5], [0, 5, 4], [1, 2, 5], [2, 3, 4], [2, 4, 5], [3, 0, 4]];
  const position = [];
  for (const [i, j, k] of faces) {
    const [x, z] = vertices[i], [u, v] = vertices[j], [r, s] = vertices[k];
    const order = (v - z) * (r - x) - (u - x) * (s - z) > 0 ? [i, j, k] : [i, k, j];
    for (const id of order) {
      const [x, z] = vertices[id];
      position.push(x, eave + (id >= 4 ? rise : 0), z);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.computeVertexNormals();
  scene.add(new T.Mesh(geometry, material));
}

function belt(scene, box, frame, eave, trim = cream) {
  course(scene, box, frame, .11, .44, .18, stone);
  course(scene, box, frame, eave - .16, .25, .43, trim);
  course(scene, box, frame, eave - .38, .11, .28, stone);
}

function oriel(scene, box, surface, frame, x) {
  const shape = [frame.at(x - 1.38, -.04), frame.at(x - 1.04, .76),
    frame.at(x + 1.04, .76), frame.at(x + 1.38, -.04)];
  surface(scene, shape, darkBrick, 3.32, 4.66);
  for (const [y, up, enlarge, material] of [[4.57, .18, .07, stone], [4.79, .14, .02, cream], [7.92, .19, .14, bronze]]) {
    const ring = [frame.at(x - 1.38 - enlarge, -.04), frame.at(x - 1.04 - enlarge, .76 + enlarge),
      frame.at(x + 1.04 + enlarge, .76 + enlarge), frame.at(x + 1.38 + enlarge, -.04)];
    surface(scene, ring, material, up, y);
  }
  trimBox(scene, box, frame, x, 6.28, .773, 1.89, 2.24, .075, bronze);
  for (const offset of [-.605, 0, .605]) {
    trimBox(scene, box, frame, x + offset, 6.31, .825, .50, 2.11, .044, glass);
    for (const y of [5.9, 6.88]) trimBox(scene, box, frame, x + offset, y, .854, .514, .051, .028, cream);
  }
  for (const side of [-1, 1]) {
    trimBox(scene, box, frame, x + side * .76, 4.48, .28, .2, .34, .58, darkBrick);
    const bevel = facadeFrame(shape, side < 0 ? 0 : 2);
    trimBox(scene, box, bevel, bevel.length / 2, 6.28, .018, .56, 2.09, .076, bronze);
    trimBox(scene, box, bevel, bevel.length / 2, 6.31, .063, .42, 1.91, .045, glass);
    trimBox(scene, box, bevel, bevel.length / 2, 6.83, .091, .48, .055, .028, cream);
  }
}

// Former East Hall. The court-facing oriels pick up the Bhutan-inspired
// bays identified by Rice Facilities. Twentieth-century alterations and
// individual window counts are approximated.
function addOldWing(scene, shell, box, surface) {
  const eave = 9.65;
  const endEdges = [5, 6, 7, 8];
  surface(scene, shell, slate, 0, eave);
  for (let index = 0; index < shell.length; index++) {
    const frame = facadeFrame(shell, index);
    const court = index === 9;
    const ends = endEdges.includes(index);
    const slots = [];
    const centers = bayCenters(frame.length, ends ? 2.65 : 3.77, .6);
    for (const [i, x] of centers.entries()) {
      const door = court && i === Math.floor(centers.length / 2);
      slots.push(opening(x, door ? 1.43 : 1.1, door ? .08 : .82, door ? 2.65 : 2.57, door ? .31 : 0));
      if (!(court && i % 2 === 0)) slots.push(opening(x, 1.12, 4.06, 5.97));
      slots.push(opening(x, .97, 7.82, 8.92));
    }
    wall(scene, box, frame, eave, ends ? cream : plaster, slots, { inset: .32, casing: .10, casingFinish: brick });
    belt(scene, box, frame, eave, darkBrick);
    course(scene, box, frame, 3.62, .24, .196, darkBrick);
    course(scene, box, frame, 7.59, .123, .15, brick);
    if (!court) continue;
    for (const [i, x] of centers.entries()) {
      if (i % 2 === 0 && x > 1.65 && x < frame.length - 1.65) oriel(scene, box, surface, frame, x);
    }
    for (const x of bayCenters(frame.length, .76, .15)) {
      trimBox(scene, box, frame, x, 9.28, .18, .13, .18, .42, bronze);
    }
  }
  hip(scene, [shell[4], shell[3], shell[10], shell[9]], eave + .13, 3.12, .13);
  hip(scene, [shell[6], shell[5], shell[8], shell[7]], eave + .08, 1.86, .40, slate);
}

function addCommons(scene, shell, box, surface) {
  const eave = 7.78;
  surface(scene, shell, plaster, 0, eave);
  for (let i = 0; i < shell.length; i++) {
    const frame = facadeFrame(shell, i);
    const longSide = i === 1 || i === 5;
    const slots = bayCenters(frame.length, longSide ? 3.95 : 3.45, longSide ? .6 : .9)
      .map((x, n) => {
        const entrance = i === 5 && n === 0;
        return opening(x, longSide ? 2.09 : 1.31, entrance ? .08 : 1.41, 5.53, longSide ? 1.01 : .57);
      });
    wall(scene, box, frame, eave, brick, slots, { inset: .44, casing: .25, casingFinish: plaster });
    belt(scene, box, frame, eave, darkBrick);
    course(scene, box, frame, 6.98, .21, .26, cream);
    course(scene, box, frame, 1.19, .18, .22, stone);
    for (const { u } of slots) trimBox(scene, box, frame, u, 5.53, .10, .19, .17, .16, darkBrick);
  }
  hip(scene, [shell[3], shell[0], shell[6], shell[5]], eave + .12, 3.52, .19);
}

function addTower(scene, shell, box, surface) {
  const linkEave = 7.78;
  const towerEave = 16.56;
  const towerBase = [shell[6], shell[5], shell[4], shell[3]];
  const link = [shell[0], shell[6], shell[2], shell[1]];
  surface(scene, link, plaster, 0, linkEave);
  for (let i = 0; i < link.length; i++) {
    const frame = facadeFrame(link, i);
    const slots = bayCenters(frame.length, 4.05, .85).map(x => opening(x, 1.79, 1.27, 5.28, .8));
    wall(scene, box, frame, linkEave, brick, slots, { casing: .16, casingFinish: plaster });
    belt(scene, box, frame, linkEave, darkBrick);
  }
  hip(scene, link, linkEave + .10, 2.7, .34);

  surface(scene, towerBase, plaster, 0, towerEave);
  for (let i = 0; i < towerBase.length; i++) {
    const frame = facadeFrame(towerBase, i);
    const centers = bayCenters(frame.length, 2.57, 1.0);
    const slots = [];
    for (const x of centers) {
      for (const [bottom, head] of [[1.06, 2.77], [4.18, 5.82], [7.22, 8.90], [10.4, 12.25]]) {
        slots.push(opening(x, 1.04, bottom, head));
      }
      slots.push(opening(x, 1.12, 13.53, 14.94, .48));
    }
    wall(scene, box, frame, towerEave, roseBrick, slots, { inset: .43, casing: .18, casingFinish: cream });
    belt(scene, box, frame, towerEave, darkBrick);
    for (const y of [3.31, 9.75, 13.12, 15.73]) course(scene, box, frame, y, .21, .25, cream);
    for (const x of bayCenters(frame.length, .7, .28)) {
      trimBox(scene, box, frame, x, 16.02, .12, .19, .19, .3, darkBrick);
    }
  }
  hip(scene, [towerBase[1], towerBase[2], towerBase[3], towerBase[0]], towerEave + .13, 3.4, .27);
}

// The 2010 wing steps down at the servery. Large ground-floor openings
// follow the architect's courtyard photos; rear and secondary bays are estimated.
function addNewWing(scene, shell, box, surface) {
  const eave = 13.43;
  surface(scene, shell, roofDeck, 0, eave);
  for (let i = 0; i < shell.length; i++) {
    const frame = facadeFrame(shell, i);
    const courtSide = i === 2 || i === 3 || i === 4;
    const centers = bayCenters(frame.length, 3.36, .69);
    const slots = [];
    for (const x of centers) {
      slots.push(opening(x, courtSide ? 1.92 : 1.25, courtSide ? .22 : .95, 2.58, courtSide ? .53 : 0));
      for (const [bottom, head] of [[4.01, 5.91], [7.05, 8.93], [10.15, 12.03]]) {
        slots.push(opening(x, 1.46, bottom, head));
      }
    }
    wall(scene, box, frame, eave, blendBrick, slots, { inset: .35, casing: .075, casingFinish: cream });
    belt(scene, box, frame, eave, darkBrick);
    course(scene, box, frame, 3.36, .31, .30, stone);
    if (!courtSide) continue;
    for (const x of centers) {
      trimBox(scene, box, frame, x, .36, .092, 1.85, .15, .22, cream);
      trimBox(scene, box, frame, x, 3.04, .12, .19, .16, .16, darkBrick);
    }
  }
  hip(scene, [shell[1], shell[0], shell[5], shell[2]], eave + .21, 2.62, .093);
}

const secondaryBuildings = {
  'Baker Kitchen': { service: true, height: 5.16, finish: blendBrick, rows: [[.6, 3.34]], spacing: 3.25, windowWidth: 1.82 },
  'Baker Fourth and Fifth': { height: 10.2, finish: roseBrick, rows: [[.91, 2.77], [4.19, 6.12], [7.32, 9.12]], spacing: 3.36, windowWidth: 1.22, hip: [4, 3, 2, 1] },
  'Baker College': { height: 12.86, finish: blendBrick, rows: [[.86, 2.67], [3.88, 5.78], [6.86, 8.77], [9.88, 11.67]], spacing: 3.36, windowWidth: 1.32, hip: [0, 3, 2, 1] },
  "Baker College Magisters' House": { height: 6.98, finish: plaster, rows: [[.79, 2.58], [3.92, 5.86]], spacing: 3.66, windowWidth: 1.3, houseRoof: true }
};

function addSecondary(scene, shell, box, surface, model, holes) {
  const isKitchen = model.service;
  surface(scene, shell, roofDeck, 0, model.height, holes);
  for (let i = 0; i < shell.length; i++) {
    const frame = facadeFrame(shell, i);
    const centers = bayCenters(frame.length, model.spacing, .74);
    const slots = centers.flatMap(x => model.rows.map(([bottom, head]) => {
      return opening(x, model.windowWidth, bottom, head, isKitchen && i === 0 ? .42 : 0);
    }));
    wall(scene, box, frame, model.height, model.finish, slots);
    belt(scene, box, frame, model.height, isKitchen ? stone : darkBrick);
    course(scene, box, frame, isKitchen ? 4.16 : 3.48, .18, .18, stone);
  }
  if (model.hip) hip(scene, model.hip.map(i => shell[i]), model.height + .11, 2.46, .17);
  if (model.houseRoof) {
    const eave = model.height + .11;
    const crossing = [284.19, 107.76];
    hip(scene, [shell[1], shell[0], crossing, shell[2]], eave, 2.10, .24);
    hip(scene, [shell[3], crossing, shell[5], shell[4]], eave, 1.95, .29);
  }
}

const principalBuildings = {
  'Baker Old': addOldWing,
  'Baker College Commons': addCommons,
  'Baker College Tower': addTower,
  'Baker New New': addNewWing
};

export function addBakerCollege(scene, name, shell, height, box, surface, roof, holes) {
  if (Object.hasOwn(principalBuildings, name)) {
    principalBuildings[name](scene, shell, box, surface);
    return true;
  }
  if (Object.hasOwn(secondaryBuildings, name)) {
    addSecondary(scene, shell, box, surface, secondaryBuildings[name], holes);
    return true;
  }
  return false;
}
