import { finishReleasedPaths } from './route-paving.js';
import { Group, Matrix4 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import terrain from 'rice-quad:terrain';
import paths from 'rice-quad:paths';
import fondren from 'rice-quad:fondren';
import campus from 'rice-quad:campus';
import frame from 'rice-quad:frame';
import { elevation } from './terrain.js';

export const releasedCrowns = campus.crowns;

export function releaseGroup(name) {
  const { x, z, eastX, southX, eastZ, southZ } = frame;
  // Bring the UTM export into the existing movement, collision and minimap frame.
  // Keep the matrix intact because the two horizontal axes include a reflection.
  const group = new Group();
  group.name = name;
  group.matrix.makeTranslation(x, elevation(x, z), z).multiply(new Matrix4().set(
    eastX, 0, eastZ, 0,
    0, 1, 0, 0,
    southX, 0, southZ, 0,
    0, 0, 0, 1
  ).invert());
  group.matrixAutoUpdate = false;
  return group;
}

function addLayer(group, scene) {
  scene.traverse(object => {
    if (object.isMesh) object.receiveShadow = true;
  });
  group.add(scene);
}

export async function loadReleasedQuad(paving) {
  const loader = new GLTFLoader();
  const layers = await Promise.all([terrain, paths, fondren].map(bytes =>
    loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')
  ));
  const quad = releaseGroup('Rice Open Campus Map · Academic Quad');
  for (const { scene } of layers) addLayer(quad, scene);
  finishReleasedPaths(layers[1].scene, paving);
  return quad;
}

export async function loadReleasedCampus(paving, detailedBuildingNames) {
  const response = await fetch(`./campus-models.glbpack.gz?v=${encodeURIComponent(campus.archiveHash)}`, {
    integrity: `sha256-${campus.archiveHash}`
  });
  if (!response.ok || !response.body) throw new Error(`Campus asset download failed (${response.status})`);
  const bytes = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const view = new DataView(bytes);
  const loader = new GLTFLoader();
  const group = releaseGroup('Rice Open Campus Map · Full campus');
  let offset = 0;
  for (let index = 0; index < campus.modelCount; index++) {
    const length = view.getUint32(offset, true);
    offset += 4;
    if (length < 12 || offset + length > bytes.byteLength) throw new Error('Invalid campus model length');
    // The game keeps authored buildings in both map modes.
    if (index !== campus.lovettIndex && !detailedBuildingNames.has(campus.modelNames[index])) {
      const { scene } = await loader.parseAsync(bytes.slice(offset, offset + length), '');
      addLayer(group, scene);
      // The second model is the ground bundle, including the Quad paths.
      if (index === 1) finishReleasedPaths(scene, paving);
    }
    offset += length;
    // Yield between batches so the first playable scene stays responsive.
    if ((index + 1) % 8 === 0) await new Promise(resolve => setTimeout(resolve, 0));
  }
  if (offset !== bytes.byteLength) throw new Error('Unexpected data in campus model archive');
  return group;
}
