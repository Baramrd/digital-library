from fastapi.testclient import TestClient

from ir.collection import build_collection
from main import create_app
from tests.helpers import make_book


def test_catalog_returns_schema_without_rank_or_score_and_formats_snippet() -> None:
    long_desc = "Enchanted wizardry fills every corridor of the ancient academy " * 5
    collection = build_collection(
        [
            make_book(
                1,
                "Ancient Academy",
                long_desc,
                author="Elena Vance",
                genres=["Fantasy", "Magic"],
                avg_rating=4.85,
                num_ratings=12345,
                url="https://www.goodreads.com/book/show/1-academy",
            )
        ]
    )

    with TestClient(create_app(collection=collection)) as client:
        response = client.get("/api/catalog")

    assert response.status_code == 200
    data = response.json()
    assert set(data.keys()) == {"collection_size", "vocab_size", "featured_books"}
    assert data["collection_size"] == 1
    assert data["vocab_size"] == 11
    assert len(data["featured_books"]) == 1

    book = data["featured_books"][0]
    assert set(book.keys()) == {
        "book_id",
        "title",
        "author",
        "genres",
        "avg_rating",
        "num_ratings",
        "snippet",
        "description",
        "url",
    }
    assert "rank" not in book
    assert "score" not in book
    assert book["book_id"] == 1
    assert book["title"] == "Ancient Academy"
    assert book["author"] == "Elena Vance"
    assert book["genres"] == ["Fantasy", "Magic"]
    assert book["avg_rating"] == 4.85
    assert book["num_ratings"] == 12345
    assert book["description"] == long_desc
    assert book["url"] == "https://www.goodreads.com/book/show/1-academy"
    assert book["snippet"].endswith("...")
    assert 150 <= len(book["snippet"]) <= 223


def test_catalog_excludes_books_without_genres() -> None:
    mixed_collection = build_collection(
        [
            make_book(
                1,
                "Genreless Bestseller",
                "Extremely popular book without genres.",
                author="Famous Author",
                genres=[],
                avg_rating=5.0,
                num_ratings=9_000_000,
            ),
            make_book(
                2,
                "Fantasy Pick",
                "Modest book with a genre.",
                author="Genre Author",
                genres=["Fantasy"],
                avg_rating=4.0,
                num_ratings=100,
            ),
        ]
    )
    all_genreless = build_collection(
        [
            make_book(10, "No Genre One", "Alpha story", genres=[]),
            make_book(11, "No Genre Two", "Beta story", genres=[]),
        ]
    )

    with TestClient(create_app(collection=mixed_collection)) as client:
        mixed_resp = client.get("/api/catalog")
    with TestClient(create_app(collection=all_genreless)) as client:
        empty_featured_resp = client.get("/api/catalog")

    assert mixed_resp.status_code == 200
    mixed_data = mixed_resp.json()
    assert mixed_data["collection_size"] == 2
    assert [book["book_id"] for book in mixed_data["featured_books"]] == [2]

    assert empty_featured_resp.status_code == 200
    empty_data = empty_featured_resp.json()
    assert empty_data["collection_size"] == 2
    assert empty_data["featured_books"] == []


