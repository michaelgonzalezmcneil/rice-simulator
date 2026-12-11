import * as T from 'three';
import { addMasonry } from './masonry.js';
import { mergeBuildingMeshes } from './merge-building-meshes.js';

const finish = (color, roughness = .88) => new T.MeshStandardMaterial({ color, roughness, side: T.DoubleSide });
const brick = finish(0xb4846b);
const chapelBrick = finish(0xb37559);
const paleBrick = finish(0xb7a486);
const stone = finish(0xd9c9aa);
const plinth = finish(0xbfb39e);
const tile = finish(0x9e5843);
const tileRib = finish(0x804a36);
const shadow = finish(0x29292b);
const glass = finish(0x29485d, .35);
const glassLit = finish(0x3e657e, .37);
const metal = finish(0x40515a, .45);
const oak = finish(0x644331);
const flatRoof = finish(0x626466);
const stainedGlass = [0x6a392b, 0x52434f, 0x675a42].map(color => finish(color, .45));
[brick, chapelBrick, paleBrick].forEach(mat => addMasonry(mat, true));

function wall(a, b, outward) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const length = Math.hypot(dx, dz);
  const nx = -dz / length * outward, nz = dx / length * outward;
  return {
    length,
    angle: -Math.atan2(dz, dx),
    point: (u, v = 0) => [a[0] + dx * u / length + nx * v, a[1] + dz * u / length + nz * v]
  };
}

function facadeRing(ring, visit) {
  const winding = ring.reduce((sum, [x,z], i) => {
    const [a,b] = ring[(i + 1) % ring.length];
    return sum + x * b - z * a;
  }, 0);
  for (const [i, point] of ring.entries()) visit(wall(point, ring[(i + 1) % ring.length], -Math.sign(winding)), i);
}

function panel(group, box, run, u, y, width, height, depth, offset, material) {
  const [x,z] = run.point(u, offset);
  const mesh = box(group, x, y, z, width, height, depth, material);
  mesh.rotation.y = run.angle;
  return mesh;
}

function archShape(shape, width, spring, bottom) {
  const r = width / 2;
  shape.moveTo(-r, bottom);
  shape.lineTo(-r, spring);
  shape.absarc(0, spring, r, Math.PI, 0, true);
  shape.lineTo(r, bottom);
  shape.closePath();
  return shape;
}

function faceMesh(group, geometry, run, u, offset, material) {
  const [x,z] = run.point(u, offset);
  const mesh = new T.Mesh(geometry, material);
  mesh.position.set(x, 0, z);
  mesh.rotation.y = run.angle;
  group.add(mesh);
}

function arch(group, run, u, bottom, spring, width, inset, material) {
  const surround = archShape(new T.Shape(), width + .32, spring, bottom - .16);
  surround.holes.push(archShape(new T.Path(), width, spring, bottom));
  faceMesh(group, new T.ShapeGeometry(surround, 12), run, u, inset + .025, stone);
  faceMesh(group, new T.ShapeGeometry(archShape(new T.Shape(), width, spring, bottom), 12),
    run, u, inset, material);
}

function roofFace(group, points, material) {
  const geometry = new T.BufferGeometry();
  const positions = points.flat();
  const indices = points.length === 3 ? [0,1,2] : [0,1,2,0,2,3];
  const [[ax,,az],[bx,,bz],[cx,,cz]] = points;
  if ((bx - ax) * (cz - az) - (bz - az) * (cx - ax) > 0) indices.reverse();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  group.add(new T.Mesh(geometry, material));
}

function ridgeRoof(group, run, left, right, front, back, eave, peak, hipInset = 0) {
  const mid = (front + back) / 2;
  const at = (u, v, y) => {
    const [x,z] = run.point(u, v);
    return [x,y,z];
  };
  for (const v of [front, back]) {
    const lo = at(left, v, eave), hi = at(right, v, eave);
    const rlo = at(left + hipInset, mid, peak), rhi = at(right - hipInset, mid, peak);
    roofFace(group, [lo, hi, rhi, rlo], tile);
    const count = Math.ceil((right - left) / .7);
    for (let i = 1; i < count; i++) {
      const t = i / count, u = T.MathUtils.lerp(left, right, t);
      const r = T.MathUtils.lerp(left + hipInset, right - hipInset, t);
      roofFace(group, [at(u - .028, v, eave + .012), at(u + .028, v, eave + .012),
        at(r + .028, mid, peak + .012), at(r - .028, mid, peak + .012)], tileRib);
    }
  }
  for (const [u, end] of [[left, left + hipInset], [right, right - hipInset]]) {
    const a = at(u, front, eave), b = at(u, back, eave), c = at(end, mid, peak);
    if (hipInset) roofFace(group, [a,b,c], tile);
    else {
      const face = new T.BufferGeometry();
      face.setAttribute('position', new T.Float32BufferAttribute([...a,...b,...c], 3));
      face.computeVertexNormals();
      group.add(new T.Mesh(face, paleBrick));
    }
  }
}

