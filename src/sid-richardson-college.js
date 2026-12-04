import * as T from 'three';
import { addMasonry } from './masonry.js';
import { mergeBuildingMeshes } from './merge-building-meshes.js';

const finish = (color, roughness = .86) => new T.MeshStandardMaterial({ color, roughness });
const brick = finish(0xc39078);
const rose = finish(0xb27863);
const paleBrick = finish(0xce9f85);
const darkBrick = finish(0xa47263);
const ceramic = finish(0xb07761, .64);
const concrete = finish(0xbdb2a5);
const frame = finish(0x414948, .62);
const glass = finish(0x4a656b, .32);
const shadedGlass = finish(0x354b50, .38);
const roofDeck = finish(0xc0b9ad);
const roofScreen = finish(0xcac7ba);
const steel = finish(0x373e3d, .66);
const solar = finish(0x324651, .43);
for (const material of [brick, rose, paleBrick, darkBrick]) addMasonry(material, true);

const terraceHeight = 4.82;
const pergolaHeight = 9.74;
const middleHeight = 19.55;
const towerHeight = 42.85;
const penthouseHeight = 48.02;

function mix(a, b, t) {
  return [T.MathUtils.lerp(a[0], b[0], t), T.MathUtils.lerp(a[1], b[1], t)];
}

function shellSign(ring) {
  const area = ring.reduce((sum, [x, z], i) => {
    const [a, b] = ring[(i + 1) % ring.length];
    return sum + x * b - a * z;
  }, 0);
  return area > 0 ? -1 : 1;
}

function edge(a, b, sign) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const x = (b[0] - a[0]) / length, z = (b[1] - a[1]) / length;
  return {
    length,
    yaw: -Math.atan2(z, x),
    at: (u, d = 0) => [a[0] + x * u - sign * z * d, a[1] + z * u + sign * x * d]
  };
}

function member(group, box, f, u, y, d, width, height, depth, material) {
  const [x, z] = f.at(u, d);
  const mesh = box(group, x, y, z, width, height, depth, material);
  mesh.rotation.y = f.yaw;
  return mesh;
}

function band(group, box, f, start, end, bottom, top, offset, depth, material) {
  member(group, box, f, (start + end) / 2, (bottom + top) / 2,
    offset, end - start, top - bottom, depth, material);
}

function span(group, box, a, b, height, breadth, thickness, material) {
  const f = edge(a, b, 1);
  member(group, box, f, f.length / 2, height, 0, f.length, thickness, breadth, material);
}

function brace(group, box, [x0, z0], y0, [x1, z1], y1, thickness, material) {
  const delta = new T.Vector3(x1 - x0, y1 - y0, z1 - z0);
  const mesh = box(group, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2,
    thickness, delta.length(), thickness, material);
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize());
}

function glazedBay(group, box, f, u, bottom, top, width, offset, material = glass) {
  band(group, box, f, u - width / 2, u + width / 2, bottom, top, offset, .07, frame);
  band(group, box, f, u - width / 2 + .055, u + width / 2 - .055,
    bottom + .052, top - .052, offset + .041, .04, material);
  member(group, box, f, u + width * .18, (bottom + top) / 2, offset + .081,
    .067, top - bottom, .062, frame);
}

function communeWall(group, box, f, fins, portico) {
  const groundWindow = [.38, 3.08];
  const upperWindow = [3.34, 4.55];
  const bays = Math.max(1, Math.round(f.length / 2.55));
  const pitch = f.length / bays;
  const glassOffset = portico ? -1.46 : -.20;
  for (let bay = 0; bay < bays; bay++) {
    const u = (bay + .5) * pitch;
    const wy = Math.min(2.3, pitch * .86);
    band(group, box, f, bay * pitch, (bay + 1) * pitch,
      -.58, .32, glassOffset - .12, .32, concrete);
    glazedBay(group, box, f, u, ...groundWindow, wy, glassOffset);
    if (fins) {
      glazedBay(group, box, f, u, ...upperWindow, wy, glassOffset - .13);
      if (!portico) {
        // Stagger the terracotta blades in front of the glazed commons.
        for (const t of [-.28, 0, .28]) {
          const blade = member(group, box, f, u + t * pitch, 2.57, .205,
            .115, 4.34, .53, ceramic);
          blade.rotation.y += .16;
          for (const y of [1.24, 2.79, 4.38]) {
            const joint = member(group, box, f, u + t * pitch, y, .205,
              .118, .031, .534, darkBrick);
            joint.rotation.y = blade.rotation.y;
          }
        }
      }
    } else {
      band(group, box, f, bay * pitch, (bay + 1) * pitch,
        3.25, 4.57, -.19, .32, brick);
    }
    const post = bay * pitch + .09;
    member(group, box, f, post, 1.54, portico ? -.13 : -.12,
      portico ? .30 : .14, 3.15, portico ? .38 : .27, portico ? concrete : frame);
  }
  band(group, box, f, 0, f.length, 3.08, 3.35, -.15, .32, ceramic);
  band(group, box, f, 0, f.length, 4.55, terraceHeight, -.06, .34, brick);
}

