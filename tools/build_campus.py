"""Convert a Rice campus OpenStreetMap XML extract to local game coordinates."""

import argparse
import json
from pathlib import Path
import xml.etree.ElementTree as ET

PATH_TYPES = {"footway", "path", "pedestrian", "service", "cycleway"}


def project(lon, lat):
    """Rotate the map around the Sallyport and approximate distances in meters."""
    east = (float(lon) + 95.39783) * 96600
    north = (float(lat) - 29.71902) * 111000
    return [round(-0.88 * east - 0.475 * north, 2),
            round(0.475 * east - 0.88 * north, 2)]


def building_height(tags):
    try:
        if "height" in tags:
            return float(tags["height"])
        return float(tags.get("building:levels", "3")) * 4
    except ValueError:
        return 12


def convert(source):
    root = ET.parse(source).getroot()
    nodes = {node.get("id"): project(node.get("lon"), node.get("lat"))
             for node in root.findall("node")}
    data = {"buildings": [], "paths": [], "greens": []}
    for way in root.findall("way"):
        tags = {tag.get("k"): tag.get("v") for tag in way.findall("tag")}
        refs = [node.get("ref") for node in way.findall("nd")]
        if len(refs) < 2 or any(ref not in nodes for ref in refs):
            continue
        points = [nodes[ref] for ref in refs]
        if not any(-75 < x < 272 and -110 < z < 115 for x, z in points):
            continue
        closed = len(points) >= 4 and points[0] == points[-1]
        if "building" in tags and closed:
            data["buildings"].append([tags.get("name", ""), building_height(tags), points[:-1]])
        elif tags.get("highway") in PATH_TYPES and tags.get("area") != "yes":
            data["paths"].append([tags["highway"], points])
        elif closed and (tags.get("landuse") == "grass" or tags.get("leisure") == "garden"):
            data["greens"].append(points[:-1])
    return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="path to an OpenStreetMap XML extract")
    parser.add_argument("output", type=Path, help="path for the generated campus JSON")
    args = parser.parse_args()
    data = convert(args.source)
    args.output.write_text(json.dumps(data, separators=(",", ":"), allow_nan=False), encoding="utf-8")


if __name__ == "__main__":
    main()
