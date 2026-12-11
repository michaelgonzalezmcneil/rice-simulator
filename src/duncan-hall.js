import * as T from 'three';
import { addLimestone, addMasonry } from './masonry.js';
import { mergeBuildingMeshes } from './merge-building-meshes.js';

const finish = (color, roughness = .88) => new T.MeshStandardMaterial({ color, roughness });
const rose = finish(0xa96657);
const deepRose = finish(0x8b4d43);
const paleBrick = finish(0xc38c7c);
const stone = finish(0xd5bc9e);
const roof = finish(0x915348);
const slate = finish(0x625a53);
const glass = finish(0x394c54, .36);
const frame = finish(0x7f948f);
const indigo = finish(0x28434b, .48);
const ivory = finish(0xe8dfc4, .63);
const ochre = finish(0xc49957, .53);
[rose, deepRose].forEach(material => addMasonry(material, true));
addLimestone(stone);

function facade(a, b) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const tx = (b[0] - a[0]) / length, tz = (b[1] - a[1]) / length;
  return {
    length,
    angle: -Math.atan2(tz, tx),
    at: (u, d = 0) => [a[0] + tx * u - tz * d, a[1] + tz * u + tx * d],
  };
}

function member(group, box, face, u, y, d, width, height, depth, material) {
  const [x, z] = face.at(u, d);
  box(group, x, y, z, width, height, depth, material).rotation.y = face.angle;
}

function profile(group, face, u, y, d, shape, depth, material) {
  const geometry = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 12 });
  const mesh = new T.Mesh(geometry, material);
  const [x, z] = face.at(u, d);
  mesh.position.set(x, y, z);
  mesh.rotation.y = face.angle;
  group.add(mesh);
}

function porticoArch(group, face, u, clear, spring, top) {
  const arch = new T.Shape();
  arch.absarc(0, spring, clear, Math.PI, 0, true);
  arch.lineTo(clear, top);
  arch.lineTo(-clear, top);
  arch.closePath();
  profile(group, face, u, 0, -.63, arch, .88, rose);

  const band = new T.Shape();
  band.absarc(0, spring, clear + .17, Math.PI, 0, true);
  band.absarc(0, spring, clear, 0, Math.PI, false);
  band.closePath();
  profile(group, face, u, 0, .24, band, .16, paleBrick);
}

function column(group, face, u, d, radius, height, decorated, base = 0) {
  const [x, z] = face.at(u, d);
  const add = (geometry, material, y) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y + base, z);
    group.add(mesh);
  };
  add(new T.CylinderGeometry(radius * .96, radius, height, 18), rose, height / 2);
  add(new T.CylinderGeometry(radius * 1.13, radius * 1.15, .29, 18), deepRose, .15);
  add(new T.CylinderGeometry(radius * 1.16, radius, .28, 18), paleBrick, height - .14);
  if (!decorated) return;
  add(new T.CylinderGeometry(radius * .988, radius * 1.002, .41, 18), indigo, height - .52);
  add(new T.CylinderGeometry(radius * .996, radius * 1.007, .11, 18), ivory, height - .8);
  // Coordinate the glazed courses with the cylinder's polygon edges.
  const glazedCourses = [[], []];
  for (let side = 0; side < 18; side++) {
    const course = height * (.42 + .065 * Math.abs(side % 6 - 3));
    const points = (y, a) => [Math.sin(a) * radius * 1.003, y, Math.cos(a) * radius * 1.003];
    const a = side * Math.PI / 9, b = (side + 1) * Math.PI / 9;
    const next = height * (.42 + .065 * Math.abs((side + 1) % 6 - 3));
    for (const [index, heightOffset] of [0, -.13].entries()) {
      const c = course + heightOffset, n = next + heightOffset;
      glazedCourses[index].push(...points(c, a), ...points(n, b), ...points(n + .11, b),
        ...points(c, a), ...points(n + .11, b), ...points(c + .11, a));
    }
  }
  for (const [i, material] of [ivory, indigo].entries()) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(glazedCourses[i], 3));
    geometry.computeVertexNormals();
    add(geometry, material, 0);
  }
}

function window(group, box, face, u, y, d, width, height, bars = 2) {
  member(group, box, face, u, y, d, width + .25, height + .24, .22, deepRose);
  member(group, box, face, u, y, d + .1, width, height, .08, glass);
  member(group, box, face, u, y - height / 2, d + .14, width + .36, .12, .27, stone);
  member(group, box, face, u, y + height / 2, d + .1, width + .2, .13, .23, paleBrick);
  for (let i = 1; i < bars; i++) {
    member(group, box, face, u + width * (i / bars - .5), y, d + .158, .055, height, .035, frame);
  }
}

function pitchedBay(group, face, u, eave, width, depth, ridge) {
  const gable = new T.Shape([
    new T.Vector2(-width / 2, 0), new T.Vector2(width / 2, 0), new T.Vector2(0, ridge),
  ]);
  profile(group, face, u, eave, -depth, gable, depth + .18, roof);
}

