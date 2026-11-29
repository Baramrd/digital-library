from collections import defaultdict
import math

from ir.collection import Collection
from ir.preprocessing import normalize_terms
from ir.ranking import RankedSearchResult, rank_scored_books

BM25_K1 = 1.5
BM25_B = 0.75


def search_bm25(collection: Collection, query: str, k: int) -> RankedSearchResult:
    """Rank books by Okapi BM25 (k1=1.5, b=0.75) over unique normalized query terms."""
    q_terms = list(dict.fromkeys(normalize_terms(query)))
    n_docs = collection.index.doc_count
    avgdl = collection.index.avgdl
    if n_docs == 0 or avgdl <= 0.0 or not q_terms:
        return RankedSearchResult(total_matches=0, results=[], query_terms=q_terms)

    books = collection.books_by_id
    scores: dict[int, float] = defaultdict(float)

    for term in q_terms:
        book_ids, tfs = collection.index.get_postings(term)
        df_t = len(book_ids)
        if df_t == 0:
            continue

        idf_t = math.log(1.0 + (n_docs - df_t + 0.5) / (df_t + 0.5))
        for book_id, tf_d in zip(book_ids, tfs, strict=True):
            dl = books[book_id].doc_length
            k_d = BM25_K1 * ((1.0 - BM25_B) + BM25_B * (dl / avgdl))
            tf_part = (tf_d * (BM25_K1 + 1.0)) / (tf_d + k_d)
            scores[book_id] += idf_t * tf_part

    return rank_scored_books(collection, scores, k, query_terms=q_terms)
