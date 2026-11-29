from fastapi.testclient import TestClient
import pytest

from ir.collection import build_collection
from main import create_app
from tests.helpers import make_book


def _basic_boolean_collection():
    return build_collection(
        [
            make_book(1, "wizard", "school", avg_rating=1.5, num_ratings=10),
            make_book(2, "wizard", "magic", avg_rating=2.0, num_ratings=20),
            make_book(3, "dragon", "magic", avg_rating=3.0, num_ratings=30),
            make_book(4, "wizard", "magic dragon", avg_rating=4.5, num_ratings=500),
            make_book(5, "astronomy", "telescope", avg_rating=5.0, num_ratings=9999),
        ]
    )


def test_boolean_basic_operators_and_honest_binary_match() -> None:
    collection = _basic_boolean_collection()

    with TestClient(create_app(collection=collection)) as client:
        and_resp = client.get(
            "/api/search",
            params={"q": "wizard AND magic", "method": "boolean", "k": 10},
        )
        or_resp = client.get(
            "/api/search",
            params={"q": "wizard OR dragon", "method": "boolean", "k": 10},
        )
        not_resp = client.get(
            "/api/search",
            params={"q": "wizard AND NOT magic", "method": "boolean", "k": 10},
        )

    assert and_resp.status_code == 200
    and_data = and_resp.json()
    assert and_data["query"] == "wizard AND magic"
    assert and_data["method"] == "boolean"
    assert and_data["k"] == 10
    assert and_data["collection_size"] == 5
    assert and_data["total_matches"] == 2
    assert and_data["implicit_and_used"] is False
    assert [r["book_id"] for r in and_data["results"]] == [2, 4]
    assert all(r["rank"] is None and r["score"] is None for r in and_data["results"])

    assert or_resp.status_code == 200
    or_data = or_resp.json()
    assert or_data["total_matches"] == 4
    assert or_data["implicit_and_used"] is False
    assert [r["book_id"] for r in or_data["results"]] == [1, 2, 3, 4]
    assert all(r["rank"] is None and r["score"] is None for r in or_data["results"])

    assert not_resp.status_code == 200
    not_data = not_resp.json()
    assert not_data["total_matches"] == 1
    assert not_data["implicit_and_used"] is False
    assert [r["book_id"] for r in not_data["results"]] == [1]
    assert not_data["results"][0]["rank"] is None
    assert not_data["results"][0]["score"] is None


def test_boolean_precedence_parentheses_case_insensitivity_and_double_negation() -> None:
    collection = build_collection(
        [
            make_book(1, "Dystopian Fiction", "classic dystopian fiction novel"),
            make_book(2, "Totalitarian History", "totalitarian state analysis"),
            make_book(3, "Totalitarian Fiction", "totalitarian fiction story"),
            make_book(4, "Wizard's Sci-Fi", "wizard school academy"),
            make_book(5, "Dark Dragon School", "dragon school dark magic"),
            make_book(6, "Dragon School", "bright dragon school"),
        ]
    )

    with TestClient(create_app(collection=collection)) as client:
        no_parens = client.get(
            "/api/search",
            params={"q": "dystopian OR totalitarian AND NOT fiction", "method": "boolean", "k": 10},
        )
        with_parens = client.get(
            "/api/search",
            params={"q": "(dystopian OR totalitarian) AND NOT fiction", "method": "boolean", "k": 10},
        )
        mixed_case = client.get(
            "/api/search",
            params={"q": "(dystopian Or totalitarian) and Not fiction", "method": "boolean", "k": 10},
        )
        nested = client.get(
            "/api/search",
            params={"q": "((wizard OR dragon) AND NOT dark) AND school", "method": "boolean", "k": 10},
        )
        double_not = client.get(
            "/api/search",
            params={"q": "NOT NOT wizard", "method": "boolean", "k": 10},
        )
        normalized = client.get(
            "/api/search",
            params={"q": "Wizard's AND sci-fi", "method": "boolean", "k": 10},
        )
        not_binds_tighter_than_and = client.get(
            "/api/search",
            params={"q": "NOT fiction AND totalitarian", "method": "boolean", "k": 10},
        )

    assert no_parens.status_code == 200
    assert [r["book_id"] for r in no_parens.json()["results"]] == [1, 2]

    assert with_parens.status_code == 200
    assert [r["book_id"] for r in with_parens.json()["results"]] == [2]

    assert mixed_case.status_code == 200
    assert mixed_case.json()["implicit_and_used"] is False
    assert [r["book_id"] for r in mixed_case.json()["results"]] == [2]

    assert nested.status_code == 200
    assert nested.json()["implicit_and_used"] is False
    assert [r["book_id"] for r in nested.json()["results"]] == [4, 6]

    assert double_not.status_code == 200
    assert double_not.json()["implicit_and_used"] is False
    assert [r["book_id"] for r in double_not.json()["results"]] == [4]

    assert normalized.status_code == 200
    assert normalized.json()["implicit_and_used"] is False
    assert [r["book_id"] for r in normalized.json()["results"]] == [4]

    assert not_binds_tighter_than_and.status_code == 200
    assert not_binds_tighter_than_and.json()["implicit_and_used"] is False
    assert [r["book_id"] for r in not_binds_tighter_than_and.json()["results"]] == [2]