function mass(group, surface, ring, top, walls = brick, cap = flatRoof, holes = []) {
  surface(group, ring, walls, top + .55, -.55, holes);
  surface(group, ring, cap, .13, top, holes);
}

function rectangle(run, u0, u1, v0, v1) {
  return [run.point(u0,v0), run.point(u1,v0), run.point(u1,v1), run.point(u0,v1)];
}

function keckGable(group, run, peak) {
  const w = run.length * .49;
  const shape = new T.Shape([
    [-w, 11.42], [w, 11.42], [w, 13.38], [w * .58, 13.38],
    [w * .58, 14.05], [w * .36, 14.05], [0, peak],
    [-w * .36, 14.05], [-w * .58, 14.05], [-w * .58, 13.38], [-w, 13.38]
  ].map(([x,y]) => new T.Vector2(x,y)));
  faceMesh(group, new T.ExtrudeGeometry(shape, { depth: .32, bevelEnabled: false }), run, run.length / 2, .21, paleBrick);
}

function keckHall(group, shell, box, surface, holes) {
  mass(group, surface, shell, 11.9, paleBrick, tile, holes);
  for (const [start, end, depth, peak] of [[12,13,27,16.5], [29,30,27,16.3], [5,0,18,15.9]]) {
    const run = wall(shell[start], shell[end], start === 5 ? -1 : 1);
    ridgeRoof(group, run, -.24, run.length + .24, .26, -depth, 12.05, peak, 3.2);
  }
  const axis = wall(shell[6], shell[45], -1);
  ridgeRoof(group, axis, 0, axis.length, -13.1, 0, 12.05, 15.1, 4);
  const crossing = wall(shell[45], shell[44], -1);
  ridgeRoof(group, crossing, 0, crossing.length, -11.6, 0, 12.05, 15.5, 4);
  facadeRing(shell, (run, i) => {
    if (run.length < 4) return;
    if (i === 12 || i === 29) keckGable(group, run, 15.5);
    panel(group, box, run, run.length / 2, 1.26, run.length, 2.52, .18, .02, plinth);
    for (const y of [.32, 2.58, 5.4, 8.65, 11.65]) {
      panel(group, box, run, run.length / 2, y, run.length, y === 11.65 ? .37 : .17, .27, .10, stone);
    }
    const bays = Math.max(1, Math.round(run.length / 3.35));
    for (let j = 0; j < bays; j++) {
      const u = (j + .5) * run.length / bays;
      const entrance = (i === 9 || i === 15 || i === 24) && j === (bays - 1 >> 1);
      arch(group, run, u, entrance ? .15 : .84, 3.1, entrance ? 1.46 : .83, .12, entrance ? oak : shadow);
      arch(group, run, u, 5.64, 7.39, .80, .09, shadow);
      if ((i === 12 || i === 29) && j > 0 && j < bays - 1) {
        arch(group, run, u, 8.87, 10.63, 1.50, .09, shadow);
        for (const offset of [-.28,.28]) {
          panel(group, box, run, u + offset, 9.89, .08, 2.03, .09, .16, stone);
        }
      } else {
        panel(group, box, run, u, 9.94, .81, 1.94, .12, .055, stone);
        panel(group, box, run, u, 9.94, .65, 1.77, .075, .10, shadow);
      }
      panel(group, box, run, u, 5.57, 1.03, .13, .28, .12, stone);
    }
  });
  for (const [x,z,top] of [[126.4,-167.5,19.2], [149.2,-158.7,22.3], [170.8,-173.2,18.4]]) {
    const run = wall([x - 1.6,z - 1.7], [x + 1.6,z - 1.7], 1);
    surface(group, rectangle(run,0,3.2,0,3.4), paleBrick, top - 14.3, 13.4);
    ridgeRoof(group, run, -.2, 3.4, -.2, 3.6, top - .9, top, .9);
  }
}

