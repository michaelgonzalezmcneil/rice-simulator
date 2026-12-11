const corridors = [
  [-172, 9, -13, 0, 22],
  [-30, -105, 478, -132, 25],
  [478, -132, 496, 66, 22],
  [496, 66, 113, 93, 24],
  [113, 93, 127, 300, 24],
  [496, 66, 508, 322, 22]
];

function nearCorridor(x, z, [ax, az, bx, bz, width]) {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t) < width;
}

// The release maps locations and some crown envelopes, not individual species.
export function isRouteOak([x,z,height,rx,rz]) {
  if (isQuadSapling([x,z,height])) return true;
  if (height < 7 || Math.min(rx, rz) < 2.8) return false;
  const quadEdge = x > -82 && x < 215 && Math.abs(z) < 58
    && Math.min(rx, rz) >= 4.5;
  const northColleges = x > -238 && x < -42 && z > -336 && z < -130;
  const southColleges = x > 145 && x < 449 && z > 112 && z < 358;
  return quadEdge || northColleges || southColleges || corridors.some(corridor => nearCorridor(x, z, corridor));
}

function isQuadSapling([x,z,height]) {
  return x > 12 && x < 207 && Math.abs(z) < 45 && height < 7;
}

export function isQuadCypress([x,z,height]) {
  return height >= 6 && height < 7 && [17,22,27].some(center => Math.abs(x-center)<.05)
    && Math.abs(Math.abs(z)-10)<.05;
}

export function fillOakAllees(crowns, blocked) {
  const rows = [
    [[-170,1],[-151,-1],[-132,-2],[-113,-4],[-94,-5],[-75,-6]],
    [[-170,20],[-151,19],[-132,18],[-113,16],[-94,15],[-75,14]],
    [[-39,-44],[-39,-29],[-38,-15]],
    [[-21,-46],[-22,-18]],
    [[91,36],[129,34],[149,29],[182,31]],
    [[89,-33],[108,-36],[129,-40],[150,-40],[170,-38],[188,-36]]
  ];
  const added = [];
  for (const [row, points] of rows.entries()) {
    for (const [index, [x,z]] of points.entries()) {
      const nearby = crown => Math.hypot(crown[0]-x,crown[1]-z)<7;
      if (blocked(x,z) || crowns.some(nearby) || added.some(nearby)) continue;
      const age = (row*7+index*3)%5;
      added.push([x,z,9.4+age*.52,8.4+age*.61,8.3+age*.49]);
    }
  }
  return added;
}
