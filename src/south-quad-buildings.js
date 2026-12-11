import * as T from 'three';
import { addClayTile, addLimestone, addMasonry } from './masonry.js';

const finish = (color, roughness = .9) => new T.MeshStandardMaterial({ color, roughness });
const stone = finish(0xd4c2a6);
const paleStone = finish(0xe1d7c0);
const brick = finish(0xad765d);
const towerBrick = finish(0xa46c53);
const rayzorBrick = finish(0xbf9375);
const tile = finish(0x995844);
const tileTrim = finish(0x88523f);
const roofDeck = finish(0xaaa9a2);
const glazing = finish(0x344950, .34);
const bronze = finish(0x575246, .62);
const recess = finish(0x4b4540);
const wood = finish(0x6f5542);
[brick, towerBrick, rayzorBrick].forEach(material => addMasonry(material, true));
[stone, paleStone].forEach(addLimestone);
addClayTile(tile);

function edge(a, b, ccw) {
  const [start, end] = ccw ? [b, a] : [a, b];
  const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
  const dx = (end[0] - start[0]) / length;
  const dz = (end[1] - start[1]) / length;
  return {
    length,
    yaw: -Math.atan2(dz, dx),
    point: (u, offset) => [start[0] + dx * u - dz * offset, start[1] + dz * u + dx * offset]
  };
}

function facesOf(ring) {
  const ccw = ring.reduce((sum, [x, z], i) => {
    const [nx, nz] = ring[(i + 1) % ring.length];
    return sum + x * nz - z * nx;
  }, 0) > 0;
  return ring.map((start, i) => edge(start, ring[(i + 1) % ring.length], ccw));
}

function faceBox(scene, box, face, u, y, width, height, depth, material, offset = 0) {
  const [x, z] = face.point(u, offset);
  box(scene, x, y, z, width, height, depth, material).rotation.y = face.yaw;
}

function band(scene, box, face, y, height, depth, material) {
  faceBox(scene, box, face, face.length / 2, y, face.length + depth, height, depth, material);
}

function attach(scene, face, geometry, material, offset) {
  const mesh = new T.Mesh(geometry, material);
  const [x, z] = face.point(0, offset);
  mesh.position.set(x, 0, z);
  mesh.rotation.y = face.yaw;
  scene.add(mesh);
}

function outline(path, opening, trim = 0) {
  const { x, width, bottom, head, arch } = opening;
  const radius = width / 2 + trim;
  path.moveTo(x - radius, bottom - trim);
  path.lineTo(x - radius, head + (arch ? 0 : trim));
  if (arch) path.absarc(x, head, radius, Math.PI, 0, true);
  else path.lineTo(x + radius, head + trim);
  path.lineTo(x + radius, bottom - trim);
  path.closePath();
  return path;
}

function facade(scene, box, face, top, wallFinish, openings, { thickness = .37, casing = .12, mullions = true } = {}) {
  const shell = new T.Shape([
    new T.Vector2(0, -.45), new T.Vector2(face.length, -.45),
    new T.Vector2(face.length, top), new T.Vector2(0, top)
  ]);
  shell.holes = openings.map(opening => outline(new T.Path(), opening));
  const wall = new T.ExtrudeGeometry(shell, { depth: thickness, bevelEnabled: false, curveSegments: 10 });
  attach(scene, face, wall, wallFinish, -thickness);

  if (!openings.length) return;
  const trimShapes = openings.map(opening => {
    const frame = outline(new T.Shape(), opening, casing);
    frame.holes.push(outline(new T.Path(), opening));
    return frame;
  });
  attach(scene, face,
    new T.ExtrudeGeometry(trimShapes, { depth: .055, bevelEnabled: false, curveSegments: 10 }),
    stone, 0);

  const withGlass = openings.filter(opening => !opening.open);
  if (withGlass.length) {
    attach(scene, face,
      new T.ShapeGeometry(withGlass.map(opening => outline(new T.Shape(), opening, .014)), 10),
      glazing, -thickness + .008);
  }
  for (const { x, width, bottom, head, arch, open } of openings) {
    if (open) continue;
    faceBox(scene, box, face, x, bottom - .04, width + casing * 2.8, .11, .25, paleStone, .015);
    if (!mullions) continue;
    const vertical = head - bottom + (arch ? width * .45 : 0);
    faceBox(scene, box, face, x, bottom + vertical / 2, .064, vertical, .06, bronze, -thickness + .042);
    faceBox(scene, box, face, x, head - .37, width, .058, .06, bronze, -thickness + .043);
  }
}

function opening(x, width, bottom, head, arch = false) {
  return { x, width, bottom, head, arch };
}

function evenlySpaced(length, count, endMargin) {
  return Array.from({ length: count }, (_, index) => {
    return endMargin + (length - 2 * endMargin) * (index + .5) / count;
  });
}

