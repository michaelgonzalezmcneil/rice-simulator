import * as T from 'three';
import { inside } from './geography.js';
import { elevation } from './terrain.js';

const material = (color, options = {}) => new T.MeshStandardMaterial({ color, roughness: .86, ...options });
const stone = material(0xdfccb4);
const pale = material(0xc2aa84);
const bronze = material(0x765644);
const clay = material(0xb26e54);
const darkBrick = material(0x915c4c);
const blueTile = material(0x30496c);
const glass = material(0x41575b, { emissive: 0x79512d, emissiveIntensity: .2 });
const roof = material(0x404748);
const wood = material(0x99714c);

// Each point picks the frontage addressed by the field-guide reference.
const frontages = {
  'Baker Old': [[174, 134], 'bay'],
  'Brown College': [[-257, -157], 'columns'],
  'Chao College': [[371, 357], 'relief'],
  'Hanszen New Wing': [[391, 224], 'wing'],
  'Jones College': [[-207, -232], 'stairs'],
  'Lovett College': [[300, 325], 'brick'],
  'Martel College': [[-204, -283], 'round'],
  'Sid Richardson College': [[244, 316], 'fins'],
  'Wiess College': [[460, 301], 'porch'],
  'Will Rice College Old Dorm': [[250, 179], 'frieze']
};

function frontage(outline, [x, z]) {
  let best;
  for (const [i, [ax, az]] of outline.entries()) {
    const [bx, bz] = outline[(i + 1) % outline.length];
    const length = Math.hypot(bx - ax, bz - az);
    if (length < 8) continue;
    const dx = (bx - ax) / length, dz = (bz - az) / length;
    const t = T.MathUtils.clamp((x - ax) * dx + (z - az) * dz, 0, length);
    const distance = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (!best || distance < best.distance) best = { ax, az, length, dx, dz, distance };
  }
  return best;
}

