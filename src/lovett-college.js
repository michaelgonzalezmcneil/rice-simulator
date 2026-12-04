import * as T from 'three';
import { addMasonry } from './masonry.js';
import { mergeBuildingMeshes } from './merge-building-meshes.js';

const finish = (color, roughness = .83) => new T.MeshStandardMaterial({ color, roughness });
const brick = finish(0xb17763);
const floorCourse = finish(0xbc816b);
const reclaimed = finish(0xae7150);
const charcoal = finish(0x353838);
const darkMetal = finish(0x293339, .6);
const roof = finish(0xb1aaa0);
const concrete = finish(0xb4a79b);
const soffit = finish(0x9d7650);
const soffitJoint = finish(0x5c4433);
const glass = [0x43566a, 0x5a7486, 0x34495b].map(color => finish(color, .32));

for (const material of [brick, floorCourse, reclaimed]) addMasonry(material, true);

const glazingDepth = .34;
const wallDepth = .51;
const podium = 4.62;

function frontage(a, b) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const ux = (b[0] - a[0]) / length, uz = (b[1] - a[1]) / length;
  // The mapped Lovett footprint runs clockwise in the x-z plane.
  return {
    length,
    yaw: -Math.atan2(uz, ux),
    point: (u, depth) => [a[0] + ux * u - uz * depth, a[1] + uz * u + ux * depth],
  };
}

function member(scene, box, frame, u0, u1, y0, y1, front, back, material) {
  const [x, z] = frame.point((u0 + u1) / 2, (front + back) / 2);
  const mesh = box(scene, x, (y0 + y1) / 2, z, u1 - u0, y1 - y0, front - back, material);
  mesh.rotation.y = frame.yaw;
}

function punchedWindow(scene, box, frame, start, end, low, high, tone) {
  const line = .044;
  const paneFront = -glazingDepth;
  const trimFront = paneFront + .035;
  member(scene, box, frame, start, end, low, high, paneFront, paneFront - .03, glass[tone]);
  for (const edge of [start, end - line]) {
    member(scene, box, frame, edge, edge + line, low, high, trimFront, paneFront, darkMetal);
  }
  for (const edge of [low, high - line]) {
    member(scene, box, frame, start + line, end - line, edge, edge + line, trimFront, paneFront, darkMetal);
  }
  member(scene, box, frame, start, end, low - .035, low, .022, paneFront, floorCourse);
}

function dormLevel(scene, box, frame, bottom, top, floor, tall) {
  const lowerStory = tall && floor < 2;
  const count = Math.max(1, Math.round(frame.length / (tall ? 2.94 : 3.16)));
  const pitch = frame.length / count;
  const opening = Math.min(lowerStory ? 1.30 : 1.64, pitch * (lowerStory ? .45 : .57));
  const sill = bottom + (top - bottom) * (lowerStory ? .13 : .22);
  const head = top - (top - bottom) * (lowerStory ? .12 : .15);
  member(scene, box, frame, 0, frame.length, bottom, sill, 0, -wallDepth, floorCourse);
  member(scene, box, frame, 0, frame.length, head, top, .035, -wallDepth, floorCourse);

  let last = 0;
  for (let bay = 0; bay < count; bay++) {
    const middle = (bay + .5) * pitch;
    const start = middle - opening / 2, end = middle + opening / 2;
    member(scene, box, frame, last, start, sill, head, 0, -wallDepth, brick);
    const tone = (bay * 2 + floor * 7) % 9;
    punchedWindow(scene, box, frame, start, end, sill, head, tone < 6 ? 0 : tone === 6 ? 1 : 2);
    last = end;
  }
  member(scene, box, frame, last, frame.length, sill, head, 0, -wallDepth, brick);
}

