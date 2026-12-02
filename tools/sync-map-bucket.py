"""Mirror the latest private Rice map dataset revision to its companion bucket."""

from pathlib import Path
from tempfile import TemporaryDirectory

from huggingface_hub import BucketFile, HfApi, RepoFile, hf_hub_download

DATASET = "michaelmcneil/rice-open-campus-map"
BUCKET = "michaelmcneil/rice-open-campus-map-bucket"


def bucket_files(api):
    return {
        entry.path: entry
        for entry in api.list_bucket_tree(BUCKET, recursive=True)
        if isinstance(entry, BucketFile)
    }


def differences(api, source, target, inline):
    changed = {
        path
        for path, entry in source.items()
        if path not in target
        or entry.size != target[path].size
        or (entry.xet_hash and entry.xet_hash != target[path].xet_hash)
    }
    with TemporaryDirectory() as directory:
        downloads = [
            (target[path], Path(directory) / str(index))
            for index, path in enumerate(inline)
            if path not in changed
        ]
        if downloads:
            api.download_bucket_files(BUCKET, downloads, raise_on_missing_files=True)
        for entry, local in downloads:
            if local.read_bytes() != inline[entry.path]:
                changed.add(entry.path)
    return changed


def mirror(api):
    info = api.dataset_info(DATASET, revision="main")
    if not info.sha or not info.private or not api.bucket_info(BUCKET).private:
        raise RuntimeError("Expected a revision from the private dataset and a private bucket")
    source = {
        entry.path: entry
        for entry in api.list_repo_tree(
            DATASET, repo_type="dataset", revision=info.sha, recursive=True
        )
        if isinstance(entry, RepoFile)
    }
    if not source:
        raise RuntimeError("Refusing to mirror an empty dataset")
    inline = {
        path: Path(hf_hub_download(DATASET, path, repo_type="dataset", revision=info.sha)).read_bytes()
        for path, entry in source.items()
        if not entry.xet_hash
    }
    target = bucket_files(api)
    changed = differences(api, source, target, inline)
    extra = target.keys() - source.keys()
    if changed:
        api.batch_bucket_files(
            BUCKET,
            add=[(inline[path], path) for path in sorted(changed & inline.keys())],
            copy=[
                ("dataset", DATASET, source[path].xet_hash, path)
                for path in sorted(changed - inline.keys())
            ],
        )
    if extra:
        api.batch_bucket_files(BUCKET, delete=sorted(extra))

    verified = bucket_files(api)
    if verified.keys() != source.keys() or differences(api, source, verified, inline):
        raise RuntimeError(f"Bucket verification failed for dataset revision {info.sha}")
    print(f"Verified {len(source)} files at {info.sha}: {len(changed)} updated, {len(extra)} removed")


if __name__ == "__main__":
    mirror(HfApi())