function addCommons(group, box, surface, shell, holes) {
  surface(group, shell, concrete, 1.11, -1.10, holes);
  surface(group, shell, roofDeck, .27, terraceHeight - .27, holes);
  const sign = shellSign(shell);
  const glazedEdges = new Set([1, 2, 4, 7, 8, 9, 10, 11, 12, 13]);
  const shadedEdges = new Set([1, 7, 8, 9, 10, 11, 12]);
  shell.forEach((a, index) => {
    const f = edge(a, shell[(index + 1) % shell.length], sign);
    if (glazedEdges.has(index)) {
      communeWall(group, box, f, shadedEdges.has(index), index === 10);
    } else {
      band(group, box, f, 0, f.length, -.75, terraceHeight, -.14, .32, brick);
      band(group, box, f, 0, f.length, .03, .33, .015, .17, concrete);
    }
  });
}

function relief(group, box, f, u, y, width, story, alternate) {
  const n = Math.max(2, Math.floor(width / .31));
  const spacing = width / n;
  for (let i = 0; i < n; i++) {
    const block = member(group, box, f, u + (i + .5) * spacing - width / 2,
      y, .022 + (i % 2) * .037, spacing + .055, story * .79, .14, alternate ? rose : paleBrick);
    block.rotation.y += (i % 2 ? -.34 : .33);
  }
}

function addResidence(group, box, surface, ring, deck, floors, tower) {
  const sign = shellSign(ring);
  const story = (deck - terraceHeight - .28) / floors;
  surface(group, ring, roofDeck, .18, deck - .18);
  for (const [index, a] of ring.entries()) {
    const f = edge(a, ring[(index + 1) % ring.length], sign);
    if (f.length < .25) continue;
    const bays = Math.max(1, Math.round(f.length / (tower ? 3.23 : 3.15)));
    const pitch = f.length / bays;
    const rowColor = index % 3 === 0 ? rose : brick;
    for (let floor = 0; floor < floors; floor++) {
      const y = terraceHeight + story * floor;
      const bottom = y + story * .165, top = y + story * .775;
      band(group, box, f, 0, f.length, y, bottom + .009, -.20, .40, rowColor);
      band(group, box, f, 0, f.length, top - .009, y + story, -.20, .40, rowColor);
      for (let bay = 0; bay < bays; bay++) {
        const width = Math.min(pitch * .59, bay % 3 === 1 ? 1.81 : 1.37);
        const jog = Math.min(.10, (pitch - width) * .18);
        const u = (bay + .5) * pitch + (bay % 3 === 1 ? -jog : jog);
        const left = bay * pitch, right = (bay + 1) * pitch;
        const finish = bay % 4 === 3 ? paleBrick : rowColor;
        band(group, box, f, left, u - width / 2, bottom, top, -.20, .40, finish);
        band(group, box, f, u + width / 2, right, bottom, top, -.20, .40, finish);
        glazedBay(group, box, f, u, bottom, top, width, -.228, floor % 3 === 1 ? glass : shadedGlass);
        member(group, box, f, u, bottom - .025, -.035,
          width + .12, .09, .20, concrete);
        if (floor < 2 && pitch > 1.8) {
          relief(group, box, f, right - (pitch - width) * .18,
            (bottom + top) / 2, Math.min(.66, (pitch - width) * .41), top - bottom, bay % 2 === 1);
        }
      }
    }
    band(group, box, f, 0, f.length, deck - .29, deck + .43, -.14, .29, rowColor);
    band(group, box, f, 0, f.length, deck + .43, deck + .49, -.14, .36, concrete);
  }
}

