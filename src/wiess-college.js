import * as T from 'three';
import { addMasonry } from './masonry.js';
import { mergeBuildingMeshes } from './merge-building-meshes.js';

const finish = (color, roughness = .86) => new T.MeshStandardMaterial({ color, roughness });
const brick = finish(0xb6987e);
const galleryBrick = finish(0xaa785f);
const plaster = finish(0xe0d4bc);
const concrete = finish(0xc0b8ac);
const roofMetal = finish(0x8c9390, .66);
const roofSeam = finish(0x777e7d, .64);
const darkMetal = finish(0x545a56, .60);
const screenMetal = finish(0x7d8280, .62);
const wireMetal = finish(0x7d8280, .62);
wireMetal.side = T.DoubleSide;
const glass = finish(0x526566, .39);
const shadedGlass = finish(0x373e3e, .38);
const diningTimber = finish(0xa68259);
const diningChair = finish(0x6d6658);
const diningGlass = new T.MeshStandardMaterial({
  color: 0x87a4a2, roughness: .35, transparent: true, opacity: .48, depthWrite: false,
});
const leaf = [0x405b32, 0x536b3a, 0x687343].map(color => {
  const material = finish(color);
  material.side = T.DoubleSide;
  return material;
});
for (const material of [brick, galleryBrick]) addMasonry(material, true);

const galleryEdges = new Set([2, 3, 4, 5, 6, 7, 8]);
// Median roof returns from Houston B24 over the mapped residence are near
// 29.8 m NAVD88, about 15.4 m above the Acabowl. Storey spacing is estimated.
const roofHeight = 15.38;
const levels = [.10, 3.90, 7.70, 11.50];

function faces(ring) {
  const area = ring.reduce((sum, [x, z], index) => {
    const [nextX, nextZ] = ring[(index + 1) % ring.length];
    return sum + x * nextZ - nextX * z;
  }, 0);
  const sign = Math.sign(area);
  return ring.map(([x, z], index) => {
    const [nextX, nextZ] = ring[(index + 1) % ring.length];
    const length = Math.hypot(nextX - x, nextZ - z);
    const dx = (nextX - x) / length, dz = (nextZ - z) / length;
    const nx = dz * sign, nz = -dx * sign;
    return {
      length, dx, dz, angle: -Math.atan2(dz, dx),
      at: (u, depth = 0) => [x + dx * u + nx * depth, z + dz * u + nz * depth],
    };
  });
}

function member(group, box, face, from, to, bottom, top, depth, thickness, material) {
  const [x, z] = face.at((from + to) / 2, depth);
  return box(group, x, (bottom + top) / 2, z, to - from, top - bottom, thickness, material)
    .rotation.y = face.angle;
}

function cross(ax, az, bx, bz) {
  return ax * bz - az * bx;
}

function insetGalleries(ring, outline) {
  const recess = 1.82;
  return ring.map((point, index) => {
    const previous = (index + ring.length - 1) % ring.length;
    const before = outline[previous], after = outline[index];
    const beforeDepth = galleryEdges.has(previous) ? -recess : 0;
    const afterDepth = galleryEdges.has(index) ? -recess : 0;
    if (!beforeDepth && !afterDepth) return point;
    const a = before.at(before.length, beforeDepth), b = after.at(0, afterDepth);
    const turn = cross(before.dx, before.dz, after.dx, after.dz);
    if (Math.abs(turn) < .035) return b;
    const u = cross(b[0] - a[0], b[1] - a[1], after.dx, after.dz) / turn;
    return [a[0] + before.dx * u, a[1] + before.dz * u];
  });
}

