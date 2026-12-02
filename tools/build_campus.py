"""Convert a main-campus OpenStreetMap XML extract into the game's local meters."""

import argparse
import json
import math
from pathlib import Path
import xml.etree.ElementTree as ET

from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import nearest_points, polygonize, unary_union

PATH_TYPES = {"footway", "path", "pedestrian", "service", "cycleway", "steps",
              "residential", "unclassified", "living_street"}
COLLEGES = {
    "Baker": "Baker College Commons", "Brown": "Brown College", "Chao": "Chao College",
    "Duncan": "Duncan College", "Hanszen": "Hanszen Old Wing", "Jones": "Jones College",
    "Lovett": "Lovett College", "Martel": "Martel College", "McMurtry": "McMurtry College",
    "Sid Richardson": "Sid Richardson College", "Wiess": "Wiess College",
    "Will Rice": "Will Rice College Commons",
}


def project(lon, lat):
    east = (float(lon) + 95.39783) * 96600
    north = (float(lat) - 29.71902) * 111000
    return [round(-0.88 * east - 0.475 * north, 2),
            round(0.475 * east - 0.88 * north, 2)]


def tags(element):
    return {tag.get("k"): tag.get("v") for tag in element.findall("tag")}


def coordinates(sequence):
    return [[round(x, 2), round(z, 2)] for x, z in sequence]


def parts(geometry):
    return getattr(geometry, "geoms", [geometry])


def building_height(attributes):
    try:
        if "height" in attributes:
            return float(attributes["height"].removesuffix(" m"))
        return float(attributes.get("building:levels", "3")) * 3.6
    except ValueError:
        return 11


def pitched_roof(polygon, kind):
    """Triangulate clipped cells so concave eaves and courtyards stay open."""
    bounds = polygon.bounds
    rectangle = list(polygon.minimum_rotated_rectangle.exterior.coords)
    a, b = max(zip(rectangle, rectangle[1:]), key=lambda edge: math.dist(*edge))
    dx, dz = b[0]-a[0], b[1]-a[1]
    length = math.hypot(dx, dz)
    widths = [((x-a[0])*dz-(z-a[1])*dx)/length for x,z in rectangle]
    lo, hi = min(widths), max(widths)
    vertices, indices, lookup = [], [], {}
    for x in range(math.floor(bounds[0]), math.ceil(bounds[2]), 3):
        for z in range(math.floor(bounds[1]), math.ceil(bounds[3]), 3):
            cell = polygon.intersection(box(x, z, x+3, z+3))
            for tri in constrained_delaunay_triangles(cell).geoms:
                for u, v in list(tri.exterior.coords)[:3]:
                    across = ((u-a[0])*dz-(v-a[1])*dx)/length
                    depth = min(across-lo, hi-across) if kind == "gabled" else polygon.boundary.distance(Point(u,v))
                    vertex = (round(u,2), round(min(max(depth,0)*.48,5),2), round(v,2))
                    if vertex not in lookup:
                        lookup[vertex] = len(vertices)
                        vertices.append(vertex)
                    indices.append(lookup[vertex])
    return [vertices, indices]