function addTerrace(group, box, corners) {
  const [a, b, c, d] = corners;
  const at = (u, v) => mix(mix(a, b, u), mix(d, c, u), v);
  const truss = [[.08,.09], [.91,.10], [.91,.89], [.08,.87]].map(([u, v]) => at(u, v));
  const bottom = terraceHeight + 3.46;
  for (const [i, p] of truss.entries()) {
    const [x, z] = p;
    box(group, x, (bottom + terraceHeight) / 2, z,
      .18, bottom - terraceHeight, .18, steel);
    const q = truss[(i + 1) % truss.length];
    span(group, box, p, q, bottom, .20, .22, steel);
    span(group, box, p, q, pergolaHeight - .20, .17, .24, steel);
    for (let j = 0; j < 4; j++) {
      brace(group, box, mix(p, q, j / 4), bottom, mix(p, q, (j + 1) / 4), pergolaHeight - .20, .065, steel);
    }
  }
  const pivot = at(.55,.55);
  for (const [i, p] of truss.entries()) {
    const next = truss[(i + 1) % truss.length];
    span(group, box, pivot, p, pergolaHeight - .18, .16, .21, steel);
    for (let k = 1; k < 9; k++) {
      const q = mix(p, next, k / 9);
      span(group, box, mix(pivot, q, .09), q, pergolaHeight - .09, .135, .10, steel);
    }
  }
  const panels = [at(.20,.25), at(.86,.25), at(.20,.75), at(.86,.75)];
  for (const center of panels) {
    const pane = edge(a, b, 1);
    const [x, z] = center;
    const module = box(group, x, pergolaHeight + .025, z, 3.4, .08, 2.8, solar);
    module.rotation.y = pane.yaw;
  }
  for (const [p, q] of [[a,b], [b,c], [c,d]]) {
    const f = edge(p, q, 1);
    band(group, box, f, 0, f.length, terraceHeight, terraceHeight + .83, 0, .19, brick);
    band(group, box, f, 0, f.length, terraceHeight + .82, terraceHeight + .92, 0, .25, concrete);
    band(group, box, f, .11, f.length - .11,
      terraceHeight + 1.09, terraceHeight + 1.15, 0, .075, steel);
    const posts = Math.ceil(f.length / 2.2);
    for (let i = 0; i <= posts; i++) {
      const u = .15 + i * (f.length - .30) / posts;
      member(group, box, f, u, terraceHeight + 1.01, 0, .061, .27, .063, steel);
    }
  }
}

export function addSidRichardsonCollege(scene, name, shell, height, box, surface, roof, holes) {
  if (name !== 'Sid Richardson College' || shell.length !== 14) return false;
  const group = new T.Group();
  const lowerBoundary = mix(shell[0], shell[1], .39);
  const upperBoundary = mix(shell[12], shell[13], .50);
  const link = [251.56, 299.84];
  // Mapped plan and 2024 aerial separate the terrace, middle wing and diagonal tower.
  // Roof, terrace and penthouse levels use points from the 2024 USGS B24 LiDAR tile.
  const tower = [[228.41, 292.61], [236.92, 291.22], shell[2], link,
    shell[12], shell[11], shell[10], mix(shell[9], shell[10], .80)];
  const middle = [lowerBoundary, shell[1], shell[2], link, shell[12], upperBoundary];
  const terrace = [shell[0], lowerBoundary, upperBoundary, shell[13]];
  addCommons(group, box, surface, shell, holes);
  addResidence(group, box, surface, middle, middleHeight, 3, false);
  addResidence(group, box, surface, tower, towerHeight, 10, true);
  addTerrace(group, box, terrace);

  const towerPlant = [[233.5, 304.6], [245.3, 309.7], [238.9, 322.8], [227.8, 317.2]];
  const middlePlant = [[251.4, 291.3], [268.8, 289.91], [269.3, 298.76], [252.1, 300.16]];
  surface(group, towerPlant, roofScreen, penthouseHeight - towerHeight, towerHeight);
  surface(group, middlePlant, roofScreen, 3.16, middleHeight);
  for (const [corners, bottom, height] of [[towerPlant, towerHeight, penthouseHeight], [middlePlant, middleHeight, middleHeight + 3.16]]) {
    const f = edge(corners[2], corners[3], shellSign(corners));
    for (let y = bottom + .31; y < height - .12; y += .41) {
      band(group, box, f, .08, f.length - .08, y, y + .105, .021, .11, concrete);
    }
  }
  mergeBuildingMeshes(group, scene);
  return true;
}
