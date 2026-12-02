import { isRouteOak } from '../src/route-oaks.mjs';
import { createHash } from 'node:crypto';
import { mkdir, readdir, unlink, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { BufferAttribute, BufferGeometry, Group, Mesh } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { quadOrigin, mapXZ, simulatorXZ } from './map-frame.mjs';
import { treeTileKey } from '../src/tree-tile-grid.mjs';

export async function packTreeTiles(readRelease, placements) {
  const { sha256 } = JSON.parse(await readRelease('metadata/layers.json', 'utf8'))
    .find(layer => layer.path === 'vegetation/trees.glb');
  const bytes = await readRelease('vegetation/trees.glb');
  if (createHash('sha256').update(bytes).digest('hex') !== sha256) {
    throw new Error('Map release checksum mismatch: vegetation/trees.glb');
  }

  const { scene } = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), ''
  );
  const source = [];
  scene.traverse(mesh => { if (mesh.isMesh) source.push(mesh); });

  const [x, z] = quadOrigin;
  const [a, c] = mapXZ(x + 1, z);
  const [b, d] = mapXZ(x, z + 1);
  const determinant = a * d - b * c;
  const tiles = new Map();
  const crownTiles = placements.map(({ crown }) => treeTileKey(Number(crown[0].toFixed(3)), Number(crown[1].toFixed(3))));
  const replacements = new Map();
  for (const [index,{ crown }] of placements.entries()) {
    if (isRouteOak(crown.map(value => Number(value.toFixed(3))))) replacements.set(index,0);
  }
  const crownBuckets = new Map();
  const bucketSize = 16;
  const bucketKey = (x, z) => Math.floor(x / bucketSize) + ',' + Math.floor(z / bucketSize);
  for (const [index, { east, south }] of placements.entries()) {
    const key = bucketKey(east, south);
    if (!crownBuckets.has(key)) crownBuckets.set(key, []);
    crownBuckets.get(key).push(index);
  }

  function canopyTile(east, south) {
    let closest;
    let distance = Infinity;
    for (const dx of [-bucketSize, 0, bucketSize]) {
      for (const dz of [-bucketSize, 0, bucketSize]) {
        for (const index of crownBuckets.get(bucketKey(east + dx, south + dz)) ?? []) {
          const crown = placements[index];
          const delta = (crown.east - east) ** 2 + (crown.south - south) ** 2;
          if (delta < distance) {
            closest = index;
            distance = delta;
          }
        }
      }
    }
    if (closest !== undefined) return crownTiles[closest];
    return treeTileKey(x + (d * east - b * south) / determinant, z + (a * south - c * east) / determinant);
  }

  // The published tree layer concatenates nine indexed trunk/branch pieces per
  // CSV placement, then batches non-indexed icosahedron crowns by leaf material.
  const trunkVertices = 468;
  const trunkIndices = 864;
  const canopyVertices = 240;
  let canopyPieces = 0;
  for (const [materialIndex, mesh] of source.entries()) {
    const { position, normal } = mesh.geometry.attributes;
    const index = mesh.geometry.index;
    const bark = materialIndex === 0;
    const stride = bark ? trunkVertices : canopyVertices;
    if (position.count % stride || (bark
      ? position.count !== placements.length * stride || index?.count !== placements.length * trunkIndices
      : index?.count !== position.count)) {
      throw new Error('Unsupported vegetation geometry layout in the map release');
    }

    for (let first = 0; first < position.count; first += stride) {
      let key;
      if (bark) {
        const owner = first / stride;
        if (replacements.has(owner)) continue;
        key = crownTiles[owner];
      } else {
        let east = 0, south = 0, bottom = Infinity, top = -Infinity;
        for (let vertex = first; vertex < first + stride; vertex++) {
          east += position.getX(vertex);
          south += position.getZ(vertex);
          const y = position.getY(vertex);
          bottom = Math.min(bottom,y);
          top = Math.max(top,y);
        }
        east /= stride;
        south /= stride;
        canopyPieces++;
        // Each source lobe spans 44% of its owner's height. The lobe center is
        // at most 69% of the measured crown radius from the trunk, so height and
        // elliptical distance distinguish nearby trees with overlapping crowns.
        const [x,z] = simulatorXZ(east,south);
        const owner = [...replacements.keys()].find(index => {
          const [cx,cz,height,rx,rz] = placements[index].crown;
          return Math.abs(top-bottom-.44*height) < .001
            && Math.hypot((x-cx)/rx,(z-cz)/rz) <= .691;
        });
        if (owner !== undefined) {
          replacements.set(owner,replacements.get(owner)+1);
          continue;
        }
        key = canopyTile(east,south);
      }

      if (!tiles.has(key)) tiles.set(key, new Map());
      const materials = tiles.get(key);
      if (!materials.has(materialIndex)) materials.set(materialIndex, { positions: [], normals: [], indices: [] });
      const batch = materials.get(materialIndex);
      const base = batch.positions.length / 3;
      batch.positions.push(...position.array.subarray(first * 3, (first + stride) * 3));
      batch.normals.push(...normal.array.subarray(first * 3, (first + stride) * 3));
      const indexStart = bark ? first / stride * trunkIndices : first;
      const count = bark ? trunkIndices : stride;
      for (let i = indexStart; i < indexStart + count; i++) {
        const vertex = index.getX(i) - first;
        if (vertex < 0 || vertex >= stride) throw new Error('A tree primitive crosses source piece boundaries');
        batch.indices.push(base + vertex);
      }
    }
  }
  if (canopyPieces !== placements.length * 8) throw new Error('Unexpected number of canopy pieces in the map release');
  for (const [owner,count] of replacements) {
    if (count !== 8) throw new Error(`Expected eight canopy pieces for route oak ${placements[owner].crown.slice(0,2)}; found ${count}`);
  }

  // The exporter uses FileReader to turn a Blob into the final GLB ArrayBuffer.
  globalThis.FileReader ??= class {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then(result => {
        this.result = result;
        this.onloadend();
      });
    }
  };
  const exporter = new GLTFExporter();
  const directory = 'campus-trees';
  await mkdir(directory, { recursive: true });
  const previous = await readdir(directory);
  const paths = {};
  for (const [key, materials] of tiles) {
    const group = new Group();
    for (const [index, { positions, normals, indices }] of materials) {
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(Float32Array.from(positions), 3));
      geometry.setAttribute('normal', new BufferAttribute(Float32Array.from(normals), 3));
      geometry.setIndex(indices);
      group.add(new Mesh(geometry, source[index].material));
    }
    const glb = await exporter.parseAsync(group, { binary: true });
    const compressed = gzipSync(new Uint8Array(glb));
    const digest = createHash('sha256').update(compressed).digest('hex').slice(0, 12);
    const filename = `${key}-${digest}.glb.gz`;
    await writeFile(`${directory}/${filename}`, compressed);
    paths[key] = filename;
  }
  const kept = new Set(Object.values(paths));
  await Promise.all(previous.filter(name => /^-?\d+_-?\d+-[a-f0-9]{12}\.glb\.gz$/.test(name) && !kept.has(name))
    .map(name => unlink(`${directory}/${name}`)));
  return paths;
}
