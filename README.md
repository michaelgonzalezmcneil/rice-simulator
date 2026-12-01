# Rice Simulator

A walkable, stylized 3D slice of Rice University in your browser. Spawn at the Sallyport, walk across the Academic Quad to Fondren Library, or ride a timed seven-gate bike loop. The game loads directly into campus.

Plain JavaScript and Three.js handle rendering, movement, and the bike trial. Python tools serve the game locally and prepare the OpenStreetMap data. The visual approach was inspired by [Stanford Simulator](https://github.com/matthewyuart/stanford-simulator).

## Run it

[Play Rice Simulator on GitHub Pages](https://michaelgonzalezmcneil.github.io/rice-simulator/).

```sh
python3 tools/serve.py
```

Open [http://127.0.0.1:8784/](http://127.0.0.1:8784/) in a browser with WebGL 2. The server binds to your machine only and uses Python's standard library. Pass a different port as an argument if needed. You can also open the bundled `index.html` directly in your browser.

## Controls

| Input | Action |
| --- | --- |
| WASD or arrow keys | Walk, or pedal and steer on a bike |
| Drag the scene | Orbit the camera |
| Shift | Sprint on foot |
| Space | Brake on the bike |
| E | Mount a nearby bike or dismount |
| R | Start or retry the bike loop |
| Esc | Return to the Sallyport |

Pedal to start the timer and pass all seven gates in order. Your personal best is stored in your browser for the address you play on, when storage is available.

## Layout

| Path | Purpose |
| --- | --- |
| `src/game.js` | Input, movement, camera, minimap, and time trial |
| `src/world.js` | Campus geometry, collision, character, and bicycle |
| `src/atmosphere.js` | Sky, fog, daylight, and shadows |
| `src/campus.json` | Projected OpenStreetMap buildings, paths, and green spaces |
| `src/template.html`, `src/style.css` | Game HUD and controls |
| `tools/serve.py`, `tools/build_campus.py` | Python server and map converter |
| `build.mjs`, `index.html` | JavaScript bundler and standalone browser build |

## Build and publish

```sh
npm ci
npm run build
python3 tools/serve.py
```

esbuild bundles the JavaScript and Three.js. The build script embeds that bundle and the CSS in `index.html`. GitHub Pages serves the bundled file from the root of the `main` branch. After changing the source, rebuild and commit the updated `index.html` with your changes to publish them. Timing and personal bests run in the browser.

After editing the game, reload and check that you spawn at the Sallyport, can walk through the arch, and can finish the bike loop. Reload again to verify your best time persists.

## Map data and credits

The bundled map uses a rotated local projection of [OpenStreetMap](https://www.openstreetmap.org/copyright) data, © OpenStreetMap contributors, under the ODbL. The terrain is flat, the landmarks are stylized, and the bike route is fictional. This is an unofficial campus game.

To refresh the map, download an [OSM XML extract for the campus area](https://api.openstreetmap.org/api/0.6/map?bbox=-95.4015,29.7166,-95.3974,29.7206), then run:

```sh
python3 tools/build_campus.py rice.osm src/campus.json
npm run build
```