def test_boolean_implicit_and_and_metadata_flag() -> None:
    collection = build_collection(
        [
            make_book(1, "Wizard Magic", "school academy"),
            make_book(2, "Wizard Magic Dark", "dark school academy"),
            make_book(3, "Dragon Magic", "bright dragon magic"),
            make_book(4, "Wizard Only", "wizard castle"),
        ]
    )

    with TestClient(create_app(collection=collection)) as client:
        two_terms = client.get(
            "/api/search",
            params={"q": "wizard magic", "method": "boolean", "k": 10},
        )
        three_terms = client.get(
            "/api/search",
            params={"q": "wizard magic school", "method": "boolean", "k": 10},
        )
        group_then_term = client.get(
            "/api/search",
            params={"q": "(wizard OR dragon) magic", "method": "boolean", "k": 10},
        )
        term_then_group = client.get(
            "/api/search",
            params={"q": "wizard (magic OR school)", "method": "boolean", "k": 10},
        )
        term_then_not = client.get(
            "/api/search",
            params={"q": "wizard NOT dark", "method": "boolean", "k": 10},
        )
        explicit_and = client.get(
            "/api/search",
            params={"q": "wizard AND magic", "method": "boolean", "k": 10},
        )
        single_term = client.get(
            "/api/search",
            params={"q": "wizard", "method": "boolean", "k": 10},
        )
        leading_not = client.get(
            "/api/search",
            params={"q": "NOT dark", "method": "boolean", "k": 10},
        )
        vsm_resp = client.get(
            "/api/search",
            params={"q": "wizard magic", "method": "vsm", "k": 5},
        )
        bm25_resp = client.get(
            "/api/search",
            params={"q": "wizard magic", "method": "bm25", "k": 5},
        )

    assert two_terms.status_code == 200
    assert two_terms.json()["implicit_and_used"] is True
    assert [r["book_id"] for r in two_terms.json()["results"]] == [1, 2]

    assert three_terms.status_code == 200
    assert three_terms.json()["implicit_and_used"] is True
    assert [r["book_id"] for r in three_terms.json()["results"]] == [1, 2]

    assert group_then_term.status_code == 200
    assert group_then_term.json()["implicit_and_used"] is True
    assert [r["book_id"] for r in group_then_term.json()["results"]] == [1, 2, 3]

    assert term_then_group.status_code == 200
    assert term_then_group.json()["implicit_and_used"] is True
    assert [r["book_id"] for r in term_then_group.json()["results"]] == [1, 2]

    assert term_then_not.status_code == 200
    assert term_then_not.json()["implicit_and_used"] is True
    assert [r["book_id"] for r in term_then_not.json()["results"]] == [1, 4]

    for resp, expected_ids in [
        (explicit_and, [1, 2]),
        (single_term, [1, 2, 4]),
        (leading_not, [1, 3, 4]),
    ]:
        assert resp.status_code == 200
        assert resp.json()["implicit_and_used"] is False
        assert [r["book_id"] for r in resp.json()["results"]] == expected_ids

    assert vsm_resp.status_code == 200
    assert vsm_resp.json()["implicit_and_used"] is False
    assert bm25_resp.status_code == 200
    assert bm25_resp.json()["implicit_and_used"] is False


