"""Publish the approved files of a pinned Rice map release to its public dataset."""

import hashlib
import json
from pathlib import Path
import re
from urllib.parse import unquote, urlsplit

from huggingface_hub import (
    CommitOperationAdd, CommitOperationDelete, HfApi, RepoFile, hf_hub_download, snapshot_download,
)

SOURCE = "michaelmcneil/rice-open-campus-map"
PUBLIC = "michaelmcneil/ricesimulator"
HUB_FILES = {".gitattributes"}
BUILDING_PATH = re.compile(r"buildings/(?:b[0-9]+-[a-z0-9-]+|lovett-hall)\.glb")
LAYER_MODELS = {
    "ground/ground-bundle.glb",
    "ground/patches/academic-quad-paths.glb",
    "ground/patches/academic-quad-terrain.glb",
    "ground/terrain.glb",
    "vegetation/trees.glb",
}
REQUIRED_FILES = {
    "ATTRIBUTION.txt", "CHANGELOG.md", "DbCL-1.0.txt", "LICENCE.txt",
    "NOTICE.txt", "ODbL-1.0.txt", "README.md",
    "ground/surfaces.json",
    "images/academic-quad-walk.png", "images/academic-quad.png",
    "images/campus-overview.png", "images/fondren-walk.png",
    "images/lovett-approach-walk.png", "images/rice-stadium.png",
    "images/sallyport-walk.png",
    "metadata/buildings.json", "metadata/frame.json",
    "metadata/layers.json", "metadata/release.json",
    "scripts/load-campus.mjs",
    "sources/field-guide.tsv", "sources/sources.tsv",
    "toolkit/rice.json", "vegetation/lawns.json", "vegetation/trees.csv",
}
PREVIEW_FILES = {
    "images/campus-flyover.mp4",
    "preview/academic-quad.glb",
    "preview/rice-campus.glb",
    "sources/preview-building-labels.tsv",
    "sources/stanford-vegetation/ATTRIBUTION.txt",
    "sources/stanford-vegetation/LICENCE.txt",
    "sources/stanford-vegetation/NOTICE.txt",
}
OPTIONAL_FILES = PREVIEW_FILES | {
    "images/hermann-park.png", "images/rice-village.png",
    "sources/naip/rice-campus-naip-2024.json", "sources/naip/rice-campus-naip-2024.tif",
}


def files_at(api, repo, revision):
    return {
        entry.path: entry for entry in api.list_repo_tree(
            repo, repo_type="dataset", revision=revision, recursive=True
        ) if isinstance(entry, RepoFile)
    }


def release_files(source, load_json):
    buildings = load_json("metadata/buildings.json")
    layers = load_json("metadata/layers.json")
    release = load_json("metadata/release.json")
    building_paths = {record["path"] for record in buildings}
    layer_paths = {record["path"] for record in layers}
    if (
        release["name"] != "Rice Open Campus Map"
        or not building_paths
        or len(building_paths) != len(buildings) or len(buildings) != release["buildingFiles"]
        or not all(BUILDING_PATH.fullmatch(path) for path in building_paths)
        or layer_paths != LAYER_MODELS or len(layer_paths) != len(layers)
        or release["glbFiles"] != len(buildings) + len(layers)
    ):
        raise RuntimeError("Unexpected Rice map release manifest")
    selected = REQUIRED_FILES | building_paths | layer_paths | (OPTIONAL_FILES & source.keys())
    if selected & PREVIEW_FILES and (missing_preview := PREVIEW_FILES - selected):
        raise RuntimeError(f"Incomplete campus preview: {sorted(missing_preview)}")
    if missing := selected - source.keys():
        raise RuntimeError(f"Missing Rice release files: {sorted(missing)}")
    for record in buildings + layers:
        entry = source[record["path"]]
        if entry.size != record["bytes"] or (entry.lfs and entry.lfs.sha256 != record["sha256"]):
            raise RuntimeError(f"Model differs from release manifest: {entry.path}")
    return selected


