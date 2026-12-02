# Rice Simulator

Explore Rice University’s main Houston campus in your browser. Walk or ride from the Sallyport to all 12 residential colleges, across the Academic Quad, and west to Rice Stadium. The original seven-gate Quad scooter loop starts with R. The opening menu looks over Lovett Hall with lighting based on Houston time. Choose **Play** to start at the Sallyport, or **Customize character** to preview and save a name, body, top and colors locally in your browser. **Explore the world** opens the Stanford Simulator campus directory.

Plain JavaScript and Three.js handle rendering, movement, and the scooter trial. Python tools serve the game locally and prepare the OpenStreetMap and terrain data. The visual approach was inspired by [Stanford Simulator](https://github.com/matthewyuart/stanford-simulator).

## Run it

[Play Rice Simulator on GitHub Pages](https://michaelgonzalezmcneil.github.io/rice-simulator/).

```sh
python3 tools/serve.py
```

Open [http://127.0.0.1:8784/](http://127.0.0.1:8784/) in a browser with WebGL 2. The server binds to your machine only and uses Python's standard library. Pass a different port as an argument if needed. You can also open the bundled `index.html` directly in your browser.

## Controls

| Input | Action |
| --- | --- |
| WASD or arrow keys | Walk, or accelerate and steer on a scooter |
| Drag the scene | Orbit the camera |
| Shift | Sprint on foot |
| Space | Brake on the scooter |
| E | Mount a nearby scooter or dismount |
| R | Start or retry the scooter loop |
| Esc | Return to the Sallyport |

Choose a college or landmark under **Travel to** to jump to its exterior, with your scooter beside you if you arrive on foot. **Whole campus** switches the nearby map to a campus overview.

Accelerate to start the timer and pass all seven gates in order. Your personal best is stored in your browser for the address you play on, when storage is available.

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

esbuild bundles the JavaScript and Three.js. The build script embeds that bundle and the CSS in `index.html`. GitHub Pages serves the bundled file from the root of the `main` branch. After changing the source, rebuild and commit the updated `index.html` with your changes to publish them. Timing and personal bests run in the browser.

After editing the game, reload and check that you spawn at the Sallyport, can walk through the arch, and can finish the scooter loop. Reload again to verify your best time persists.

## Map data and credits

The bundled map uses a rotated local projection of [OpenStreetMap](https://www.openstreetmap.org/copyright) data, © OpenStreetMap contributors, under the ODbL. Ground elevation comes from the [2024 USGS Houston LiDAR-derived DEM](https://www.fisheries.noaa.gov/inport/item/79717). The boundary, paths and building footprints follow OpenStreetMap. College visits are outdoors, with stylized façades and signs. Beyond the Quad, mapped trees are supplemented by procedural planting along walks. The scooter route is fictional. This is an unofficial campus game.

This build uses the supplied December 2, 2026 `map.osm` export (SHA-256 `78a8935d58ce980cdc88a716a52eb59b18de8d0c95926cdd281a8b981359d168`). Mapped tree rows guide canopy placement, and tagged surfaces distinguish asphalt, concrete, pavers, wood, and gravel. Roof pitch, crown spacing, and rack dimensions are visual estimates.

To refresh the map, download an [OSM XML extract for the campus area](https://api.openstreetmap.org/api/0.6/map?bbox=-95.41802,29.70919,-95.39309,29.72358), then run:

```sh
uv run --with 'shapely>=2.1' python tools/build_campus.py map.osm src/campus.json
npm run build
```


To rebuild the terrain grid, use Python with Rasterio and the USGS Houston 1-meter DEM tiles x26y329 and x26y330. The converter reads the needed portions of the remote GeoTIFFs using HTTP range requests.

```sh
base=https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/TX_Houston_B24/TIFF
uv run --with rasterio python tools/build_terrain.py src/terrain.json \
  "$base/USGS_1M_15_x26y329_TX_Houston_B24.tif" \
  "$base/USGS_1M_15_x26y330_TX_Houston_B24.tif"
npm run build
```

The residential college directory follows [Rice Student Life](https://studentlife.rice.edu/dou/departments/residential-colleges), including Chao and the relocated Lovett College. Main Street Residence is separate from the residential colleges.

### Landmark and canopy sources

Rice’s printable campus map establishes the Lovett Hall–Academic Quad–Fondren Library layout. The 2024 redesign photographs guide the open central lawn, ceremonial paving, and smaller plantings. [Campus map](https://www.rice.edu/campus-maps) · [Academic Quad references](https://www.rice.edu/quad)

The landmark build uses above-ground returns from the public USGS Texas Coastal 2018 point cloud. The Python fitter estimates roof heights relative to nearby ground returns, fits stepped areas of the library roof, and identifies 90 approximate canopy crowns around the modeled Quad and its perimeter. Crown centers approximate tree locations. Nine smaller trees represent later planting. The arches, masonry, windows and branches are modeled details. The resulting parameters are bundled into the game at build time. [USGS point cloud metadata](https://usgs-lidar-public.s3.amazonaws.com/TX_Coastal_B1_2018/ept.json) · [Lovett Hall architectural photographs](https://homepages.bluffton.edu/~sullivanm/texas/houston/riceadmin/goodhue.html) · [Fondren facade photograph](https://indico.cern.ch/event/844493/attachments/1899685/3140096/fondren_library.jpg)
