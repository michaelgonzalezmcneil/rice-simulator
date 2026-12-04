import * as T from 'three';

const material = (color, roughness = .85) => new T.MeshStandardMaterial({ color, roughness });
const glass = material(0x344f58, .38);
const archedGlass = glass.clone();
archedGlass.side = T.DoubleSide;
const frame = material(0x303737);
const membrane = material(0xc8c8be);
const equipment = material(0x4b4b49);
const soffit = material(0x91714e);
const chao = { brick: material(0xb8956f), band: material(0xab8664) };
const lovett = { brick: material(0xb37a66), band: material(0xa06957) };

function blend(a, b, t) {
  return [T.MathUtils.lerp(a[0], b[0], t), T.MathUtils.lerp(a[1], b[1], t)];
}

function wallSpan(scene, box, a, b, low, high, depth, finish) {
  const [x, z] = blend(a, b, .5);
  const beam = box(scene, x, (low + high) / 2, z, Math.hypot(b[0] - a[0], b[1] - a[1]),
    high - low, depth, finish);
  beam.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
}

function archedOpening(scene, a, b, sill, height, out) {
  const [x, z] = blend(a, b, .5);
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const radius = Math.hypot(dx, dz) / 2;
  const opening = new T.Shape();
  opening.moveTo(-radius, 0);
  opening.lineTo(radius, 0);
  opening.lineTo(radius, height - radius);
  opening.absarc(0, height - radius, radius, 0, Math.PI, false);
  opening.closePath();
  const pane = new T.Mesh(new T.ShapeGeometry(opening, 10), archedGlass);
  pane.rotation.y = -Math.atan2(dz, dx);
  pane.position.set(x - out * dz / (2 * radius), sill, z + out * dx / (2 * radius));
  scene.add(pane);
}

function edgeNormalSign(ring) {
  const signedArea = ring.reduce((sum, [x, z], i) => {
    const [u, v] = ring[(i + 1) % ring.length];
    return sum + x * v - u * z;
  }, 0);
  return signedArea > 0 ? -1 : 1;
}

function residentialMass(scene, box, surface, ring, wholeHeight, floors, palette, rounded, base = 0) {
  const deckLevel = wholeHeight - .44;
  surface(scene, ring, palette.brick, deckLevel - base + .22, base - .22);
  surface(scene, ring, membrane, .12, deckLevel - .09);
  const story = (deckLevel - base) / floors;
  const normal = edgeNormalSign(ring);
  for (const [i, a] of ring.entries()) {
    const b = ring[(i + 1) % ring.length];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    wallSpan(scene, box, a, b, deckLevel, wholeHeight, .31, palette.brick);
    const bays = Math.round(length / 2.9);
    for (let floor = 0; floor < floors; floor++) {
      const grade = base + floor * story;
      if (floor > 0) wallSpan(scene, box, a, b, grade - .16, grade + .12, .09, palette.band);
      for (let bay = 0; bay < bays; bay++) {
        const center = (bay + .5) / bays, width = Math.min(1.32 / length, .65 / bays);
        const left = blend(a, b, center - width / 2), right = blend(a, b, center + width / 2);
        const sill = grade + story * .22, height = story * .62;
        if (rounded && floor === floors - 1) {
          archedOpening(scene, left, right, sill, height, normal * .057);
        } else {
          wallSpan(scene, box, left, right, sill, sill + height, .12, glass);
        }
      }
    }
  }
}

function recessedArcade(scene, a, b, height, count, sign) {
  for (let i = 0; i < count; i++) {
    archedOpening(scene, blend(a, b, (i + .10) / count), blend(a, b, (i + .90) / count),
      .36, height, sign * .075);
  }
}

function flatPodium(scene, surface, ring, height, palette) {
  surface(scene, ring, palette.brick, height + .3, -.3);
  surface(scene, ring, membrane, .14, height - .14);
}

function roofEquipment(scene, surface, ring, roof, top) {
  surface(scene, ring, equipment, top - roof, roof);
}