export function addCollegeArchitecture(parent, name, outline, height, box) {
  const feature = Object.hasOwn(frontages, name) ? frontages[name] : null;
  if (!feature) return;
  const [anchor, style] = feature;
  const wall = frontage(outline, anchor);
  if (!wall) return;
  const { ax, az, length, dx, dz } = wall;
  const midX = ax + dx * length / 2, midZ = az + dz * length / 2;
  const sign = inside(midX - dz * .45, midZ + dx * .45, outline) ? -1 : 1;
  const nx = -dz * sign, nz = dx * sign;
  const angle = -Math.atan2(dz, dx);
  const add = (along, y, out, w, h, d, mat) => {
    box(parent, midX + dx * along + nx * out, y, midZ + dz * along + nz * out, w, h, d, mat).rotation.y = angle;
  };
  const span = Math.min(length - 1, 30);
  const bays = Math.max(2, Math.floor(span / 3.4));
  for (let bay = 0; bay < bays; bay++) {
    const along = span * ((bay + .5) / bays - .5);
    switch (style) {
      case 'bay':
        if (bay % 2 === 0) {
          add(along, 5.9, .52, 2.5, 3.7, 1.15, darkBrick);
          add(along, 6.1, 1.12, 1.95, 2.7, .12, glass);
          add(along, 4.12, .55, 2.75, .34, 1.29, stone);
          add(along, 7.8, .54, 2.72, .23, 1.27, pale);
        }
        break;
      case 'columns':
        add(along, 1.67, .92, .47, 3.35, .52, stone);
        add(along, .15, .18, span / bays - .06, .31, .34, blueTile);
        add(along, 2, .15, span / bays - .68, 2.35, .18, glass);
        break;
      case 'relief':
        add(along, 2.45, .24, span / bays - .46, 3.25, .18, glass);
        for (const offset of [-.9, .9]) {
          add(along + offset, 2.68, .37, .21, 4.1, .63, pale);
        }
        for (let floor = 2; floor * 3.6 < height - 2; floor += 2) {
          add(along, floor * 3.6, .19, span / bays - .22, .21, .39, pale);
        }
        break;
      case 'wing':
        add(along, 1.9, .53, .24, 3.8, .48, wood);
        add(along, 2.18, .18, span / bays - .5, 2.45, .25, glass);
        break;
      case 'brick':
        add(along, 2.26, .23, span / bays - .75, 3.36, .26, glass);
        add(along + .95, 3.2, .39, .45, 5.9, .72, darkBrick);
        for (let floor = 2; floor * 3.6 < height - 2; floor++) {
          add(along, floor * 3.6 + .15, .18, 1.65, .22, .35, stone);
        }
        break;
      case 'fins':
        add(along, 2.5, .18, span / bays - .1, 3.85, .27, glass);
        for (const offset of [-1.08, -.36, .36, 1.08]) {
          add(along + offset, 2.5, .53, .17, 4.35, .55, clay);
        }
        break;
      case 'porch':
        add(along, 1.52, 1.12, .22, 3.04, .27, bronze);
        add(along, 1.9, .17, span / bays - .53, 2.63, .2, glass);
        break;
      case 'frieze':
        add(along, 3.45, .25, .38, 6.9, .55, clay);
        for (const y of [1.1, 2.1, 3.1, 4.1, 5.1]) add(along, y, .29, .48, .19, .58, stone);
        add(along, height - .97, .2, .66, .31, .42, blueTile);
        break;
      // The tower forms are added once below.
      case 'stairs':
      case 'round':
        break;
    }
  }

  if (style === 'columns' || style === 'porch' || style === 'wing') {
    add(0, 3.4, .55, span, .29, 1.62, style === 'columns' ? stone : roof);
  }
  if (style === 'frieze') add(0, height - .46, .19, span, .28, .48, stone);
  if (style === 'stairs') {
    add(0, height / 2 + .63, .42, 4.5, height + 1.26, 1.16, darkBrick);
    add(0, height / 2 + .42, 1.04, 1.82, height - .86, .18, glass);
    for (const y of [3.1, 5.5, 7.9]) add(0, y, 1.16, 2.05, .24, .2, stone);
  }
  if (style === 'round') {
    const cylinder = (radius, y, h, mat) => {
      const mesh = new T.Mesh(new T.CylinderGeometry(radius, radius, h, 20), mat);
      mesh.position.set(-208, y, -287);
      parent.add(mesh);
    };
    cylinder(4.55, height / 2, height, darkBrick);
    for (const y of [3.45, 6.8, height]) cylinder(4.66, y, .23, stone);
    for (let i=0;i<10;i++) {
      const theta=i*Math.PI/5, x=-208+Math.cos(theta)*4.62, z=-287+Math.sin(theta)*4.62;
      for (const y of [2.05,5.3,8.73]) {
        box(parent,x,y,z,1.12,1.65,.25,glass).rotation.y=-(theta+Math.PI/2);
      }
    }
  }
  if (style === 'wing') {
    const towerX = 395, towerZ = 226.9, towerHeight = 6.5;
    box(parent, towerX, height + towerHeight / 2, towerZ, 12.2, towerHeight, 8.4, clay);
    box(parent, towerX, height + towerHeight, towerZ, 12.6, .25, 8.8, roof);
    for (const x of [391.6, 395, 398.4]) {
      for (const y of [height + 1.7, height + 4.45]) box(parent, x, y, towerZ - 4.25, 1.75, 1.85, .15, glass);
    }
  }
}

export function addDuncanCommons(parent, outline, slab, box) {
  slab(parent, outline, glass, 4.7);
  slab(parent, outline, roof, .35, 4.7);
  for (const [i, [ax, az]] of outline.entries()) {
    const [bx, bz] = outline[(i + 1) % outline.length];
    const bays = Math.round(Math.hypot(bx - ax, bz - az) / 1.65);
    for (let bay = 0; bay < bays; bay++) {
      const t = bay / bays;
      box(parent, ax + (bx - ax) * t, 2.37, az + (bz - az) * t, .16, 4.74, .16, wood);
    }
  }
}

export function addMcMurtryCommons(parent, outline, box) {
  const xs = outline.map(([x]) => x), zs = outline.map(([,z]) => z);
  const x = (Math.min(...xs) + Math.max(...xs)) / 2;
  const z = (Math.min(...zs) + Math.max(...zs)) / 2;
  const radius = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) / 2;
  const base = elevation(x, z);
  function cylinder(top, bottom, y, height, mat) {
    const mesh = new T.Mesh(new T.CylinderGeometry(top, bottom, height, 40), mat);
    mesh.position.set(x, base + y, z);
    parent.add(mesh);
  }
  cylinder(radius, radius, -1, 2.65, stone);
  cylinder(radius - .35, radius - .35, 2.62, 4.7, glass);
  cylinder(4.3, radius + .55, 5.75, 1.65, roof);
  cylinder(4.12, 4.12, 6.94, .85, glass);
  cylinder(4.4, 4.4, 7.42, .19, roof);
  for (let i = 0; i < 30; i++) {
    const angle = i / 30 * Math.PI * 2;
    box(parent, x + Math.cos(angle) * (radius - .31), base + 2.62,
      z + Math.sin(angle) * (radius - .31), .18, 4.72, .18, wood);
  }
}
