"""Sample USGS lidar DEM GeoTIFF tiles into the simulator's local terrain grid."""

import argparse
import json
from pathlib import Path

import rasterio
from rasterio.warp import transform


X_MIN, X_MAX = -536, 1480
Z_MIN, Z_MAX = -548, 672
STEP = 4


def longitude_latitude(x, z):
    determinant = 0.88 ** 2 + 0.475 ** 2
    east = (-0.88 * x + 0.475 * z) / determinant
    north = (-0.475 * x - 0.88 * z) / determinant
    return -95.39783 + east / 96600, 29.71902 + north / 111000


def build(tiles):
    columns = (X_MAX - X_MIN) // STEP + 1
    rows = (Z_MAX - Z_MIN) // STEP + 1
    lon, lat = zip(*(longitude_latitude(x, z)
                     for z in range(Z_MIN, Z_MAX + 1, STEP)
                     for x in range(X_MIN, X_MAX + 1, STEP)))
    heights = [None] * (columns * rows)
    for tile in tiles:
        with rasterio.open(tile) as dem:
            east, north = transform("EPSG:4326", dem.crs, lon, lat)
            indices = [i for i, (x, y) in enumerate(zip(east, north))
                       if heights[i] is None and dem.bounds.left <= x < dem.bounds.right
                       and dem.bounds.bottom < y <= dem.bounds.top]
            for i, value in zip(indices, dem.sample(((east[i], north[i]) for i in indices), masked=True)):
                if not value.mask[0]:
                    heights[i] = float(value[0])
    if any(value is None for value in heights):
        raise ValueError(f"Tiles leave {heights.count(None)} grid points without elevation")
    origin = heights[(-Z_MIN // STEP) * columns + (-X_MIN // STEP)]
    return {"x": X_MIN, "z": Z_MIN, "step": STEP, "columns": columns, "rows": rows,
            "originMeters": round(origin, 3),
            "centimeters": [round((height - origin) * 100) for height in heights]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("tiles", nargs="+", help="local GeoTIFF paths or URLs")
    args = parser.parse_args()
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
                      CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif"):
        terrain = build(args.tiles)
    args.output.write_text(json.dumps(terrain, separators=(",", ":")) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
