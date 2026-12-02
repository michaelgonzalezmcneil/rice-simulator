const launch = document.querySelector('#campus-preview-open');
const dialog = document.querySelector('#campus-preview');
const stage = dialog.querySelector('.campus-preview-stage');
const status = dialog.querySelector('[role="status"]');
const fallback = dialog.querySelector('.campus-preview-fallback');
const selection = dialog.querySelector('#campus-preview-building');
const selectionHint = 'Click or tap a building to see its name.';
let viewer;

function buildingsByMesh(gltf) {
  const nodes = gltf?.nodes ?? [];
  const roots = gltf?.scenes?.[gltf.scene ?? 0]?.nodes ?? [];
  // The campus export wraps each building in a separate scene node, between
  // the terrain and paths at the start and the tree canopies at the end.
  const part = root => nodes[nodes[root]?.children?.[0]];
  const buildings = new Map();
  if (part(roots[0])?.extras?.name !== 'Terrain' ||
      part(roots[1])?.extras?.name !== 'Roads, paths and public-space details' ||
      nodes[roots.at(-1)]?.name !== 'Simplified tree canopies') return buildings;

  function indexMeshes(index, name) {
    const node = nodes[index];
    if (node.mesh !== undefined) buildings.set(node.mesh, name);
    for (const child of node.children ?? []) indexMeshes(child, name);
  }

  for (const root of roots.slice(2, -1)) {
    indexMeshes(root, part(root)?.extras?.name || 'Unnamed building');
  }
  return buildings;
}

function enableBuildingPicking(model) {
  const buildings = buildingsByMesh(model.originalGltfJson);
  if (!buildings.size) {
    selection.textContent = 'Building names are unavailable for this map.';
    return;
  }
  let press;
  model.addEventListener('pointerdown', event => {
    press = event.isPrimary && event.button === 0 ? event : undefined;
  });
  model.addEventListener('pointermove', event => {
    if (press && Math.hypot(event.clientX - press.clientX, event.clientY - press.clientY) > 6) {
      press = undefined;
    }
  });
  for (const type of ['pointercancel', 'pointerleave']) {
    model.addEventListener(type, () => { press = undefined; });
  }
  model.addEventListener('pointerup', event => {
    const isTap = press?.pointerId === event.pointerId;
    press = undefined;
    if (!isTap) return;

    // With one loaded model, a surface ID starts with the glTF mesh index.
    const surface = model.surfaceFromPoint(event.clientX, event.clientY);
    const meshIndex = surface?.split(' ', 1)[0];
    selection.textContent = buildings.get(Number(meshIndex)) ?? selectionHint;
  });
}

function showLoadError() {
  viewer?.remove();
  viewer = undefined;
  selection.hidden = true;
  status.textContent = 'The 3D map could not load.';
  status.hidden = false;
  fallback.hidden = false;
}

launch.addEventListener('click', async event => {
  if (!dialog.showModal || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  dialog.showModal();
  if (viewer) return;

  fallback.hidden = true;
  status.hidden = false;
  status.textContent = 'Loading the 3D campus map…';
  try {
    await import('https://unpkg.com/@google/model-viewer@4.4.0/dist/model-viewer.min.js');
    if (!dialog.open || viewer) return;

    viewer = document.createElement('model-viewer');
    viewer.setAttribute('alt', '3D map of Rice University, Rice Village, and Hermann Park');
    viewer.setAttribute('camera-controls', '');
    viewer.setAttribute('touch-action', 'none');
    viewer.setAttribute('interaction-prompt', 'none');
    viewer.addEventListener('progress', event => {
      const percent = Math.round(event.detail.totalProgress * 100);
      status.textContent = percent < 100 ? `Loading the 3D campus map… ${percent}%` : 'Preparing the 3D campus map…';
    });
    viewer.addEventListener('load', () => {
      status.hidden = true;
      selection.hidden = false;
      enableBuildingPicking(viewer);
    });
    viewer.addEventListener('error', showLoadError);
    viewer.src = dialog.dataset.model;
    stage.prepend(viewer);
  } catch {
    showLoadError();
  }
});
