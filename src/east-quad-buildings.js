import * as T from 'three';
import { addClayTile, addLimestone, addMasonry } from './masonry.js';
import { elevation } from './terrain.js';

const finish = (color, roughness = .85) => new T.MeshStandardMaterial({ color, roughness });
const sewallBrick = finish(0xb78570);
const sewallStone = finish(0xd7b999);
const paleStone = finish(0xe2ccad);
const jointStone = finish(0xbb9b7e);
const sewallTile = finish(0x9c5145);
const oldGlass = finish(0x384c53, .42);
const bronze = finish(0x514338, .6);
const whiteSteel = finish(0xf3f3ed, .48);
const greyFrame = finish(0x697573, .56);
const pavement = finish(0xbebbb0);
const roofMembrane = finish(0xbbbdb8);
const pavilionGlass = new T.MeshStandardMaterial({
  color: 0xc8dbd5, roughness: .19, transparent: true, opacity: .22, depthWrite: false,
});
const pavilionTransomGlass = new T.MeshStandardMaterial({
  color: 0xaac5c2, roughness: .23, transparent: true, opacity: .26, depthWrite: false,
});
const pavilionPavingJoint = finish(0xa9a69a);
const cafeCounter = finish(0x7b7569);
const cafeTop = finish(0x383b39, .63);
const tableTop = finish(0xb8b8ad, .58);
const seats = [finish(0x6c8a9a), finish(0xd5b953), finish(0xc67a47)];
addMasonry(sewallBrick, true);
[sewallStone, paleStone, jointStone].forEach(addLimestone);
addClayTile(sewallTile);

const cylinder = new T.CylinderGeometry(.5, .5, 1, 10);
const glassPlane = new T.PlaneGeometry(1, 1);
const sewallPanes = new Map();
const sewallTrims = new Map();
const vent = new T.Shape();
vent.moveTo(-.1, -.1);
vent.absarc(-.1, 0, .1, -Math.PI / 2, Math.PI / 2, true);
vent.absarc(0, .1, .1, Math.PI, 0, true);
vent.absarc(.1, 0, .1, Math.PI / 2, -Math.PI / 2, true);
vent.absarc(0, -.1, .1, 0, Math.PI, true);
vent.closePath();
const ventGeometry = new T.ShapeGeometry(vent, 5);
const shadeSection = new T.Shape();
shadeSection.moveTo(-.66, .13);
shadeSection.lineTo(-.66, .36);
shadeSection.bezierCurveTo(-.66, 1.20, .66, 1.20, .66, .36);
shadeSection.lineTo(.66, .13);
shadeSection.lineTo(.59, .13);
shadeSection.lineTo(.59, .36);
shadeSection.bezierCurveTo(.59, 1.10, -.59, 1.10, -.59, .36);
shadeSection.lineTo(-.59, .13);
shadeSection.closePath();
const shadeGeometry = new T.ExtrudeGeometry(shadeSection, {
  depth: 2.50, bevelEnabled: false, curveSegments: 9,
}).rotateY(Math.PI / 2).translate(-1.25, 0, 0);

function faceFrame(a, b) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const ux = (b[0] - a[0]) / length;
  const uz = (b[1] - a[1]) / length;
  return {
    length, yaw: -Math.atan2(uz, ux),
    point: (u, v) => [a[0] + ux * u - uz * v, a[1] + uz * u + ux * v],
  };
}

function localBox(scene, box, frame, u, y, v, width, height, depth, material) {
  const [x, z] = frame.point(u, v);
  const mesh = box(scene, x, y, z, width, height, depth, material);
  mesh.rotation.y = frame.yaw;
  return mesh;
}

function localMesh(scene, frame, geometry, material, u, y, v) {
  const [x, z] = frame.point(u, v);
  const mesh = new T.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = frame.yaw;
  scene.add(mesh);
  return mesh;
}

function windowShape(shape, left, right, bottom, head, arch) {
  shape.moveTo(left, bottom);
  if (arch) {
    shape.lineTo(left, head);
    shape.absarc((left + right) / 2, head, (right - left) / 2, Math.PI, 0, true);
  } else {
    shape.lineTo(left, head);
    shape.lineTo(right, head);
  }
  shape.lineTo(right, bottom);
  shape.closePath();
  return shape;
}

