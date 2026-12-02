import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** Load released assets into a Three.js scene at their shared origin. */
export async function loadCampus(scene, directory, paths) {
  const base = new URL(directory.replace(/\/?$/, '/'), globalThis.location.href);
  const loader = new GLTFLoader();
  const models = await Promise.all(paths.map(async path => {
    return (await loader.loadAsync(new URL(path, base).href)).scene;
  }));
  scene.add(...models);
  return models;
}