function memorialCenter(group, shell, box, surface) {
  const nave = wall(shell[13], shell[14], 1);
  const naveRing = rectangle(nave, 0, nave.length, -20.1, 0);
  surface(group, naveRing, chapelBrick, 11.15, -.55);
  ridgeRoof(group, nave, -.32, nave.length + .32, .35, -20.45, 10.6, 11.8, 2.2);
  facadeRing(naveRing, run => {
    panel(group, box, run, run.length / 2, .33, run.length, .66, .24, .04, plinth);
    panel(group, box, run, run.length / 2, 10.39, run.length, .35, .31, .10, stone);
    for (let i = 1; i < 6; i++) {
      const u = run.length * i / 6;
      arch(group, run, u, 4.25, 7.13, .75, .06, stainedGlass[i % 3]);
    }
  });
  const close = wall(shell[12], shell[16], -1);
  panel(group, box, close, close.length / 2, 4.72, close.length, .45, 5.5, -.9, tile);
  const count = 9, bay = close.length / count;
  for (let i = 0; i < count; i++) {
    const u = (i + .5) * bay, r = (bay - .43) / 2;
    const spandrel = new T.Shape();
    spandrel.moveTo(-bay / 2, 2.2);
    spandrel.lineTo(-r, 2.2);
    spandrel.absarc(0, 2.2, r, Math.PI, 0, true);
    spandrel.lineTo(bay / 2, 2.2);
    spandrel.lineTo(bay / 2, 4.58);
    spandrel.lineTo(-bay / 2, 4.58);
    spandrel.closePath();
    faceMesh(group, new T.ExtrudeGeometry(spandrel, { depth: .28, bevelEnabled: false, curveSegments: 10 }),
      close, u, 1.72, chapelBrick);
    panel(group, box, close, u - bay / 2, 1.14, .42, 2.28, .55, 1.81, stone);
    panel(group, box, close, u - bay / 2, 2.19, .59, .21, .66, 1.81, stone);
  }
  panel(group, box, close, close.length, 1.14, .42, 2.28, .55, 1.81, stone);
  arch(group, close, close.length * .44, .20, 2.89, 2, -3.25, oak);
  const tower = wall(shell[18], shell[20], 1);
  const towerRing = rectangle(tower, .10, tower.length - .15, -4.9, .2);
  mass(group, surface, towerRing, 21.4, chapelBrick, stone);
  ridgeRoof(group, tower, -.1, tower.length + .08, .35, -5.05, 21.54, 22.2, 1.53);
  facadeRing(towerRing, run => {
    for (const y of [1.2, 5.45, 15.6, 20.64, 21.45]) {
      panel(group, box, run, run.length / 2, y, run.length + .2, .24, .25, .04, stone);
    }
    for (const u of [run.length * .31, run.length * .69]) {
      arch(group, run, u, 16.31, 19.46, .98, .08, shadow);
    }
  });
  const studentCenter = [...shell.slice(0,12), shell[23], shell[24], ...shell.slice(25)];
  mass(group, surface, studentCenter, 4.45);
  const hall = wall(shell[25], shell[26], 1);
  mass(group, surface, rectangle(hall,0,hall.length,-40,0), 11.5, brick);
  facadeRing(studentCenter, run => {
    if (run.length < 4) return;
    panel(group, box, run, run.length / 2, 4.26, run.length, .28, .3, .05, stone);
    const bays = Math.floor(run.length / 3.5);
    for (let i = 0; i < bays; i++) {
      const u = (i + .5) / bays * run.length;
      panel(group, box, run, u, 2.12, 1.56, 2.56, .12, .045, stone);
      panel(group, box, run, u, 2.13, 1.37, 2.34, .10, .10, glass);
    }
  });
}

