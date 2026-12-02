const launch = document.querySelector('#campus-preview-open');
const dialog = document.querySelector('#campus-preview');
const stage = dialog.querySelector('.campus-preview-stage');
const status = dialog.querySelector('[role="status"]');
const fallback = dialog.querySelector('.campus-preview-fallback');
let viewer;

function showLoadError() {
  viewer?.remove();
  viewer = undefined;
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
    viewer.addEventListener('load', () => { status.hidden = true; });
    viewer.addEventListener('error', showLoadError);
    viewer.src = dialog.dataset.model;
    stage.prepend(viewer);
  } catch {
    showLoadError();
  }
});
