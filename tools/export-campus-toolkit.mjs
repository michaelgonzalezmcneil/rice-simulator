import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { mapLonLat, mapXZ, simulatorXZ } from './map-frame.mjs';
import { sampleElevation } from '../src/terrain-sampler.mjs';

export async function exportCampusToolkit(output) {
  const [campus, dem] = await Promise.all(['campus', 'terrain'].map(async name =>
    JSON.parse(await readFile(new URL(`../src/${name}.json`, import.meta.url), 'utf8'))));
  const round = value => Number(value.toFixed(2));
  const flatten = points => points.flatMap(point => mapXZ(...point).map(round));
  const buildings = campus.buildings.map(([name, h, outline, holes], index) => ({
    id: `rice-${index + 1}`, ...(name ? { name } : {}), h, rings: [outline, ...holes].map(flatten)
  }));
  const roadWidths = { secondary: 9.4, tertiary: 7.2, service: 5.4, residential: 5.4, unclassified: 5.4 };
  const paths = campus.paths.map(([kind, points]) => ({
    k: kind === 'steps' ? 'steps' : Object.hasOwn(roadWidths, kind) ? 'road' : 'path',
    w: roadWidths[kind] ?? 2.6,
    p: flatten(points)
  }));
  const surfaceKinds = { parking: 'paving', stadium: 'pitch', pitch: 'pitch', water: 'water', track: 'pitch' };
  const areas = [
    ...campus.greens.map(outline => ({ k: 'grass', rings: [flatten(outline)] })),
    ...campus.grounds.map(([kind, outline, holes = []]) =>
      ({ k: surfaceKinds[kind] ?? 'paving', rings: [outline, ...holes].map(flatten) }))
  ];
  const treePositions = [...campus.trees];
  for (const row of campus.treeRows) {
    for (let i = 1; i < row.length; i++) {
      const [ax, az] = row[i - 1];
      const [bx, bz] = row[i];
      const count = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 8));
      for (let j = 0; j < count; j++) treePositions.push([ax + (bx - ax) * j / count, az + (bz - az) * j / count]);
    }
    treePositions.push(row.at(-1));
  }
  const trees = flatten(treePositions);
  const coordinates = [...buildings.flatMap(b => b.rings), ...paths.map(p => p.p),
    ...areas.flatMap(a => a.rings), trees, flatten(campus.boundary)];
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const line of coordinates) {
    for (let i = 0; i < line.length; i += 2) {
      minX = Math.min(minX, line[i]); maxX = Math.max(maxX, line[i]);
      minZ = Math.min(minZ, line[i + 1]); maxZ = Math.max(maxZ, line[i + 1]);
    }
  }
  const dx = 8, dz = 8, padding = 24;
  const x0 = Math.floor((minX - padding) / dx) * dx, z0 = Math.floor((minZ - padding) / dz) * dz;
  const nx = Math.ceil((maxX + padding - x0) / dx) + 1, nz = Math.ceil((maxZ + padding - z0) / dz) + 1;
  const [originLon, originLat] = mapLonLat(0, 0);
  const originHeight = sampleElevation(dem, ...simulatorXZ(0, 0));
  const h = [];
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const [x, z] = simulatorXZ(x0 + i * dx, z0 + j * dz);
      h.push(round(sampleElevation(dem, x, z) - originHeight));
    }
  }
  const corners = [x0, x0 + (nx - 1) * dx].flatMap(x => [z0, z0 + (nz - 1) * dz].map(z => mapLonLat(x, z)));
  const lons = corners.map(([lon]) => lon), lats = corners.map(([, lat]) => lat);
  const file = resolve(output, 'toolkit/rice.json');
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify({
    v: 1, name: 'rice', center: [originLat, originLon],
    bbox: [Math.min(...lats), Math.min(...lons), Math.max(...lats), Math.max(...lons)],
    credits: ['© OpenStreetMap contributors (ODbL)', 'USGS 3DEP elevation', 'Rice Open Campus Map'],
    terrain: { x0, z0, dx, dz, nx, nz, h }, buildings, paths, areas, trees
  }) + '\n');
  return file;
}