function glazedBay(scene, box, frame, start, end, bottom, top, recess, spacing) {
  member(scene, box, frame, start, end, bottom, top, -recess, -recess - .05, glass[2]);
  const count = Math.max(2, Math.round((end - start) / spacing));
  for (let panel = 0; panel <= count; panel++) {
    const x = T.MathUtils.lerp(start, end, panel / count);
    member(scene, box, frame, x - .043, x + .043, bottom, top, -recess + .08, -recess, charcoal);
  }
  member(scene, box, frame, start, end, 2.25, 2.31, -recess + .08, -recess, charcoal);
  member(scene, box, frame, start, end, top - .052, top, -recess + .08, -recess, charcoal);
}

const signLetters = {
  L: [[[0, 1], [0, 0], [.68, 0]]],
  O: [[[.15, 1], [.56, 1], [.72, .82], [.72, .18], [.56, 0], [.15, 0], [0, .18], [0, .82], [.15, 1]]],
  V: [[[0, 1], [.36, 0], [.72, 1]]],
  E: [[[.68, 1], [0, 1], [0, 0], [.68, 0]], [[0, .51], [.56, .51]]],
  T: [[[0, 1], [.72, 1]], [[.36, 1], [.36, 0]]],
  C: [[[.68, .89], [.53, 1], [.16, 1], [0, .82], [0, .17], [.16, 0], [.53, 0], [.68, .11]]],
  G: [[[.68, .89], [.53, 1], [.16, 1], [0, .82], [0, .17], [.16, 0], [.53, 0], [.71, .17], [.71, .46], [.40, .46]]],
};

function entranceLetters(scene, box, frame, u, word, base) {
  const height = .16, pitch = .154, thickness = .017;
  const start = u - (word.length * pitch - .038) / 2;
  for (const [i, letter] of [...word].entries()) {
    for (const path of signLetters[letter]) for (let j = 1; j < path.length; j++) {
      const [a, b] = path[j - 1], [c, d] = path[j];
      const [x, z] = frame.point(start + i * pitch + (a + c) * height / 2, .013);
      const stroke = box(scene, x, base + (b + d) * height / 2, z,
        Math.hypot(c - a, d - b) * height + thickness * .63, thickness, .022, darkMetal);
      stroke.rotation.set(0, frame.yaw, Math.atan2(d - b, c - a), 'YXZ');
    }
  }
}

function towerEntry(scene, box, frame) {
  // The east end of the north façade contains the entry recess beside the commons.
  const start = 1.47, end = 7.66, depth = 2.05;
  member(scene, box, frame, 0, start, 0, podium, 0, -depth, reclaimed);
  member(scene, box, frame, end, 8.38, 0, podium, 0, -depth, reclaimed);
  member(scene, box, frame, start, end, .03, .19, .04, -depth, concrete);
  member(scene, box, frame, start, end, 3.97, podium, 0, -depth, reclaimed);
  glazedBay(scene, box, frame, start, end, .20, 3.95, depth - .055, 1.42);
  const doorCenter = (start + end) / 2;
  for (const side of [-1, 1]) {
    const u = doorCenter + side * .17;
    member(scene, box, frame, u - .023, u + .023, .97, 1.29, -depth + .20, -depth + .10, darkMetal);
  }
  for (let y = .56; y < .76; y += .09) {
    member(scene, box, frame, start + .34, end - .34, y, y + .024, -depth + .13, -depth + .082, charcoal);
  }
  entranceLetters(scene, box, frame, .73, 'LOVETT', 1.69);
  entranceLetters(scene, box, frame, .73, 'COLLEGE', 1.46);

  const pitch = (frame.length - 8.38) / 7;
  member(scene, box, frame, 8.38, frame.length, 0, .39, 0, -wallDepth, reclaimed);
  member(scene, box, frame, 8.38, frame.length, 3.97, podium, 0, -wallDepth, floorCourse);
  let last = 8.38;
  for (let bay = 0; bay < 7; bay++) {
    const middle = 8.38 + (bay + .5) * pitch;
    const left = middle - .69, right = middle + .69;
    member(scene, box, frame, last, left, .39, 3.97, 0, -wallDepth, reclaimed);
    punchedWindow(scene, box, frame, left, right, .39, 3.97, bay % glass.length);
    last = right;
  }
  member(scene, box, frame, last, frame.length, .39, 3.97, 0, -wallDepth, reclaimed);
}

