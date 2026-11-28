import pytest
from fastapi.testclient import TestClient

from ir.collection import build_collection
from main import create_app
from tests.helpers import make_book


@pytest.mark.parametrize("method", ["vsm", "bm25"])
def test_ranked_search_returns_unique_normalized_query_terms(method: str) -> None:
    collection = build_collection(
        [
            make_book(1, "The Golden Wizard", "A magical adventure filled with fantasies."),
            make_book(2, "Botanical Almanac", "Gardening flowers in spring."),
        ]
    )

    with TestClient(create_app(collection=collection)) as client:
        normalized_resp = client.get(
            "/api/search",
            params={
                "q": "Wizards' MAGICAL wizard https://example.com/dragon 1984 the &amp; fantasies",
                "method": method,
                "k": 5,
            },
        )
        repeated_resp = client.get(
            "/api/search",
            params={"q": "fantasy magic fantasy wizard magic", "method": method, "k": 5},
        )
        empty_cases = [
            client.get("/api/search", params={"q": raw_q, "method": method, "k": 5})
            for raw_q in ("", "   ", "the and of", "!!!", "1984 a x")
        ]
        unmatched_resp = client.get(
            "/api/search",
            params={"q": "zzzznonexistent", "method": method, "k": 5},
        )

    assert normalized_resp.status_code == 200
    norm_data = normalized_resp.json()
    assert norm_data["query_terms"] == ["wizard", "magic", "fantasi"]
    assert norm_data["total_matches"] == 1

    assert repeated_resp.status_code == 200
    assert repeated_resp.json()["query_terms"] == ["fantasi", "magic", "wizard"]

    for resp in empty_cases:
        assert resp.status_code == 200
        data = resp.json()
        assert data["query_terms"] == []
        assert data["total_matches"] == 0

    assert unmatched_resp.status_code == 200
    unmatched_data = unmatched_resp.json()
    assert unmatched_data["query_terms"] == ["zzzznonexist"]
    assert unmatched_data["total_matches"] == 0


def test_vsm_all_doc_term_and_bm25_empty_collection_preserve_query_terms() -> None:
    common_collection = build_collection(
        [
            make_book(1, "Magic One", "magic"),
            make_book(2, "Magic Two", "magic"),
        ]
    )
    empty_collection = build_collection([])

    with TestClient(create_app(collection=common_collection)) as client:
        vsm_all_docs = client.get(
            "/api/search",
            params={"q": "magical", "method": "vsm", "k": 5},
        )

    assert vsm_all_docs.status_code == 200
    vsm_data = vsm_all_docs.json()
    assert vsm_data["query_terms"] == ["magic"]
    assert vsm_data["total_matches"] == 0

    with TestClient(create_app(collection=empty_collection)) as client:
        bm25_empty = client.get(
            "/api/search",
            params={"q": "magical", "method": "bm25", "k": 5},
        )

    assert bm25_empty.status_code == 200
    bm25_data = bm25_empty.json()
    assert bm25_data["query_terms"] == ["magic"]
    assert bm25_data["total_matches"] == 0


def test_boolean_search_returns_positive_normalized_query_terms() -> None:
    collection = build_collection(
        [
            make_book(1, "Dystopian Fiction", "classic dystopian fiction novel"),
            make_book(2, "Totalitarian History", "totalitarian state analysis"),
            make_book(3, "Wizard's Sci-Fi", "wizard school magical academy"),
            make_book(4, "Dark Dragon", "dark dragon castle"),
        ]
    )

    with TestClient(create_app(collection=collection)) as client:
        explicit_and = client.get(
            "/api/search",
            params={"q": "wizard AND magic", "method": "boolean", "k": 10},
        )
        dedup_stemmed = client.get(
            "/api/search",
            params={"q": "wizards AND magical AND wizard", "method": "boolean", "k": 10},
        )
        implicit_and = client.get(
            "/api/search",
            params={"q": "wizards magical wizard", "method": "boolean", "k": 10},
        )
        punctuation_hyphen = client.get(
            "/api/search",
            params={"q": "Wizard's AND sci-fi", "method": "boolean", "k": 10},
        )
        parens_not = client.get(
            "/api/search",
            params={"q": "(dystopian OR totalitarian) AND NOT fiction", "method": "boolean", "k": 10},
        )
        precedence_not = client.get(
            "/api/search",
            params={"q": "dystopian OR totalitarian AND NOT fiction", "method": "boolean", "k": 10},
        )
        double_not = client.get(
            "/api/search",
            params={"q": "NOT NOT wizard", "method": "boolean", "k": 10},
        )
        demorgan_not = client.get(
            "/api/search",
            params={"q": "NOT (wizard AND NOT dragon)", "method": "boolean", "k": 10},
        )
        only_not = client.get(
            "/api/search",
            params={"q": "NOT dark", "method": "boolean", "k": 10},
        )
        empty_cases = [
            client.get("/api/search", params={"q": raw_q, "method": "boolean", "k": 10})
            for raw_q in ("", "   ", "!!!", "the of")
        ]

    assert explicit_and.status_code == 200
    assert explicit_and.json()["query_terms"] == ["wizard", "magic"]

    assert dedup_stemmed.status_code == 200
    assert dedup_stemmed.json()["query_terms"] == ["wizard", "magic"]

    assert implicit_and.status_code == 200
    implicit_data = implicit_and.json()
    assert implicit_data["implicit_and_used"] is True
    assert implicit_data["query_terms"] == ["wizard", "magic"]

    assert punctuation_hyphen.status_code == 200
    assert punctuation_hyphen.json()["query_terms"] == ["wizard", "sci", "fi"]

    assert parens_not.status_code == 200
    assert parens_not.json()["query_terms"] == ["dystopian", "totalitarian"]

    assert precedence_not.status_code == 200
    precedence_data = precedence_not.json()
    assert precedence_data["query_terms"] == ["dystopian", "totalitarian"]
    assert [r["book_id"] for r in precedence_data["results"]] == [1, 2]

    assert double_not.status_code == 200
    assert double_not.json()["query_terms"] == ["wizard"]

    assert demorgan_not.status_code == 200
    assert demorgan_not.json()["query_terms"] == ["dragon"]

    assert only_not.status_code == 200
    assert only_not.json()["query_terms"] == []

    for resp in empty_cases:
        assert resp.status_code == 200
        assert resp.json()["query_terms"] == []


