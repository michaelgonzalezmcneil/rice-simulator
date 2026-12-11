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
  if (height < 7 || Math.min(rx, rz) < 2.8) return false;
  const quadEdge = x > -82 && x < 215 && Math.abs(z) < 58
    && Math.min(rx, rz) >= 4.5;
  const northColleges = x > -238 && x < -42 && z > -336 && z < -130;
  const southColleges = x > 145 && x < 449 && z > 112 && z < 358;
  return quadEdge || northColleges || southColleges || corridors.some(corridor => nearCorridor(x, z, corridor));
}
