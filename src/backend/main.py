from collections.abc import Callable
from contextlib import asynccontextmanager
import os
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from ir.bm25 import search_bm25
from ir.boolean import BooleanQuerySyntaxError, search_boolean
from ir.collection import Book, Collection, load_collection
from ir.ranking import RankedSearchResult
from ir.vsm import search_vsm

DEFAULT_INDEX_PATH = Path(__file__).resolve().parent / "data" / "collection_index.json.gz"
BAYESIAN_MIN_RATINGS = 100_000
CATALOG_FEATURED_LIMIT = 5

RANKED_SEARCHERS: dict[str, Callable[[Collection, str, int], RankedSearchResult]] = {
    "vsm": search_vsm,
    "bm25": search_bm25,
}


class BookResultResponse(BaseModel):
    """Serialized book entry returned by the search HTTP endpoint."""

    rank: int | None
    score: float | None
    book_id: int
    title: str
    author: str
    genres: list[str]
    avg_rating: float
    num_ratings: int
    snippet: str
    description: str
    url: str


class CatalogBookResponse(BaseModel):
    """Serialized book entry returned by the curated catalog endpoint."""

    book_id: int
    title: str
    author: str
    genres: list[str]
    avg_rating: float
    num_ratings: int
    snippet: str
    description: str
    url: str


class CatalogResponse(BaseModel):
    """Top-level response payload for GET /api/catalog."""

    collection_size: int
    vocab_size: int
    featured_books: list[CatalogBookResponse]


class SearchResponse(BaseModel):
    """Top-level response payload for GET /api/search."""

    query: str
    query_terms: list[str]
    method: str
    k: int
    total_matches: int
    collection_size: int
    implicit_and_used: bool = False
    empty_after_preprocessing: bool = False
    message: str | None = None
    results: list[BookResultResponse]


def _empty_query_message(raw_query: str) -> str:
    if not raw_query.strip():
        return (
            "Query pencarian masih kosong. Masukkan Term pencarian dalam bahasa Inggris "
            "atau pilih salah satu contoh query cepat."
        )
    return (
        "Seluruh isi query terhapus setelah proses normalisasi dan penghapusan "
        "stopword (misalnya stopword bahasa Inggris, angka murni, atau tanda baca). "
        "Coba masukkan Term pencarian yang lebih spesifik dalam bahasa Inggris."
    )


def _build_search_response(
    *,
    query: str,
    query_terms: list[str],
    method: str,
    k: int,
    total_matches: int,
    collection_size: int,
    implicit_and_used: bool,
    empty_after_preprocessing: bool,
    results: list[BookResultResponse],
) -> SearchResponse:
    return SearchResponse(
        query=query,
        query_terms=query_terms,
        method=method,
        k=k,
        total_matches=total_matches,
        collection_size=collection_size,
        implicit_and_used=implicit_and_used,
        empty_after_preprocessing=empty_after_preprocessing,
        message=_empty_query_message(query) if empty_after_preprocessing else None,
        results=results,
    )


def _to_book_result(
    book: Book,
    *,
    rank: int | None = None,
    score: float | None = None,
) -> BookResultResponse:
    return BookResultResponse(
        rank=rank,
        score=score,
        book_id=book.book_id,
        title=book.title,
        author=book.author,
        genres=book.genres,
        avg_rating=book.avg_rating,
        num_ratings=book.num_ratings,
        snippet=make_snippet(book.description),
        description=book.description,
        url=book.url,
    )


def _curate_featured_books(collection: Collection) -> list[Book]:
    """Select up to 5 cross-genre, cross-author books via Bayesian-weighted ratings."""
    if collection.size == 0:
        return []

    all_books = collection.books_by_id.values()
    # Mean across the whole Collection anchors C even for books excluded by genre filtering.
    mean_rating = sum(book.avg_rating for book in all_books) / collection.size
    m = BAYESIAN_MIN_RATINGS

    scored: list[tuple[float, Book]] = []
    for book in all_books:
        if not book.genres:
            continue
        v = book.num_ratings
        score = (v / (v + m)) * book.avg_rating + (m / (v + m)) * mean_rating
        scored.append((score, book))

    scored.sort(key=lambda entry: (-entry[0], -entry[1].num_ratings, entry[1].book_id))

    selected: list[Book] = []
    seen_authors: set[str] = set()
    seen_primary_genres: set[str] = set()
    for _, book in scored:
        primary_genre = book.genres[0]
        if book.author in seen_authors or primary_genre in seen_primary_genres:
            continue
        selected.append(book)
        seen_authors.add(book.author)
        seen_primary_genres.add(primary_genre)
        if len(selected) == CATALOG_FEATURED_LIMIT:
            break

    return selected


def _to_catalog_book(book: Book) -> CatalogBookResponse:
    """Serialize a curated Book into CatalogBookResponse without rank or score."""
    return CatalogBookResponse(
        book_id=book.book_id,
        title=book.title,
        author=book.author,
        genres=book.genres,
        avg_rating=book.avg_rating,
        num_ratings=book.num_ratings,
        snippet=make_snippet(book.description),
        description=book.description,
        url=book.url,
    )