function stoneArch(scene, frame, middle, width, spring, border, trimDepth) {
  const inner = width / 2;
  const outer = inner + border;
  const count = 9;
  for (let i = 0; i < count; i++) {
    const start = i * Math.PI / count + .007, end = (i + 1) * Math.PI / count - .007;
    const stone = new T.Shape();
    stone.moveTo(inner * Math.cos(start), inner * Math.sin(start));
    stone.absarc(0, 0, inner, start, end, false);
    stone.lineTo(outer * Math.cos(end), outer * Math.sin(end));
    stone.absarc(0, 0, outer, end, start, true);
    stone.closePath();
    const piece = new T.ExtrudeGeometry(stone, { depth: trimDepth, bevelEnabled: false, curveSegments: 2 });
    localMesh(scene, frame, piece, i === 4 ? paleStone : sewallStone, middle, spring, .008);
  }
}

function decorateSewallOpening(scene, box, frame, opening) {
  const { u, width, bottom, head, arch, door } = opening;
  const border = door ? .18 : .095;
  const top = arch ? head + width / 2 : head;
  const paneKey = [width, bottom, head, arch].join(',');
  if (!sewallPanes.has(paneKey)) {
    const shape = windowShape(new T.Shape(), -width / 2, width / 2, bottom, head, arch);
    sewallPanes.set(paneKey, new T.ShapeGeometry(shape, 9));
  }
  localMesh(scene, frame, sewallPanes.get(paneKey), oldGlass, u, 0, -.29);
  for (const side of [-1, 1]) {
    localBox(scene, box, frame, u + side * (width + border) / 2, (bottom + head) / 2, .042,
      border, head - bottom, .12, sewallStone);
  }
  localBox(scene, box, frame, u, bottom, .02, width + 2.5 * border, .12, .40, paleStone);
  if (!arch) {
    localBox(scene, box, frame, u, head + .052, .04, width + border * 2, .105, .15, sewallStone);
  } else if (door) {
    stoneArch(scene, frame, u, width, head, border, .14);
  } else {
    if (!sewallTrims.has(width)) {
      const trim = new T.Shape();
      trim.moveTo(-width / 2 - border, 0);
      trim.absarc(0, 0, width / 2 + border, Math.PI, 0, true);
      trim.lineTo(width / 2, 0);
      trim.absarc(0, 0, width / 2, 0, Math.PI, false);
      trim.closePath();
      sewallTrims.set(width, new T.ExtrudeGeometry(trim, {
        depth: .13, bevelEnabled: false, curveSegments: 8,
      }));
    }
    localMesh(scene, frame, sewallTrims.get(width), sewallStone, u, head, .013);
  }
  localBox(scene, box, frame, u, (bottom + top) / 2, -.25, door ? .085 : .043, top - bottom, .065, bronze);
  if (arch) localBox(scene, box, frame, u, head - .055, -.255, width, .055, .063, bronze);
  if (door) for (const side of [-1, 1]) {
    localBox(scene, box, frame, u + side * .105, 1.46, -.17, .025, .20, .09, paleStone);
  }
}

function sewallOpenings(index, length, top) {
  const front = index <= 1;
  const entry = index === 2;
  const gallery = index === 4;
  const openings = [];
  if (entry) {
    const center = length * .54;
    for (const side of [-1, 1]) {
      const u = center + side * length * .33;
      openings.push({ u, width: 1.18, bottom: 1.15, head: 3.28, arch: true });
    }
    openings.push({ u: center, width: 2.65, bottom: .49, head: 2.91, arch: true, door: true });
    openings.push({ u: center, width: 1.68, bottom: 6.25, head: 8.10, arch: true });
  } else if (gallery) {
    for (const side of [-1, 1]) {
      const u = length / 2 + side * 1.33;
      openings.push({ u, width: 1.70, bottom: .49, head: 2.55, arch: true, door: true });
    }
  } else {
    const bays = Math.floor(length / (front ? 5.0 : 3.65));
    for (let i = 0; i < bays; i++) {
      const u = (i + .5) * length / bays;
      openings.push({ u, width: front ? 2.00 : 1.18, bottom: .91, head: front ? 2.81 : 2.83, arch: front });
      if (front) {
        for (const offset of [-.64, .64]) {
          openings.push({ u: u + offset, width: .74, bottom: 6.08, head: Math.min(8.56, top - .74), arch: true });
        }
      } else {
        openings.push({ u, width: 1.10, bottom: 4.38, head: 5.96, arch: false });
        if (top > 8.7) openings.push({ u, width: 1.10, bottom: 7.5, head: 9.14, arch: false });
      }
    }
  }
  return openings;
}