function glazedFront(scene, box, a, b, low, high, spacing) {
  wallSpan(scene, box, a, b, low, high, .18, glass);
  const count = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / spacing);
  const angle = -Math.atan2(b[1] - a[1], b[0] - a[0]);
  for (let i = 1; i < count; i++) {
    const [x, z] = blend(a, b, i / count);
    box(scene, x, (low + high) / 2, z, .095, high - low, .26, frame).rotation.y = angle;
  }
}

function addChao(scene, shell, box, surface) {
  const [farCorner, setback, elbow, northCorner, southCorner, southEnd, joint, , lowEnd] = shell;
  const split = blend(northCorner, elbow, .653);
  const tall = [northCorner, split, joint, southEnd, southCorner];
  const short = [split, elbow, setback, farCorner, lowEnd, shell[7], joint];
  const parapet = 37, wingRoof = 19, podium = 5.6;
  flatPodium(scene, surface, shell, podium, chao);
  residentialMass(scene, box, surface, tall, parapet, 9, chao, true, podium);
  residentialMass(scene, box, surface, short, wingRoof, 4, chao, true, podium);

  const screen = [[352.5, 328.2], [368.9, 327.3], [370.0, 338.4], [354.4, 339.7]];
  const wingScreen = [[390.8, 329.0], [402.5, 328.2], [403.0, 337.8], [391.4, 338.5]];
  roofEquipment(scene, surface, screen, parapet - .42, 41.5);
  roofEquipment(scene, surface, wingScreen, wingRoof - .42, 22.4);
  const outward = edgeNormalSign(shell);
  recessedArcade(scene, southCorner, southEnd, 4.45, 5, outward);
  // The screened commons terrace projects in front of the lower residential wing.
  const terrace = [joint, lowEnd, [lowEnd[0], lowEnd[1] + 5.7], [joint[0], joint[1] + 5.7]];
  flatPodium(scene, surface, terrace, podium, chao);
  recessedArcade(scene, terrace[3], terrace[2], 4.45, 5, outward);
  wallSpan(scene, box, terrace[3], terrace[2], podium + .05, podium + 1.04, .09, glass);
  glazedFront(scene, box, northCorner, split, .44, 4.8, 2.04);
}

function addLovett(scene, shell, box, surface) {
  const tower = [shell[2], shell[3], shell[4], shell[5]];
  const wing = [shell[0], shell[1], shell[2], shell[5], ...shell.slice(6)];
  const parapet = 43, wingRoof = 13.5, podium = 4.6;
  flatPodium(scene, surface, shell, podium, lovett);
  residentialMass(scene, box, surface, tower, parapet, 10, lovett, false, podium);
  residentialMass(scene, box, surface, wing, wingRoof, 3, lovett, false, podium);

  const entry = [blend(shell[3], shell[2], .53), blend(shell[3], shell[2], .90)];
  glazedFront(scene, box, ...entry, .38, 4.45, 1.85);
  const [a, b] = entry;
  const canopy = [[a[0], a[1] - 2.2], [b[0], b[1] - 2.2], b, a];
  surface(scene, canopy, soffit, .32, 4.25);
  wallSpan(scene, box, canopy[0], canopy[1], 4.47, 4.67, .27, frame);
}

function addServery(scene, shell, box, surface) {
  // The commons joins both colleges beneath the second-floor outdoor deck.
  const deck = 5.6;
  flatPodium(scene, surface, shell, deck, chao);
  glazedFront(scene, box, shell[1], shell[2], .4, 4.82, 1.85);
  const a = shell[1], b = shell[2];
  const canopy = [[a[0], a[1] - 2.7], [b[0], b[1] - 2.7], b, a];
  surface(scene, canopy, soffit, .26, 4.65);
  wallSpan(scene, box, canopy[0], canopy[1], 4.78, 5, .24, frame);
  wallSpan(scene, box, a, b, deck + .03, deck + 1.03, .10, glass);
}

export function addSouthCollege(scene, name, shell, box, surface) {
  switch (name) {
    case 'Chao College':
      addChao(scene, shell, box, surface);
      return true;
    case 'Lovett College':
      addLovett(scene, shell, box, surface);
      return true;
    case 'South Main Servery':
      addServery(scene, shell, box, surface);
      return true;
    default:
      return false;
  }
}