function roofMesh(scene, vertices, indices, material) {
  const positions = new T.Float32BufferAttribute(vertices.flat(), 3);
  const upwardFaces = [];
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = indices.slice(i, i + 3);
    const [ax, , az] = vertices[a], [bx, , bz] = vertices[b], [cx, , cz] = vertices[c];
    if ((bz - az) * (cx - ax) - (bx - ax) * (cz - az) > 0) upwardFaces.push(a, b, c);
    else upwardFaces.push(a, c, b);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', positions);
  geometry.setIndex(upwardFaces);
  const roof = geometry.toNonIndexed();
  geometry.dispose();
  roof.computeVertexNormals();
  scene.add(new T.Mesh(roof, material));
}

const hipFaces = [0, 1, 5, 0, 5, 4, 1, 2, 5, 2, 3, 4, 2, 4, 5, 3, 0, 4];

function hippedRoof(scene, rectangle, eave, rise, inset) {
  const [a, b, c, d] = rectangle;
  const blend = (p, q, t) => [T.MathUtils.lerp(p[0], q[0], t), T.MathUtils.lerp(p[1], q[1], t)];
  const left = blend(a, d, .5);
  const right = blend(b, c, .5);
  const ridge = [blend(left, right, inset), blend(left, right, 1 - inset)];
  const roof = [...rectangle.map(([x, z]) => [x, eave, z]), ...ridge.map(([x, z]) => [x, eave + rise, z])];
  roofMesh(scene, roof, hipFaces, tile);
}

// The Fondren-facing end and Quad elevation use the masonry window frames
// visible in Rice's aerial and reopening photos. The rear bay counts are estimates.
function addRayzor(scene, shell, height, box, surface, roof) {
  const ring = [shell[0], shell[2], shell[3], shell[6], shell[7], shell[9]];
  const faces = facesOf(ring);
  surface(scene, shell, stone, 0, height + .105);
  faces.forEach((face, index) => {
    const quad = index === 0;
    const windows = [];
    if (quad) {
      const centers = evenlySpaced(face.length, 10, 1.4);
      centers.forEach((x, index) => {
        const door = index === 0 || index === 9;
        windows.push(opening(x, 1.9, door ? .07 : 1.05, door ? 2.47 : 3.05, door));
        for (const [bottom, head] of [[4.16, 6.45], [7.55, 9.54]]) {
          for (const side of [-.56, .56]) windows.push(opening(x + side, .99, bottom, head));
        }
        faceBox(scene, box, face, x - 2.21, 5.36, .30, 9.58, .25, stone, .035);
      });
    } else if (face.length > 5) {
      const centers = evenlySpaced(face.length, Math.max(1, Math.round(face.length / 5.2)), .65);
      for (const x of centers) {
        for (const [bottom, head] of [[1.03, 3], [4.2, 6.38], [7.49, 9.49]]) {
          windows.push(opening(x, 1.29, bottom, head));
        }
      }
    }
    facade(scene, box, face, height, quad ? paleStone : rayzorBrick, windows, { casing: .1 });
    for (const y of [3.54, 7.03, height - .3]) band(scene, box, face, y, .16, .18, stone);
    band(scene, box, face, .31, .62, .23, stone);
    band(scene, box, face, height + .04, .24, .55, tileTrim);
  });
  if (roof) {
    roofMesh(scene, roof.points.map(([x, y, z]) => [x, y + height + .16, z]), roof.indices, tile);
  } else {
    hippedRoof(scene, [shell[0], shell[2], shell[3], shell[6]], height + .16, 4.7, .18);
  }
}

const columns = new T.CylinderGeometry(.13, .166, 1, 12);

function courtyardArcade(scene, box, face, top) {
  const width = 3.27;
  const count = 7;
  const start = Math.max(.56, (face.length - width * count) / 2);
  const length = width * count;
  const openings = Array.from({ length: count }, (_, index) => {
    return {
      ...opening(width * (index + .5), 2.7, .04, 2.55, true),
      open: true
    };
  });
  const [a, b] = [face.point(start, .62), face.point(start + length, .62)];
  const front = edge(a, b, false);
  facade(scene, box, front, top, brick, openings, { thickness: .26, casing: .14 });
  band(scene, box, front, 4.4, .25, .49, stone);
  band(scene, box, front, top - .09, .21, .55, paleStone);
  faceBox(scene, box, front, length / 2, top - .1, length, .2, .62, stone, -.31);
  for (let i = 0; i <= count; i++) {
    const u = i * width;
    const [x, z] = front.point(u, .15);
    const column = new T.Mesh(columns, paleStone);
    column.position.set(x, 1.42, z);
    column.scale.y = 2.69;
    scene.add(column);
    faceBox(scene, box, front, u, .13, .47, .25, .41, stone, .13);
    faceBox(scene, box, front, u, 2.47, .49, .16, .46, stone, .13);
  }
}

