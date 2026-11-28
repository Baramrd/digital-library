from collections import Counter, defaultdict
from dataclasses import dataclass
import math

from ir.collection import Book, Collection
from ir.preprocessing import normalize_terms


@dataclass(frozen=True)
class RankedBook:
    """Ranked search hit containing position, similarity score, and book metadata."""

    rank: int
    score: float
    book: Book


@dataclass(frozen=True)
class VsmSearchResult:
    """Result container reporting total positive matches and Top-k ranked books."""

    total_matches: int
    results: list[RankedBook]


def search_vsm(collection: Collection, query: str, k: int) -> VsmSearchResult:
    """Rank books by TF-IDF Cosine Similarity with deterministic tie-breaking."""
    q_terms = normalize_terms(query)
    q_tf = Counter(q_terms)

    q_weights: dict[str, float] = {}
    for term, tf_q in q_tf.items():
        idf_t = collection.vsm_idf.get(term, 0.0)
        if idf_t > 0.0:
            q_weights[term] = tf_q * idf_t

    q_norm = math.sqrt(sum(weight * weight for weight in q_weights.values()))
    if q_norm == 0.0:
        return VsmSearchResult(total_matches=0, results=[])

    dot_products: dict[int, float] = defaultdict(float)
    for term, w_tq in q_weights.items():
        idf_t = collection.vsm_idf[term]
        book_ids, tfs = collection.index.get_postings(term)
        for book_id, tf_d in zip(book_ids, tfs):
            dot_products[book_id] += w_tq * (tf_d * idf_t)

    books = collection.books_by_id
    scored_books: list[tuple[int, float]] = []
    for book_id, dot_val in dot_products.items():
        d_norm = books[book_id].vsm_norm
        if d_norm <= 0.0:
            continue
        score = dot_val / (q_norm * d_norm)
        if score > 0.0:
            scored_books.append((book_id, score))

    scored_books.sort(
        key=lambda item: (
            -round(item[1], 8),
            -books[item[0]].avg_rating,
            -books[item[0]].num_ratings,
            item[0],
        )
    )

    top_results = [
        RankedBook(rank=rank_idx, score=score, book=books[book_id])
        for rank_idx, (book_id, score) in enumerate(scored_books[:k], start=1)
    ]
    return VsmSearchResult(total_matches=len(scored_books), results=top_results)
