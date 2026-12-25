"""Dataset preparation and group-aware 70/15/15 splitter for AegisChat Vision.

Why this exists:
    Images extracted from the same video clip (e.g., RLVS / RWF-2000) differ by
    a few pixels, so SHA-256 deduplication alone would still leak near-identical
    frames across Train and Golden Test sets. Grouping by ``source_group``
    guarantees zero clip leakage between splits.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import random
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageOps, UnidentifiedImageError

ALLOWED_LABELS: tuple[str, ...] = (
    "Safe",
    "Blood_Gore",
    "Weapon_Threat",
    "Fighting_Assault",
)
IMAGE_EXTENSIONS: frozenset[str] = frozenset({".jpg", ".jpeg", ".png", ".webp", ".bmp"})


@dataclass(frozen=True)
class DatasetRecord:
    """Single validated and deduplicated dataset item."""

    filepath: str
    label: str
    sha256: str
    source_group: str


def compute_sha256(file_path: Path) -> str:
    """Return lowercase hex SHA-256 digest of a file."""
    digest = hashlib.sha256()
    with file_path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def is_valid_image(file_path: Path) -> bool:
    """Verify the file can be decoded as a non-empty image after EXIF transpose."""
    if not file_path.is_file() or file_path.stat().st_size == 0:
        return False
    try:
        with Image.open(file_path) as img:
            img = ImageOps.exif_transpose(img)
            img.verify()
        with Image.open(file_path) as img:
            img.convert("RGB")
        return True
    except (UnidentifiedImageError, OSError, ValueError):
        return False


def infer_source_group(label_dir: Path, image_path: Path) -> str:
    """Infer leakage-safe source group from subfolder or filename prefix.

    Examples:
        - ``raw/Fighting_Assault/clip_01/frame_02.jpg`` -> ``Fighting_Assault:clip_01``
        - ``raw/Fighting_Assault/clip_01__f02.jpg`` -> ``Fighting_Assault:clip_01``
        - ``raw/Safe/img_001.jpg`` -> ``Safe:img_001.jpg``
    """
    rel = image_path.relative_to(label_dir)
    if len(rel.parts) > 1:
        return f"{label_dir.name}:{rel.parts[0]}"
    stem = image_path.stem
    if "__" in stem:
        return f"{label_dir.name}:{stem.split('__', 1)[0]}"
    return f"{label_dir.name}:{image_path.name}"


def scan_dataset(input_dir: Path) -> tuple[list[DatasetRecord], dict[str, int]]:
    """Scan ``input_dir/<label>/...``, drop corrupt files and SHA-256 duplicates."""
    seen_hashes: set[str] = set()
    records: list[DatasetRecord] = []
    stats = {"corrupt_or_invalid": 0, "duplicate_sha256": 0, "accepted": 0}

    for label in ALLOWED_LABELS:
        label_dir = input_dir / label
        if not label_dir.exists():
            continue
        for path in sorted(label_dir.rglob("*")):
            if not path.is_file() or path.suffix.lower() not in IMAGE_EXTENSIONS:
                continue
            if not is_valid_image(path):
                stats["corrupt_or_invalid"] += 1
                continue
            file_hash = compute_sha256(path)
            if file_hash in seen_hashes:
                stats["duplicate_sha256"] += 1
                continue
            seen_hashes.add(file_hash)
            records.append(
                DatasetRecord(
                    filepath=path.as_posix(),
                    label=label,
                    sha256=file_hash,
                    source_group=infer_source_group(label_dir, path),
                )
            )
            stats["accepted"] += 1
    return records, stats


def assign_group_splits(
    records: list[DatasetRecord],
    train_ratio: float = 0.70,
    val_ratio: float = 0.15,
    seed: int = 42,
) -> list[tuple[DatasetRecord, str]]:
    """Split records into ``train``, ``val``, ``golden_test`` stratified by label and grouped by ``source_group``."""
    rng = random.Random(seed)
    by_label_groups: dict[str, dict[str, list[DatasetRecord]]] = {
        label: defaultdict(list) for label in ALLOWED_LABELS
    }
    for rec in records:
        by_label_groups[rec.label][rec.source_group].append(rec)

    assigned: list[tuple[DatasetRecord, str]] = []
    for label in ALLOWED_LABELS:
        groups = list(by_label_groups[label].items())
        if not groups:
            continue
        rng.shuffle(groups)

        total_items = sum(len(items) for _, items in groups)
        train_target = round(total_items * train_ratio)
        val_target = round(total_items * val_ratio)

        counts = {"train": 0, "val": 0, "golden_test": 0}
        for idx, (_, items) in enumerate(groups):
            remaining_groups = len(groups) - idx
            if counts["golden_test"] == 0 and total_items >= 3 and remaining_groups == 1:
                split = "golden_test"
            elif counts["val"] == 0 and total_items >= 3 and remaining_groups == 2:
                split = "val"
            elif counts["train"] < train_target:
                split = "train"
            elif counts["val"] < val_target:
                split = "val"
            else:
                split = "golden_test"

            counts[split] += len(items)
            for item in items:
                assigned.append((item, split))

    return assigned


def write_manifest(rows: list[tuple[DatasetRecord, str]], output_manifest: Path) -> None:
    """Write ``filepath,label,split,sha256,source_group`` CSV manifest."""
    output_manifest.parent.mkdir(parents=True, exist_ok=True)
    with output_manifest.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.writer(fh)
        writer.writerow(["filepath", "label", "split", "sha256", "source_group"])
        for rec, split in rows:
            writer.writerow([rec.filepath, rec.label, split, rec.sha256, rec.source_group])


def main() -> None:
    parser = argparse.ArgumentParser(description="Prepare AegisChat 4-class vision dataset manifest.")
    parser.add_argument("--input-dir", type=Path, default=Path("dataset/raw"))
    parser.add_argument("--output-manifest", type=Path, default=Path("dataset/manifest.csv"))
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    records, stats = scan_dataset(args.input_dir)
    assigned = assign_group_splits(records, seed=args.seed)
    write_manifest(assigned, args.output_manifest)
    print(f"Dataset manifest written to {args.output_manifest} | stats={stats} | total_rows={len(assigned)}")


if __name__ == "__main__":
    main()
