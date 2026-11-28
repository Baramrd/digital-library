import pytest
from fastapi.testclient import TestClient

from ir.collection import Book, build_collection
from main import create_app


def _make_book(
    book_id: int,
    title: str,
    description: str,
    *,
    author: str = "a",
    genres: list[str] | None = None,
    avg_rating: float = 4.0,
    num_ratings: int = 100,
    url: str | None = None,
) -> Book:
    return Book(
        book_id=book_id,
        title=title,
        author=author,
        genres=genres or [],
        avg_rating=avg_rating,
        num_ratings=num_ratings,
        description=description,
        url=url or f"https://www.goodreads.com/book/show/{book_id}",
    )


def test_health_endpoint_returns_ok() -> None:
    collection = build_collection([])
    with TestClient(create_app(collection=collection)) as client:
        response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "message": "FastAPI backend is running",
    }


def test_vsm_matches_manual_mini_corpus_calculation_and_excludes_zero_scores() -> None:
    collection = build_collection(
        [
            _make_book(1, "wizard", "magic school"),
            _make_book(2, "wizard", "magic castle"),
            _make_book(3, "castle", "dragon magic"),
        ]
    )

    with TestClient(create_app(collection=collection)) as client:
        response = client.get("/api/search", params={"q": "wizard magic", "method": "vsm", "k": 5})

    assert response.status_code == 200
    data = response.json()
    assert data["query"] == "wizard magic"
    assert data["method"] == "vsm"
    assert data["k"] == 5
    assert data["collection_size"] == 3
    assert data["total_matches"] == 2
    assert len(data["results"]) == 2

    first, second = data["results"]
    assert first["rank"] == 1
    assert first["book_id"] == 2
    assert first["score"] == pytest.approx(0.7071067811865475, abs=1e-12)

    assert second["rank"] == 2
    assert second["book_id"] == 1
    assert second["score"] == pytest.approx(0.3462415530579614, abs=1e-12)


def test_normalization_applies_identically_to_books_and_queries() -> None:
    collection = build_collection(
        [
            _make_book(
                1,
                "Wizard&#39;s CASTLES &amp; 1984",
                "https://goodreads.com/book/dragon www.example.org/alchemy magician’s shouldn the about x",
            ),
            _make_book(2, "Dragon", "alchemy quest"),
            _make_book(3, "Astronomy", "telescope"),
        ]
    )

    with TestClient(create_app(collection=collection)) as client:
        matched = client.get(
            "/api/search",
            params={
                "q": "Wizards' https://ignored.example/dragon www.ignored.org/alchemy &amp; 1984 the shouldn x",
                "method": "vsm",
                "k": 5,
            },
        )
        stopwords_only = client.get(
            "/api/search",
            params={"q": "the and of 2025 ! a x shouldn", "method": "vsm", "k": 5},
        )

    assert matched.status_code == 200
    matched_data = matched.json()
    assert matched_data["total_matches"] == 1
    assert [r["book_id"] for r in matched_data["results"]] == [1]

    assert stopwords_only.status_code == 200
    stop_data = stopwords_only.json()
    assert stop_data["total_matches"] == 0
    assert stop_data["results"] == []


def test_vsm_tie_breaking_orders_by_rating_reviews_then_book_id() -> None:
    collection = build_collection(
        [
            _make_book(10, "astronomy", "telescope", avg_rating=4.5, num_ratings=100),
            _make_book(5, "astronomy", "telescope", avg_rating=4.5, num_ratings=500),
            _make_book(2, "astronomy", "telescope", avg_rating=4.5, num_ratings=500),
            _make_book(1, "astronomy", "telescope", avg_rating=4.2, num_ratings=9999),
            _make_book(99, "cooking", "recipe", avg_rating=5.0, num_ratings=99999),
        ]
    )

    with TestClient(create_app(collection=collection)) as client:
        response = client.get(
            "/api/search",
            params={"q": "astronomy telescope", "method": "vsm", "k": 5},
        )

    assert response.status_code == 200
    data = response.json()
    assert data["total_matches"] == 4
    assert [r["book_id"] for r in data["results"]] == [2, 5, 10, 1]
    assert [r["rank"] for r in data["results"]] == [1, 2, 3, 4]