function sewallFacade(scene, box, a, b, index, top) {
  const frame = faceFrame(a, b);
  const { length } = frame;
  const wall = new T.Shape([
    new T.Vector2(0, .43), new T.Vector2(length, .43),
    new T.Vector2(length, top), new T.Vector2(0, top),
  ]);
  const openings = sewallOpenings(index, length, top);
  for (const opening of openings) {
    const {u, width, bottom, head, arch} = opening;
    wall.holes.push(windowShape(new T.Path(), u - width / 2, u + width / 2, bottom, head, arch));
  }
  localMesh(scene, frame, new T.ExtrudeGeometry(wall, {
    depth: .43, bevelEnabled: false, curveSegments: 9,
  }), sewallBrick, 0, 0, -.43);

  localBox(scene, box, frame, length / 2, top - .22, .09, length, .24, .26, sewallStone);
  localBox(scene, box, frame, length / 2, top + .045, .10, length + .12, .12, .34, sewallTile);
  for (const opening of openings) decorateSewallOpening(scene, box, frame, opening);

  if (index <= 1) {
    localBox(scene, box, frame, length / 2, 5.21, .064, length, .23, .20, sewallStone);
    localBox(scene, box, frame, length / 2, 5.39, .063, length, .055, .15, jointStone);
  }
  if (index === 2) {
    const u = length * .54;
    localBox(scene, box, frame, u, .12, .74, 3.62, .24, 1.70, sewallStone);
    localBox(scene, box, frame, u, .25, .54, 3.45, .28, 1.30, sewallStone);
    localBox(scene, box, frame, u, .37, .30, 3.25, .24, .84, paleStone);
    localBox(scene, box, frame, u, 4.70, .08, 3.73, .45, .19, paleStone);
    for (const offset of [-1.12, -.56, 0, .56, 1.12]) {
      localMesh(scene, frame, ventGeometry, bronze, u + offset, 5.33, .14);
    }
    localBox(scene, box, frame, u, 6.04, .24, 2.8, .22, .63, sewallStone);
    for (const offset of [-.92, -.46, 0, .46, .92]) {
      localBox(scene, box, frame, u + offset, 5.86, .145, .13, .27, .30, jointStone);
    }
    for (const offset of [-.98, -.65, -.32, 0, .32, .65, .98]) {
      localBox(scene, box, frame, u + offset, 6.36, .45, .11, .51, .10, paleStone);
    }
    localBox(scene, box, frame, u, 6.65, .45, 2.47, .11, .19, paleStone);
  }
  if (index === 4) {
    localBox(scene, box, frame, length / 2, .11, .57, 5.9, .22, 1.34, sewallStone);
    localBox(scene, box, frame, length / 2, .35, .23, 5.5, .30, .77, paleStone);
  }
}

function sewallRoof(scene, shell, surface, top, roof) {
  if (!roof) {
    surface(scene, shell, sewallTile, .12, top);
    return;
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(roof.points.flat(), 3));
  const upward = [];
  for (let i = 0; i < roof.indices.length; i += 3) {
    const [a, b, c] = roof.indices.slice(i, i + 3);
    const [x,,z] = roof.points[a], [u,,v] = roof.points[b], [p,,q] = roof.points[c];
    if ((v - z) * (p - x) - (u - x) * (q - z) > 0) upward.push(a, b, c);
    else upward.push(a, c, b);
  }
  geometry.setIndex(upward);
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(geometry, sewallTile);
  mesh.position.y = top + .08;
  scene.add(mesh);
}

export function sewallEntranceGrade(shell) {
  const entrance = faceFrame(shell[2], shell[3]);
  return elevation(...entrance.point(entrance.length * .54, 1.8));
}