function tower(scene, box, surface, x, z) {
  const half = 3.15;
  const dx = .9965, dz = -.0836;
  const at = (u, v) => [x + u * dx - v * dz, z + u * dz + v * dx];
  const ring = [at(-half, -half), at(half, -half), at(half, half), at(-half, half)];
  const height = 23.35;
  surface(scene, ring, recess, 0, height);
  facesOf(ring).forEach((face, index) => {
    const openings = [];
    if (index === 0) {
      openings.push(opening(face.length / 2, 3.58, .21, 3.17, true));
      for (const x of [2.35, 3.95]) openings.push(opening(x, 1.05, 7.11, 9.08, true));
    }
    for (const x of [2.27, 4.03]) {
      openings.push(opening(x, 1.16, 17.18, 20.22, true));
    }
    facade(scene, box, face, height, towerBrick, openings, { casing: .18 });
    for (const [y, h] of [[5.23, .25], [10.72, .31], [16.3, .64], [21.64, .36], [23.28, .23]]) {
      band(scene, box, face, y, h, .37, stone);
    }
    band(scene, box, face, 22.14, .18, .24, paleStone);
    for (const u of [.18, face.length - .18]) {
      faceBox(scene, box, face, u, 20.7, .29, 5.25, .26, brick);
    }
  });
  // An open metal crown suggests the lattice shown above the Pitman Tower.
  const cageRadius = 2.3;
  const cageBase = 23.38;
  const cageHeight = 2.76;
  const rim = new T.Mesh(new T.TorusGeometry(cageRadius, .06, 6, 32), bronze);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(x, cageBase + .07, z);
  scene.add(rim);
  const rib = new T.TorusGeometry(1, .028, 6, 20, Math.PI);
  for (let i = 0; i < 5; i++) {
    const bow = new T.Mesh(rib, bronze);
    bow.position.set(x, cageBase, z);
    bow.scale.set(cageRadius, cageHeight, 1.45);
    bow.rotation.y = i * Math.PI / 5;
    scene.add(bow);
  }
  const finial = new T.Mesh(new T.SphereGeometry(.16, 10, 8), bronze);
  finial.position.set(x, cageBase + cageHeight, z);
  scene.add(finial);
}

// The low east wing, deeper west wing, and inset courtyard follow the
// mapped footprint and the 2024 NAIP roof silhouettes. Ornament is simplified
// from Allan Greenberg's project photographs and Rice's construction account.
function addHumanities(scene, shell, box, surface) {
  const eave = 10.45;
  const faces = facesOf(shell);
  surface(scene, shell, recess, 0, eave - .01);
  faces.forEach((face, index) => {
    const courtyard = index === 2 || index === 1;
    const center = face.length / 2;
    const openings = [];
    if (face.length > 6) {
      const centers = evenlySpaced(face.length, Math.max(1, Math.round(face.length / 3.75)), .85);
      for (const x of centers) {
        const doorway = (index === 1 || index === 5) && Math.abs(x - center) < 1.4;
        if (index !== 2) openings.push(opening(x, doorway ? 2.03 : 1.17, doorway ? .06 : .94, 2.98, true));
        openings.push(opening(x, 1.24, 4.73, 6.46, courtyard));
        openings.push(opening(x, .97, 8.1, 9.36, index !== 5));
      }
    }
    facade(scene, box, face, eave, brick, openings, { casing: .145 });
    band(scene, box, face, .26, .53, .18, stone);
    band(scene, box, face, 4.18, .20, .21, stone);
    band(scene, box, face, 7.51, .16, .23, paleStone);
    band(scene, box, face, 9.94, .20, .29, stone);
    band(scene, box, face, eave, .26, .58, tileTrim);
    if (courtyard) {
      for (const x of evenlySpaced(face.length, Math.max(1, Math.ceil(face.length / .86)), .1)) {
        faceBox(scene, box, face, x, eave - .31, .13, .15, .39, wood, .16);
      }
    }
  });
  courtyardArcade(scene, box, faces[2], 4.78);
  hippedRoof(scene, [shell[4], [237.97, 53.12], shell[6], shell[5]], eave + .12, 3.25, .11);
  hippedRoof(scene, [shell[1], shell[0], shell[10], [226.39, 61.3]], eave + .12, 3.38, .29);
  surface(scene, [[232.0, 42.2], [251.65, 40.5], [252.15, 47.65], [232.55, 49.25]],
    roofDeck, .34, eave + 2.94);
  tower(scene, box, surface, 228.08, 40.04);
}

export function addSouthQuadBuilding(scene, name, shell, height, box, surface, roof) {
  if (name === 'Humanities Building') {
    addHumanities(scene, shell, box, surface);
    return true;
  }
  if (name === 'Rayzor Hall') {
    addRayzor(scene, shell, height, box, surface, roof);
    return true;
  }
  return false;
}
