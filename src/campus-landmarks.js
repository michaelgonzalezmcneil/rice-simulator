import * as T from 'three';
import { addClayTile, addLimestone, addMasonry } from './masonry.js';
import { mergeBuildingMeshes } from './merge-building-meshes.js';

const finish = (color, roughness = .88) => new T.MeshStandardMaterial({ color, roughness, side: T.DoubleSide });
const brick = finish(0xb4846b);
const chapelBrick = finish(0xb37559);
const russetBrick = finish(0xa46a50);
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
[brick, chapelBrick, paleBrick, russetBrick].forEach(mat => addMasonry(mat, true));
[stone, plinth].forEach(addLimestone);
addClayTile(tile);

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

function archShape(shape, width, spring, bottom, x = 0) {
  const r = width / 2;
  shape.moveTo(x - r, bottom);
  shape.lineTo(x - r, spring);
  shape.absarc(x, spring, r, Math.PI, 0, true);
  shape.lineTo(x + r, bottom);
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

function cornice(group, box, run, height, material = stone) {
  panel(group, box, run, run.length / 2, height, run.length + .28, .21, .43, .12, material);
  panel(group, box, run, run.length / 2, height + .20, run.length + .42, .19, .59, .15, material);
}

function pier(group, box, run, u, offset, top, radius) {
  const [x,z] = run.point(u, offset);
  const column = new T.Mesh(new T.CylinderGeometry(radius * .87, radius, top - .44, 12), stone);
  column.position.set(x, top / 2, z);
  group.add(column);
  for (const y of [.16, top - .13]) {
    panel(group, box, run, u, y, radius * 2.65, .26, radius * 2.65, offset, stone);
  }
}

function glazedBay(group, box, run, u, y, width, height, offset, material = glass) {
  panel(group, box, run, u, y, width, height, .17, offset, material);
  for (const f of [-.5, 0, .5]) {
    panel(group, box, run, u + width * f, y, .065, height, .09, offset + .11, metal);
  }
  for (const f of [-.5, .16, .5]) {
    panel(group, box, run, u, y + height * f, width, .066, .09, offset + .11, metal);
  }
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
    if (left + hipInset === right - hipInset) roofFace(group, [lo, hi, rlo], tile);
    else roofFace(group, [lo, hi, rhi, rlo], tile);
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
    if (hipInset) {
      roofFace(group, [a,b,c], tile);
      const count = Math.ceil(Math.abs(front - back) / .7);
      for (let i = 1; i < count; i++) {
        const v = T.MathUtils.lerp(front, back, i / count);
        roofFace(group, [at(u, v - .027, eave + .013), at(u, v + .027, eave + .013),
          at(end, mid, peak + .013)], tileRib);
      }
    } else {
      const face = new T.BufferGeometry();
      face.setAttribute('position', new T.Float32BufferAttribute([...a,...b,...c], 3));
      face.computeVertexNormals();
      group.add(new T.Mesh(face, paleBrick));
    }
  }
}

function pyramidRoof(group, run, left, right, front, back, eave, peak) {
  ridgeRoof(group, run, left, right, front, back, eave, peak, (right - left) / 2);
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
    cornice(group, box, run, 11.86);
    panel(group, box, run, run.length / 2, 1.87, run.length, 3.74, .18, .02, plinth);
    for (const y of [.32, 1.18, 2.53, 3.79, 5.4, 8.65, 11.65]) {
      panel(group, box, run, run.length / 2, y, run.length, y === 11.65 ? .37 : .17, .27, .10, stone);
    }
    const mainGable = i === 12 || i === 29;
    if (mainGable) {
      for (const f of [.29,.71]) {
        const u = run.length * f;
        arch(group, run, u, 8.72, 11.03, 3.02, .37, paleBrick);
        for (const d of [-.83, 0, .83]) arch(group, run, u + d, 8.81, 10.83, .58, .43, glass);
      }
    }
    const bays = Math.max(1, Math.round(run.length / 3.35));
    for (let j = 0; j < bays; j++) {
      const u = (j + .5) * run.length / bays;
      const entrance = (i === 9 || i === 15 || i === 24) && j === (bays - 1 >> 1);
      arch(group, run, u, entrance ? .15 : .84, 3.1, entrance ? 1.46 : .83, .12, entrance ? oak : shadow);
      if (entrance) {
        glazedBay(group, box, run, u, 1.41, 1.28, 2.51, .17, oak);
        panel(group, box, run, u, .19, 2.2, .38, .87, .35, stone);
      }
      arch(group, run, u, 5.64, 7.39, .80, .09, shadow);
      if (!mainGable) {
        panel(group, box, run, u, 9.94, .81, 1.94, .12, .055, stone);
        panel(group, box, run, u, 9.94, .65, 1.77, .075, .10, shadow);
      }
      panel(group, box, run, u, 5.57, 1.03, .13, .28, .12, stone);
    }
  });
  for (const [x,z,top] of [[126.4,-167.5,19.2], [149.2,-158.7,22.3], [170.8,-173.2,18.4]]) {
    const run = wall([x - 1.6,z - 1.7], [x + 1.6,z - 1.7], 1);
    surface(group, rectangle(run,0,3.2,0,3.4), paleBrick, top - 14.3, 13.4);
    facadeRing(rectangle(run, 0, 3.2, 0, 3.4), side => cornice(group, box, side, top - 1.12));
    pyramidRoof(group, run, -.23, 3.43, -.23, 3.63, top - .83, top);
  }
}