@pytest.mark.parametrize(
    "bad_query",
    [
        "(wizard AND magic",
        "((wizard)",
        "wizard AND magic)",
        ")",
        "()",
        "wizard AND ()",
        "(   )",
        "AND",
        "OR",
        "NOT",
        "AND wizard",
        "OR wizard",
        "wizard AND",
        "wizard OR",
        "wizard NOT",
        "(wizard AND)",
        "(wizard OR)",
        "(NOT)",
        "(AND wizard)",
        "(OR wizard)",
        "wizard AND OR magic",
        "wizard OR AND magic",
        "wizard AND AND magic",
        "wizard OR OR magic",
        "NOT AND wizard",
        "NOT OR wizard",
    ],
)
def test_boolean_malformed_syntax_returns_400_with_indonesian_error_and_example(
    bad_query: str,
) -> None:
    collection = _basic_boolean_collection()

    with TestClient(create_app(collection=collection)) as client:
        response = client.get(
            "/api/search",
            params={"q": bad_query, "method": "boolean", "k": 10},
        )

    assert response.status_code == 400
    detail = response.json()["detail"]
    assert "Sintaks Boolean Query tidak valid" in detail
    assert "Contoh" in detail


def test_boolean_top_k_cutoff_and_empty_or_stopword_edge_cases() -> None:
    books = [
        make_book(book_id, f"Wizardry Tale {book_id}", "Apprentices study magic.")
        for book_id in range(1, 13)
    ]
    books.append(make_book(99, "Botanical Almanac", "Gardening flowers in spring."))
    collection = build_collection(books)

    with TestClient(create_app(collection=collection)) as client:
        top5 = client.get(
            "/api/search",
            params={"q": "wizardry AND magic", "method": "boolean", "k": 5},
        )
        top10 = client.get(
            "/api/search",
            params={"q": "wizardry AND magic", "method": "boolean", "k": 10},
        )
        empty_cases = [
            client.get("/api/search", params={"q": raw_q, "method": "boolean", "k": 5})
            for raw_q in ("", "   ", "!!!", "zzzznonexistent", "the of")
        ]

    assert top5.status_code == 200
    top5_data = top5.json()
    assert top5_data["total_matches"] == 12
    assert [r["book_id"] for r in top5_data["results"]] == [1, 2, 3, 4, 5]
    assert all(r["rank"] is None and r["score"] is None for r in top5_data["results"])

    assert top10.status_code == 200
    top10_data = top10.json()
    assert top10_data["total_matches"] == 12
    assert [r["book_id"] for r in top10_data["results"]] == list(range(1, 11))

    for resp in empty_cases:
        assert resp.status_code == 200
        data = resp.json()
        assert data["total_matches"] == 0
        assert data["results"] == []

    empty_collection = build_collection([])
    with TestClient(create_app(collection=empty_collection)) as client:
        not_on_empty = client.get(
            "/api/search",
            params={"q": "NOT wizard", "method": "boolean", "k": 5},
        )

    assert not_on_empty.status_code == 200
    assert not_on_empty.json()["collection_size"] == 0
    assert not_on_empty.json()["total_matches"] == 0
    assert not_on_empty.json()["results"] == []


