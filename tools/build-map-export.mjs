import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';

await mkdir('.map-export', { recursive: true });
await build({
  entryPoints: ['tools/export-campus.js'],
  outfile: '.map-export/assets.js',
  bundle: true,
  format: 'iife',
  target: 'es2022'
});
await writeFile('.map-export/index.html', '<!doctype html><meta charset="utf-8"><script src="assets.js"></script>');
await build({
  entryPoints: ['tools/view-map.js'],
  outfile: '.map-export/viewer.js',
  bundle: true,
  format: 'iife',
  target: 'es2022'
});
await writeFile('.map-export/viewer.html', '<!doctype html><meta charset="utf-8"><style>body{margin:0;overflow:hidden}</style><script defer src="viewer.js"></script>');