function addWall(group, box, face, inGallery) {
  const wall = inGallery ? galleryBrick : brick;
  const bays = face.length < 3.2 ? 0 : Math.max(1, Math.round(face.length / (inGallery ? 4.0 : 3.25)));
  if (!bays) {
    member(group, box, face, 0, face.length, -.52, roofHeight, -.17, .36, wall);
    return;
  }

  const gap = face.length / bays;
  for (const [floor, start] of levels.entries()) {
    const floorEnd = levels[floor + 1] ?? roofHeight;
    const bottom = start + (inGallery ? .14 : 1.07);
    const head = start + (inGallery ? 2.48 : 2.76);
    const width = Math.min(gap * .66, inGallery ? 1.50 : 1.63);
    member(group, box, face, 0, face.length, floor === 0 ? -.52 : start, bottom, -.17, .36, wall);
    member(group, box, face, 0, face.length, head, floorEnd, -.17, .36, wall);
    for (let index = 0; index < bays; index++) {
      const center = (index + .5) * gap;
      const left = center - width / 2, right = center + width / 2;
      member(group, box, face, index * gap, left, bottom, head, -.17, .36, wall);
      member(group, box, face, right, (index + 1) * gap, bottom, head, -.17, .36, wall);
      member(group, box, face, left, right, bottom, head, -.30, .06, inGallery ? shadedGlass : glass);
      member(group, box, face, center - .032, center + .032, bottom, head, -.25, .09, darkMetal);
      member(group, box, face, left, right, head - .29, head - .25, -.25, .075, darkMetal);
      if (!inGallery) {
        member(group, box, face, left - .07, right + .07, bottom - .105, bottom + .018, .04, .28, plaster);
      }
    }
    if (!inGallery) member(group, box, face, 0, face.length, floorEnd - .16, floorEnd - .075, .022, .14, plaster);
  }
}

function addIvy(buffers, face, u, start, panel, edge) {
  const bladeCount = 21;
  for (let i = 0; i < bladeCount; i++) {
    const phase = (i * 1.795 + panel * 1.11 + edge * 2.544) % (Math.PI * 2);
    const along = u + Math.cos(phase) * (.24 + (i % 4) * .079);
    const y = start + .10 + i * .145;
    const spread = .09 + (i % 4) * .038;
    const target = buffers[(i + panel) % buffers.length];
    const append = (u, y, depth) => {
      const [x, z] = face.at(u, depth);
      target.push(x, y, z);
    };
    append(along, y - spread, .087);
    append(along - spread, y + .04, .12);
    append(along + .05, y + spread, .18);
    append(along, y - spread, .087);
    append(along + .05, y + spread, .18);
    append(along + spread, y, .12);
  }
}

function screenBar(positions, face, left, right, bottom, top, depth) {
  const [ax, az] = face.at(left, depth), [bx, bz] = face.at(right, depth);
  positions.push(ax, bottom, az, bx, bottom, bz, bx, top, bz,
    ax, bottom, az, bx, top, bz, ax, top, az);
}

function addFlatMesh(group, positions, material) {
  if (!positions.length) return;
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  group.add(new T.Mesh(geometry, material));
}

function addGallery(group, box, face, edge, ivy, wires) {
  const bays = Math.max(1, Math.round(face.length / 3.90));
  const gap = face.length / bays;
  const top = roofHeight + .15;
  member(group, box, face, 0, face.length, roofHeight - .35, top, .008, .22, plaster);
  for (const [floor, base] of levels.entries()) {
    const ceiling = (levels[floor + 1] ?? roofHeight) - .22;
    member(group, box, face, 0, face.length, base - .19, base + .055, .015, .27, concrete);
    const railTop = base + 1.14;
    if (floor > 0) {
      member(group, box, face, 0, face.length, railTop - .045, railTop, -.047, .080, darkMetal);
      member(group, box, face, 0, face.length, base + .29, base + .315, -.051, .046, screenMetal);
    }
    for (let bay = 0; bay < bays; bay++) {
      const u = (bay + .50) * gap;
      const post = (bay + .05) * gap;
      member(group, box, face, post - .10, post + .10, base, ceiling, -.17, .24, concrete);
      if (floor > 0) {
        member(group, box, face, post - .11, post + .11,
          railTop - .16, railTop - .09, -.074, .18, screenMetal);
        for (let spindle = 1; spindle <= 7; spindle++) {
          const rail = (bay + spindle / 8) * gap;
          screenBar(wires, face, rail - .016, rail + .016, base + .29, railTop, -.046);
        }
      }
      if (gap < 2.5 || (bay + edge) % 3 === 1) continue;
      const width = Math.min(1.12, gap * .38);
      for (let wire = 0; wire <= 6; wire++) {
        const at = u + (wire / 6 - .5) * width;
        const gauge = wire === 0 || wire === 6 ? .025 : .010;
        screenBar(wires, face, at - gauge, at + gauge, base + .12, ceiling, .025);
      }
      for (let wire = 0; wire <= 9; wire++) {
        const y = base + .12 + wire * (ceiling - base - .12) / 9;
        screenBar(wires, face, u - width / 2, u + width / 2, y, y + .012, .034);
      }
      if ((bay + floor + edge) % 4 !== 2) addIvy(ivy, face, u, base, bay, edge);
    }
  }
}