function memorialCenter(group, shell, box, surface) {
  const nave = wall(shell[13], shell[14], 1);
  const naveRing = rectangle(nave, 0, nave.length, -20.1, 0);
  surface(group, naveRing, chapelBrick, 11.15, -.55);
  ridgeRoof(group, nave, -.32, nave.length + .32, .35, -20.45, 10.6, 11.8, 2.2);
  facadeRing(naveRing, run => {
    panel(group, box, run, run.length / 2, .33, run.length, .66, .24, .04, plinth);
    cornice(group, box, run, 10.32);
    for (let i = 1; i < 6; i++) {
      const u = run.length * i / 6;
      arch(group, run, u, 4.25, 7.13, .75, .06, stainedGlass[i % 3]);
    }
  });
  const close = wall(shell[12], shell[16], -1);
  ridgeRoof(group, close, -.24, close.length + .24, 2.08, -3.76, 4.73, 5.78, 2.85);
  panel(group, box, close, close.length / 2, 4.57, close.length, .26, 5.55, -.9, stone);
  panel(group, box, close, close.length / 2, .08, close.length, .16, 5.45, -.9, plinth);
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
    pier(group, box, close, u - bay / 2, 1.81, 2.23, .23);
    for (let course = 0; course < 3; course++) {
      for (let j = 0; j < 6; j++) {
        const y = 4.20 + course * .112;
        const x = u + (j - 2.5 + (course % 2 ? .24 : -.24)) * bay / 6;
        panel(group, box, close, x, y, bay / 7.1, .071, .045, 1.99,
          (j + course) % 3 ? russetBrick : stone);
      }
    }
  }
  pier(group, box, close, close.length, 1.81, 2.23, .23);
  arch(group, close, close.length * .44, .20, 2.89, 2, -3.25, oak);
  const tower = wall(shell[18], shell[20], 1);
  const towerRing = rectangle(tower, .10, tower.length - .15, -4.9, .2);
  mass(group, surface, towerRing, 16.02, chapelBrick, shadow);
  surface(group, towerRing, stone, .18, 20.35);
  pyramidRoof(group, tower, -.24, tower.length + .13, .48, -5.18, 20.83, 22.55);
  facadeRing(towerRing, run => {
    for (const y of [1.2, 5.45, 10.74, 15.68, 20.51]) {
      cornice(group, box, run, y);
    }
    const w = run.length / 2;
    const facade = new T.Shape([
      new T.Vector2(-w, 16), new T.Vector2(w, 16),
      new T.Vector2(w, 20.53), new T.Vector2(-w, 20.53)
    ]);
    for (const x of [-w * .46, w * .46]) {
      facade.holes.push(archShape(new T.Path(), 1.28, 18.75, 16.52, x));
      const casing = archShape(new T.Shape(), 1.62, 18.75, 16.32);
      casing.holes.push(archShape(new T.Path(), 1.28, 18.75, 16.52));
      faceMesh(group, new T.ShapeGeometry(casing, 12), run, w + x, .025, stone);
    }
    faceMesh(group, new T.ShapeGeometry(facade, 12), run, w, 0, chapelBrick);
    for (const u of [.22, run.length - .22]) {
      panel(group, box, run, u, 18.17, .31, 4.29, .24, .03, paleBrick);
    }
    arch(group, run, w, 11.36, 13.18, .52, .05, shadow);
  });
  const studentCenter = [...shell.slice(0,12), shell[23], shell[24], ...shell.slice(25)];
  mass(group, surface, studentCenter, 4.45);
  const hall = wall(shell[25], shell[26], 1);
  const hallRing = rectangle(hall, 0, hall.length, -40, 0);
  mass(group, surface, hallRing, 8.32, brick, tile);
  const hallSide = wall(hall.point(0, 0), hall.point(0, -40), -1);
  ridgeRoof(group, hallSide, -.28, hallSide.length + .28, .3, -hall.length - .3, 8.43, 11.5, 7);
  facadeRing(hallRing, run => cornice(group, box, run, 8.18));
  facadeRing(studentCenter, run => {
    if (run.length < 4) return;
    cornice(group, box, run, 4.25);
    const bays = Math.floor(run.length / 3.5);
    for (let i = 0; i < bays; i++) {
      const u = (i + .5) / bays * run.length;
      panel(group, box, run, u, 2.12, 1.56, 2.56, .12, .045, stone);
      glazedBay(group, box, run, u, 2.13, 1.37, 2.34, .13);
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
  facadeRing(rectangle(roof,0,roof.length,0,-53), run => cornice(group, box, run, 14.46, metal));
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
  panel(group, box, front, center, 5.39, opening, .058, .063, .12, metal);
  for (let i = 0; i <= 24; i++) {
    panel(group, box, front, lo + i * opening / 24, 5.19, .047, .39, .054, .12, metal);
  }
  for (const f of [.11,.37,.63,.89]) {
    const u = lo + opening * f;
    glazedBay(group, box, front, u, 2.49, 3.02, 2.52, -3.60, shadow);
    for (const d of [-.22,.22]) panel(group, box, front, u + d, 2.25, .07, .47, .13, -3.40, stone);
  }
  panel(group, box, front, center, 10.31, right, .23, .77, -.15, metal);
  for (let i = 0; i < 12; i++) {
    panel(group, box, front, lo + (i + .5) * opening / 12, 9.53, .45, .043, .26, -1.53, stone);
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

function bakerHall(group, shell, box, surface) {
  const front = wall(shell[1], shell[0], -1);
  const w = front.length;
  mass(group, surface, shell, 11.5, russetBrick, tile);
  const eave = rectangle(front, 0, w, 0, -51);
  ridgeRoof(group, front, -.55, w + .55, .55, -51, 11.72, 16.2, 17.2);
  const lantern = rectangle(front, w * .31, w * .69, -34, -17);
  mass(group, surface, lantern, 18.77, brick, tile);
  ridgeRoof(group, front, w * .31 - .25, w * .69 + .25, -16.75, -34.25, 19.03, 20.13, 6.6);
  facadeRing(lantern, run => {
    cornice(group, box, run, 18.74);
    for (const f of [.25,.50,.75]) {
      for (const d of [-.74, 0, .74]) arch(group, run, run.length * f + d, 16.85, 18.03, .48, .055, glass);
    }
  });
  facadeRing(eave, run => {
    cornice(group, box, run, 11.46, paleBrick);
    const count = Math.floor(run.length / .83);
    for (let i = 0; i < count; i++) {
      panel(group, box, run, (i + .5) * run.length / count, 11.15, .21, .41, .33, .09, plinth);
    }
  });
  facadeRing(shell, (run, i) => {
    if (run.length < 3) return;
    for (const [y,h] of [[.3,.6],[1.63,.20],[2.39,.18],[3.18,.18],[5.81,.51],[6.38,.21],[8.29,.13]]) {
      panel(group, box, run, run.length / 2, y, run.length, h, .20, .04, stone);
    }
    const count = Math.max(1, Math.round(run.length / 4.25));
    for (let j = 0; j < count; j++) {
      const u = (j + .5) * run.length / count;
      if (i === 0 && Math.abs(u - w / 2) < 10.6) continue;
      arch(group, run, u, .68, 3.48, 1.20, .15, glass);
      arch(group, run, u, 6.35, 8.15, .98, .15, glass);
      panel(group, box, run, u, 2.06, .064, 2.65, .095, .20, metal);
    }
  });
  const center = w / 2;
  panel(group, box, front, center, 2.83, 20.1, 5.62, .34, .35, stone);
  for (const y of [1.40,2.28,3.16,4.04,4.92]) {
    panel(group, box, front, center, y, 20.05, .035, .05, .55, plinth);
  }
  for (const u of [center - 6.3, center, center + 6.3]) {
    panel(group, box, front, u, 2.44, 2.44, 4.13, .26, .59, shadow);
    glazedBay(group, box, front, u, 2.25, 2.06, 3.62, .77);
    arch(group, front, u, 6.06, 8.22, 3.34, .32, russetBrick);
    for (const d of [-.55,.55]) arch(group, front, u + d, 6.16, 7.75, .94, .41, glass);
    for (const d of [-2.34,2.34]) panel(group, box, front, u + d, 3.08, .34, 5.43, .44, .63, plinth);
  }
  for (let i = 0; i < 4; i++) {
    const h = (i + 1) * .15;
    panel(group, box, front, center, h / 2, 21.5, h, .48, 2.18 - i * .48, plinth);
  }
}

function cohenHouse(group, shell, box, surface) {
  const front = wall(shell[1], shell[0], -1);
  const w = front.length;
  mass(group, surface, shell, 3.75, paleBrick, tile);
  const main = rectangle(front, -10.3, w, 0, -24.9);
  mass(group, surface, rectangle(front, 0, w, 0, -19.4), 9, paleBrick, tile);
  ridgeRoof(group, front, -.28, w + .29, .3, -19.72, 9.13, 10.07, 3.15);
  mass(group, surface, rectangle(front, .5, w - .45, .10, -7.35), 11.5, paleBrick, tile);
  ridgeRoof(group, front, .26, w - .21, .34, -7.59, 11.62, 12.83, 2.8);
  const lower = wall(shell[6], shell[4], -1);
  mass(group, surface, rectangle(lower, 0, lower.length, 0, -9.4), 6.42, paleBrick, tile);
  ridgeRoof(group, lower, -.24, lower.length + .24, .23, -9.63, 6.54, 8.32, 2.5);
  const terrace = wall(shell[21], shell[22], 1);
  mass(group, surface, rectangle(terrace, 0, terrace.length, 0, -8.6), 4.98, paleBrick, tile);
  ridgeRoof(group, terrace, -.21, terrace.length + .21, .16, -8.8, 5.1, 5.55, 2.5);
  facadeRing(main, run => cornice(group, box, run, 3.64, paleBrick));
  facadeRing(shell, run => {
    if (run.length < 3.1) return;
    const count = Math.max(1, Math.floor(run.length / 2.45));
    for (let i = 0; i < count; i++) {
      const u = (i + .5) * run.length / count;
      const width = run.length / count;
      for (let k = 0; k < 2; k++) {
        for (const d of [-.25,.25]) {
          panel(group, box, run, u + (d + k * .10) * width, .48 + k * .43, width * .38, .38, .11, .06, stone);
        }
      }
      arch(group, run, u, 1.34, 2.84, .89, .10, glass);
    }
  });
  for (const u of [2.03,w - 2.12]) {
    arch(group, front, u, 4.55, 6.74, 1.32, .12, glass);
    panel(group, box, front, u, 4.59, 1.66, .19, .52, .25, stone);
    for (const d of [-.55,-.27,0,.27,.55]) {
      panel(group, box, front, u + d, 4.91, .036, .66, .036, .43, metal);
    }
  }
  const entrance = w / 2;
  panel(group, box, front, entrance, 1.96, 2.97, 3.42, .48, .31, stone);
  glazedBay(group, box, front, entrance, 1.95, 1.77, 2.70, .59, oak);
  cornice(group, box, wall(front.point(entrance - 1.62,.34), front.point(entrance + 1.62,.34), -1), 3.55);
  for (let i = 0; i < 4; i++) {
    const h = (i + 1) * .137;
    panel(group, box, front, entrance, h / 2, 3.32, h, .38, 1.84 - i * .38, plinth);
  }
  for (const f of [.25,.50,.75]) {
    glazedBay(group, box, front, w * f, 8.31, .75, 1.51, .23, shadow);
  }
  for (const u of [1.75,4.93,8.07]) {
    arch(group, lower, u, 3.27, 5.10, .98, .12, glass);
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
  ['Cohen House', cohenHouse],
  ['Howard Keck Hall', keckHall],
  ['James Baker Hall', bakerHall],
  ['Rice Memorial Center', memorialCenter],
  ['Tudor Fieldhouse and Youngkin Center', fieldhouse]
]);
