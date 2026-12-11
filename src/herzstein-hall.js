import * as T from 'three';
import { addClayTile, addLimestone, addMasonry } from './masonry.js';

const finish = (color, roughness = .9) => new T.MeshStandardMaterial({ color, roughness });

const historicBrick = finish(0xb48272);
const historicStone = finish(0xcfb698);
const historicTile = finish(0x9c5944);
const spireCap = finish(0x85817a);
const historicWindow = finish(0x393f40, .45);
historicWindow.side = T.DoubleSide;
addMasonry(historicBrick, true);
const archTrim = historicStone.clone();
archTrim.side = T.DoubleSide;
[historicStone, archTrim].forEach(addLimestone);
addClayTile(historicTile);

function along(a, b, t) {
  return [T.MathUtils.lerp(a[0], b[0], t), T.MathUtils.lerp(a[1], b[1], t)];
}

function facadeBox(scene, box, a, b, bottom, top, depth, material) {
  const [x, z] = along(a, b, .5);
  const mesh = box(scene, x, (bottom + top) / 2, z,
    Math.hypot(b[0] - a[0], b[1] - a[1]), top - bottom, depth, material);
  mesh.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
}

function roofPlane(scene, ring, height, material) {
  const points = ring.map(([x, z]) => new T.Vector2(x, z));
  const triangles = T.ShapeUtils.triangulateShape(points, []);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(ring.flatMap(p => [p[0], height(p), p[1]]), 3));
  geometry.setIndex(triangles.flatMap(([a, b, c]) => {
    const ab = points[b].clone().sub(points[a]);
    const ac = points[c].clone().sub(points[a]);
    return ab.cross(ac) > 0 ? [a, c, b] : [a, b, c];
  }));
  geometry.computeVertexNormals();
  scene.add(new T.Mesh(geometry, material));
}

function cappedVolume(scene, surface, ring, height, walls, roof, base = -.35) {
  surface(scene, ring, walls, height - base, base);
  surface(scene, ring, roof, .16, height - .16);
}

function archedOpening(scene, a, b, bottom, spring, trimmed = false) {
  const width = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const shape = new T.Shape();
  shape.moveTo(-width / 2, bottom);
  shape.lineTo(-width / 2, spring);
  shape.absarc(0, spring, width / 2, Math.PI, 0, true);
  shape.lineTo(width / 2, bottom);
  shape.closePath();
  const mesh = new T.Mesh(new T.ShapeGeometry(shape, 12), trimmed ? archTrim : historicWindow);
  const [x, z] = along(a, b, .5);
  mesh.position.set(x, 0, z);
  mesh.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
  scene.add(mesh);
}

function herzsteinHip(scene, surface, ring, sides, ridge, eave, peak) {
  surface(scene, ring, historicBrick, eave + .35, -.35);
  const [front, right, back, left] = sides;
  const [a, b] = ridge;
  const height = p => p === a || p === b ? peak : eave;
  roofPlane(scene, [...front, b, a], height, historicTile);
  roofPlane(scene, [...right, b], height, historicTile);
  roofPlane(scene, [...back, a, b], height, historicTile);
  roofPlane(scene, [...left, a], height, historicTile);
}

export function addHerzsteinHall(scene, shell, height, box, surface) {
  const [a, , , d, e, f, g, , , , , l, , n, o] = shell;
  const front = shell.slice(0, 4);
  const back = [e, f, n, o];
  herzsteinHip(scene, surface, [...front, ...back, shell[15]],
    [front, [d, e], back, [o, shell[15], a]], [[22,-52.33],[74,-56.18]], 11.2, 14.8);
  const lectureFront = [g, shell[7], shell[8]];
  const lectureBack = [shell[9], shell[10], l];
  herzsteinHip(scene, surface, [...lectureFront, ...lectureBack],
    [[shell[10], l, g, shell[7]], lectureFront.slice(1),
      [shell[8], shell[9]], lectureBack.slice(0, 2)],
    [[9.5,-81.3],[30,-82.82]], 10.5, 13.5);
  cappedVolume(scene, surface, shell.slice(5, 7).concat(shell.slice(11, 14)), 6.5, historicBrick, historicTile);

  const frontLeft = [a[0], a[1] + .11], frontRight = [d[0], d[1] + .11];
  facadeBox(scene, box, frontLeft, frontRight, 0, .62, .16, historicStone);
  facadeBox(scene, box, frontLeft, frontRight, 5.4, 5.66, .16, historicStone);
  for (let bay = 0; bay < 11; bay++) {
    const at = t => along(frontLeft, frontRight, (bay + t) / 11);
    for (const y of [1.02,1.6,2.18,2.76,3.34,4.54,6.12,6.84,7.56,8.28,9]) {
      const inner = y>5.66 ? .24 : .18;
      facadeBox(scene,box,at(0),at(inner),y,y+.13,.17,historicStone);
      facadeBox(scene,box,at(1-inner),at(1),y,y+.13,.17,historicStone);
    }
    archedOpening(scene, at(.16), at(.84), .65, 2.92, true);
    const [p, q] = [at(.26), at(.74)].map(([x, z]) => [x, z + .015]);
    archedOpening(scene, p, q, .75, 2.85);
    for (const t of [.32, .53, .74]) {
      archedOpening(scene, at(t - .104), at(t + .104), 6.1, 8.72, true);
      const [left,right] = [at(t-.073),at(t+.073)].map(([x,z]) => [x,z+.018]);
      archedOpening(scene,left,right,6.2,8.65);
    }
  }
  for (const [x, z] of [[19.16,-45.85], [65.62,-49.35]]) {
    const turret = [[x-.62,z-.65],[x+.62,z-.65],[x+.62,z+.35],[x-.62,z+.35]];
    surface(scene, turret, historicStone, 5.1, 10.9);
    const crown = [x, z-.15];
    for (const [i, p] of turret.entries()) {
      roofPlane(scene, [p, turret[(i + 1) % turret.length], crown],
        point => point === crown ? 18.4 : 16, spireCap);
    }
  }
}
