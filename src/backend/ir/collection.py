import ast
from collections import Counter, defaultdict
from collections.abc import Sequence
import csv
from dataclasses import dataclass, replace
import gzip
import json
import math
from pathlib import Path

from ir.preprocessing import normalize_terms

PostingsMap = dict[str, Sequence[list[int]]]


@dataclass(frozen=True, slots=True)
class Book:
    """Single book entry in the cleaned digital library collection."""

    book_id: int
    title: str
    author: str
    genres: list[str]
    avg_rating: float
    num_ratings: int
    description: str
    url: str
    doc_length: int = 0
    vsm_norm: float = 0.0

    @property
    def indexed_content(self) -> str:
        """Return unified searchable text combining title, author, genres, and description."""
        genres_text = ", ".join(self.genres)
        return f"{self.title} {self.author} {genres_text} {self.description}"


class InvertedIndex:
    """Term dictionary mapping normalized terms to sorted posting lists and raw TFs."""

    def __init__(
        self,
        doc_count: int,
        postings: PostingsMap,
        avgdl: float,
    ) -> None:
        self.doc_count = doc_count
        self.postings = postings
        self.avgdl = avgdl

    @property
    def vocab_size(self) -> int:
        """Return the number of unique normalized terms in the index."""
        return len(self.postings)

    def df(self, term: str) -> int:
        """Return document frequency for a normalized term."""
        entry = self.postings.get(term)
        return len(entry[0]) if entry is not None else 0

    def get_postings(self, term: str) -> Sequence[list[int]]:
        """Return parallel (sorted book IDs, raw TFs) lists for a normalized term."""
        entry = self.postings.get(term)
        return entry if entry is not None else ([], [])


def compute_vsm_idf(index: InvertedIndex) -> dict[str, float]:
    """Compute log10(N / df) IDF weights, returning 0.0 when df == N."""
    n_docs = index.doc_count
    if n_docs == 0:
        return {}
    return {
        term: 0.0 if len(book_ids) == n_docs else math.log10(n_docs / len(book_ids))
        for term, (book_ids, _) in index.postings.items()
    }


class Collection:
    """Cleaned book collection bundled with its inverted index and VSM IDF weights."""

    def __init__(
        self,
        books_by_id: dict[int, Book],
        index: InvertedIndex,
        vsm_idf: dict[str, float] | None = None,
    ) -> None:
        self.books_by_id = books_by_id
        self.index = index
        self.vsm_idf = vsm_idf if vsm_idf is not None else compute_vsm_idf(index)

    @property
    def size(self) -> int:
        """Return total number of books in the collection."""
        return len(self.books_by_id)


def build_collection(raw_books: list[Book]) -> Collection:
    """Index a list of Book records and precompute VSM document Euclidean norms."""
    ordered_books = sorted(raw_books, key=lambda book: book.book_id)
    stem_cache: dict[str, str] = {}
    grouped_ids: dict[str, list[int]] = defaultdict(list)
    grouped_tfs: dict[str, list[int]] = defaultdict(list)
    doc_lengths: dict[int, int] = {}

    for book in ordered_books:
        terms = normalize_terms(book.indexed_content, stem_cache=stem_cache)
        doc_lengths[book.book_id] = len(terms)
        for term, tf in Counter(terms).items():
            grouped_ids[term].append(book.book_id)
            grouped_tfs[term].append(tf)

    postings = {
        term: (grouped_ids[term], grouped_tfs[term])
        for term in sorted(grouped_ids)
    }
    n_docs = len(ordered_books)
    avgdl = sum(doc_lengths.values()) / n_docs if n_docs > 0 else 0.0
    index = InvertedIndex(doc_count=n_docs, postings=postings, avgdl=avgdl)
    vsm_idf = compute_vsm_idf(index)

    norm_sq: dict[int, float] = defaultdict(float)
    for term, (book_ids, tfs) in postings.items():
        idf_t = vsm_idf[term]
        if idf_t == 0.0:
            continue
        for book_id, tf_d in zip(book_ids, tfs):
            weight = tf_d * idf_t
            norm_sq[book_id] += weight * weight

    books_by_id = {
        book.book_id: replace(
            book,
            doc_length=doc_lengths[book.book_id],
            vsm_norm=math.sqrt(norm_sq.get(book.book_id, 0.0)),
        )
        for book in ordered_books
    }
    return Collection(books_by_id=books_by_id, index=index, vsm_idf=vsm_idf)


def parse_genres(raw_value: str | None) -> list[str]:
    """Parse a stringified Python list of genres into clean genre strings."""
    if not isinstance(raw_value, str) or not raw_value.strip():
        return []
    try:
        parsed = ast.literal_eval(raw_value)
        if isinstance(parsed, list):
            return [str(genre).strip() for genre in parsed if str(genre).strip()]
    except (ValueError, SyntaxError):
        pass
    return [raw_value.strip()]


def build_collection_from_csv(csv_path: Path) -> Collection:
    """Clean a Goodreads CSV identically to the notebook and build a Collection."""
    seen_keys: set[tuple[str, str]] = set()
    raw_books: list[Book] = []

    with csv_path.open("r", encoding="utf-8", newline="") as handle:
        reader = csv.DictReader(handle)
        for row in reader:
            title = (row.get("Book") or "").strip()
            description = (row.get("Description") or "").strip()
            if not title or not description:
                continue

            author_raw = row.get("Author")
            author = "Unknown" if author_raw is None or author_raw == "" else author_raw.strip()
            dedup_key = (title, author)
            if dedup_key in seen_keys:
                continue
            seen_keys.add(dedup_key)

            raw_num = str(row.get("Num_Ratings") or "0").replace(",", "").strip()
            num_ratings = int(raw_num) if raw_num else 0
            try:
                avg_rating = float(row.get("Avg_Rating") or 0.0)
                if math.isnan(avg_rating):
                    avg_rating = 0.0
            except ValueError:
                avg_rating = 0.0

            raw_books.append(
                Book(
                    book_id=len(raw_books) + 1,
                    title=title,
                    author=author,
                    genres=parse_genres(row.get("Genres")),
                    avg_rating=avg_rating,
                    num_ratings=num_ratings,
                    description=description,
                    url=(row.get("URL") or "").strip(),
                )
            )

    return build_collection(raw_books)


def save_collection(collection: Collection, output_path: Path) -> None:
    """Serialize a Collection and its InvertedIndex to a gzipped JSON artifact."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "version": 1,
        "avgdl": collection.index.avgdl,
        "books": [
            [
                book.book_id,
                book.title,
                book.author,
                book.genres,
                book.avg_rating,
                book.num_ratings,
                book.description,
                book.url,
                book.doc_length,
                book.vsm_norm,
            ]
            for book in sorted(collection.books_by_id.values(), key=lambda item: item.book_id)
        ],
        "postings": {
            term: [book_ids, tfs]
            for term, (book_ids, tfs) in collection.index.postings.items()
        },
    }
    encoded = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    output_path.write_bytes(gzip.compress(encoded, compresslevel=6))


def load_collection(input_path: Path) -> Collection:
    """Load a prebuilt Collection from a gzipped JSON index artifact."""
    payload = json.loads(gzip.decompress(input_path.read_bytes()))

    if payload.get("version") != 1:
        raise ValueError(f"Unsupported collection index version: {payload.get('version')}")

    books_by_id = {row[0]: Book(*row) for row in payload["books"]}
    index = InvertedIndex(
        doc_count=len(books_by_id),
        postings=payload["postings"],
        avgdl=float(payload["avgdl"]),
    )
    return Collection(books_by_id=books_by_id, index=index)

