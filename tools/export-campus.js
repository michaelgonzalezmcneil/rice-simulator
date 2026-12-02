import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createWorld, nearQuad } from '../src/world.js';
import { elevation } from '../src/terrain.js';
import { stadiumPoint, fieldHeight, stadiumHeight } from '../src/stadium-layout.js';
import terrainData from '../src/terrain.json';
import fieldGuide from '../src/field-guide.json';
import { destinations } from '../src/campus-places.js';
import { frameMetadata, mapXZ, quadOrigin } from './map-frame.mjs';

const originY = elevation(...quadOrigin);

const exporter = new GLTFExporter();
const parent = new THREE.Group();
const layers = { buildings: [] };

function compact(name, meshes) {
  const batches = new Map();
  for (const mesh of meshes) {
    mesh.updateWorldMatrix(true, false);
    const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    // Group only geometries with matching vertex formats.
    const key = [mesh.material.id, !!geometry.index, ...Object.keys(geometry.attributes).sort()].join(':');
    if (!batches.has(key)) batches.set(key, { material: mesh.material, geometries: [] });
    batches.get(key).geometries.push(geometry);
  }
  const group = new THREE.Group();
  group.name = name;
  for (const { material, geometries } of batches.values()) {
    const merged = mergeGeometries(geometries);
    if (!merged) throw new Error('Could not merge meshes in ' + name);
    group.add(new THREE.Mesh(merged, material));
    for (const geometry of geometries) geometry.dispose();
  }
  return group;
}

createWorld(parent, (layer, name, meshes, data) => {
  if (layer === 'buildings') layers.buildings.push(compact(name, meshes));
  else layers[layer] = meshes;
  if (layer === "vegetation") layers.crowns = data;
});

const assets = new Map();
// Keep the published path when the former Abercrombie asset is replaced.
const legacyBuildingSlugs = new Map([
  ['Ralph S. O’Connor Building for Engineering Science', 'abercrombie-engineering-laboratory'],
]);
for (const [i, building] of layers.buildings.entries()) {
  const slug = (legacyBuildingSlugs.get(building.name) ?? (building.name || 'unnamed')).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const id = building.name === 'Lovett Hall' ? 'lovett-hall' : 'b' + String(i + 1).padStart(3, '0') + '-' + slug;
  assets.set('buildings/' + id + '.glb', building);
}

function group(name, objects) {
  const root = new THREE.Group();
  root.name = name;
  for (const object of objects) root.add(object.clone());
  return root;
}

assets.set('ground/terrain.glb', group('Terrain', layers.terrain));
assets.set('ground/ground-bundle.glb', group('Roads, paths and public-space details', layers.paths));
assets.set('vegetation/trees.glb', compact('Trees', layers.vegetation));
assets.set('ground/patches/academic-quad-terrain.glb', group('Quad terrain tiles', layers.terrain.filter(nearQuad)));
assets.set('ground/patches/academic-quad-paths.glb', group('Quad path batches', layers.paths.filter(nearQuad)));

function projectedAsset(source) {
  const root = new THREE.Group();
  root.name = source.name;
  source.updateMatrixWorld(true);
  source.traverse(mesh => {
    if (!mesh.isMesh) return;
    const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    geometry.computeBoundingBox();
    const { x, z } = geometry.boundingBox.getCenter(new THREE.Vector3());
    // Use the local projection Jacobian to carry normals into the new frame.
    const [e, s] = mapXZ(x, z);
    const [ex, sx] = mapXZ(x + 1, z);
    const [ez, sz] = mapXZ(x, z + 1);
    const normalMatrix = new THREE.Matrix3().set(ex - e, 0, ez - e, 0, 1, 0, sx - s, 0, sz - s)
      .invert().transpose();
    geometry.attributes.normal?.applyNormalMatrix(normalMatrix);
    // The map projection reflects the game frame. Keep painted lettering readable.
    const uv = geometry.attributes.uv;
    if (mesh.material?.userData.reflectLettering && uv) {
      for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
    }

    const position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const [east, south] = mapXZ(position.getX(i), position.getZ(i));
      position.setXYZ(i, east, position.getY(i) - originY, south);
    }
    // The simulator's horizontal frame is mirrored relative to the UTM glTF frame.
    // Reverse winding to preserve front faces after the projection.
    if (!geometry.index) geometry.setIndex(Array.from({ length: position.count }, (_, i) => i));
    const index = geometry.index;
    for (let i = 0; i < index.count; i += 3) {
      const second = index.getX(i + 1);
      index.setX(i + 1, index.getX(i + 2));
      index.setX(i + 2, second);
    }
    geometry.computeBoundingBox();
    const transformed = new THREE.Mesh(geometry, mesh.material);
    transformed.name = mesh.name;
    root.add(transformed);
  });
  return root;
}

const bounds = (root) => {
  const box = new THREE.Box3().setFromObject(root);
  return [...box.min.toArray(), ...box.max.toArray()];
};

window.mapAssets = {
  paths: [...assets.keys()],
  crowns: layers.crowns,
  destinations,
  stadiumChecks: [[112,70],[94,70],[70,54],[57,28.5],[25,0]].map(([u,v]) => {
    const [x,z]=stadiumPoint(u,v);
    return [x,stadiumHeight(x,z)-originY,z];
  }),
  stadiumView: {
    position: (()=>{const [x,z]=stadiumPoint(112,137);return [x,85-originY,z];})(),
    target: (()=>{const [x,z]=stadiumPoint(0,0);return [x,fieldHeight-originY,z];})(),
    fov: 48
  },
  walkViews: fieldGuide.quad.map(({ id, title, position: [x,z], target: [tx,tz], aimHeight, fov }) => ({
    id, title, fov, position: [x,elevation(x,z)+1.65-originY,z],
    target: [tx,elevation(tx,tz)+aimHeight-originY,tz]
  })),
  frame: frameMetadata(terrainData.originMeters, originY),
  originY,
  async export(path) {
    const root = projectedAsset(assets.get(path));
    const glb = await exporter.parseAsync(root, { binary: true });
    const bytes = new Uint8Array(glb);
    let raw = '';
    for (let i = 0; i < bytes.length; i += 16384) raw += String.fromCharCode(...bytes.subarray(i, i + 16384));
    const assetBounds = bounds(root);
    for (const mesh of root.children) mesh.geometry.dispose();
    return { base64: btoa(raw), name: root.name, bounds: assetBounds };
  }
};