function commonsPorch(scene, box, frame) {
  const pier = .95, recess = .82, canopy = 2.22;
  const begin = pier, end = frame.length - pier;
  member(scene, box, frame, 0, begin, 0, podium, 0, -recess, reclaimed);
  member(scene, box, frame, end, frame.length, 0, podium, 0, -recess, reclaimed);
  member(scene, box, frame, begin, end, 0, .37, 0, -recess, concrete);
  glazedBay(scene, box, frame, begin, end, .37, 4.16, recess, 2.07);
  member(scene, box, frame, begin, end, 4.16, podium, .04, -recess, floorCourse);

  // Each timber panel meets a narrow steel joint under the shallow exterior canopy.
  member(scene, box, frame, .037, frame.length - .037, 4.25, 4.51, canopy, -.07, soffit);
  member(scene, box, frame, 0, frame.length, 4.24, 4.55, canopy + .06, canopy - .08, charcoal);
  member(scene, box, frame, 0, frame.length, 4.51, 4.57, canopy + .02, 0, roof);
  for (let i = 1; i < 9; i++) {
    const u = frame.length * i / 9;
    member(scene, box, frame, u - .027, u + .027, 4.225, 4.253,
      canopy, -.04, soffitJoint);
  }
  for (const u of [frame.length * .26, frame.length * .76]) {
    member(scene, box, frame, u - .113, u + .113, .24, 4.26, canopy - .43, canopy - .65, charcoal);
  }
}

function roofSlab(scene, surface, ring, y) {
  surface(scene, ring, roof, .17, y - .27);
}

export function addLovettCollege(scene, name, shell, height, box, surface, roofData, holes) {
  if (name !== 'Lovett College' || shell.length !== 10 || holes?.length) return false;
  const model = new T.Group();

  // Reuse the mapped tower and wing split from the first South Colleges model.
  // Exterior walls are separate from the slabs so windows and entry can have real depth.
  const tower = shell.slice(2, 6);
  const wing = [...shell.slice(0, 3), ...shell.slice(5)];
  const towerTop = 43, wingTop = 13.5;
  surface(model, shell, concrete, 2, -2);
  roofSlab(model, surface, tower, towerTop);
  roofSlab(model, surface, wing, wingTop);

  for (const [ring, tall, top, stories] of [[tower, true, towerTop, 10], [wing, false, wingTop, 3]]) {
    for (const [index, a] of ring.entries()) {
      const frame = frontage(a, ring[(index + 1) % ring.length]);
      const shared = tall ? index === 3 : index === 2;
      if (tall && index === 0) towerEntry(model, box, frame);
      else if (!tall && index === 0) commonsPorch(model, box, frame);
      else if (!shared) dormLevel(model, box, frame, 0, podium, 0, tall);

      // Close the exposed part of the tower above the connecting wing.
      for (let floor = 0; floor < stories; floor++) {
        const bottom = T.MathUtils.lerp(podium, top - .32, floor / stories);
        const head = T.MathUtils.lerp(podium, top - .32, (floor + 1) / stories);
        if (shared && (!tall || head <= wingTop)) continue;
        if (shared && bottom < wingTop) {
          member(model, box, frame, 0, frame.length, wingTop, head, 0, -wallDepth, brick);
        } else dormLevel(model, box, frame, bottom, head, floor + 1, tall);
      }
      if (!shared || tall) member(model, box, frame, 0, frame.length, top - .32, top, .035, -.32, floorCourse);
    }
  }

  mergeBuildingMeshes(model, scene);
  return true;
}