@pytest.mark.parametrize("method", ["vsm", "bm25", "boolean"])
def test_results_include_both_snippet_and_full_description(method: str) -> None:
    short_desc = "A concise wizard tale."
    long_desc = (
        "First paragraph about an ancient enchanted academy where young apprentices study alchemy "
        "and starlight spells.\n\n"
        "Second paragraph reveals hidden libraries, silver potions, and forgotten wizards beneath "
        "the northern mountains before winter descends upon the quiet kingdom."
    )
    assert len(long_desc) > 250

    collection = build_collection(
        [
            make_book(1, "Long Academy Tale", long_desc),
            make_book(2, "Short Wizard Tale", short_desc),
            make_book(3, "Botanical Almanac", "Gardening flowers in spring."),
        ]
    )

    with TestClient(create_app(collection=collection)) as client:
        response = client.get(
            "/api/search",
            params={"q": "wizard", "method": method, "k": 5},
        )

    assert response.status_code == 200
    by_id = {item["book_id"]: item for item in response.json()["results"]}
    assert set(by_id) == {1, 2}

    long_item = by_id[1]
    assert long_item["snippet"].endswith("...")
    assert 150 <= len(long_item["snippet"]) <= 223
    assert long_item["description"] == long_desc
    assert "\n\n" in long_item["description"]
    assert len(long_item["description"]) > len(long_item["snippet"])

    short_item = by_id[2]
    assert short_item["snippet"] == short_desc
    assert short_item["description"] == short_desc


def test_full_collection_reading_aids_smoke_across_all_methods() -> None:
    with TestClient(create_app()) as client:
        vsm_resp = client.get(
            "/api/search",
            params={"q": "wizard magic school fantasy", "method": "vsm", "k": 5},
        )
        bm25_resp = client.get(
            "/api/search",
            params={"q": "wizard magic school fantasy", "method": "bm25", "k": 5},
        )
        boolean_resp = client.get(
            "/api/search",
            params={"q": "(dystopian OR totalitarian) AND NOT fiction", "method": "boolean", "k": 5},
        )

    assert vsm_resp.status_code == 200
    vsm_data = vsm_resp.json()
    assert vsm_data["query_terms"] == ["wizard", "magic", "school", "fantasi"]
    assert len(vsm_data["results"]) == 5
    for item in vsm_data["results"]:
        assert item["snippet"]
        assert len(item["snippet"]) <= 223
        assert len(item["description"]) > len(item["snippet"])

    assert bm25_resp.status_code == 200
    bm25_data = bm25_resp.json()
    assert bm25_data["query_terms"] == ["wizard", "magic", "school", "fantasi"]
    top_bm25 = bm25_data["results"][0]
    assert top_bm25["book_id"] == 284
    assert "magically" in top_bm25["snippet"].lower()
    assert "school" in top_bm25["description"].lower()
    assert len(top_bm25["description"]) > len(top_bm25["snippet"])

    assert boolean_resp.status_code == 200
    bool_data = boolean_resp.json()
    assert bool_data["query_terms"] == ["dystopian", "totalitarian"]
    assert len(bool_data["results"]) == 5
    for item in bool_data["results"]:
        assert item["snippet"]
        assert len(item["description"]) >= len(item["snippet"])