def test_full_collection_boolean_notebook_parity() -> None:
    with TestClient(create_app()) as client:
        wizard_explicit = client.get(
            "/api/search",
            params={"q": "wizard AND magic AND school AND fantasy", "method": "boolean", "k": 10},
        )
        holocaust = client.get(
            "/api/search",
            params={"q": "(holocaust OR nazi) AND survival AND NOT fiction", "method": "boolean", "k": 10},
        )
        no_parens = client.get(
            "/api/search",
            params={"q": "dystopian OR totalitarian AND NOT fiction", "method": "boolean", "k": 10},
        )
        with_parens = client.get(
            "/api/search",
            params={"q": "(dystopian OR totalitarian) AND NOT fiction", "method": "boolean", "k": 10},
        )
        lowercase_parens = client.get(
            "/api/search",
            params={"q": "(dystopian or totalitarian) and not fiction", "method": "boolean", "k": 10},
        )
        wizard_implicit = client.get(
            "/api/search",
            params={"q": "wizard magic school fantasy", "method": "boolean", "k": 10},
        )

    assert wizard_explicit.status_code == 200
    wizard_data = wizard_explicit.json()
    assert wizard_data["collection_size"] == 9820
    assert wizard_data["total_matches"] == 5
    assert wizard_data["implicit_and_used"] is False
    wizard_ids = [r["book_id"] for r in wizard_data["results"]]
    assert wizard_ids == sorted(wizard_ids)

    assert holocaust.status_code == 200
    holocaust_data = holocaust.json()
    assert holocaust_data["total_matches"] == 25
    assert len(holocaust_data["results"]) == 10
    holocaust_ids = [r["book_id"] for r in holocaust_data["results"]]
    assert holocaust_ids == sorted(holocaust_ids)
    assert all(r["rank"] is None and r["score"] is None for r in holocaust_data["results"])

    assert no_parens.status_code == 200
    assert no_parens.json()["total_matches"] == 45

    assert with_parens.status_code == 200
    with_parens_data = with_parens.json()
    assert with_parens_data["total_matches"] == 18

    assert lowercase_parens.status_code == 200
    lower_data = lowercase_parens.json()
    assert lower_data["total_matches"] == 18
    assert lower_data["implicit_and_used"] is False
    assert [r["book_id"] for r in lower_data["results"]] == [
        r["book_id"] for r in with_parens_data["results"]
    ]

    assert wizard_implicit.status_code == 200
    implicit_data = wizard_implicit.json()
    assert implicit_data["total_matches"] == 5
    assert implicit_data["implicit_and_used"] is True
    assert [r["book_id"] for r in implicit_data["results"]] == wizard_ids


def test_boolean_normalization_parity_for_html_entities_and_urls() -> None:
    collection = build_collection(
        [
            make_book(1, "Wizard's Apprentice", "A young wizard learns magic."),
            make_book(2, "Dragon Lore", "Ancient dragon fire."),
        ]
    )

    with TestClient(create_app(collection=collection)) as client:
        vsm_entity = client.get(
            "/api/search",
            params={"q": "Wizard&#39;s", "method": "vsm", "k": 10},
        )
        bool_entity = client.get(
            "/api/search",
            params={"q": "Wizard&#39;s", "method": "boolean", "k": 10},
        )
        empty_amp = client.get(
            "/api/search",
            params={"q": "&amp;", "method": "boolean", "k": 10},
        )
        empty_url = client.get(
            "/api/search",
            params={"q": "https://example.com/dragon", "method": "boolean", "k": 10},
        )

    assert vsm_entity.status_code == 200 and bool_entity.status_code == 200
    assert [b["book_id"] for b in bool_entity.json()["results"]] == [
        b["book_id"] for b in vsm_entity.json()["results"]
    ]
    assert bool_entity.json()["query_terms"] == ["wizard"]

    for resp in (empty_amp, empty_url):
        assert resp.status_code == 200
        data = resp.json()
        assert data["empty_after_preprocessing"] is True
        assert data["total_matches"] == 0
        assert data["results"] == []

    with TestClient(create_app()) as full_client:
        full_vsm = full_client.get(
            "/api/search",
            params={"q": "Wizard&#39;s", "method": "vsm", "k": 10},
        )
        full_bool = full_client.get(
            "/api/search",
            params={"q": "Wizard&#39;s", "method": "boolean", "k": 10},
        )
    assert full_vsm.status_code == 200 and full_bool.status_code == 200
    assert full_bool.json()["total_matches"] == full_vsm.json()["total_matches"] == 77


