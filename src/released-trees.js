import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import campus from 'rice-quad:campus';
import { releaseGroup } from './released-quad.js';
import { treeTileSize } from './tree-tile-grid.mjs';

const loadRadius = 100;
const keepRadius = 210;

export function streamReleasedTrees(parent, fallbackTiles) {
  const loader = new GLTFLoader();
  const tiles = Object.entries(campus.treeTiles).map(([key, filename]) => {
    const [column, row] = key.split('_').map(Number);
    return { key, filename, left: column * treeTileSize, top: row * treeTileSize };
  });
  let pending;
  let lastUpdate = -Infinity;
  let position;

  function distance(tile) {
    const [x, z] = position;
    const dx = Math.max(tile.left - x, 0, x - (tile.left + treeTileSize));
    const dz = Math.max(tile.top - z, 0, z - (tile.top + treeTileSize));
    return Math.hypot(dx, dz);
  }

  function unload(tile) {
    tile.model.removeFromParent();
    const materials = new Set();
    tile.model.traverse(mesh => {
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      materials.add(mesh.material);
    });
    for (const material of materials) material.dispose();
    const fallback = fallbackTiles.get(tile.key);
    if (fallback) fallback.visible = true;
    tile.model = undefined;
  }

  async function load(tile, signal) {
    const response = await fetch('./campus-trees/' + tile.filename, { signal });
    if (!response.ok || !response.body) throw new Error(`Tree tile download failed (${response.status})`);
    const bytes = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const { scene } = await loader.parseAsync(bytes, '');
    const model = releaseGroup('Rice Open Campus Map · Trees');
    model.add(scene);
    tile.model = model;
    if (signal.aborted || distance(tile) > keepRadius) {
      unload(tile);
      return;
    }
    parent.add(model);
    const fallback = fallbackTiles.get(tile.key);
    if (fallback) fallback.visible = false;
  }

  return (now, x, z) => {
    if (now - lastUpdate < 200) return;
    lastUpdate = now;
    position = [x, z];
    for (const tile of tiles) if (tile.model && distance(tile) > keepRadius) unload(tile);
    if (pending) {
      if (distance(pending.tile) > keepRadius) pending.controller.abort();
      return;
    }
    let nearest;
    let bestDistance = loadRadius;
    for (const tile of tiles) {
      if (tile.model || (tile.retryAfter ?? 0) > now) continue;
      const candidate = distance(tile);
      if (candidate >= bestDistance) continue;
      nearest = tile;
      bestDistance = candidate;
    }
    if (!nearest) return;
    const controller = new AbortController();
    pending = { tile: nearest, controller };
    load(nearest, controller.signal).catch(() => {
      if (!controller.signal.aborted) nearest.retryAfter = performance.now() + 60000;
    }).finally(() => { pending = undefined; });
  };
}