def test_catalog_scores_with_bayesian_formula_using_whole_collection_mean() -> None:
    # Mean avg_rating across all 5 books (including genreless book 1) is exact C = 3.5.
    # Bayesian scores with m = 100_000:
    # - book 2: 3.9000
    # - book 3: 3.8667
    # - book 5: 3.7500
    # - book 4: 3.5364
    collection = build_collection(
        [
            make_book(1, "No Genre Low", "alpha", genres=[], avg_rating=1.1, num_ratings=10),
            make_book(
                2,
                "Balanced Hit",
                "beta",
                author="Author B",
                genres=["Fantasy"],
                avg_rating=4.1,
                num_ratings=200_000,
            ),
            make_book(
                3,
                "High Avg Moderate Votes",
                "gamma",
                author="Author C",
                genres=["Mystery"],
                avg_rating=4.6,
                num_ratings=50_000,
            ),
            make_book(
                4,
                "Low Votes",
                "delta",
                author="Author D",
                genres=["History"],
                avg_rating=3.9,
                num_ratings=10_000,
            ),
            make_book(
                5,
                "Massive Votes Lower Avg",
                "epsilon",
                author="Author E",
                genres=["Classics"],
                avg_rating=3.8,
                num_ratings=500_000,
            ),
        ]
    )

    with TestClient(create_app(collection=collection)) as client:
        response = client.get("/api/catalog")

    assert response.status_code == 200
    data = response.json()
    assert data["collection_size"] == 5
    assert [book["book_id"] for book in data["featured_books"]] == [2, 3, 5, 4]


def test_catalog_handles_empty_collection_safely() -> None:
    empty_collection = build_collection([])

    with TestClient(create_app(collection=empty_collection)) as client:
        response = client.get("/api/catalog")

    assert response.status_code == 200
    assert response.json() == {
        "collection_size": 0,
        "vocab_size": 0,
        "featured_books": [],
    }


def test_catalog_tie_breaking_orders_by_score_num_ratings_then_book_id() -> None:
    # Mean avg_rating across all 4 books is exact C = 4.0.
    # Books 50, 30, and 10 all obtain exact Bayesian score 4.375:
    # - Book 50: (3/4)*4.5 + (1/4)*4.0 = 4.375, num_ratings = 300_000
    # - Book 10: (1/2)*4.75 + (1/2)*4.0 = 4.375, num_ratings = 100_000
    # - Book 30: (1/2)*4.75 + (1/2)*4.0 = 4.375, num_ratings = 100_000
    collection = build_collection(
        [
            make_book(
                30,
                "Tied Small Votes High ID",
                "alpha",
                author="Auth C",
                genres=["History"],
                avg_rating=4.75,
                num_ratings=100_000,
            ),
            make_book(
                10,
                "Tied Small Votes Low ID",
                "beta",
                author="Auth B",
                genres=["Mystery"],
                avg_rating=4.75,
                num_ratings=100_000,
            ),
            make_book(
                50,
                "Tied High Votes",
                "gamma",
                author="Auth A",
                genres=["Fantasy"],
                avg_rating=4.5,
                num_ratings=300_000,
            ),
            make_book(99, "Baseline Genreless", "delta", genres=[], avg_rating=2.0, num_ratings=10),
        ]
    )

    with TestClient(create_app(collection=collection)) as client:
        response = client.get("/api/catalog")

    assert response.status_code == 200
    assert [book["book_id"] for book in response.json()["featured_books"]] == [50, 10, 30]


