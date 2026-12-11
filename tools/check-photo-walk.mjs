import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = new URL('../', import.meta.url);
const { quad } = JSON.parse(await readFile(new URL('src/field-guide.json', root), 'utf8'));
const html = await readFile(process.argv[2] ?? new URL('index.html', root));
const preview = await readFile(new URL('src/campus-preview.js', root));
const archive = await readFile(new URL('campus-models.glbpack.gz', root));
const output = new URL('.map-export/photo-walk/', root);
await mkdir(output, { recursive: true });
const server = createServer(async (request, response) => {
  if (/^\/campus-trees\/-?\d+_-?\d+-[a-f0-9]{12}\.glb\.gz$/.test(request.url)) {
    try {
      const tile = await readFile(new URL('.' + request.url, root));
      response.writeHead(200, { 'Content-Type': 'application/gzip' }).end(tile);
    } catch {
      response.writeHead(404).end();
    }
    return;
  }
  if (request.url === '/favicon.ico') {
    response.writeHead(204).end();
    return;
  }
  if (request.url.startsWith('/campus-models.glbpack.gz?')) {
    response.writeHead(200, { 'Content-Type': 'application/octet-stream' }).end(archive);
    return;
  }
  if (request.url === '/src/campus-preview.js') {
    response.writeHead(200, { 'Content-Type': 'text/javascript' }).end(preview);
    return;
  }
  if (request.url !== '/') {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { 'Content-Type': 'text/html' }).end(html);
});

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
  const browserView = { viewport: { width: 960, height: 600 }, reducedMotion: 'reduce' };
  const page = await browser.newPage(browserView);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text() + " " + message.location().url);
  });
  await page.addInitScript(() => {
    window.__THREE_DEVTOOLS__ = new EventTarget();
    window.__THREE_DEVTOOLS__.addEventListener('observe', ({ detail }) => {
      if (detail.isScene) window.photoWalkScene = detail;
    });
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...options) {
      const context = original.call(this, type, ...options);
      if (type === 'webgl2' && context) window.photoWalkGL = context;
      return context;
    };
  });
  const treeRequests = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/campus-trees/')) treeRequests.push(request);
  });
  await page.goto('http://127.0.0.1:' + server.address().port);
  await page.waitForSelector('.app:not([inert]) canvas[tabindex]');
  const play = page.getByRole('button', { name: 'Play', exact: true });
  await page.locator('.app[data-campus-map="released"]').waitFor({ timeout: 180000 });
  const replacedBuildings = await page.evaluate(() => {
    const released = window.photoWalkScene.getObjectByName('Rice Open Campus Map · Full campus');
    const authored = window.photoWalkScene.getObjectByName('Detailed campus buildings');
    const archivedNames = new Set();
    released.traverse(node => {
      archivedNames.add(node.userData.name);
      archivedNames.add(node.name.replaceAll('_', ' '));
    });
    return {
      authored: authored.children.length,
      foundersWalk: window.photoWalkScene.getObjectByName('Founders’ Court aggregate walk')?.material.map?.isTexture,
      duplicates: [
        'Rice Memorial Center', 'Howard Keck Hall', 'Tudor Fieldhouse and Youngkin Center',
        'James Baker Hall', 'Cohen House'
      ].filter(name => archivedNames.has(name))
    };
  });
  assert(replacedBuildings.authored > 0);
  assert.equal(replacedBuildings.foundersWalk, true, 'The aggregate walk must persist after the full map loads');
  assert.deepEqual(replacedBuildings.duplicates, [], 'Landmarks must not retain generic GLBs');
  assert.equal(treeRequests.length, 0, 'The title screen must not request tree tiles');
  const firstTreeTile = page.waitForResponse(response => new URL(response.url()).pathname.startsWith('/campus-trees/'));
  await play.click();
  const treeTile = await firstTreeTile;
  assert.equal(treeTile.status(), 200);
  assert.equal(await treeTile.finished(), null);
  const medianFrame = await page.evaluate(() => new Promise(resolve => {
    const durations = [];
    let previous;
    function sample(now) {
      if (previous !== undefined) durations.push(now - previous);
      previous = now;
      if (durations.length < 36) requestAnimationFrame(sample);
      else resolve(durations.sort((a,b) => a-b)[18]);
    }
    requestAnimationFrame(sample);
  }));
  console.log('Median frame interval at spawn: ' + medianFrame.toFixed(1) + ' ms');
  await page.locator('.app[data-campus-map="released"]').waitFor({ timeout: 60000 });
  for (const name of ['Wiess College', 'Rice Stadium field', 'Hermann Park']) {
    const previousLocation = await page.locator('#location').textContent();
    await page.getByRole('button', { name: 'Field guide', exact: true }).click();
    await page.locator('#destinations').selectOption({ label: name });
    await page.waitForFunction(previous => document.querySelector('#location').textContent !== previous, previousLocation);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await page.evaluate(() => window.photoWalkGL.getError()), 0, 'WebGL at ' + name);
  }
  await page.getByRole('button', { name: 'Field guide', exact: true }).click();
  await page.getByRole('button', { name: 'Quad photo walk' }).click();
  for (const [index, { id, title }] of quad.entries()) {
    if (index > 0) {
      await page.locator('#walk-next').click();
      await page.locator('#walk-view').click();
    }
    await page.getByRole('heading', { name: title, exact: true }).waitFor();
    await page.waitForFunction(() => document.querySelector('#walk-status').textContent === 'At the viewpoint');
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const error = await page.evaluate(() => {
      const gl = window.photoWalkGL;
      return gl && !gl.isContextLost() ? gl.getError() : null;
    });
    assert.equal(error, 0, 'WebGL at ' + title);
    await page.screenshot({ path: fileURLToPath(new URL(id + '-walk.png', output)) });
  }
  assert.deepEqual(errors, []);
  await page.close();
  const fallback = await browser.newPage(browserView);
  await fallback.route('**/campus-models.glbpack.gz?*', route => route.abort());
  await fallback.route('**/campus-trees/**', route => route.abort());
  await fallback.goto('http://127.0.0.1:' + server.address().port);
  await fallback.locator('.app[data-campus-map="fallback"]:not([inert]) canvas[tabindex]').waitFor({ timeout: 60000 });
  const blockedTreeTile = fallback.waitForEvent('requestfailed', { predicate: request => request.url().includes('/campus-trees/') });
  await fallback.getByRole('button', { name: 'Play', exact: true }).click();
  await blockedTreeTile;
  await fallback.getByRole('button', { name: 'Field guide', exact: true }).click();
  await fallback.locator('#destinations').selectOption({ label: 'Wiess College' });
  console.log('Checked deferred tree tiles, full campus loading and the download fallback');
  console.log('Checked ' + quad.length + ' photo-walk viewpoints in Chrome');
} finally {
  await browser?.close();
  server.close();
}
