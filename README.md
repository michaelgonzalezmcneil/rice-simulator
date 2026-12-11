# Rice Simulator

Explore Rice University’s main Houston campus in your browser. Walk or ride from the Sallyport to all 12 residential colleges, across the Academic Quad, and west to Rice Stadium. The original seven-gate Quad scooter loop starts with R. The opening menu looks over Lovett Hall with lighting based on Houston time. Choose **Play** to start at the Sallyport, or **Customize character** to preview and save a name, body, top and colors locally in your browser. **Explore the world** opens the Stanford Simulator campus directory.

Plain JavaScript and Three.js handle rendering, movement, and the scooter trial. Python tools serve the game locally and prepare the OpenStreetMap and terrain data. The visual approach was inspired by [Stanford Simulator](https://github.com/matthewyuart/stanford-simulator).

## Run it

[Play Rice Simulator](https://ricesimulator.com/).

[Download the public Rice Open Campus Map dataset](https://huggingface.co/datasets/michaelmcneil/ricesimulator) for 3D building, terrain, and vegetation assets.

```sh
python3 tools/serve.py
```

Open [http://127.0.0.1:8784/](http://127.0.0.1:8784/) in a browser with WebGL 2. The server binds to your machine only and uses Python's standard library. Pass a different port as an argument if needed. You can also open the bundled `index.html` directly in your browser.

## Controls

| Input | Action |
| --- | --- |
| WASD or arrow keys | Walk, or accelerate and steer on a scooter |
| Move the pointer or scroll over the scene | Orbit the camera with a mouse or trackpad |
| Drag the scene | Orbit the camera on a touchscreen |
| Shift | Sprint on foot |
| Space | Brake on the scooter |
| E | Mount a nearby scooter or dismount |
| R | Start or retry the scooter loop |
| Esc | Return to the Sallyport |

Choose a college or landmark under **Travel to** to jump to its exterior, with your scooter beside you if you arrive on foot. **Whole campus** switches the nearby map to a campus overview.

Select **Quad photo walk** to follow four viewpoints from the Lovett Hall approach through the Sallyport and across the Quad to Fondren. Walk to the next marker or use **Go to viewpoint** to frame the stop. **References** opens photographs and their credits where available. **Sources** lists the map, terrain, and landmark references.

Open **Passport** to track stamps for all 12 residential colleges. Walk, ride, or use **Travel to** to reach a college’s outdoor stop and earn its stamp. The passport saves in your browser. Stamped colleges have check marks on the campus map. Select an unvisited map marker or choose **Set waypoint** beside a college in the passport to see its direction and distance on the map.

Accelerate to start the timer and pass all seven gates in order. The race HUD shows your time at each gate and compares it with the corresponding split from your fastest lap once you have one saved. Existing personal bests still count. Gate comparisons start when you set a new best with splits.

## Layout

| Path | Purpose |
| --- | --- |
| `src/game.js` | Input, movement, camera, minimap, and time trial |
| `src/world.js` | Campus geometry, walkable surfaces, and scooter |
| `src/avatar.js` | Character model, clothing, and articulated walking and riding poses |
| `src/atmosphere.js` | Sky, fog, dusk lighting, and shadows |
| `src/terrain.js`, `src/terrain.json` | Terrain mesh, elevation sampler, and 4-meter campus grid |
| `src/campus.json` | Projected OpenStreetMap buildings, paths, and green spaces |
| `src/template.html`, `src/style.css` | Game HUD and controls |
| `tools/serve.py`, `tools/build_campus.py`, `tools/build_terrain.py` | Python server and map/elevation converters |
| `build.mjs`, `index.html` | JavaScript bundler and standalone browser build |

## Build and publish

```sh
npm ci
npm run build
python3 tools/serve.py
```

To reproduce the deployed map assets, build from the pinned public dataset. This revision includes 2,381 tree placements and their matching tree geometry.

```sh
hf download michaelmcneil/ricesimulator \
  --repo-type dataset --revision f242f57925e38dec160eb171507c6d8998cef006 \
  --include 'metadata/*.json' --include 'buildings/*.glb' \
  --include 'ground/*.glb' --include 'vegetation/trees.csv' \
  --include 'vegetation/trees.glb' --local-dir release
npm run build
```

The pinned revision reproduces the game’s shipped map. The latest public dataset also hosts the interactive 3D preview and updated building inventory.

Set `RICE_MAP_RELEASE` to use an export in another directory. The build embeds the Quad startup scene and tree placements in `index.html` and writes the full terrain, ground details, and building GLBs to `campus-models.glbpack.gz`. The playable campus downloads the compressed archive in the background and switches to the full map when it is ready. Lovett Hall is rendered from simulator geometry in both map modes, including the Sallyport stonework and vault. Trees start with lightweight meshes at the release’s placements. After Play starts and the campus archive settles, the browser fetches nearby tiles of the original tree geometry. Each tile replaces its lightweight trees when ready. Distant tiles are unloaded, and lightweight trees cover missing downloads. Movement, collision, and scooter navigation use the existing simulator data in the same coordinate frame.

Serve `index.html`, `campus-models.glbpack.gz`, and the generated `campus-trees/` directory from the same root. GitHub Pages deploys them from the root of `main`, so commit the generated assets after rebuilding.

After editing the game, reload and check that you spawn at the Sallyport, can walk through the arch, and can finish the scooter loop. Reload again to verify your best time persists.

## Map data and credits

The interface uses Inter and Source Serif 4. Both are embedded in the browser build with their SIL Open Font Licenses.

The bundled map uses a rotated local projection of [OpenStreetMap](https://www.openstreetmap.org/copyright) data, © OpenStreetMap contributors, under the ODbL. Ground elevation comes from the [2024 USGS Houston LiDAR-derived DEM](https://www.fisheries.noaa.gov/inport/item/79717). The boundary, paths and building footprints follow OpenStreetMap. College visits are outdoors, with stylized façades and signs. Beyond the Quad, mapped trees are supplemented by procedural planting along walks. The scooter route is fictional. This is an unofficial campus game.

This build uses the supplied December 2, 2026 `map.osm` export (SHA-256 `78a8935d58ce980cdc88a716a52eb59b18de8d0c95926cdd281a8b981359d168`). Mapped tree rows guide canopy placement, and tagged surfaces distinguish asphalt, concrete, pavers, wood, and gravel. Roof pitch, crown spacing, and rack dimensions are visual estimates.

To refresh the map, download an [OSM XML extract for the campus area](https://api.openstreetmap.org/api/0.6/map?bbox=-95.41802,29.70919,-95.39309,29.72358), then run:

```sh
uv run --with 'shapely>=2.1' python tools/build_campus.py map.osm src/campus.json
npm run build
```

Pass `--rice-village village.osm` to the campus converter to include the Rice Village extension. Its OpenStreetMap map extract uses the bounding box `-95.4202,29.7133,-95.4064,29.7208` in west, south, east, north order.

To rebuild the terrain grid, use Python with Rasterio and the USGS Houston 1-meter DEM tiles x26y329 and x26y330. The converter reads the needed portions of the remote GeoTIFFs using HTTP range requests.

```sh
base=https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/TX_Houston_B24/TIFF
uv run --with rasterio python tools/build_terrain.py src/terrain.json \
  "$base/USGS_1M_15_x26y329_TX_Houston_B24.tif" \
  "$base/USGS_1M_15_x26y330_TX_Houston_B24.tif"
npm run build
```

The residential college directory follows [Rice Student Life](https://studentlife.rice.edu/dou/departments/residential-colleges), including Chao and the relocated Lovett College. Main Street Residence is separate from the residential colleges.

### Rice Stadium

Choose **Travel to → Rice Stadium** for the Gate 1 approach. Follow the ramp to the south concourse overlook and down to the field, or select those viewpoints from **Travel to**. The model uses the pre-Gateway stadium with concrete seating tiers, an elevated press box, floodlights, painted turf and a south scoreboard. The sightseeing ramps are simulator routes. [Rice Athletics facility profile](https://riceowls.com/facilities/rice-stadium/3) · [Rice Gateway project](https://news.rice.edu/news/2025/rice-university-gateway-project-connect-campus-rice-village-modernize-rice-stadium)

### Landmark and canopy sources

The [field guide source records](src/field-guide.json) identify references by viewpoint and explain how they informed the model. The college arrivals mostly use mapped paths. The Hanszen and Martel stops sit in their modeled outdoor courts to show the new Hanszen wing and the rounded forms at Martel. McMurtry Commons, the new architectural details, and landscape furnishings are stylized reconstructions. The dataset packager includes a tabular copy of these records.


Rice’s printable campus map establishes the Lovett Hall–Academic Quad–Fondren Library layout. The 2024 redesign photographs guide the open central lawn, ceremonial paving, and smaller plantings. [Campus map](https://www.rice.edu/campus-maps) · [Academic Quad references](https://www.rice.edu/quad)

The landmark build uses above-ground returns from the public USGS Texas Coastal 2018 point cloud. The Python fitter estimates roof heights relative to nearby ground returns, fits stepped areas of the library roof, and identifies 90 approximate canopy crowns around the modeled Quad and its perimeter. Crown centers approximate tree locations. Nine smaller trees represent later planting. The arches, masonry, windows and branches are modeled details. The resulting parameters are bundled into the game at build time. [USGS point cloud metadata](https://usgs-lidar-public.s3.amazonaws.com/TX_Coastal_B1_2018/ept.json) · [Lovett Hall architectural photographs](https://homepages.bluffton.edu/~sullivanm/texas/houston/riceadmin/goodhue.html) · [Fondren facade photograph](https://indico.cern.ch/event/844493/attachments/1899685/3140096/fondren_library.jpg)

The playable map models live-oak form along the Academic Quad and entrance, the Inner Loop, and the north and south residential colleges. It keeps existing crown centers where available and fills gaps along the entrance and the outer Quad walks with estimated trees. Low, spreading limbs and interlocking crowns are modeled from visual references, not a surveyed tree inventory. The central Quad lawn and Sallyport sightline stay open, as shown in the [2024 Quad photos](https://www.rice.edu/quad). The playable tile packer omits generic geometry at replaced positions so instanced oaks remain when nearby tree tiles load or unload.

The shaded Founders' Court walk follows the mapped north–south service alignment. Its pale aggregate finish refers to [photos of Lovett's east side](https://ricehistorycorner.com/2019/05/01/the-east-side-of-lovett-hall/); the 3.2 m width is an estimate, not a field measurement. The small oak planting rings are simplified from current Quad photos; they do not reproduce the full native planting plan.

Smaller Quad trees use young live-oak forms where species are uncertain; the two rows just inside the Sallyport use bald cypresses, as documented by [Rice News](https://news.rice.edu/news/2024/native-plants-and-trees-add-character-color-rice-quad).

## Hermann Park extension

The map includes Hermann Park across Main Street, with mapped paths, garden and building outlines, and McGovern Lake. To reproduce the extension, start from the converted campus and Rice Village JSON before the park was appended and pass the supplied Hermann Park OSM extract (SHA-256 `4f420b3c3a92920d2319841bcebfc60ad0b295b920e5ea561a4bd453e52fa847`). Include the third DEM tile so the terrain extends east across the park.

```sh
uv run --with 'shapely>=2.1' python tools/build_campus.py campus-before-park.json src/campus.json \
  --base-json --hermann-park hermann-park.osm
base=https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/TX_Houston_B24/TIFF
uv run --with rasterio python tools/build_terrain.py src/terrain.json --campus src/campus.json \
  "$base/USGS_1M_15_x26y329_TX_Houston_B24.tif" \
  "$base/USGS_1M_15_x26y330_TX_Houston_B24.tif" \
  "$base/USGS_1M_15_x27y329_TX_Houston_B24.tif"
```

## Campus Toolkit

The browser game uses the Campus Toolkit grid for footprint lookups. See the [toolkit MIT notice](src/vendor/campus-toolkit/LICENSE).

Run `node tools/package-campus-toolkit.mjs` to generate `release/toolkit/rice.json` from the Rice map. The full dataset packager also generates this file. To explore the map in Campus Toolkit, place the JSON at `data/rice.json` in the toolkit and open its viewer with `?data=rice`.

## Export the map dataset

With Google Chrome installed, build the export and verification pages and run the packager from the repository root.

```sh
npm ci
node tools/build-map-export.mjs
node tools/package-map.mjs
```

The packager creates the Hugging Face dataset under `release/`, validates the GLBs and reloads them in a separate Three.js page. Pass a fresh output directory as the first argument for an independent rebuild.

### Review landmark changes

Identify the building in the map data and record its footprint, height source, and ground-level references in the field guide before editing. Keep LiDAR measurements and details inferred from photos distinct. If a custom model replaces a footprint extrusion, verify only one model occupies the site. Compare rooflines, openings, materials, and ground alignment from the same viewpoint against a source photo you have viewed.

The dataset exports all four photo-walk viewpoints to `images/*-walk.png`. Build the game from that same release with `RICE_MAP_RELEASE`, then run `node tools/check-photo-walk.mjs`. Compare the browser captures in `.map-export/photo-walk/` with the matching dataset images and the field-guide references. For geometry changes, record before and after triangle counts, draw calls, and frame times alongside any details the references could not confirm.


The December 2, 2026 ground-level review used Sullivan’s Founders’ Court and Quad views, Daderot’s Sallyport photo, and Lane’s Fondren frontage photo. Mapped footprints and LiDAR roof measurements guided the models. Window, balustrade, and stone-course dimensions are visual estimates. [Lovett Hall architecture](https://homepages.bluffton.edu/~sullivanm/texas/houston/riceadmin/goodhue.html) · [Sallyport](https://commons.wikimedia.org/wiki/File:Rice_University_-_Sally_Port.JPG) · [Fondren frontage](https://commons.wikimedia.org/wiki/File:Fondren_Library,_Rice_University.JPG)

Lovett Hall, including the Sallyport, went from 12,480 to 16,084 triangles and 17 to 19 exported mesh draws. Fondren went from 3,956 to 4,964 triangles and 12 to 11 mesh draws. Chrome’s median animation-frame interval at spawn was 16.7 ms in both local checks.

The private Hugging Face dataset holds the versioned map release. Its companion bucket provides a file-oriented copy with the same paths. [Dataset](https://huggingface.co/datasets/michaelmcneil/rice-open-campus-map) · [Bucket](https://huggingface.co/buckets/michaelmcneil/rice-open-campus-map-bucket)

Build into a fresh directory so local research files from previous exports stay out of the upload. Once published, the preview models, flyover, label references, and vegetation credits must stay in the private source so public sync can retain them. Install `huggingface_hub==2.1.1` in the Python environment used for the public sync.

```sh
export_dir=$(mktemp -d)
node tools/build-map-export.mjs
node tools/package-map.mjs "$export_dir"
hf upload michaelmcneil/rice-open-campus-map "$export_dir" . --type dataset &&
  python tools/sync-map-public.py
```

The **Sync Rice map releases** GitHub Actions workflow checks the private dataset's `main` branch every 30 minutes. Run it from the Actions tab to sync immediately.

- The bucket job mirrors the private revision and verifies the result. Its `HF_RICE_MAP_SYNC_TOKEN` secret needs read access to the private dataset and write access to the private bucket.
- The public job publishes the map release to [michaelmcneil/ricesimulator](https://huggingface.co/datasets/michaelmcneil/ricesimulator). It checks the release manifests and allowed paths before committing, verifies file fingerprints without authentication, and skips commits when nothing changed. Its `HF_RICE_MAP_PUBLIC_TOKEN` secret needs read access to the private dataset and write access to the public dataset.
