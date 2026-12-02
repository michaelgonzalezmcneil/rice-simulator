import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { cp, mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';
import validator from 'gltf-validator';
import { mapXZ } from './map-frame.mjs';
import { exportCampusToolkit } from './export-campus-toolkit.mjs';

const output = resolve(process.argv[2] ?? 'release');
const base = resolve('.map-export');
const mime = { html: 'text/html', js: 'text/javascript', glb: 'model/gltf-binary', json: 'application/json' };
const server = createServer(async (request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  const root = path.startsWith('/release/') ? output : base;
  const file = resolve(root, (path === '/' ? 'index.html' : path.replace(/^\/(release\/)?/, '')));
  try {
    if (!file.startsWith(root + sep)) throw new Error('Invalid path');
    const bytes = await readFile(file);
    response.writeHead(200, { 'Content-Type': mime[file.split('.').pop()] ?? 'application/octet-stream' });
    response.end(bytes);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', error => console.error(error));
  await page.goto(origin);
  await page.waitForFunction(() => window.mapAssets);
  const paths = await page.evaluate(() => window.mapAssets.paths);
  const records = [];
  const quad = paths.filter(path => path.includes('academic-quad') ||
    path.endsWith('/lovett-hall.glb') || path.endsWith('-fondren-library.glb'));
  if (quad.length !== 4) throw new Error('Expected four Academic Quad assets');
  for (const path of [...quad, ...paths.filter(path => !quad.includes(path))]) {
    const { base64, name, bounds } = await page.evaluate(path => window.mapAssets.export(path), path);
    const data = Buffer.from(base64, 'base64');
    const report = await validator.validateBytes(new Uint8Array(data), { uri: path });
    if (report.issues.numErrors) throw new Error(path + ': ' + JSON.stringify(report.issues.messages));
    const file = resolve(output, path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, data);
    records.push({ path, name, bytes: data.length, bounds, sha256: createHash('sha256').update(data).digest('hex'),
      triangles: report.info?.totalTriangleCount ?? null, extensions: report.info?.extensionsUsed ?? [],
      validatorWarnings: report.issues.numWarnings });
  }
  const { crowns, frame, originY, destinations: arrivals, walkViews, stadiumView, stadiumChecks } = await page.evaluate(() => window.mapAssets);
  await page.goto(origin + '/viewer.html');
  await page.waitForFunction(() => window.reviewMap);
  for (const record of records) {
    record.meshes = await page.evaluate(({ path, bounds }) => window.reviewMap.verify(path, bounds), record);
  }
  const stadiumAsset = records.find(record=>record.name==='Rice Stadium');
  if(!stadiumAsset) throw new Error('Rice Stadium is missing from the map export');
  await page.evaluate(({path,checks})=>window.reviewMap.checkStadium(path,checks),
    {path:stadiumAsset.path,checks:stadiumChecks});
  await mkdir(resolve(output, 'images'), { recursive: true });
  const overview = records.filter(({ path }) => !path.includes('/patches/'));
  const hasHermannPark = arrivals.some(([name]) => name === 'Hermann Park');
  const overviewView = hasHermannPark
    ? { position: [-215, 1850, 2400], target: [320, 0, 430], fov: 46 }
    : 'overview';
  await page.evaluate(({ paths, view }) => window.reviewMap.render(paths, view),
    { paths: overview.map(record => record.path), view: overviewView });
  await page.screenshot({ path: resolve(output, 'images/campus-overview.png') });
  await page.evaluate(paths => window.reviewMap.render(paths, 'quad'), overview.map(record => record.path));
  await page.screenshot({ path: resolve(output, 'images/academic-quad.png') });
  if (arrivals.some(([name]) => name === 'Rice Village')) {
    await page.evaluate(paths => window.reviewMap.render(paths, {
      position: [1910, 212, -400], target: [1730, 0, -625], fov: 51
    }), overview.map(record => record.path));
    await page.screenshot({ path: resolve(output, 'images/rice-village.png') });
  }
  if (hasHermannPark) {
    await page.evaluate(paths => window.reviewMap.render(paths, {
      position: [-1020, 650, 1040], target: [-430, 0, 565], fov: 49
    }), overview.map(record => record.path));
    await page.screenshot({ path: resolve(output, 'images/hermann-park.png') });
  }
  for (const view of walkViews) {
    await page.evaluate(({ paths, view }) => window.reviewMap.render(paths, view),
      { paths: overview.map(record => record.path), view });
    await page.screenshot({ path: resolve(output, 'images', view.id + '-walk.png') });
  }
  await page.evaluate(({paths,view}) => window.reviewMap.render(paths,view),
    {paths:overview.map(record => record.path),view:stadiumView});
  await page.screenshot({path:resolve(output,'images/rice-stadium.png')});
  await mkdir(resolve(output, 'metadata'), { recursive: true });
  for (const layer of ['buildings', 'layers']) {
    const entries = records.filter(record => record.path.startsWith('buildings/') === (layer === 'buildings'));
    await writeFile(resolve(output, 'metadata', layer + '.json'), JSON.stringify(entries, null, 2) + '\n');
  }
  await cp('tools/map-release', output, { recursive: true });
  const campus = JSON.parse(await readFile('src/campus.json', 'utf8'));
  const writeJSON = (path, value) => writeFile(resolve(output, path), JSON.stringify(value, null, 2) + '\n');
  await writeJSON('ground/surfaces.json', {
    axes: '[x,z] in metadata/frame.json',
    surfaces: campus.grounds.map(([kind, outline, holes]) => ({
      kind, outline: outline.map(point => mapXZ(...point)),
      ...(holes?.length ? { holes: holes.map(ring => ring.map(point => mapXZ(...point))) } : {})
    }))
  });
  await writeJSON('vegetation/lawns.json', { axes: '[x,z] in metadata/frame.json', outlines: campus.greens.map(outline => outline.map(point => mapXZ(...point))) });
  const placements = crowns.map(([x, z, height, radiusX, radiusZ]) => {
    const [east, south] = mapXZ(x, z);
    const [eastX, southX] = mapXZ(x + radiusX, z);
    const [eastZ, southZ] = mapXZ(x, z + radiusZ);
    return [east, south, height, eastX - east, southX - south, eastZ - east, southZ - south];
  });
  await writeFile(resolve(output, 'vegetation/trees.csv'),
    'x,z,height,axis1_dx,axis1_dz,axis2_dx,axis2_dz\n' + placements.map(crown => crown.join(',')).join('\n') + '\n');
  await writeJSON('metadata/frame.json', frame);
  const destinations = arrivals.map(([name, kind, x, z, heading]) => {
    const [east, south] = mapXZ(x, z);
    const [forwardEast, forwardSouth] = mapXZ(x + Math.cos(heading), z + Math.sin(heading));
    return { name, kind, x: east, z: south, heading: Math.atan2(forwardSouth - south, forwardEast - east) };
  });
  if (new Set(destinations.filter(d => d.kind === 'college').map(d => d.name)).size !== 12) {
    throw new Error('Expected 12 distinct residential colleges');
  }
  await page.evaluate(async ({ destinations, lovett, originY }) => window.reviewMap.checkLandmarks(destinations, lovett, originY),
    { destinations, lovett: 'buildings/lovett-hall.glb', originY });
  const guide = JSON.parse(await readFile('src/field-guide.json', 'utf8'));
  const sourceRecords = ['landmark\tclassification\tsource\tcreator\tdate\tviewpoint\tuse\trights\turl\tlicense url'];
  const entries = [{title: 'Campus map', references: guide.baseReferences}, ...guide.quad, ...guide.colleges, ...guide.landmarks];
  for (const entry of entries) {
    for (const { source: key, viewpoint, use } of entry.references) {
      const source = guide.sources[key];
      const classification = source.category === 'Displayed photograph' ? 'Reference photo displayed in simulator' : source.category;
      sourceRecords.push([entry.title ?? entry.name, classification, source.title, source.creator, source.date,
        viewpoint, use, source.rights, source.url, source.licenseUrl ?? ''].join('\t'));
    }
  }
  await writeFile(resolve(output, 'sources/field-guide.tsv'), sourceRecords.join('\n') + '\n');
  const projectView = ([x,y,z]) => {
    const [east,south] = mapXZ(x,z);
    return [east,y,south];
  };
  await writeJSON('metadata/release.json', {
    name: 'Rice Open Campus Map', version: '0.1.0',
    simulatorBaseCommit: '662405c3469fb38bcb3c6546a7d8a93f40639886',
    fieldGuideRevision: 'Updated Quad landscape, college approaches and the pre-Gateway Rice Stadium model',
    licenses: { database: 'ODbL-1.0', contents: 'DbCL-1.0' },
    buildingFiles: records.filter(record => record.path.startsWith('buildings/')).length,
    glbFiles: records.length, treePlacements: crowns.length, destinations,
    fieldGuide: { sourceReviewDate: guide.sourceReviewDate, viewpoints: walkViews.map(view => ({
      ...view, position: projectView(view.position), target: projectView(view.target)
    })) },
    glbBytes: records.reduce((sum, record) => sum + record.bytes, 0)
  });
  await exportCampusToolkit(output);
  const sections = [
    ['toolkit', 'Campus Toolkit v1 JSON for a lightweight campus walkthrough'],
    ['buildings', 'One GLB per exported building record'],
    ['ground', 'Terrain, paths, public-space details, surface outlines, and Quad patches'],
    ['vegetation', 'Tree mesh, placement CSV, and lawn outlines'],
    ['metadata', 'Buildings, layers, frame, and release JSON'],
    ['sources', 'Layer provenance, landmark source records, and NAIP imagery'],
    ['scripts', 'Three.js loader'],
    ['images', 'Screenshots from the released GLBs']
  ];
  const table = ['| Path | Contents | Files | Size |', '| --- | --- | ---: | ---: |'];
  for (const [folder, description] of sections) {
    const directory = resolve(output, folder);
    const entries = await readdir(directory, { recursive: true, withFileTypes: true });
    const files = entries.filter(entry => entry.isFile());
    const sizes = await Promise.all(files.map(entry => stat(resolve(entry.parentPath, entry.name))));
    const bytes = sizes.reduce((sum, file) => sum + file.size, 0);
    const size = bytes >= 1000000 ? (bytes / 1000000).toFixed(2) + ' MB' : (bytes / 1000).toFixed(1) + ' kB';
    table.push('| `' + folder + '/` | ' + description + ' | ' + files.length + ' | ' + size + ' |');
  }
  let card = await readFile('tools/map-release/README.md', 'utf8');
  card = card.replace('<!-- HERMANN_COVERAGE -->', hasHermannPark ? ', Hermann Park,' : '');
  card = card.replace(/<!-- HERMANN_START -->([\s\S]*?)<!-- HERMANN_END -->/, (_, section) =>
    hasHermannPark ? section.trim() : '');
  const terrain = records.find(record => record.path === 'ground/terrain.glb');
  const [xMin, , zMin, xMax, , zMax] = terrain.bounds;
  const span = Math.max(xMax - xMin, zMax - zMin);
  const maxMagnitude = Math.max(...records.flatMap(record => record.bounds.map(Math.abs)));
  const spacingMm = 1000 * 2 ** (Math.floor(Math.log2(maxMagnitude)) - 23);
  const { latitude, longitude, easting, northing, elevation } = frame.origin;
  const frameDetails = [
    `${latitude.toFixed(8)}° N, ${Math.abs(longitude).toFixed(8)}° W at ground level.`,
    `E₀ = ${easting.toFixed(4)} m, N₀ = ${northing.toFixed(4)} m, H₀ = ${elevation.toFixed(3)} m.`,
    `The terrain spans about ${(span / 1000).toFixed(2)} km on its longest axis.`,
    `At the largest exported coordinate, float32 spacing is about ${spacingMm.toFixed(3)} mm. No additional offset is needed.`
  ].join(' ');
  await writeFile(resolve(output, 'README.md'), card.replace('<!-- FILE_TABLE -->', table.join('\n'))
    .replace('<!-- FRAME_DETAILS -->', frameDetails));
  console.log('Validated and reloaded ' + records.length + ' GLBs in Chrome');
} finally {
  await browser?.close();
  server.close();
}
