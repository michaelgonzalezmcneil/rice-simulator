import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { packPlayableCampus } from './tools/pack-playable-campus.mjs';
import { mapXZ, quadOrigin } from './tools/map-frame.mjs';

const release = resolve(process.env.RICE_MAP_RELEASE || 'release');
const verifiedDir = new URL('./tools/verified-buildings/', import.meta.url);
const verifiedBuildings = JSON.parse(await readFile(new URL('manifest.json', verifiedDir), 'utf8'));
const verifiedPaths = new Set(verifiedBuildings.map(({ path }) => path));
const readRelease = async (path, encoding) => {
  if (verifiedPaths.has(path)) return readFile(new URL(path.split('/').at(-1), verifiedDir), encoding);
  try {
    return await readFile(resolve(release, path), encoding);
  } catch (error) {
    throw new Error(`Could not read Rice map export: ${path} in ${release}. See README.md for setup.`, { cause: error });
  }
};
const [frame, releasedBuildings] = await Promise.all(
  ['frame', 'buildings'].map(async name => JSON.parse(await readRelease(`metadata/${name}.json`, 'utf8')))
);
// The pinned release mislabels the mechanical engineering building and a train tunnel.
const supersededNames = new Set([
  'Maxfield Hall', 'Destination Mound Town',
  ...verifiedBuildings.map(({ name }) => name)
]);
const buildings = releasedBuildings.filter(({ name }) => !supersededNames.has(name)).concat(verifiedBuildings);
if (JSON.stringify(frame.origin.simulatorXZ) !== JSON.stringify(quadOrigin)) {
  throw new Error('The Rice map release uses a different Quad origin.');
}
const landmark = name => {
  const record = buildings.find(building => building.name === name);
  if (!record) throw new Error(`Missing ${name} in the Rice map export.`);
  return record.path;
};
const quadAssets = {
  terrain: 'ground/patches/academic-quad-terrain.glb',
  paths: 'ground/patches/academic-quad-paths.glb',
  fondren: landmark('Fondren Library')
};
const [x, z] = quadOrigin;
const [eastX, southX] = mapXZ(x + 1, z);
const [eastZ, southZ] = mapXZ(x, z + 1);
const playableCampus = await packPlayableCampus(readRelease, buildings);
const quadMap = {
  name: 'rice-quad-map',
  setup(builder) {
    builder.onResolve({ filter: /^rice-quad:/ }, ({ path }) => ({
      path: path.slice('rice-quad:'.length), namespace: 'rice-quad'
    }));
    builder.onLoad({ filter: /.*/, namespace: 'rice-quad' }, async ({ path }) => {
      if (path === 'campus') return { loader: 'json', contents: JSON.stringify(playableCampus) };
      if (path === 'frame') return {
        loader: 'json', contents: JSON.stringify({ x, z, eastX, southX, eastZ, southZ })
      };
      return { loader: 'binary', contents: await readRelease(quadAssets[path]) };
    });
  }
};

const bundle = await build({
  entryPoints: ['src/game.js'], bundle: true, write: false, minify: true,
  plugins: [quadMap], legalComments: 'inline', format: 'iife', target: 'es2022', loader: { '.jpg': 'dataurl' }
});
const [template, css] = await Promise.all([
  readFile('src/template.html','utf8'), readFile('src/style.css','utf8')
]);
const fonts = await Promise.all([
  ['Inter', 'inter', '100 900'],
  ['Source Serif 4', 'source-serif-4', '200 900']
].map(async ([family, slug, weights]) => {
  const directory = new URL(`./node_modules/@fontsource-variable/${slug}/`, import.meta.url);
  const [font, license] = await Promise.all([
    readFile(new URL(`files/${slug}-latin-wght-normal.woff2`, directory)),
    readFile(new URL('LICENSE', directory), 'utf8')
  ]);
  return `/* ${license.trim().replaceAll('*/', '* /')} */
@font-face {
  font-family: "${family}";
  font-weight: ${weights};
  font-style: normal;
  font-display: swap;
  src: url(data:font/woff2;base64,${font.toString('base64')}) format("woff2");
}`;
}));
const style = [...fonts, css].join('\n');
const toolkitLicense = await readFile('src/vendor/campus-toolkit/LICENSE', 'utf8');
const script = ('/*!\n' + toolkitLicense + '*/\n' + bundle.outputFiles[0].text).replace(/<\/script/gi, '<\\/script');
await writeFile('index.html',template.replace('/* STYLE */',()=>style).replace('/* GAME */',()=>script));