function addSewall(scene, shell, height, box, surface, roof) {
  // The footprint and roof are the mapped campus models. Opening dimensions
  // are estimates from the Welcome Center, Rice Gallery and quad photos.
  const grade = sewallEntranceGrade(shell);
  const footing = Math.min(-.54, ...shell.map(point => elevation(...point) - grade - .35));
  surface(scene, shell, jointStone, .45 - footing, footing);
  sewallRoof(scene, shell, surface, height, roof);
  for (const [i, a] of shell.entries()) {
    sewallFacade(scene, box, a, shell[(i + 1) % shell.length], i, height);
  }

  const quad = faceFrame(shell[0], shell[2]);
  for (const fraction of [.13, .79]) {
    const u = quad.length * fraction;
    localBox(scene, box, quad, u, height + .59, -.33, 1.05, 2.85, .95, sewallBrick);
    localBox(scene, box, quad, u, height + 1.86, -.33, 1.15, .26, 1.05, sewallStone);
    const spire = localMesh(scene, quad, new T.ConeGeometry(.77, 1.27, 4),
      sewallTile, u, height + 2.59, -.33);
    spire.rotation.y += Math.PI / 4;
  }
}

function pavilionFrame(shell) {
  const x = (shell[0][0] + shell[2][0]) / 2;
  const z = (shell[0][1] + shell[2][1]) / 2;
  return faceFrame([x, z], [x + shell[0][0] - shell[1][0], z + shell[0][1] - shell[1][1]]);
}

function pavilionFacade(scene, box, frame, top) {
  const { length } = frame;
  const [u, foot, roof] = [length / 2, .18, top - .09];
  const transom = 2.91;
  const paneHeight = roof - foot;
  const pane = localMesh(scene, frame, glassPlane, pavilionGlass, u, (foot + transom) / 2, 0);
  pane.scale.set(length, transom - foot, 1);
  const clerestory = localMesh(scene, frame, glassPlane, pavilionTransomGlass, u, (transom + roof) / 2, 0);
  clerestory.scale.set(length, roof - transom, 1);
  const door = 1.92;
  const wing = (length - door) / 2;
  for (const x of [0, wing, u, length - wing, length]) {
    localBox(scene, box, frame, x, foot + paneHeight / 2, .028, .096, paneHeight, .15, whiteSteel);
  }
  for (const side of [-1, 1]) {
    for (let i = 1; i < 5; i++) {
      localBox(scene, box, frame, u + side * (door / 2 + i * wing / 5),
        foot + paneHeight / 2, 0, .067, paneHeight, .094, greyFrame);
    }
    localBox(scene, box, frame, u + side * .14, 1.21, .12, .036, .29, .10, greyFrame);
  }
  for (const y of [foot, transom, roof]) {
    localBox(scene, box, frame, u, y, 0, length + .08, .105, .14, whiteSteel);
  }
  // The design exposes its lateral bracing in the clerestory over the glass doors.
  const braceWidth = door + 2 * wing / 5;
  const braceRise = roof - transom;
  for (const direction of [-1, 1]) {
    const brace = localBox(scene, box, frame, u, (transom + roof) / 2, -.074,
      Math.hypot(braceWidth, braceRise), .055, .063, whiteSteel);
    brace.rotateZ(direction * Math.atan2(braceRise, braceWidth));
  }
  localBox(scene, box, frame, u, 2.53, .02, door, .072, .10, greyFrame);
  localBox(scene, box, frame, u, .31, .033, door, .075, .12, greyFrame);
}

function pavilionTable(scene, box, frame, x, z, seat) {
  const post = localMesh(scene, frame, cylinder, greyFrame, x, .49, z);
  post.scale.set(.09, .64, .09);
  const table = localMesh(scene, frame, cylinder, tableTop, x, .81, z);
  table.scale.set(.96, .08, .96);
  for (const side of [-1, 1]) {
    localBox(scene, box, frame, x + side * .84, .58, z, .47, .09, .45, seat);
    localBox(scene, box, frame, x + side * 1.06, .79, z, .075, .41, .45, seat);
    localBox(scene, box, frame, x + side * .84, .36, z, .28, .37, .29, greyFrame);
  }
}