def test_catalog_diversifies_by_author_and_primary_genre_up_to_five_books() -> None:
    diversified_collection = build_collection(
        [
            make_book(
                1,
                "Pick 1",
                "story",
                author="Author A",
                genres=["Fantasy", "Adventure"],
                avg_rating=4.9,
                num_ratings=900_000,
            ),
            make_book(
                2,
                "Same Author",
                "story",
                author="Author A",
                genres=["Mystery"],
                avg_rating=4.8,
                num_ratings=800_000,
            ),
            make_book(
                3,
                "Same Primary Genre",
                "story",
                author="Author B",
                genres=["Fantasy", "Magic"],
                avg_rating=4.7,
                num_ratings=700_000,
            ),
            make_book(
                4,
                "Secondary Overlap Allowed",
                "story",
                author="Author C",
                genres=["Classics", "Fantasy"],
                avg_rating=4.6,
                num_ratings=600_000,
            ),
            make_book(
                5,
                "Pick 3",
                "story",
                author="Author D",
                genres=["Science Fiction"],
                avg_rating=4.5,
                num_ratings=500_000,
            ),
            make_book(
                6,
                "Pick 4",
                "story",
                author="Author E",
                genres=["History"],
                avg_rating=4.4,
                num_ratings=400_000,
            ),
            make_book(
                7,
                "Pick 5",
                "story",
                author="Author F",
                genres=["Nonfiction"],
                avg_rating=4.3,
                num_ratings=300_000,
            ),
            make_book(
                8,
                "Extra Eligible",
                "story",
                author="Author G",
                genres=["Romance"],
                avg_rating=4.2,
                num_ratings=200_000,
            ),
        ]
    )
    constrained_collection = build_collection(
        [
            make_book(
                11,
                "Top",
                "story",
                author="Same Author",
                genres=["Fantasy"],
                avg_rating=4.9,
                num_ratings=500_000,
            ),
            make_book(
                12,
                "Dup Author",
                "story",
                author="Same Author",
                genres=["Mystery"],
                avg_rating=4.8,
                num_ratings=400_000,
            ),
            make_book(
                13,
                "Dup Genre",
                "story",
                author="Other Author",
                genres=["Fantasy"],
                avg_rating=4.7,
                num_ratings=300_000,
            ),
        ]
    )

    with TestClient(create_app(collection=diversified_collection)) as client:
        full_resp = client.get("/api/catalog")
    with TestClient(create_app(collection=constrained_collection)) as client:
        constrained_resp = client.get("/api/catalog")

    assert full_resp.status_code == 200
    featured = full_resp.json()["featured_books"]
    assert [book["book_id"] for book in featured] == [1, 4, 5, 6, 7]
    assert len({book["author"] for book in featured}) == 5
    assert len({book["genres"][0] for book in featured}) == 5

    assert constrained_resp.status_code == 200
    assert [book["book_id"] for book in constrained_resp.json()["featured_books"]] == [11]


def test_catalog_is_cached_on_app_state_during_lifespan_and_lazily() -> None:
    collection = build_collection(
        [
            make_book(
                1,
                "Cached Book",
                "story",
                author="Author A",
                genres=["Fantasy"],
                avg_rating=4.5,
                num_ratings=10_000,
            ),
        ]
    )

    app_lifespan = create_app(collection=collection)
    with TestClient(app_lifespan) as client:
        cached_at_startup = app_lifespan.state.catalog
        assert cached_at_startup is not None
        first_resp = client.get("/api/catalog")
        second_resp = client.get("/api/catalog")

    assert first_resp.status_code == 200
    assert second_resp.status_code == 200
    assert first_resp.json() == second_resp.json()
    assert app_lifespan.state.catalog is cached_at_startup

    app_lazy = create_app(collection=collection)
    assert app_lazy.state.catalog is None
    lazy_client = TestClient(app_lazy)
    lazy_first = lazy_client.get("/api/catalog")
    assert lazy_first.status_code == 200
    cached_after_first = app_lazy.state.catalog
    assert cached_after_first is not None

    lazy_second = lazy_client.get("/api/catalog")
    assert lazy_second.status_code == 200
    assert lazy_second.json() == lazy_first.json()
    assert app_lazy.state.catalog is cached_after_first


def test_full_collection_catalog_returns_expected_stats_and_featured_books() -> None:
    with TestClient(create_app()) as client:
        response = client.get("/api/catalog")

    assert response.status_code == 200
    data = response.json()
    assert data["collection_size"] == 9820
    assert data["vocab_size"] == 47056

    featured = data["featured_books"]
    assert len(featured) == 5
    assert [book["book_id"] for book in featured] == [16, 670, 3748, 44, 7677]
    assert len({book["author"] for book in featured}) == 5
    assert len({book["genres"][0] for book in featured}) == 5

    for book in featured:
        assert "rank" not in book
        assert "score" not in book
        assert book["title"]
        assert book["author"]
        assert len(book["genres"]) > 0
        assert book["snippet"]
        assert len(book["snippet"]) <= 223
        assert len(book["description"]) >= len(book["snippet"])
        assert book["url"].startswith("https://")


