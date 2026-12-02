import { elevation } from './terrain.js';

// The field corners in the OSM extract establish the origin and local axes.
const origin = [1118.81, -265.045];
const length = Math.hypot(52.1, 98.67);
export const south = [52.1 / length, 98.67 / length];
export const west = [south[1], -south[0]];

export function stadiumPoint(u, v) {
  return [origin[0] + south[0] * u + west[0] * v, origin[1] + south[1] * u + west[1] * v];
}

export function stadiumCoordinates(x, z) {
  const dx = x - origin[0], dz = z - origin[1];
  return [dx * south[0] + dz * south[1], dx * west[0] + dz * west[1]];
}

export const field = { halfLength: 54.864, halfWidth: 24.384, apronLength: 61, apronWidth: 33.5 };
let highest = -Infinity;
for (let u = -field.apronLength; u <= field.apronLength; u += 1) {
  for (let v = -field.apronWidth; v <= field.apronWidth; v += 1) {
    highest = Math.max(highest, elevation(...stadiumPoint(u,v)));
  }
}
export const fieldHeight = highest + .075;

// These are the simulator's sightseeing ramps, with heights shared by mesh and movement.
export const stadiumWalks = [
  { from: 87, to: 114, left: 65.5, right: 74.5, startHeight: 2.5, endHeight: .84 },
  { from: 72, to: 87, left: 65.5, right: 74.5, startHeight: 3.6, endHeight: 2.5 },
  { from: 68, to: 72, left: 25.5, right: 74.5, startHeight: 3.6, endHeight: 3.6 },
  { from: 41, to: 68, left: 25.5, right: 31.5, startHeight: fieldHeight, endHeight: 3.6 }
];

export function walkwayHeight(walk, u) {
  return walk.startHeight + (walk.endHeight - walk.startHeight) * (u - walk.from) / (walk.to - walk.from);
}

export function stadiumHeight(x, z) {
  const [u,v] = stadiumCoordinates(x,z);
  let height = Math.abs(u) <= field.apronLength && Math.abs(v) <= field.apronWidth ? fieldHeight : undefined;
  for (const walk of stadiumWalks) {
    if (u >= walk.from && u <= walk.to && v >= walk.left && v <= walk.right) {
      height = Math.max(height ?? -Infinity, walkwayHeight(walk,u));
    }
  }
  return height;
}

export function stadiumBowlFootprint(name, points) {
  if ((name && name !== 'Rice Stadium' && name !== 'First Community Stadium') || points.length < 60) return false;
  const pointsInFrame = points.map(([x,z]) => stadiumCoordinates(x,z));
  const sides = pointsInFrame.map(([,v]) => v);
  return pointsInFrame.every(([u,v]) => Math.abs(u) < 145 && Math.abs(v) < 110)
    && Math.max(...sides) > 90 && Math.min(...sides) < -90;
}

export function withinStadiumBowl(x,z) {
  const [u,v] = stadiumCoordinates(x,z);
  return Math.abs(u) < 82 && Math.abs(v) < 97;
}

export function stadiumBlocked(x,z) {
  const [u,v] = stadiumCoordinates(x,z);
  if (Math.abs(u) < 65 && Math.abs(v) >= field.apronWidth && Math.abs(v) < 97.5) return true;
  // Rails edge the open side of the ramp and the elevated crosswalk.
  if (u > 45 && u < 67.8 && (Math.abs(v-25.5) < .27 || Math.abs(v-31.5) < .27)) return true;
  if (v > 31.5 && v < 65.4 && (Math.abs(u-68) < .27 || Math.abs(u-72) < .27)) return true;
  return u > 72.2 && u < 85 && (Math.abs(v-65.5) < .27 || Math.abs(v-74.5) < .27);
}

function view(name, point, target) {
  const [x,z] = stadiumPoint(...point), [tx,tz] = stadiumPoint(...target);
  return [name, 'landmark', x, z, Math.atan2(tz-z,tx-x)];
}
export const stadiumArrival = view('Rice Stadium', [112,70], [88,70]);
export const stadiumViews = [
  view('Rice Stadium overlook', [70,37], [6,0]),
  view('Rice Stadium field', [25,-2], [-16,0])
];