function addPavilion(scene, shell, box, surface) {
  // Rice Dining dimensions the glazing at 75 feet. The contractor records
  // a 14-foot trellis, which projects beyond each side of the pavilion.
  const frame = pavilionFrame(shell);
  const inside = 75 * .3048 / 2;
  const canopy = inside + 14 * .3048;
  const slab = canopy * 2 + 1.5;
  const roofY = 4.76;
  const glassY = 4.38;
  const ring = [[inside, -inside], [-inside, -inside], [-inside, inside], [inside, inside]]
    .map(([u, v]) => frame.point(u, v));
  surface(scene, shell, pavement, .29, -.22);
  localBox(scene, box, frame, 0, .085, 0, slab, .16, slab, pavement);
  // Saw-cut concrete joints pick up the canopy grid on the wraparound terrace.
  for (const side of [-1, 1]) {
    const terrace = (slab / 2 + inside) / 2 * side;
    const terraceDepth = slab / 2 - inside;
    for (let line = -6; line <= 6; line++) {
      const offset = canopy * line / 6;
      localBox(scene, box, frame, offset, .166, terrace, .018, .003, terraceDepth, pavilionPavingJoint);
      localBox(scene, box, frame, terrace, .166, offset, terraceDepth, .003, .018, pavilionPavingJoint);
    }
    localBox(scene, box, frame, 0, .166, terrace, slab, .003, .018, pavilionPavingJoint);
    localBox(scene, box, frame, terrace, .166, 0, .018, .003, slab, pavilionPavingJoint);
  }
  localBox(scene, box, frame, 0, glassY + .14, 0, inside * 2 + .08, .28, inside * 2 + .08, roofMembrane);
  for (const [i, a] of ring.entries()) pavilionFacade(scene, box, faceFrame(a, ring[(i + 1) % ring.length]), glassY);

  for (let i = 0; i <= 12; i++) {
    const offset = (i / 6 - 1) * canopy;
    localBox(scene, box, frame, offset, roofY, 0, .11, .33, canopy * 2, whiteSteel);
    localBox(scene, box, frame, 0, roofY + .02, offset, canopy * 2, .29, .11, whiteSteel);
  }
  for (const side of [-1, 1]) {
    const overhang = (inside + canopy) / 2 * side;
    for (let i = 1; i < 52; i++) {
      if (i % 4 === 0) continue;
      const offset = (i / 26 - 1) * canopy;
      localBox(scene, box, frame, offset, roofY + .02, overhang, .041, .065, canopy - inside, whiteSteel);
      if (Math.abs(offset) < inside) {
        localBox(scene, box, frame, overhang, roofY + .02, offset, canopy - inside, .065, .041, whiteSteel);
      }
    }
    for (const u of [-canopy, -canopy / 2, 0, canopy / 2, canopy]) {
      const column = localMesh(scene, frame, cylinder, whiteSteel, u, roofY / 2, side * (canopy - .34));
      column.scale.set(.16, roofY, .16);
    }
    for (const v of [-canopy / 2, 0, canopy / 2]) {
      const column = localMesh(scene, frame, cylinder, whiteSteel, side * (canopy - .34), roofY / 2, v);
      column.scale.set(.16, roofY, .16);
    }
  }

  // Roof scoops and café furnishings lend depth through the transparent glass.
  for (const x of [-7.65, 0, 7.65]) for (const z of [-7.65, 0, 7.65]) {
    localMesh(scene, frame, shadeGeometry, whiteSteel, x, roofY - .14, z);
  }
  localBox(scene, box, frame, 0, 1.55, 3.8, 5.70, 2.83, 4.1, cafeCounter);
  localBox(scene, box, frame, 0, .59, -2.1, 5.2, .85, 1.45, cafeCounter);
  localBox(scene, box, frame, 0, 1.06, -2.1, 5.36, .13, 1.61, cafeTop);
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 4.38;
    pavilionTable(scene, box, frame, x, -7.18, seats[i % seats.length]);
    pavilionTable(scene, box, frame, x, 7.18, seats[(i + 1) % seats.length]);
  }
  for (const z of [-7.18, 7.18]) {
    pavilionTable(scene, box, frame, -inside - 2.4, z, seats[0]);
    pavilionTable(scene, box, frame, inside + 2.4, z, seats[2]);
  }
  for (const x of [-8.76, -4.38, 0, 4.38, 8.76]) {
    pavilionTable(scene, box, frame, x, -inside - 2.35, seats[1]);
    pavilionTable(scene, box, frame, x, inside + 2.35, seats[2]);
  }
}

export function addEastQuadBuilding(scene, name, shell, height, box, surface, roof) {
  if (name === 'Sewall Hall') {
    addSewall(scene, shell, height, box, surface, roof);
    return true;
  }
  if (name === 'Brochstein Pavilion') {
    addPavilion(scene, shell, box, surface);
    return true;
  }
  return false;
}
