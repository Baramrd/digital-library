import argparse
from pathlib import Path
import sys
import time

BACKEND_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = Path(__file__).resolve().parents[3]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from ir.collection import build_collection_from_csv, load_collection, save_collection  # noqa: E402


def main() -> None:
    """Build and verify the prebuilt gzipped inverted index artifact from CSV."""
    parser = argparse.ArgumentParser(description="Build prebuilt Digital Library inverted index artifact.")
    parser.add_argument(
        "--csv",
        type=Path,
        default=REPO_ROOT / "data" / "goodreads_data.csv",
        help="Path to source Goodreads CSV file.",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=BACKEND_ROOT / "data" / "collection_index.json.gz",
        help="Output path for gzipped JSON index artifact.",
    )
    args = parser.parse_args()

    t_build_start = time.perf_counter()
    collection = build_collection_from_csv(args.csv)
    build_secs = time.perf_counter() - t_build_start

    save_collection(collection, args.output)
    size_mb = args.output.stat().st_size / (1024 * 1024)

    t_load_start = time.perf_counter()
    reloaded = load_collection(args.output)
    reload_secs = time.perf_counter() - t_load_start

    total_tokens = sum(book.doc_length for book in reloaded.books_by_id.values())
    print(f"Built & saved: {args.output}")
    print(f"N_DOCS       : {reloaded.size}")
    print(f"total_tokens : {total_tokens}")
    print(f"vocab_size   : {reloaded.index.vocab_size}")
    print(f"avgdl        : {reloaded.index.avgdl:.2f}")
    print(f"artifact_mb  : {size_mb:.2f} MB")
    print(f"build_time   : {build_secs:.2f} s")
    print(f"reload_time  : {reload_secs:.3f} s")


if __name__ == "__main__":
    main()