def convert(source):
    root = ET.parse(source).getroot()
    nodes = {n.get("id"): project(n.get("lon"), n.get("lat")) for n in root.findall("node")}
    ways = {w.get("id"): (tags(w), [nodes[n.get("ref")] for n in w.findall("nd")])
            for w in root.findall("way")}
    boundary = next(Polygon(p) for t, p in ways.values()
                    if t.get("name") == "Rice University" and t.get("amenity") == "university")
    data = dict(boundary=coordinates(boundary.exterior.coords[:-1]), buildings=[], paths=[],
                greens=[], grounds=[], trees=[], treeRows=[], fixtures=[], roofs=[], destinations=[])
    footprints = []
    named = {}

    def add_building(attrs, polygon):
        if not boundary.covers(polygon.representative_point()):
            return
        name = attrs.get("name", "")
        shell = coordinates(polygon.exterior.coords[:-1])
        holes = [coordinates(h.coords[:-1]) for h in polygon.interiors]
        data["buildings"].append([name, building_height(attrs), shell, holes])
        roof = attrs.get("roof:shape")
        if roof in ("gabled", "hipped") and name != "Lovett Hall":
            data["roofs"].append([len(data["buildings"])-1, *pitched_roof(polygon, roof)])
        footprints.append(polygon)
        if name and (name not in named or named[name].area < polygon.area):
            named[name] = polygon

    used = set()
    for rel in root.findall("relation"):
        attrs = tags(rel)
        if attrs.get("type") != "multipolygon" or "building" not in attrs:
            continue
        members = [m for m in rel.findall("member") if m.get("ref") in ways]
        rings = {}
        for role in ("outer", "inner"):
            lines = [LineString(ways[m.get("ref")][1]) for m in members if (m.get("role") or "outer") == role]
            rings[role] = unary_union(list(polygonize(lines)))
        if not rings["outer"].is_empty:
            for p in parts(rings["outer"].difference(rings["inner"])):
                if p.geom_type == "Polygon":
                    add_building(attrs, p)
            used.update(m.get("ref") for m in members if m.get("role") == "outer")

    walks = []
    for key, (attrs, points) in ways.items():
        if len(points) < 2:
            continue
        line = LineString(points)
        if not boundary.intersects(line):
            continue
        road = attrs.get("highway")
        if road in PATH_TYPES and attrs.get("area") != "yes":
            for segment in parts(line.intersection(boundary)):
                if segment.geom_type == "LineString" and segment.length > 1:
                    data["paths"].append([road, coordinates(segment.coords), attrs.get("surface", "")])
                    if road in ("footway", "path", "pedestrian"):
                        walks.append(segment)
        elif attrs.get("natural") == "tree_row":
            for segment in parts(line.intersection(boundary)):
                if segment.geom_type == "LineString" and segment.length > 1:
                    data["treeRows"].append(coordinates(segment.coords))
        elif len(points) > 3 and points[0] == points[-1]:
            p = Polygon(points).buffer(0)
            if p.geom_type != "Polygon" or not boundary.covers(p.representative_point()):
                continue
            if "building" in attrs and key not in used and attrs["building"] != "roof":
                add_building(attrs, p)
            elif attrs.get("natural") == "water" or attrs.get("leisure") == "swimming_pool" or attrs.get("amenity") == "fountain":
                data["grounds"].append(["water", coordinates(p.exterior.coords[:-1])])
            elif attrs.get("landuse") == "grass" or attrs.get("leisure") == "garden":
                data["greens"].append(coordinates(p.exterior.coords[:-1]))
            elif attrs.get("leisure") in ("pitch", "track", "stadium") or attrs.get("amenity") == "parking":
                kind = attrs.get("leisure", "parking")
                data["grounds"].append([kind, coordinates(p.exterior.coords[:-1])])
                if attrs.get("name"):
                    named[attrs["name"]] = p

    for node in root.findall("node"):
        xy = nodes[node.get("id")]
        if not boundary.covers(Point(xy)):
            continue
        attrs = tags(node)
        if attrs.get("amenity") in ("bench", "bicycle_parking"):
            data["fixtures"].append([attrs["amenity"], *xy])
        if attrs.get("natural") == "tree":
            data["trees"].append(xy)

    solids = unary_union(footprints)
    # Arrivals must lie on a mapped exterior walk with clearance for player and camera.
    candidates = []
    for walk in walks:
        for i in range(max(1, math.ceil(walk.length / 5))):
            point = walk.interpolate(i * 5)
            if solids.distance(point) > 2.6:
                candidates.append(point)
    places = [(name + " College", key, "college") for name, key in COLLEGES.items()]
    places += [(name, name, "landmark") for name in
               ("Fondren Library", "Duncan Hall", "Moody Center for the Arts", "Brockman Hall for Opera",
                "Rice Stadium", "Reckling Park", "Tudor Fieldhouse and Youngkin Center")]
    for label, key, kind in places:
        building = named[key]
        nearby = [p for p in candidates if building.distance(p) < 65 and not building.contains(p)]
        def score(p):
            return abs(building.distance(p) - 24) + .15 * p.distance(building.centroid)
        arrival = min(nearby, key=score)
        face = nearest_points(arrival, building)[1]
        angle = math.atan2(face.y-arrival.y, face.x-arrival.x)
        data["destinations"].append([label, kind, *coordinates([arrival.coords[0]])[0], round(angle, 4)])
    return data


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    args.output.write_text(json.dumps(convert(args.source), separators=(",", ":"), allow_nan=False) + "\n")