def public_readme(text, selected):
    text = re.sub(r"^The \[private companion bucket\].*\n\n", "", text, flags=re.MULTILINE)
    text = text.replace("https://michaelgonzalezmcneil.github.io/rice-simulator/", "https://ricesimulator.com/")
    text = text.replace(
        "[USGS NAIP archive](https://doi.org/10.5066/F7QN651G)",
        "[USDA NAIP catalog](https://catalog.data.gov/dataset/national-agriculture-imagery-program-naip-imagery)",
    )
    for target in re.findall(r"\]\(([^)]+)\)", text):
        url = urlsplit(target)
        if not url.scheme and not url.netloc and url.path and unquote(url.path) not in selected:
            raise RuntimeError(f"Public README links to an unreleased file: {target}")
    return text.encode("utf-8")


def fingerprint(entry):
    if entry.lfs:
        return entry.size, entry.lfs.sha256
    return entry.size, entry.blob_id


def publish(api):
    source_info = api.dataset_info(SOURCE, revision="main")
    public_info = api.dataset_info(PUBLIC, revision="main")
    if not source_info.private or public_info.private or not source_info.sha or not public_info.sha:
        raise RuntimeError("Expected a pinned private source and a public destination")

    def download(path):
        return Path(hf_hub_download(SOURCE, path, repo_type="dataset", revision=source_info.sha))

    source = files_at(api, SOURCE, source_info.sha)
    selected = release_files(source, lambda path: json.loads(download(path).read_bytes()))
    readme = public_readme(download("README.md").read_text(encoding="utf-8"), selected)
    expected = {path: fingerprint(source[path]) for path in selected}
    expected["README.md"] = (
        len(readme), hashlib.sha1(f"blob {len(readme)}\0".encode() + readme).hexdigest()
    )

    public = files_at(api, PUBLIC, public_info.sha)
    extra = public.keys() - selected - HUB_FILES
    if missing_preview := extra & PREVIEW_FILES:
        raise RuntimeError(f"Release would remove published campus preview files: {sorted(missing_preview)}")
    unknown = {
        path for path in extra
        if path not in OPTIONAL_FILES and not BUILDING_PATH.fullmatch(path)
    }
    if unknown:
        raise RuntimeError(f"Unexpected files in public dataset: {sorted(unknown)}")
    changed = {path for path in selected if path not in public or fingerprint(public[path]) != expected[path]}
    revision = public_info.sha
    if changed or extra:
        assets = sorted(changed - {"README.md"})
        operations = []
        if assets:
            local = Path(snapshot_download(
                SOURCE, repo_type="dataset", revision=source_info.sha, allow_patterns=assets,
            ))
            operations.extend(CommitOperationAdd(path_in_repo=path, path_or_fileobj=local / path) for path in assets)
        if "README.md" in changed:
            operations.append(CommitOperationAdd(path_in_repo="README.md", path_or_fileobj=readme))
        operations.extend(CommitOperationDelete(path) for path in sorted(extra))
        commit = api.create_commit(
            repo_id=PUBLIC, repo_type="dataset", revision="main",
            parent_commit=public_info.sha, operations=operations,
            commit_message="Sync the public Rice Open Campus Map release",
            commit_description=f"Published release files from {SOURCE}@{source_info.sha}.",
        )
        revision = commit.oid

    anonymous = HfApi(token=False)
    live = anonymous.dataset_info(PUBLIC, revision="main")
    verified = files_at(anonymous, PUBLIC, live.sha)
    if live.private or live.sha != revision or {
        path: fingerprint(entry) for path, entry in verified.items() if path not in HUB_FILES
    } != expected:
        raise RuntimeError(f"Public verification failed for {revision}")
    print(f"Verified {len(selected)} public release files at {revision} from {source_info.sha}: "
          f"{len(changed)} updated, {len(extra)} removed, {len(source.keys() - selected - HUB_FILES)} skipped")


if __name__ == "__main__":
    publish(HfApi())
