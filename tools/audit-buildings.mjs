import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { mapXZ } from './map-frame.mjs';

const root = new URL('../', import.meta.url);
const release = resolve(process.argv[2] ?? new URL('release/', root).pathname);
const output = resolve(process.argv[3] ?? new URL('.map-export/building-audit/', root).pathname);
const json = async path => JSON.parse(await readFile(path, 'utf8'));
const campus = await json(new URL('src/campus.json', root));
const records = await json(resolve(release, 'metadata/buildings.json'));
const aliases = new Map([
  ['Duncan Commons', 'Duncan College'],
  ['McMurtry Commons', 'West Servery'],
  ['Rice Stadium', ''],
]);
const customModels = new Set([...aliases.keys(), 'Lovett Hall', 'Fondren Library']);
const measuredLandmarks = new Set(['Lovett Hall', 'Fondren Library']);
const pitchedRoofs = new Set(campus.roofs.map(([index]) => index));

function area(points) {
  const [firstX, firstZ] = points[0];
  return Math.abs(points.reduce((sum, [x, z], i) => {
    const [nextX, nextZ] = points[(i + 1) % points.length];
    return sum + (x - firstX) * (nextZ - firstZ) - (nextX - firstX) * (z - firstZ);
  }, 0)) / 2;
}

const indexed = campus.buildings.map((record, index) => ({ record, index }));
const numbered = indexed.filter(({ record }) => record[0] !== 'Lovett Hall');
const lovett = indexed.filter(({ record }) => record[0] === 'Lovett Hall');
if (lovett.length !== 1 || records.length !== indexed.length) {
  throw new Error('Building inventory does not match the export layout');
}

const seen = new Set();
const rows = [];
for (const asset of records) {
  const ordinal = /^buildings\/b(\d+)-[^/]*\.glb$/.exec(asset.path);
  const source = asset.path === 'buildings/lovett-hall.glb' ? lovett[0] : numbered[Number(ordinal?.[1]) - 1];
  if (!source || seen.has(source.index) || (aliases.get(asset.name) ?? asset.name) !== source.record[0]) {
    throw new Error('Cannot match export to campus footprint: ' + asset.path);
  }
  seen.add(source.index);
  const [sourceName, inputHeight, shell, holes, district] = source.record;
  if (asset.bounds.length !== 6 || !asset.bounds.every(Number.isFinite)) {
    throw new Error('Invalid exported bounds: ' + asset.path);
  }
  const glb = await readFile(resolve(release, asset.path));
  if (glb.length !== asset.bytes || createHash('sha256').update(glb).digest('hex') !== asset.sha256) {
    throw new Error('GLB differs from release metadata: ' + asset.path);
  }
  const footprint = shell.map(([x, z]) => mapXZ(x, z));
  const xs = footprint.map(([x]) => x);
  const zs = footprint.map(([, z]) => z);
  const footprintBounds = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
  const [minX, minY, minZ, maxX, maxY, maxZ] = asset.bounds;
  const envelopeDelta = Math.max(...[minX, minZ, maxX, maxZ].map((value, i) => Math.abs(value - footprintBounds[i])));
  const heightEvidence = measuredLandmarks.has(asset.name) ? '2018 lidar-informed'
    : inputHeight === 10.8 ? 'matches importer default; verify source'
      : 'source height provenance unavailable';
  rows.push({
    asset: asset.path,
    name: asset.name,
    sourceName,
    sourceIndex: source.index,
    district: district ?? '',
    footprintAreaM2: (area(footprint) - holes.reduce((sum, ring) =>
      sum + area(ring.map(([x, z]) => mapXZ(x, z))), 0)).toFixed(1),
    inputHeightM: inputHeight,
    meshVerticalSpanM: (maxY - minY).toFixed(2),
    maxFootprintEnvelopeDeltaM: envelopeDelta.toFixed(2),
    roofModel: customModels.has(asset.name) ? 'custom' : pitchedRoofs.has(source.index) ? 'tag-based pitch' : 'generic flat',
    heightEvidence,
    reviewEnvelope: envelopeDelta > 2,
    unnamed: asset.name === '',
    groundTruthStatus: 'unverified',
  });
}

const csvField = value => '"' + String(value).replaceAll('"', '""') + '"';
const fields = Object.keys(rows[0]);
const csv = [fields, ...rows.map(row => fields.map(field => row[field]))]
  .map(row => row.map(csvField).join(',')).join('\n') + '\n';
const count = predicate => rows.filter(predicate).length;
const summary = {
  footprints: indexed.length,
  glbsMatchedAndHashVerified: rows.length,
  unnamed: count(row => row.unnamed),
  inputHeightMatchesImporterDefault: count(row => row.inputHeightM === 10.8),
  lidarInformedLandmarks: count(row => row.heightEvidence === '2018 lidar-informed'),
  genericFlatRoofModels: count(row => row.roofModel === 'generic flat'),
  footprintEnvelopeReviewOver2M: count(row => row.reviewEnvelope),
  groundTruthVerified: 0,
};
await mkdir(output, { recursive: true });
await writeFile(resolve(output, 'buildings.csv'), csv);
await writeFile(resolve(output, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