def test_top_k_cutoff_reports_full_total_matches_and_formats_snippet_and_metadata() -> None:
    long_desc = (
        "Enchanted wizardry fills every corridor of the ancient academy where young apprentices "
        "study alchemy, starlight spells, enchanted mirrors, silver potions, and forgotten tales "
        "across towering libraries beneath the northern mountains before winter descends upon "
        "every quiet kingdom and hidden valley."
    )
    assert len(long_desc) > 260

    books = [
        _make_book(
            1,
            "Ancient Academy of Enchanted Wizardry",
            long_desc,
            author="Elena Vance",
            genres=["Fantasy", "Magic"],
            avg_rating=4.85,
            num_ratings=12345,
            url="https://www.goodreads.com/book/show/1-academy",
        )
    ]
    for book_id in range(2, 13):
        books.append(
            _make_book(
                book_id,
                f"Wizardry Tale {book_id}",
                "Apprentices practice basic wizardry lessons.",
                author=f"Author {book_id}",
                genres=["Fantasy"],
                avg_rating=4.0,
                num_ratings=100 + book_id,
            )
        )
    books.append(_make_book(99, "Botanical Almanac", "Gardening flowers in spring."))

    collection = build_collection(books)

    with TestClient(create_app(collection=collection)) as client:
        top5 = client.get(
            "/api/search",
            params={"q": "ancient enchanted wizardry", "method": "vsm", "k": 5},
        )
        top10 = client.get(
            "/api/search",
            params={"q": "ancient enchanted wizardry", "method": "vsm", "k": 10},
        )

    assert top5.status_code == 200
    top5_data = top5.json()
    assert top5_data["total_matches"] == 12
    assert len(top5_data["results"]) == 5
    assert [r["rank"] for r in top5_data["results"]] == [1, 2, 3, 4, 5]

    first = top5_data["results"][0]
    assert first["book_id"] == 1
    assert first["title"] == "Ancient Academy of Enchanted Wizardry"
    assert first["author"] == "Elena Vance"
    assert first["genres"] == ["Fantasy", "Magic"]
    assert first["avg_rating"] == 4.85
    assert first["num_ratings"] == 12345
    assert first["url"] == "https://www.goodreads.com/book/show/1-academy"
    assert first["snippet"].endswith("...")
    assert 150 <= len(first["snippet"]) <= 223
    snippet_body = first["snippet"][:-3]
    assert long_desc.startswith(snippet_body)
    assert long_desc[len(snippet_body)] in (" ", ",", ";")

    assert top10.status_code == 200
    top10_data = top10.json()
    assert top10_data["total_matches"] == 12
    assert len(top10_data["results"]) == 10
    assert [r["rank"] for r in top10_data["results"]] == list(range(1, 11))


def test_invalid_method_or_k_returns_400_with_indonesian_error() -> None:
    collection = build_collection([_make_book(1, "Wizard", "Magic academy")])

    with TestClient(create_app(collection=collection)) as client:
        bad_method = client.get("/api/search", params={"q": "wizard", "method": "unknown", "k": 5})
        bad_k = client.get("/api/search", params={"q": "wizard", "method": "vsm", "k": 7})

    assert bad_method.status_code == 400
    assert bad_method.json()["detail"]
    assert bad_k.status_code == 400
    assert bad_k.json()["detail"]


def test_build_from_mini_csv_and_reload_artifact_matches_vsm_parity(tmp_path) -> None:
    from ir.collection import build_collection_from_csv, save_collection

    csv_path = tmp_path / "mini.csv"
    csv_path.write_text(
        "\n".join(
            [
                ",Book,Author,Description,Genres,Avg_Rating,Num_Ratings,URL",
                '0,Dropped Missing Desc,Someone,,"[\'Fiction\']",4.0,10,https://example.com/drop1',
                '1,,Someone,Dropped missing title,"[\'Fiction\']",4.0,10,https://example.com/drop2',
                '2,wizard,,magic school,"[\'Fantasy\', \'Magic\']",4.5,"1,250",https://example.com/1',
                '3,wizard,Unknown,duplicate should be ignored,"[\'Fantasy\']",1.0,5,https://example.com/dup',
                '4,wizard castle,Unknown,magic,"[\'Fantasy\', \'Magic\']",4.2,200,https://example.com/2',
                '5,castle,Unknown,dragon magic,"[\'Fantasy\', \'Magic\']",4.1,300,https://example.com/3',
            ]
        ),
        encoding="utf-8",
    )

    built_collection = build_collection_from_csv(csv_path)
    artifact_path = tmp_path / "mini_index.json.gz"
    save_collection(built_collection, artifact_path)

    with TestClient(create_app(index_path=artifact_path)) as client:
        response = client.get("/api/search", params={"q": "wizard magic", "method": "vsm", "k": 5})

    assert response.status_code == 200
    data = response.json()
    assert data["collection_size"] == 3
    assert data["total_matches"] == 2
    assert [r["book_id"] for r in data["results"]] == [2, 1]

    first, second = data["results"]
    assert first["score"] == pytest.approx(0.7071067811865475, abs=1e-12)
    assert second["score"] == pytest.approx(0.3462415530579614, abs=1e-12)
    assert second["author"] == "Unknown"
    assert second["genres"] == ["Fantasy", "Magic"]
    assert second["num_ratings"] == 1250


def test_full_collection_vsm_smoke_and_notebook_parity() -> None:
    with TestClient(create_app()) as client:
        response = client.get(
            "/api/search",
            params={"q": "wizard magic school fantasy", "method": "vsm", "k": 5},
        )

    assert response.status_code == 200
    data = response.json()
    assert data["collection_size"] == 9820
    assert data["total_matches"] > 5
    assert len(data["results"]) == 5
    assert [r["book_id"] for r in data["results"]] == [7809, 3711, 9584, 284, 3239]

    expected_scores = [0.399256, 0.393446, 0.350466, 0.350212, 0.319231]
    for hit, expected in zip(data["results"], expected_scores):
        assert hit["score"] == pytest.approx(expected, abs=1e-5)





