import * as T from 'three';
import { addClayTile, addLimestone } from './masonry.js';

const finish = (color, roughness = .86) => new T.MeshStandardMaterial({ color, roughness });
const glazedBrick = finish(0x884d52, .54);
const limestone = finish(0xd4c3a8);
const glass = finish(0x4c6469, .36);
const mullion = finish(0x524b45, .62);
const canopy = finish(0x567d77, .58);
const metalRoof = finish(0x829087, .59);
const tileRoof = finish(0x8c5149);
addLimestone(limestone);
addClayTile(tileRoof);
const darkBrick = finish(0x986253);
const column = new T.CylinderGeometry(.26, .26, 3.24, 12);
const base = new T.CylinderGeometry(.32, .32, .36, 12);

function edgeBox(scene, box, edge, from, to, bottom, top, offset, depth, material) {
  const [x, z] = edge.point((from + to) / 2, offset);
  box(scene, x, (bottom + top) / 2, z, to - from, top - bottom, depth, material)
    .rotation.y = edge.angle;
}

function createEdges(shell) {
  const area = shell.reduce((sum, [x, z], i) => {
    const [nx, nz] = shell[(i + 1) % shell.length];
    return sum + x * nz - nx * z;
  }, 0);
  const winding = Math.sign(area);
  return shell.map(([x, z], i) => {
    const [nx, nz] = shell[(i + 1) % shell.length];
    const length = Math.hypot(nx - x, nz - z);
    const ux = (nx - x) / length, uz = (nz - z) / length;
    return {
      length, angle: -Math.atan2(uz, ux), normal: [winding * uz, 0, -winding * ux],
      point: (along, offset) => [x + ux * along + winding * uz * offset,
        z + uz * along - winding * ux * offset]
    };
  });
}

function windowCourse(scene, box, edge, bottom, top, spacing, width, wall) {
  const bays = Math.max(1, Math.round(edge.length / spacing));
  const gap = edge.length / bays;
  const opening = Math.min(width, gap * .59);
  for (let bay = 0; bay < bays; bay++) {
    const center = (bay + .5) * gap;
    const left = center - opening / 2, right = center + opening / 2;
    edgeBox(scene, box, edge, bay * gap, left, bottom, top, -.19, .45, wall);
    edgeBox(scene, box, edge, right, (bay + 1) * gap, bottom, top, -.19, .45, wall);
    edgeBox(scene, box, edge, left, right, bottom, top, -.19, .075, glass);
    edgeBox(scene, box, edge, center - .036, center + .036, bottom, top, -.12, .11, mullion);
    edgeBox(scene, box, edge, left - .08, right + .08, bottom - .105, bottom + .03, .06, .28, limestone);
  }
}

function addLoggia(scene, box, edge, wall) {
  const piers = 8;
  edgeBox(scene, box, edge, 0, edge.length, 0, 3.58, -1.65, .45, wall);
  edgeBox(scene, box, edge, 0, edge.length, 3.36, 3.68, -.75, 2.2, limestone);
  edgeBox(scene, box, edge, 0, edge.length, -.22, .14, -.5, 2.55, limestone);
  for (let pier = 0; pier < piers; pier++) {
    const station = 1.35 + (edge.length - 2.7) * pier / (piers - 1);
    const [x, z] = edge.point(station, -.23);
    const shaft = new T.Mesh(column, limestone);
    shaft.position.set(x, 1.76, z);
    scene.add(shaft);
    const foot = new T.Mesh(base, glazedBrick);
    foot.position.set(x, .29, z);
    scene.add(foot);
    if (pier === piers - 1) continue;
    const opening = station + (edge.length - 2.7) / (piers - 1) / 2;
    edgeBox(scene, box, edge, opening - 1.32, opening + 1.32, .23, 2.85, -1.42, .15, glass);
    edgeBox(scene, box, edge, opening - .055, opening + .055, .23, 2.85, -1.3, .09, mullion);
  }
}

function addStreetEntrance(scene, box, edge, wall) {
  const center = edge.length * .69;
  edgeBox(scene, box, edge, 0, center - 2.35, 0, 3.58, -.19, .45, wall);
  edgeBox(scene, box, edge, center + 2.35, edge.length, 0, 3.58, -.19, .45, wall);
  edgeBox(scene, box, edge, center - 2.35, center + 2.35, .16, 3.35, -.55, .17, glass);
  for (const offset of [-2.35, -1.18, 0, 1.18, 2.35]) {
    edgeBox(scene, box, edge, center + offset - .055, center + offset + .055,
      .16, 3.35, -.45, .22, mullion);
  }
  edgeBox(scene, box, edge, center - 2.95, center + 2.95, 3.29, 3.49, .94, 2.78, canopy);
  edgeBox(scene, box, edge, center - 2.6, center + 2.6, -.24, .14, .35, 2.05, limestone);
}

