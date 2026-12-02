import { Group, Matrix4 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import terrain from 'rice-quad:terrain';
import paths from 'rice-quad:paths';
import lovett from 'rice-quad:lovett';
import fondren from 'rice-quad:fondren';
import frame from 'rice-quad:frame';
import { elevation } from './terrain.js';

export async function loadReleasedQuad() {
  const { x, z, eastX, southX, eastZ, southZ } = frame;
  const loader = new GLTFLoader();
  const layers = await Promise.all([terrain, paths, lovett, fondren].map(bytes =>
    loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')
  ));
  // Bring the UTM export into the existing movement, collision and minimap frame.
  // Keep the matrix intact because the two horizontal axes include a reflection.
  const quad = new Group();
  quad.name = 'Rice Open Campus Map · Academic Quad';
  quad.matrix.makeTranslation(x, elevation(x, z), z).multiply(new Matrix4().set(
    eastX, 0, eastZ, 0,
    0, 1, 0, 0,
    southX, 0, southZ, 0,
    0, 0, 0, 1
  ).invert());
  quad.matrixAutoUpdate = false;
  for (const { scene } of layers) {
    scene.traverse(object => {
      if (object.isMesh) object.receiveShadow = true;
    });
    quad.add(scene);
  }
  return quad;
}
