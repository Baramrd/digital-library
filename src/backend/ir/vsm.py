from collections import Counter, defaultdict
import math

from ir.collection import Collection
from ir.preprocessing import normalize_terms
from ir.ranking import RankedSearchResult, rank_scored_books


def search_vsm(collection: Collection, query: str, k: int) -> RankedSearchResult:
    """Rank books by TF-IDF Cosine Similarity with deterministic tie-breaking."""
    q_terms = normalize_terms(query)
    unique_q_terms = list(dict.fromkeys(q_terms))
    q_tf = Counter(q_terms)

    q_weights: dict[str, float] = {}
    for term, tf_q in q_tf.items():
        idf_t = collection.vsm_idf.get(term, 0.0)
        if idf_t > 0.0:
            q_weights[term] = tf_q * idf_t

    q_norm = math.sqrt(sum(weight * weight for weight in q_weights.values()))
    if q_norm == 0.0:
        return RankedSearchResult(total_matches=0, results=[], query_terms=unique_q_terms)

    dot_products: dict[int, float] = defaultdict(float)
    for term, w_tq in q_weights.items():
        idf_t = collection.vsm_idf[term]
        book_ids, tfs = collection.index.get_postings(term)
        for book_id, tf_d in zip(book_ids, tfs, strict=True):
            dot_products[book_id] += w_tq * (tf_d * idf_t)

    books = collection.books_by_id
    scores: dict[int, float] = {}
    for book_id, dot_val in dot_products.items():
        book = books[book_id]
        if book.vsm_norm <= 0.0:
            continue
        scores[book_id] = dot_val / (q_norm * book.vsm_norm)

    return rank_scored_books(collection, scores, k, query_terms=unique_q_terms)
