import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { packTreeTiles } from './pack-tree-tiles.mjs';
import { simulatorXZ } from './map-frame.mjs';

export async function packPlayableCampus(readRelease, buildings) {
  const layers = JSON.parse(await readRelease('metadata/layers.json', 'utf8'));
  const geometry = ['ground/terrain.glb', 'ground/ground-bundle.glb'].map(path => {
    const layer = layers.find(layer => layer.path === path);
    if (!layer) throw new Error(`Missing ${path} in the release manifest`);
    return layer;
  }).concat(buildings);

  const roofs = JSON.parse(await readFile(new URL('../src/lidar-roofs.json', import.meta.url), 'utf8'));
  const measuredPaths = new Set(Object.values(roofs).map(roof => roof.path));
  const measuredIndices = geometry.flatMap(({ path }, index) => measuredPaths.has(path) ? [index] : []);
  if (measuredIndices.length !== measuredPaths.size) throw new Error('Measured roofs differ from the release inventory');
  const lovettIndex = geometry.findIndex(({ name }) => name === 'Lovett Hall');
  if (lovettIndex < 0) throw new Error('Missing Lovett Hall in the release manifest');

  const files = await Promise.all(geometry.map(async ({ path, bytes, sha256 }) => {
    const file = await readRelease(path);
    if (file.length !== bytes || createHash('sha256').update(file).digest('hex') !== sha256) {
      throw new Error(`Map release checksum mismatch: ${path}`);
    }
    const length = Buffer.alloc(4);
    length.writeUInt32LE(file.length);
    return [length, file];
  }));
  const archive = gzipSync(Buffer.concat(files.flat()));
  await writeFile('campus-models.glbpack.gz', archive);

  const csv = await readRelease('vegetation/trees.csv', 'utf8');
  const placements = csv.trim().split(/\r?\n/).slice(1).map(row => {
    const values = row.split(',').map(Number);
    if (values.length !== 7 || !values.every(Number.isFinite)) throw new Error('Invalid tree placement in map release');
    const [east, south, height, ax, az, bx, bz] = values;
    const [x, z] = simulatorXZ(east, south);
    const [xx] = simulatorXZ(east + ax, south + az);
    const [, zz] = simulatorXZ(east + bx, south + bz);
    return { east, south, crown: [x, z, height, Math.abs(xx - x), Math.abs(zz - z)] };
  });
  if (!placements.length) throw new Error('The map release has no tree placements');
  return {
    measuredIndices,
    modelCount: geometry.length,
    modelNames: geometry.map(({ name }) => name ?? null),
    lovettIndex,
    archiveHash: createHash('sha256').update(archive).digest('base64'),
    crowns: placements.map(({ crown }) => crown.map(value => Number(value.toFixed(3)))),
    treeTiles: await packTreeTiles(readRelease, placements)
  };
}
