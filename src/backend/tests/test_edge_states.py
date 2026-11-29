from fastapi.testclient import TestClient
import pytest

from ir.collection import build_collection
from main import create_app
from tests.helpers import make_book

NATURAL_PRESETS = (
    "wizard magic school fantasy",
    "dystopian totalitarian society surveillance",
    "world war ii holocaust survival",
    "personal finance wealth investing habits",
    "detective murder mystery london",
)

BOOLEAN_PRESETS = (
    "(wizard OR magic) AND school AND fantasy",
    "(dystopian OR totalitarian) AND NOT fiction",
    "(holocaust OR nazi) AND survival AND NOT fiction",
    "(finance OR wealth OR investing) AND money",
    "detective AND murder AND (london OR mystery)",
)


@pytest.mark.parametrize("method", ["vsm", "bm25", "boolean"])
def test_empty_and_stopword_queries_flag_empty_after_preprocessing_across_methods(
    method: str,
) -> None:
    collection = build_collection(
        [
            make_book(1, "The Wizard", "A magical school story."),
            make_book(2, "Dragon Castle", "Fire and ancient magic."),
        ]
    )

    blank_queries = ("", "   ")
    stopword_queries = [
        "the and of",
        "the of",
        "!!! ???",
        "1984 2025",
        "a x",
        "https://example.com/dragon",
        "&amp;",
    ]

    with TestClient(create_app(collection=collection)) as client:
        blank_responses = [
            client.get("/api/search", params={"q": raw_q, "method": method, "k": 5})
            for raw_q in blank_queries
        ]
        stopword_responses = [
            client.get("/api/search", params={"q": raw_q, "method": method, "k": 5})
            for raw_q in stopword_queries
        ]

    for resp in blank_responses:
        assert resp.status_code == 200
        data = resp.json()
        assert data["empty_after_preprocessing"] is True
        assert isinstance(data["message"], str) and data["message"].strip()
        assert "kosong" in data["message"].lower()
        assert data["total_matches"] == 0
        assert data["results"] == []
        assert data["query_terms"] == []
        assert data["implicit_and_used"] is False

    for resp in stopword_responses:
        assert resp.status_code == 200
        data = resp.json()
        assert data["empty_after_preprocessing"] is True
        assert isinstance(data["message"], str) and data["message"].strip()
        msg_lower = data["message"].lower()
        assert "normalisasi" in msg_lower and "stopword" in msg_lower
        assert data["total_matches"] == 0
        assert data["results"] == []
        assert data["query_terms"] == []
        assert data["implicit_and_used"] is False


@pytest.mark.parametrize(
    "raw_query",
    ["NOT the", "NOT 1984", "NOT (the OR of)", "NOT NOT the"],
)
def test_boolean_negated_stopword_only_queries_do_not_return_collection(
    raw_query: str,
) -> None:
    collection = build_collection(
        [
            make_book(1, "Wizard Academy", "Magic school tales."),
            make_book(2, "Dragon Quest", "Ancient dragon lore."),
            make_book(3, "Botanical Guide", "Gardening in spring."),
        ]
    )

    with TestClient(create_app(collection=collection)) as client:
        resp = client.get(
            "/api/search",
            params={"q": raw_query, "method": "boolean", "k": 10},
        )

    assert resp.status_code == 200
    data = resp.json()
    assert data["empty_after_preprocessing"] is True
    assert isinstance(data["message"], str) and data["message"].strip()
    assert data["total_matches"] == 0
    assert data["results"] == []
    assert data["query_terms"] == []
    assert data["implicit_and_used"] is False


def test_boolean_valid_negation_is_not_flagged_empty() -> None:
    collection = build_collection(
        [
            make_book(1, "Wizard Academy", "Bright magic school."),
            make_book(2, "Dark Tower", "Dark shadow lore."),
            make_book(3, "Botanical Guide", "Gardening in spring."),
        ]
    )

    with TestClient(create_app(collection=collection)) as client:
        resp = client.get(
            "/api/search",
            params={"q": "NOT dark", "method": "boolean", "k": 10},
        )

    assert resp.status_code == 200
    data = resp.json()
    assert data["empty_after_preprocessing"] is False
    assert data["message"] is None
    assert data["query_terms"] == []
    assert data["total_matches"] == 2
    assert [hit["book_id"] for hit in data["results"]] == [1, 3]


def test_valid_zero_match_queries_are_not_flagged_empty() -> None:
    collection = build_collection(
        [
            make_book(1, "Magic One", "Wizard magic school."),
            make_book(2, "Magic Two", "Dragon magic castle."),
        ]
    )

    with TestClient(create_app(collection=collection)) as client:
        ranked_unmatched = [
            client.get(
                "/api/search",
                params={"q": "zzzznonexistent", "method": method, "k": 5},
            )
            for method in ("vsm", "bm25", "boolean")
        ]
        boolean_conjunction = client.get(
            "/api/search",
            params={"q": "wizard AND zzzznonexistent", "method": "boolean", "k": 5},
        )
        vsm_all_doc_term = client.get(
            "/api/search",
            params={"q": "magical", "method": "vsm", "k": 5},
        )

    for resp in (*ranked_unmatched, boolean_conjunction, vsm_all_doc_term):
        assert resp.status_code == 200
        data = resp.json()
        assert data["empty_after_preprocessing"] is False
        assert data["message"] is None
        assert data["total_matches"] == 0
        assert data["results"] == []
        assert len(data["query_terms"]) > 0


@pytest.mark.parametrize("bad_query", ["the AND", "(the", "AND", "NOT"])
def test_malformed_boolean_syntax_with_stopwords_still_returns_400(
    bad_query: str,
) -> None:
    collection = build_collection([make_book(1, "Wizard", "Magic school.")])

    with TestClient(create_app(collection=collection)) as client:
        resp = client.get(
            "/api/search",
            params={"q": bad_query, "method": "boolean", "k": 5},
        )

    assert resp.status_code == 400
    detail = resp.json()["detail"]
    assert "Sintaks Boolean Query tidak valid" in detail
    assert "Contoh" in detail


def test_full_collection_demo_preset_queries_return_non_empty_results() -> None:
    with TestClient(create_app()) as client:
        for method in ("vsm", "bm25"):
            for query in NATURAL_PRESETS:
                for k in (5, 10):
                    resp = client.get(
                        "/api/search",
                        params={"q": query, "method": method, "k": k},
                    )
                    assert resp.status_code == 200
                    data = resp.json()
                    assert data["empty_after_preprocessing"] is False
                    assert data["message"] is None
                    assert data["total_matches"] >= 10
                    assert len(data["results"]) == k

        for query in BOOLEAN_PRESETS:
            for k in (5, 10):
                resp = client.get(
                    "/api/search",
                    params={"q": query, "method": "boolean", "k": k},
                )
                assert resp.status_code == 200
                data = resp.json()
                assert data["empty_after_preprocessing"] is False
                assert data["message"] is None
                assert data["implicit_and_used"] is False
                assert data["total_matches"] >= 10
                assert len(data["results"]) == k