export function addDuncanHall(scene, shell, height, box, surface) {
  const group = new T.Group();
  const frontEdge = 10;
  const front = facade(shell[frontEdge], shell[frontEdge + 1]);
  const u = front.length / 2;
  const eave = height + .55;
  const top = 6.25;
  const arcadeDepth = 3.55;

  // Outram's south elevation has a three-arch portico with deep openings.
  // The ring below the portico traces the mapped footprint except at that recess.
  const ground = [...shell.slice(0, frontEdge + 1), front.at(u - 9.25),
    front.at(u - 9.25, -arcadeDepth), front.at(u + 9.25, -arcadeDepth),
    front.at(u + 9.25), ...shell.slice(frontEdge + 1)];
  surface(group, ground, rose, top + .75, -.75);
  surface(group, shell, rose, eave - top, top);
  surface(group, shell, slate, .14, eave);
  member(group, box, front, u, .11, -arcadeDepth / 2, 18.6, .22, arcadeDepth + .45, stone);
  member(group, box, front, u, .065, .58, 5.6, .13, 1.35, stone);
  for (const offset of [-8.9, 8.9]) {
    member(group, box, front, u + offset, 3.125, -.18, 1.25, 6.25, 1, rose);
  }

  for (const bay of [-5.45, 0, 5.45]) {
    porticoArch(group, front, u + bay, 2.44, 3.38, top);
    window(group, box, front, u + bay, 1.92, -arcadeDepth + .11, bay ? 3.01 : 4.25, 3.2, 4);
  }
  for (const offset of [-8.18, -2.73, 2.73, 8.18]) {
    column(group, front, u + offset, .08, .55, 3.47, true);
    member(group, box, front, u + offset, (top + 3.38) / 2, -.17, .64, top - 3.38, .93, rose);
  }

  member(group, box, front, u, top + .08, .14, 18.9, .24, .56, stone);
  member(group, box, front, u, 6.7, .54, 11.3, .24, 1.33, deepRose);
  member(group, box, front, u, 7.36, 1.08, 11.3, .15, .14, ochre);
  for (let rail = -5.15; rail <= 5.2; rail += .52) {
    for (const sign of [-1, 1]) {
      const [x, z] = front.at(u + rail, 1.08);
      const brace = box(group, x, 7.02, z, .06, .72, .065, ochre);
      brace.rotation.order = 'YXZ';
      brace.rotation.y = front.angle;
      brace.rotation.z = sign * .45;
    }
  }
  for (const bay of [-3.8, 0, 3.8]) window(group, box, front, u + bay, 8.34, .06, 3.11, 2.5, 3);
  for (const offset of [-7.95, -4.64, 4.64, 7.95]) {
    column(group, front, u + offset, .48, .43, 4.37, false, top);
  }
  member(group, box, front, u, 10.79, .54, 18.55, .27, 1.45, deepRose);

  // Five-bay ends use raised tile bays and recessed middle terraces.
  const wings = [[3, 13.2], [6, 8.3], [10, 10.1], [14, 10.8], [1, 12]];
  for (const [edge, depth] of wings) {
    const face = facade(shell[edge], shell[(edge + 1) % shell.length]);
    const bay = face.length / (edge === 1 ? 9 : 5);
    const stations = edge === 1 ? [1, 3, 6, 8] : [.58, 4.42];
    for (const station of stations) pitchedBay(group, face, bay * station, eave + .11, bay * 1.03, depth, 2.02);
    if (edge !== 1) {
      member(group, box, face, face.length / 2, eave + .39, -.55, face.length * .56, .51, .32, deepRose);
      member(group, box, face, face.length / 2, eave + .68, -.55, face.length * .56 + .12, .11, .42, stone);
    }
  }

  for (const [edge, start] of shell.entries()) {
    const face = facade(start, shell[(edge + 1) % shell.length]);
    if (face.length < 2) continue;
    member(group, box, face, face.length / 2, eave - .22, .02, face.length, .21, .27, paleBrick);
    if (edge !== frontEdge) {
      member(group, box, face, face.length / 2, .38, .02, face.length, .48, .21, deepRose);
      member(group, box, face, face.length / 2, 3.95, .035, face.length, .13, .16, paleBrick);
    }
    const bays = Math.max(1, Math.round(face.length / 3.75));
    for (let i = 0; i < bays; i++) {
      const station = face.length * (i + .5) / bays;
      if (edge === frontEdge && Math.abs(station - u) < 9.55) continue;
      const width = Math.min(1.75, face.length / bays * .56);
      for (const floor of [2.13, 5.68, 9.03]) window(group, box, face, station, floor, .025, width, 1.52);
    }
  }
  mergeBuildingMeshes(group, scene);
}
