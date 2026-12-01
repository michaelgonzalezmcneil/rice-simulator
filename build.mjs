import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';

const bundle = await build({
  entryPoints: ['src/game.js'], bundle: true, write: false, minify: true,
  legalComments: 'inline', format: 'iife', target: 'es2022'
});
const [template, css] = await Promise.all([
  readFile('src/template.html','utf8'), readFile('src/style.css','utf8')
]);
const script = bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
await writeFile('index.html',template.replace('/* STYLE */',()=>css).replace('/* GAME */',()=>script));
