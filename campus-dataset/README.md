# Rice Open Campus Map

Dataset scaffold for Rice Simulator, an unofficial 3D map of Rice University's campus.

| Directory | Contents |
| --- | --- |
| `buildings/` | Individual building GLBs |
| `ground/` | Terrain and ground-layer GLBs |
| `images/` | Release previews |
| `metadata/` | Building and layer manifests, coordinate frame, and release metadata |
| `scripts/` | Three.js loader |
| `sources/` | Source provenance |
| `vegetation/` | Tree meshes, placement data, and lawn outlines |

The layers share a metre-scale glTF coordinate frame with +X grid east, +Y up, and +Z grid south. Load the layers at the same scene origin. Serve the dataset over HTTP when using the Three.js loader.

The exported assets are hosted in the private [Hugging Face dataset](https://huggingface.co/datasets/michaelmcneil/rice-open-campus-map) and [companion bucket](https://huggingface.co/buckets/michaelmcneil/rice-open-campus-map-bucket).

See [ATTRIBUTION.txt](ATTRIBUTION.txt) and [LICENCE.txt](LICENCE.txt) for credits and dataset terms.
