---
pretty_name: Rice Open Campus Map
license: odbl
viewer: false
tags:
- geospatial
- 3d
- gltf
- simulation
---

# Rice Open Campus Map 0.1.0

[Play Rice Simulator in your browser](https://michaelgonzalezmcneil.github.io/rice-simulator/)

![Aerial view of the Rice campus rendered from the released GLBs](images/campus-overview.png)

An unofficial, stylized 3D map of Rice University's main campus<!-- HERMANN_COVERAGE --> and the nearby Rice Village retail district in Houston, Texas. The release includes building exteriors, ground and vegetation, and outdoor destinations for all 12 residential colleges. Download the parts you want and load them together in one metre-scale scene.

Built from Rice Simulator with AI-assisted development. OpenStreetMap supplies building footprints and mapped paths. Public USGS LiDAR-derived data supplies terrain and informs select landmark and canopy details. Some trees are placed procedurally. [Source manifest](sources/sources.tsv)

![Lovett Hall and the Academic Quad rendered from the released GLBs](images/academic-quad.png)

The simulator’s **Quad photo walk** visits four exterior viewpoints from Lovett Hall to Fondren. Its **Travel to** menu has a distinct approach for each of the 12 residential colleges. The source ledger records which details came from measured data, which were modeled from visual references, and which photographs appear in the simulator. [Landmark and college source records](sources/field-guide.tsv)

[Lovett Hall approach](images/lovett-approach-walk.png) · [Center of the Academic Quad](images/academic-quad-walk.png)

![View through the Sallyport rendered from the released GLBs](images/sallyport-walk.png)

![Approach to Fondren Library and the pergolas rendered from the released GLBs](images/fondren-walk.png)

![Rice Stadium bowl and field rendered from the released GLBs](images/rice-stadium.png)

Rice Stadium includes the pre-Gateway bowl, field, press box and entrance approach. The [landmark source ledger](sources/field-guide.tsv) records which features come from Rice Athletics references. The sightseeing ramps are authored for the simulator.

![Rice Village viewed from above, rendered from the released GLBs](images/rice-village.png)

Rice Village covers the retail core around Kelvin Drive, Amherst Street, Morningside Drive, Kirby Drive, and University Boulevard, plus connecting streets toward campus. OpenStreetMap supplies footprints and street and sidewalk layouts. Where mapped road tags indicate sidewalks without separate geometry, their alignment is estimated from the road centerline. Storefront glazing, awnings, and untagged heights are stylized. [Rice Village district reference](https://rice-village.com/directions/)

<!-- HERMANN_START -->
![Hermann Park and McGovern Lake rendered from the released GLBs](images/hermann-park.png)

Hermann Park includes mapped paths, building footprints, gardens, park grounds, and McGovern Lake with its mapped islands. The Houston Zoo area uses available exterior footprints. Buildings, gardens, and vegetation are generalized. Ground elevations come from the same USGS DEM as the campus.
<!-- HERMANN_END -->

## Campus map, GIS and field photography

Use [Rice University’s official campus map](https://www.rice.edu/campus-maps) to reconcile building names and check recent campus changes. It links to interactive and printable maps.

Request a dated GIS export from Rice Facilities or Fondren Library with building outlines and stable building IDs, sidewalks, plazas, entrances, and planting beds. Ask for the coordinate reference system and redistribution terms. Keep each export date so changes can be tracked across releases. The export is pending.

### Our own ground-level photos

Collect original photos to verify façades, entrances, paths, plazas, and planting beds. Record the capture date, location, viewing direction, and photographer or reuse terms for each image. First-party photo collection is pending.

## Campus Toolkit

[Download the Campus Toolkit v1 JSON](toolkit/rice.json). Save it as `data/rice.json` in your copy of Campus Toolkit and open its browser viewer with `?data=rice`. The JSON includes mapped building footprints, paths, ground cover, trees and an 8 m elevation grid referenced to [the Academic Quad origin](metadata/frame.json). The viewer uses the footprints to generate simple buildings. The GLBs carry the detailed Rice models.

## Files

<!-- FILE_TABLE -->

Load `ground/terrain.glb` for elevations and terrain colors, and `ground/ground-bundle.glb` for roads, paths, and modeled public-space details. Lawns, courts, water and other mapped surfaces are represented through terrain colors and outline data. The Academic Quad patches are smaller extracts of terrain tiles and path batches. Use either the patches or their full counterparts to avoid drawing overlapping layers. Trees are available as a campus-wide GLB and as placement data.

## Campus aerial imagery

The October 20, 2024 USDA NAIP reference crop covers Rice University's main campus at 0.6 m per pixel. The four-band GeoTIFF contains red, green, blue, and near-infrared imagery in the same UTM projection as the 3D map (EPSG:32615). Use it to compare paving, lawns, courts, parking, canopy, and building footprints with the modeled layers and the 2018 LiDAR. The crop is public domain. [Scene provenance, bounds, and checksum](sources/naip/rice-campus-naip-2024.json) · [USGS NAIP archive](https://doi.org/10.5066/F7QN651G)

## Import the GLBs

Start with `ground/terrain.glb`, `ground/ground-bundle.glb`, `vegetation/trees.glb`, and any files from `buildings/`. Use one common root with default transforms. The same GLBs work with the import workflows below. The tree file contains mesh geometry, so it can be imported directly.

### Three.js

Serve the dataset over HTTP and set `baseURL` to its root, including the trailing slash. This example assumes you already have a Three.js `scene` with lighting and a bundler or import map that resolves Three.js imports.

```js
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const baseURL = new URL('/rice-open-campus-map/', window.location.origin);
const loader = new GLTFLoader();
const paths = [
  'ground/terrain.glb',
  'ground/ground-bundle.glb',
  'vegetation/trees.glb',
  'buildings/lovett-hall.glb',
];

for (const path of paths) {
  const asset = await loader.loadAsync(new URL(path, baseURL).href);
  scene.add(asset.scene);
}
```

The Rice files load with `GLTFLoader` alone. For a full campus view, use the building paths in [buildings.json](metadata/buildings.json). A reusable [Three.js loader helper](scripts/load-campus.mjs) is also included.

### Unity

Install Unity glTFast (`com.unity.cloud.gltfast`) and copy the GLBs into the project's `Assets/` directory. Drag the imported prefabs into one scene and reset their root transforms so their positions and rotations are zero and their scales are one. glTFast handles the coordinate conversion. [Unity glTFast editor import](https://docs.unity3d.com/Packages/com.unity.cloud.gltfast@6.0/manual/ImportEditor.html)

### Godot 4

Copy the GLBs into the project under `res://`. Godot imports each as a 3D scene. Instantiate the scenes under one `Node3D` and leave the instances at their default transforms. Use `vegetation/trees.glb` as a regular scene. [Godot 3D scene import](https://docs.godotengine.org/en/4.0/tutorials/assets_pipeline/importing_scenes.html)

### Unreal Engine

Use Interchange's **File → Import Into Level** for the GLBs. Use consistent import settings across all layers and keep each imported scene at the same level origin. Unreal uses Z-up coordinates and centimetres. Keep the import scale at its default so the importer handles the conversion. [Unreal Interchange import guide](https://dev.epicgames.com/documentation/en-us/unreal-engine/importing-assets-using-interchange-in-unreal-engine)

## Coordinate frame and Blender

All GLBs use the same ground-level origin at the center of Rice’s modeled Academic Quad lawn. Import them with default transforms and leave each asset at the origin. For the base campus, use the full terrain and ground bundle. The Academic Quad patches are alternative extracts of those layers.

- **glTF axes:** +X UTM grid east, +Y up, +Z grid south (−Z grid north). Units are metres.
- **Projection:** WGS 84 / UTM zone 15N (EPSG:32615), with NAVD88 elevations (EPSG:5703). For UTM easting `E`, northing `N`, and NAVD88 elevation `H`, use `x = E − E₀`, `y = H − H₀`, and `z = N₀ − N`.
- **Origin and precision:** <!-- FRAME_DETAILS -->
- **Blender:** Use **File → Import → glTF 2.0**. Blender converts glTF’s Y-up frame to +X grid east, +Y grid north, and +Z up. Keep the imported assets at their default transforms and use a unit scale of 1 for metres.

The coordinates describe the exported model. Building geometry and terrain resolution have the limits listed below. [Exact frame and origin](metadata/frame.json) · [Release and destinations](metadata/release.json)

## Credit and license

> Contains data from the Rice Open Campus Map and © OpenStreetMap contributors, ODbL 1.0.

Credit USGS 3DEP for elevation and LiDAR. The database is available under the [Open Database License 1.0](ODbL-1.0.txt). To the extent the project holds rights in the individual contents, those rights are licensed under the [Database Contents License 1.0](DbCL-1.0.txt). The licenses permit reuse including games, art, film, and research, subject to their terms. [Attribution](ATTRIBUTION.txt) · [License notice](LICENCE.txt)

## Coverage and limits

- Buildings are modeled exteriors. Many façades, roof forms, heights, and plant locations are approximate.
- Building filenames identify entries in this release. Their numeric prefixes are release-local IDs.
- The ground uses a 4 m elevation grid. Surface colors and widths are generalized.
- The GLBs use portable materials. The simulator's masonry shaders, grass tufts, lighting, and fictional scooter course are scene features.
- This project is unofficial and is independent of Rice University.