function addDiamondBrick(scene, edge, height) {
  const vertices = [], normals = [];
  const low = 3.85, high = height - .4;
  function append(u, y) {
    const [x, z] = edge.point(u, .039);
    vertices.push(x, y, z);
    normals.push(...edge.normal);
  }
  for (let u = 1.35; u < edge.length - 1.2; u += 1.65) {
    for (let y = low + .8; y < high - .55; y += 1.55) {
      for (const [x, z] of [[u, y - .63], [u - .57, y], [u, y + .63],
        [u, y - .63], [u, y + .63], [u + .57, y]]) append(x, z);
    }
  }
  if (!vertices.length) return;
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  const pattern = darkBrick.clone();
  pattern.side = T.DoubleSide;
  scene.add(new T.Mesh(geometry, pattern));
}

function addRoof(scene, frame, start, end, north, south, eave, rise, segments, finish, brick) {
  const skin = [], gables = [];
  const stations = Array.from({ length: segments + 1 }, (_, i) => {
    const t = i / segments;
    const z = T.MathUtils.lerp(north, south, t);
    const y = eave + (segments === 2 ? 1 - Math.abs(2 * t - 1) : Math.sin(t * Math.PI)) * rise;
    return { near: [...frame.point(start, -z), y], far: [...frame.point(end, -z), y] };
  });
  const add = (dst, ...points) => points.forEach(([x, z, y]) => dst.push(x, y, z));
  for (let i = 1; i < stations.length; i++) {
    const a = stations[i - 1], b = stations[i];
    add(skin, a.near, b.near, b.far, a.near, b.far, a.far);
    for (const side of ['near', 'far']) {
      const p = a[side], q = b[side], floor = ([x, z]) => [x, z, eave];
      if (p[2] > eave + .001) add(gables, floor(p), p, q);
      if (q[2] > eave + .001) add(gables, floor(p), q, floor(q));
    }
  }
  for (const [vertices, material] of [[skin, finish], [gables, brick]]) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    geometry.computeVertexNormals();
    const twoSided = material.clone();
    twoSided.side = T.DoubleSide;
    scene.add(new T.Mesh(geometry, twoSided));
  }
}

// Reference photographs establish the courtyard and masonry pattern. Roof and
// opening dimensions are estimates fitted to the mapped footprint.
export function addHerringHall(scene, shell, height, box, surface, wall) {
  const edges = createEdges(shell);
  const top = height;
  surface(scene, shell, limestone, .23, top - .04);
  for (const [i, edge] of edges.entries()) {
    const block = (bottom, upper, finish = wall, offset = -.19, depth = .45) =>
      edgeBox(scene, box, edge, 0, edge.length, bottom, upper, offset, depth, finish);

    block(-1.7, .12);
    if (i === 3) addLoggia(scene, box, edge, wall);
    else if (i === 9) addStreetEntrance(scene, box, edge, wall);
    else if (edge.length > 18) {
      block(.12, 1.03);
      windowCourse(scene, box, edge, 1.03, 2.82, 3.05, 1.22, wall);
      block(2.82, 3.58);
    } else block(.12, 3.58);

    block(3.58, 4.32);
    block(3.72, 3.97, glazedBrick, .03, .09);
    if (edge.length < 20) {
      block(4.32, top);
      if ([6, 7, 10, 12].includes(i)) addDiamondBrick(scene, edge, top);
      continue;
    }
    windowCourse(scene, box, edge, 4.32, 6.48, i === 3 ? 3.6 : 3.05, i === 3 ? 2.04 : 1.34, wall);
    block(6.48, 7.43);
    block(6.86, 7.11, glazedBrick, .03, .09);
    windowCourse(scene, box, edge, 7.43, 9.51, 3.05, 1.34, wall);
    block(9.51, top);
    block(top - .22, top, limestone, .04, .22);
  }

  // The west wing's narrow north face and the long south volume have separate roof profiles.
  const [x, z] = shell[6];
  const [endX, endZ] = shell[0];
  const length = Math.hypot(endX - x, endZ - z);
  const ux = (endX - x) / length, uz = (endZ - z) / length;
  const frame = { point: (u, v) => [x + ux * u + uz * v, z + uz * u - ux * v] };
  addRoof(scene, frame, 1.0, 24.3, 1.0, 11.3, top + .19, 1.75, 10, metalRoof, wall);
  addRoof(scene, frame, 4.0, 81.8, 13.5, 25.5, top + .19, 2.15, 2, tileRoof, wall);
}