def test_boolean_stopwords_and_negated_stopwords_algebra() -> None:
    collection = build_collection(
        [
            make_book(1, "The Wizard", "Wizard academy tale."),
            make_book(2, "Lord of the Rings", "Epic ring fellowship."),
            make_book(3, "Botanical Almanac", "Spring garden guide."),
        ]
    )

    with TestClient(create_app(collection=collection)) as client:
        the_wizard = client.get(
            "/api/search",
            params={"q": "the wizard", "method": "boolean", "k": 10},
        )
        lord_rings = client.get(
            "/api/search",
            params={"q": "lord of the rings", "method": "boolean", "k": 10},
        )
        explicit_the_and = client.get(
            "/api/search",
            params={"q": "the AND wizard", "method": "boolean", "k": 10},
        )
        not_the_or_wizard = client.get(
            "/api/search",
            params={"q": "NOT the OR wizard", "method": "boolean", "k": 10},
        )
        wizard_or_not_1984 = client.get(
            "/api/search",
            params={"q": "wizard OR NOT 1984", "method": "boolean", "k": 10},
        )
        wizard_and_not_the = client.get(
            "/api/search",
            params={"q": "wizard AND NOT the", "method": "boolean", "k": 10},
        )
        not_unknown_term = client.get(
            "/api/search",
            params={"q": "NOT zzzznonexistent", "method": "boolean", "k": 10},
        )

    assert the_wizard.status_code == 200
    the_wizard_data = the_wizard.json()
    assert the_wizard_data["implicit_and_used"] is False
    assert the_wizard_data["query_terms"] == ["wizard"]
    assert [b["book_id"] for b in the_wizard_data["results"]] == [1]

    assert lord_rings.status_code == 200
    lord_data = lord_rings.json()
    assert lord_data["implicit_and_used"] is True
    assert lord_data["query_terms"] == ["lord", "ring"]
    assert [b["book_id"] for b in lord_data["results"]] == [2]

    assert explicit_the_and.status_code == 200
    explicit_data = explicit_the_and.json()
    assert explicit_data["implicit_and_used"] is False
    assert [b["book_id"] for b in explicit_data["results"]] == [1]

    for resp in (not_the_or_wizard, wizard_or_not_1984, wizard_and_not_the):
        assert resp.status_code == 200
        data = resp.json()
        assert data["empty_after_preprocessing"] is False
        assert data["total_matches"] == 1
        assert [b["book_id"] for b in data["results"]] == [1]

    assert not_unknown_term.status_code == 200
    unknown_data = not_unknown_term.json()
    assert unknown_data["empty_after_preprocessing"] is False
    assert unknown_data["total_matches"] == 3
    assert [b["book_id"] for b in unknown_data["results"]] == [1, 2, 3]


@pytest.mark.parametrize(
    "bad_query",
    [
        "wizard && magic",
        "wizard || magic",
        "wizard & magic",
        "wizard | magic",
        "!wizard",
        "!(wizard OR magic)",
        "wizard ! magic",
        "wizard AND !magic",
        "&&",
        "||",
    ],
)
def test_boolean_symbolic_operators_return_400(bad_query: str) -> None:
    collection = _basic_boolean_collection()

    with TestClient(create_app(collection=collection)) as client:
        resp = client.get(
            "/api/search",
            params={"q": bad_query, "method": "boolean", "k": 10},
        )

    assert resp.status_code == 400
    detail = resp.json()["detail"]
    assert "Sintaks Boolean Query tidak valid" in detail
    assert "Contoh" in detail