function fieldhouse(group, shell, box, surface) {
  const front = wall(shell[7], shell[4], -1);
  const right = front.length;
  const back = -11.8;
  const body = [...shell.slice(0,5), front.point(right,back), front.point(0,back), ...shell.slice(7)];
  mass(group, surface, body, 8.3);
  const roof = wall(front.point(0,-12), front.point(right,-12), -1);
  mass(group, surface, rectangle(roof,0,roof.length,0,-53), 14.5);
  mass(group, surface, rectangle(roof,15,39,-46,-31), 15.2);
  const annex = wall(shell[42], shell[41], 1);
  mass(group, surface, rectangle(annex,2,annex.length - .2,0,18), 11.5);
  facadeRing(body, run => {
    if (run.length < 6) return;
    panel(group, box, run, run.length / 2, .61, run.length, 1.22, .24, .04, plinth);
    panel(group, box, run, run.length / 2, 7.94, run.length, .22, .25, .08, stone);
  });
  const lo = 7.6, hi = right - 8.4, center = (lo + hi) / 2, opening = hi - lo;
  for (const [u, w] of [[lo / 2,lo], [(hi + right) / 2,right - hi]]) {
    panel(group, box, front, u, 5, w, 10.25, 11.8, -5.9, brick);
    panel(group, box, front, u, .65, w, 1.32, .22, .04, plinth);
    panel(group, box, front, u, 4.83, w, .45, .25, .055, stone);
  }
  panel(group, box, front, center, 5.27, opening, 8.8, .18, -3.90, glass);
  for (let i = 0; i < 24; i++) {
    const w = opening / 24;
    const u = lo + (i + .5) * w;
    panel(group, box, front, u, 7.24, w - .12, 4.2, .08, -3.79, i % 5 ? glass : glassLit);
    panel(group, box, front, u, 2.82, w - .12, 3.05, .08, -3.79, i % 4 ? shadow : glass);
  }
  for (const y of [1.30, 3.92, 5.0, 6.22, 7.57, 8.91, 9.48]) {
    panel(group, box, front, center, y, opening, .09, .13, -3.70, metal);
  }
  for (const [y,h] of [[4.82,.49],[9.90,.69]]) {
    panel(group, box, front, center, y, opening + .25, h, 4.17, -1.94, stone);
    panel(group, box, front, center, y - .46, opening, .43, 3.94, -1.95, metal);
  }
  for (const f of [.25,.50,.75]) {
    const u = lo + opening * f;
    const [x,z] = front.point(u,-.90);
    for (const [bottom,top] of [[1.21,4.58],[5.15,9.37]]) {
      const column = new T.Mesh(new T.CylinderGeometry(.46,.50,top - bottom,16), stone);
      column.position.set(x,(bottom + top) / 2,z);
      group.add(column);
      for (const y of [bottom + .6,top - .65]) {
        const band = new T.Mesh(new T.CylinderGeometry(.50,.50,.11,16), brick);
        band.position.set(x,y,z);
        group.add(band);
      }
    }
  }
  for (let i = 0; i < 7; i++) {
    const h = (i + 1) * .175;
    panel(group, box, front, center, h / 2, opening, h, .45, 3.05 - i * .45, plinth);
  }
  for (const f of [.015,.25,.50,.75,.985]) {
    const u = lo + opening * f;
    const [x,z] = front.point(u,1.55);
    const rail = new T.Mesh(new T.CylinderGeometry(.028,.028,3.44,8), metal);
    const a = front.point(u,3.15), b = front.point(u,-.05);
    rail.position.set(x,1.52,z);
    rail.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),
      new T.Vector3(b[0]-a[0],1.24,b[1]-a[1]).normalize());
    group.add(rail);
    for (const [v,y] of [[3.0,.64],[1.65,1.18],[.15,1.71]]) {
      panel(group, box, front, u, y, .05, 1.12, .05, v, metal);
    }
  }
  panel(group, box, front, center, .61, opening, 1.22, 3.79, -1.79, plinth);
  for (let i = 0; i < 6; i++) {
    const u = hi + 1.15 + i * 1.12;
    panel(group, box, front, u, 2.08, .71, 2.16, .12, .08, glass);
    panel(group, box, front, u, 3.31, 1, .14, .58, .31, metal);
  }
}

export function addCampusLandmark(scene, name, shell, box, surface, holes) {
  const model = models.get(name);
  if (!model) return false;
  const group = new T.Group();
  model(group, shell, box, surface, holes);
  mergeBuildingMeshes(group, scene);
  return true;
}

const models = new Map([
  ['Howard Keck Hall', keckHall],
  ['Rice Memorial Center', memorialCenter],
  ['Tudor Fieldhouse and Youngkin Center', fieldhouse]
]);
