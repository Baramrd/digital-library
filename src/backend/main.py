from contextlib import asynccontextmanager
import os
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from ir.collection import Collection, load_collection
from ir.vsm import search_vsm

DEFAULT_INDEX_PATH = Path(__file__).resolve().parent / "data" / "collection_index.json.gz"


class BookResultResponse(BaseModel):
    """Serialized book entry returned by the search HTTP endpoint."""

    rank: int
    score: float
    book_id: int
    title: str
    author: str
    genres: list[str]
    avg_rating: float
    num_ratings: int
    snippet: str
    url: str


class SearchResponse(BaseModel):
    """Top-level response payload for GET /api/search."""

    query: str
    method: str
    k: int
    total_matches: int
    collection_size: int
    results: list[BookResultResponse]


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


def _get_collection(request: Request) -> Collection:
    collection = getattr(request.app.state, "collection", None)
    if collection is None:
        collection = load_collection(request.app.state.index_path)
        request.app.state.collection = collection
    return collection


def create_app(
    collection: Collection | None = None,
    index_path: Path | None = None,
) -> FastAPI:
    """Create a configured FastAPI application with an injected or prebuilt Collection."""

    @asynccontextmanager
    async def lifespan(fastapi_app: FastAPI):
        if getattr(fastapi_app.state, "collection", None) is None:
            fastapi_app.state.collection = load_collection(fastapi_app.state.index_path)
        yield

    fastapi_app = FastAPI(title="Digital Library IR API", lifespan=lifespan)
    fastapi_app.state.collection = collection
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

    @fastapi_app.get("/api/search", response_model=SearchResponse)
    def search_books(
        request: Request,
        q: str = "",
        method: str = "vsm",
        k: int = 10,
    ) -> SearchResponse:
        """Search books in the collection using the requested retrieval method."""
        if method != "vsm":
            raise HTTPException(
                status_code=400,
                detail="Metode pencarian tidak didukung. Gunakan metode: vsm.",
            )
        if k not in (5, 10):
            raise HTTPException(
                status_code=400,
                detail="Pilihan jumlah hasil Top-k hanya mendukung 5 atau 10.",
            )

        active_collection = _get_collection(request)
        vsm_result = search_vsm(active_collection, q, k)
        return SearchResponse(
            query=q,
            method=method,
            k=k,
            total_matches=vsm_result.total_matches,
            collection_size=active_collection.size,
            results=[
                BookResultResponse(
                    rank=hit.rank,
                    score=hit.score,
                    book_id=hit.book.book_id,
                    title=hit.book.title,
                    author=hit.book.author,
                    genres=hit.book.genres,
                    avg_rating=hit.book.avg_rating,
                    num_ratings=hit.book.num_ratings,
                    snippet=make_snippet(hit.book.description),
                    url=hit.book.url,
                )
                for hit in vsm_result.results
            ],
        )

    return fastapi_app


app = create_app()
