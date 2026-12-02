import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mapXZ } from './map-frame.mjs';

function point(x, y, z) {
  const [east, south] = mapXZ(x, z);
  return new THREE.Vector3(east, y, south);
}

const loader = new GLTFLoader();
const load = async path => (await loader.loadAsync('/release/' + path)).scene;

window.reviewMap = {
  async verify(path, expectedBounds) {
    const scene = await load(path);
    const box = new THREE.Box3().setFromObject(scene);
    const actual = [...box.min.toArray(), ...box.max.toArray()];
    if (!actual.every((value, i) => Number.isFinite(value) && Math.abs(value - expectedBounds[i]) < 0.001)) {
      throw new Error('Round-trip bounds mismatch for ' + path);
    }
    let meshes = 0;
    scene.traverse(object => {
      if (object.position.lengthSq() !== 0 || !object.quaternion.equals(new THREE.Quaternion()) ||
          !object.scale.equals(new THREE.Vector3(1, 1, 1))) {
        throw new Error('Non-identity node transform in ' + path);
      }
      if (object.isMesh) meshes++;
    });
    if (!meshes) throw new Error('No meshes in ' + path);
    return meshes;
  },
  async checkLandmarks(destinations, lovettPath, originY) {
    const [terrain, lovett] = await Promise.all([load('ground/terrain.glb'), load(lovettPath)]);
    terrain.updateMatrixWorld(true);
    lovett.updateMatrixWorld(true);
    for (const { name, x, z } of destinations) {
      const ray = new THREE.Raycaster(new THREE.Vector3(x, 50, z), new THREE.Vector3(0, -1, 0), 0, 100);
      if (!ray.intersectObject(terrain, true).length) throw new Error('No terrain under ' + name);
    }
    const originHit = new THREE.Raycaster(new THREE.Vector3(0, 50, 0), new THREE.Vector3(0, -1, 0))
      .intersectObject(terrain, true)[0];
    if (!originHit || Math.abs(originHit.point.y) > 0.001) throw new Error('Quad origin is above or below terrain');
    const entrance = point(-12, 1.5 - originY, 0);
    const exit = point(12, 1.5 - originY, 0);
    const sallyport = new THREE.Raycaster(entrance, exit.clone().sub(entrance).normalize(), 0, entrance.distanceTo(exit));
    if (sallyport.intersectObject(lovett, true).length) throw new Error('Sallyport passage is obstructed');
  },
  async checkStadium(path, checks) {
    const stadium = await load(path);
    stadium.updateMatrixWorld(true);
    for(const [x,y,z] of checks){
      const origin = point(x,y+.22,z);
      const hit = new THREE.Raycaster(origin,new THREE.Vector3(0,-1,0),0,.44)
        .intersectObject(stadium,true)[0];
      if(!hit || Math.abs(hit.point.y-y)>.004) throw new Error('Stadium visible surface does not match the gameplay height at '+x+', '+z);
    }
  },
  async render(paths, view) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xc8deec);
    scene.add(...await Promise.all(paths.map(load)));
    scene.add(new THREE.HemisphereLight(0xffffff, 0x9a8d77, 2.6));
    const light = new THREE.DirectionalLight(0xffe8ca, 2.5);
    light.position.set(-160, 300, 180);
    scene.add(light);
    const credit = document.createElement('div');
    credit.textContent = 'Rice Open Campus Map · © OpenStreetMap contributors · ODbL 1.0 · USGS 3DEP';
    credit.style.cssText = 'position:absolute;bottom:12px;right:12px;background:#fff;padding:8px 12px;font:14px system-ui';

    const camera = new THREE.PerspectiveCamera(44, innerWidth / innerHeight, 0.1, 6000);
    if (typeof view === 'object') {
      camera.fov = view.fov;
      camera.updateProjectionMatrix();
      camera.position.copy(point(...view.position));
      camera.lookAt(point(...view.target));
    } else if (view === 'quad') {
      camera.position.copy(point(-97, 76, 125));
      camera.lookAt(point(84, 4, 0));
    } else {
      camera.position.copy(point(-220, 1300, 1230));
      camera.lookAt(point(475, 0, 32));
    }
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(innerWidth, innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    document.body.replaceChildren(renderer.domElement, credit);
    renderer.render(scene, camera);
    const gl = renderer.getContext();
    const error = gl.getError();
    if (gl.isContextLost() || error !== gl.NO_ERROR) {
      throw new Error('WebGL failed while rendering ' + (view.id ?? view) + ': ' + error);
    }
    // Give the browser time to present the canvas before taking a screenshot.
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }
};