export function addWiessCollege(scene, name, shell, height, box, surface, roof, holes) {
  if (name !== 'Wiess College' || shell.length !== 22) return false;
  const group = new T.Group();
  const outline = faces(shell);
  const core = faces(insetGalleries(shell, outline));
  const ivy = leaf.map(() => []), wires = [];

  surface(group, shell, concrete, levels[0] + 1, -1, holes);
  for (const y of levels.slice(1)) surface(group, shell, concrete, .22, y - .22, holes);
  surface(group, shell, roofMetal, .27, roofHeight - .27, holes);
  for (const [index, edge] of outline.entries()) {
    const inGallery = galleryEdges.has(index);
    addWall(group, box, core[index], inGallery);
    if (inGallery) addGallery(group, box, edge, index, ivy, wires);
    else member(group, box, edge, 0, edge.length, roofHeight - .16, roofHeight + .11, .015, .19, roofSeam);
  }
  addFlatMesh(group, wires, wireMetal);
  for (const [index, positions] of ivy.entries()) addFlatMesh(group, positions, leaf[index]);
  mergeBuildingMeshes(group, scene);
  return true;
}

export function splitWiessServery(name, shell) {
  // The lower Wiess dining hall occupies the angled Acabowl tip of South Servery.
  // The dividing line joins existing perimeter vertices, preserving the mapped union.
  if (name !== 'South Servery' || shell.length !== 23
    || shell[15][0] !== 440.36 || shell[19][1] !== 231.51) return undefined;
  return { dining: shell.slice(15, 20), remainder: [...shell.slice(0, 16), ...shell.slice(19)], seam: 15 };
}

function curtainWall(group, box, edge, enclosed) {
  const glassBottom = .51;
  const glassHead = 8.10;
  const bays = Math.max(1, Math.round(edge.length / 1.59));
  const pitch = edge.length / bays;
  member(group, box, edge, 0, edge.length, -.55, glassBottom, -.07, .35, concrete);
  member(group, box, edge, 0, edge.length, glassHead, 9.82, -.12, .27, plaster);
  if (!enclosed) {
    member(group, box, edge, 0, edge.length, glassBottom, glassHead, -.13, .30, brick);
    return;
  }
  member(group, box, edge, 0, edge.length, glassBottom, glassHead, -.16, .11, diningGlass);
  for (let index = 0; index <= bays; index++) {
    const u = index * pitch;
    member(group, box, edge, u - .045, u + .045, glassBottom, glassHead, -.057, .155, darkMetal);
    if (index % 4 === 0) {
      member(group, box, edge, u - .09, u + .09, glassBottom, glassHead, .15, .26, concrete);
    }
  }
  for (const y of [1.39, 2.14, 3.03, 4.21, 5.37, 6.60, 7.71]) {
    member(group, box, edge, 0, edge.length, y, y + .065, .052, .22, darkMetal);
    member(group, box, edge, 0, edge.length, y - .035, y + .035, .31, .64, screenMetal);
  }
}

export function addWiessDiningHall(scene, model, box, surface) {
  const group = new T.Group();
  const outline = model.dining;
  surface(group, outline, concrete, .20, -.11);
  // B24 returns cluster around 24.1–25.1 m NAVD88 over the dining hall.
  surface(group, outline, roofMetal, .24, 9.76);
  for (const [index, edge] of faces(outline).entries()) {
    const enclosed = index < outline.length - 1;
    curtainWall(group, box, edge, enclosed);
    if (enclosed && edge.length > 8) {
      const tables = Math.floor(edge.length / 4.2);
      for (let i = 0; i < tables; i++) {
        const u = (i + .5) * edge.length / tables;
        member(group, box, edge, u - .77, u + .77, .86, .94, -1.68, .80, diningTimber);
        member(group, box, edge, u - .07, u + .07, .10, .86, -1.68, .19, darkMetal);
        for (const side of [-1, 1]) {
          const chair = u + side * 1.02;
          member(group, box, edge, chair - .21, chair + .21, .54, .63, -1.68, .43, diningChair);
          member(group, box, edge, chair + side * .20 - .032, chair + side * .20 + .032,
            .54, 1.01, -1.68, .43, diningChair);
          member(group, box, edge, chair - .105, chair + .105, .12, .55, -1.68, .23, darkMetal);
        }
      }
    }
    member(group, box, edge, 0, edge.length, 9.80, 10.0, .005, .38, roofSeam);
  }
  mergeBuildingMeshes(group, scene);
}
