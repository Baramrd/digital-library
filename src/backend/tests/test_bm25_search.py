from fastapi.testclient import TestClient
import pytest

from ir.collection import build_collection
from main import create_app
from tests.helpers import make_book


def test_bm25_matches_manual_mini_corpus_and_uses_unique_query_terms() -> None:
    collection = build_collection(
        [
            make_book(1, "wizard", "magic school"),
            make_book(2, "wizard", "wizard magic castle dragon"),
            make_book(3, "castle", "magic magic"),
            make_book(4, "astronomy", "telescope"),
        ]
    )

    with TestClient(create_app(collection=collection)) as client:
        single_resp = client.get(
            "/api/search",
            params={"q": "wizard magic", "method": "bm25", "k": 5},
        )
        repeated_resp = client.get(
            "/api/search",
            params={"q": "wizard magic wizard", "method": "bm25", "k": 5},
        )

    assert single_resp.status_code == 200
    assert repeated_resp.status_code == 200

    data = single_resp.json()
    assert data["query"] == "wizard magic"
    assert data["method"] == "bm25"
    assert data["k"] == 5
    assert data["collection_size"] == 4
    assert data["total_matches"] == 3
    assert len(data["results"]) == 3

    first, second, third = data["results"]
    assert first["rank"] == 1
    assert first["book_id"] == 2
    assert first["score"] == pytest.approx(1.1312204285273924, abs=1e-12)

    assert second["rank"] == 2
    assert second["book_id"] == 1
    assert second["score"] == pytest.approx(1.0874651488830924, abs=1e-12)

    assert third["rank"] == 3
    assert third["book_id"] == 3
    assert third["score"] == pytest.approx(0.5224534390088474, abs=1e-12)

    assert repeated_resp.json()["results"] == data["results"]


def test_bm25_smoothed_idf_scores_terms_appearing_in_all_books() -> None:
    collection = build_collection(
        [
            make_book(1, "wizard", "magic school"),
            make_book(2, "wizard", "magic castle"),
            make_book(3, "castle", "dragon magic"),
        ]
    )

    with TestClient(create_app(collection=collection)) as client:
        response = client.get(
            "/api/search",
            params={"q": "wizard magic", "method": "bm25", "k": 5},
        )

    assert response.status_code == 200
    data = response.json()
    assert data["total_matches"] == 3
    assert [r["book_id"] for r in data["results"]] == [1, 2, 3]

    first, second, third = data["results"]
    assert first["score"] == pytest.approx(0.6035350218702582, abs=1e-12)
    assert second["score"] == pytest.approx(0.6035350218702582, abs=1e-12)
    assert third["score"] == pytest.approx(0.13353139262452257, abs=1e-12)


def test_bm25_tie_breaking_orders_by_rating_reviews_then_book_id() -> None:
    collection = build_collection(
        [
            make_book(10, "astronomy", "telescope", avg_rating=4.5, num_ratings=100),
            make_book(5, "astronomy", "telescope", avg_rating=4.5, num_ratings=500),
            make_book(2, "astronomy", "telescope", avg_rating=4.5, num_ratings=500),
            make_book(1, "astronomy", "telescope", avg_rating=4.2, num_ratings=9999),
            make_book(99, "cooking", "recipe", avg_rating=5.0, num_ratings=99999),
        ]
    )

    with TestClient(create_app(collection=collection)) as client:
        response = client.get(
            "/api/search",
            params={"q": "astronomy telescope", "method": "bm25", "k": 5},
        )

    assert response.status_code == 200
    data = response.json()
    assert data["total_matches"] == 4
    assert [r["book_id"] for r in data["results"]] == [2, 5, 10, 1]
    assert [r["rank"] for r in data["results"]] == [1, 2, 3, 4]
    scores = [r["score"] for r in data["results"]]
    assert scores[0] > 0.0
    assert all(score == pytest.approx(scores[0], abs=1e-12) for score in scores)


def test_bm25_top_k_cutoff_and_empty_inputs() -> None:
    books = [
        make_book(book_id, f"Wizardry Tale {book_id}", "Apprentices study magic.")
        for book_id in range(1, 13)
    ]
    books.append(make_book(99, "Botanical Almanac", "Gardening flowers in spring."))
    collection = build_collection(books)

    with TestClient(create_app(collection=collection)) as client:
        top5 = client.get(
            "/api/search",
            params={"q": "wizardry magic", "method": "bm25", "k": 5},
        )
        top10 = client.get(
            "/api/search",
            params={"q": "wizardry magic", "method": "bm25", "k": 10},
        )
        stopwords_only = client.get(
            "/api/search",
            params={"q": "the and of 2025 ! a x shouldn", "method": "bm25", "k": 5},
        )

    assert top5.status_code == 200
    top5_data = top5.json()
    assert top5_data["total_matches"] == 12
    assert len(top5_data["results"]) == 5
    assert [r["rank"] for r in top5_data["results"]] == [1, 2, 3, 4, 5]

    assert top10.status_code == 200
    top10_data = top10.json()
    assert top10_data["total_matches"] == 12
    assert len(top10_data["results"]) == 10
    assert [r["rank"] for r in top10_data["results"]] == list(range(1, 11))

    assert stopwords_only.status_code == 200
    stop_data = stopwords_only.json()
    assert stop_data["total_matches"] == 0
    assert stop_data["results"] == []

    empty_collection = build_collection([])
    with TestClient(create_app(collection=empty_collection)) as client:
        empty_resp = client.get(
            "/api/search",
            params={"q": "wizard", "method": "bm25", "k": 5},
        )

    assert empty_resp.status_code == 200
    empty_data = empty_resp.json()
    assert empty_data["collection_size"] == 0
    assert empty_data["total_matches"] == 0
    assert empty_data["results"] == []


def test_full_collection_bm25_smoke_and_notebook_parity() -> None:
    with TestClient(create_app()) as client:
        response = client.get(
            "/api/search",
            params={"q": "wizard magic school fantasy", "method": "bm25", "k": 10},
        )

    assert response.status_code == 200
    data = response.json()
    assert data["collection_size"] == 9820
    assert data["total_matches"] > 10
    assert len(data["results"]) == 10
    assert [r["book_id"] for r in data["results"]] == [
        284,
        7809,
        3711,
        5125,
        2,
        6096,
        3239,
        2911,
        5484,
        7837,
    ]

    expected_scores = [
        17.085129,
        16.625512,
        15.724229,
        15.699822,
        15.450656,
        14.429604,
        14.305961,
        14.203059,
        13.965773,
        13.894537,
    ]
    for hit, expected in zip(data["results"], expected_scores, strict=True):
        assert hit["score"] == pytest.approx(expected, abs=1e-5)
