from collections.abc import Mapping
from dataclasses import dataclass, field

from ir.collection import Book, Collection


@dataclass(frozen=True)
class RankedBook:
    """Ranked search hit containing position, similarity score, and book metadata."""

    rank: int
    score: float
    book: Book


@dataclass(frozen=True)
class RankedSearchResult:
    """Result container reporting total positive matches and Top-k ranked books."""

    total_matches: int
    results: list[RankedBook]
    query_terms: list[str] = field(default_factory=list)


def rank_scored_books(
    collection: Collection,
    scores: Mapping[int, float],
    k: int,
    *,
    query_terms: list[str] | None = None,
) -> RankedSearchResult:
    """Filter positive scores, apply deterministic tie-breaking, and return Top-k hits."""
    books = collection.books_by_id
    scored_books = [
        (books[book_id], score)
        for book_id, score in scores.items()
        if score > 0.0
    ]

    scored_books.sort(
        key=lambda hit: (
            -round(hit[1], 8),
            -hit[0].avg_rating,
            -hit[0].num_ratings,
            hit[0].book_id,
        )
    )

    top_results = [
        RankedBook(rank=rank_idx, score=score, book=book)
        for rank_idx, (book, score) in enumerate(scored_books[:k], start=1)
    ]
    return RankedSearchResult(
        total_matches=len(scored_books),
        results=top_results,
        query_terms=list(query_terms) if query_terms is not None else [],
    )