def _build_catalog_response(collection: Collection) -> CatalogResponse:
    """Build the CatalogResponse payload for a loaded Collection."""
    return CatalogResponse(
        collection_size=collection.size,
        vocab_size=collection.index.vocab_size,
        featured_books=[_to_catalog_book(book) for book in _curate_featured_books(collection)],
    )


def make_snippet(description: str, max_chars: int = 220) -> str:
    """Create a ~220-character description preview without cutting inside a word."""
    cleaned = " ".join(description.split())
    if len(cleaned) <= max_chars:
        return cleaned

    truncated = cleaned[:max_chars]
    last_space = truncated.rfind(" ")
    if last_space > 100:
        truncated = truncated[:last_space]
    return truncated.rstrip(" ,;") + "..."


def _get_allowed_origins() -> list[str]:
    raw_origins = os.getenv(
        "ALLOWED_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000",
    )
    return [origin.strip() for origin in raw_origins.split(",") if origin.strip()]


def _ensure_collection(fastapi_app: FastAPI) -> Collection:
    collection = getattr(fastapi_app.state, "collection", None)
    if collection is None:
        collection = load_collection(fastapi_app.state.index_path)
        fastapi_app.state.collection = collection
    return collection


def _ensure_catalog(fastapi_app: FastAPI) -> CatalogResponse:
    """Return cached CatalogResponse on app state, computing it once on first access."""
    catalog: CatalogResponse | None = getattr(fastapi_app.state, "catalog", None)
    if catalog is None:
        active_collection = _ensure_collection(fastapi_app)
        catalog = _build_catalog_response(active_collection)
        fastapi_app.state.catalog = catalog
    return catalog


def create_app(
    collection: Collection | None = None,
    index_path: Path | None = None,
) -> FastAPI:
    """Create a configured FastAPI application with an injected or prebuilt Collection."""

    @asynccontextmanager
    async def lifespan(fastapi_app: FastAPI):
        _ensure_collection(fastapi_app)
        _ensure_catalog(fastapi_app)
        yield

    fastapi_app = FastAPI(title="Digital Library IR API", lifespan=lifespan)
    fastapi_app.state.collection = collection
    fastapi_app.state.catalog = None
    fastapi_app.state.index_path = index_path or DEFAULT_INDEX_PATH

    fastapi_app.add_middleware(
        CORSMiddleware,
        allow_origins=_get_allowed_origins(),
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @fastapi_app.get("/")
    def read_root() -> dict[str, str]:
        """Return basic service status."""
        return {"status": "ok", "service": "digital-library-ir-api"}

    @fastapi_app.get("/api/health")
    def health_check() -> dict[str, str]:
        """Return backend health check response for frontend verification."""
        return {"status": "ok", "message": "FastAPI backend is running"}

    @fastapi_app.get("/api/catalog", response_model=CatalogResponse)
    def get_catalog(request: Request) -> CatalogResponse:
        """Return cached collection statistics and featured books for initial discovery."""
        return _ensure_catalog(request.app)

    @fastapi_app.get("/api/search", response_model=SearchResponse)
    def search_books(
        request: Request,
        q: str = "",
        method: str = "vsm",
        k: str = "10",
    ) -> SearchResponse:
        """Search books in the collection using the requested retrieval method."""
        if method not in (*RANKED_SEARCHERS, "boolean"):
            raise HTTPException(
                status_code=400,
                detail="Metode pencarian tidak didukung. Gunakan metode: vsm, bm25, atau boolean.",
            )
        try:
            k_value = int(k)
        except ValueError as exc:
            raise HTTPException(
                status_code=400,
                detail="Pilihan jumlah hasil Top-k harus berupa angka 5 atau 10.",
            ) from exc
        if k_value not in (5, 10):
            raise HTTPException(
                status_code=400,
                detail="Pilihan jumlah hasil Top-k hanya mendukung 5 atau 10.",
            )

        active_collection = _ensure_collection(request.app)
        if method == "boolean":
            try:
                boolean_result = search_boolean(active_collection, q, k_value)
            except BooleanQuerySyntaxError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc
            return _build_search_response(
                query=q,
                query_terms=boolean_result.query_terms,
                method=method,
                k=k_value,
                total_matches=boolean_result.total_matches,
                collection_size=active_collection.size,
                implicit_and_used=boolean_result.implicit_and_used,
                empty_after_preprocessing=boolean_result.empty_after_preprocessing,
                results=[_to_book_result(book) for book in boolean_result.books],
            )

        search_result = RANKED_SEARCHERS[method](active_collection, q, k_value)
        return _build_search_response(
            query=q,
            query_terms=search_result.query_terms,
            method=method,
            k=k_value,
            total_matches=search_result.total_matches,
            collection_size=active_collection.size,
            implicit_and_used=False,
            empty_after_preprocessing=search_result.empty_after_preprocessing,
            results=[
                _to_book_result(hit.book, rank=hit.rank, score=hit.score)
                for hit in search_result.results
            ],
        )

    return fastapi_app


app = create_app()
