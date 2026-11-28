from dataclasses import dataclass
import re
from typing import NamedTuple

from ir.collection import Book, Collection
from ir.preprocessing import normalize_terms

BOOLEAN_SYNTAX_EXAMPLE = (
    'Contoh sintaks yang benar: "wizard AND magic", '
    '"(dystopian OR totalitarian) AND NOT fiction".'
)

_BOOLEAN_TOKEN_RE = re.compile(r"\(|\)|[A-Za-z0-9_'’`-]+")
_OPERATORS = frozenset({"AND", "OR", "NOT"})


class _Token(NamedTuple):
    kind: str
    raw: str


class BooleanQuerySyntaxError(ValueError):
    """Raised when a Boolean query contains invalid operator or parenthesis syntax."""


@dataclass(frozen=True)
class BooleanSearchResult:
    """Result container for unranked Binary Match Boolean Retrieval."""

    total_matches: int
    books: list[Book]
    query_terms: list[str]
    implicit_and_used: bool = False
    empty_after_preprocessing: bool = False


def intersect_postings(p1: list[int], p2: list[int]) -> list[int]:
    """Two-pointer intersection of two ascending posting lists, shortest first."""
    if len(p1) > len(p2):
        p1, p2 = p2, p1
    result: list[int] = []
    i = 0
    j = 0
    while i < len(p1) and j < len(p2):
        if p1[i] == p2[j]:
            result.append(p1[i])
            i += 1
            j += 1
        elif p1[i] < p2[j]:
            i += 1
        else:
            j += 1
    return result


def union_postings(p1: list[int], p2: list[int]) -> list[int]:
    """Two-pointer union of two ascending posting lists without duplicates."""
    result: list[int] = []
    i = 0
    j = 0
    while i < len(p1) and j < len(p2):
        if p1[i] == p2[j]:
            result.append(p1[i])
            i += 1
            j += 1
        elif p1[i] < p2[j]:
            result.append(p1[i])
            i += 1
        else:
            result.append(p2[j])
            j += 1
    if i < len(p1):
        result.extend(p1[i:])
    if j < len(p2):
        result.extend(p2[j:])
    return result


def complement_postings(universe: list[int], postings: list[int]) -> list[int]:
    """Two-pointer set complement returning ascending book IDs in universe - postings."""
    result: list[int] = []
    i = 0
    j = 0
    while i < len(universe) and j < len(postings):
        if universe[i] == postings[j]:
            i += 1
            j += 1
        elif universe[i] < postings[j]:
            result.append(universe[i])
            i += 1
        else:
            j += 1
    if i < len(universe):
        result.extend(universe[i:])
    return result


def _intersect_all(postings_lists: list[list[int]]) -> list[int]:
    """Intersect non-empty sequence of posting lists, processing shortest first."""
    ordered = sorted(postings_lists, key=len)
    acc = ordered[0]
    for nxt in ordered[1:]:
        acc = intersect_postings(acc, nxt)
    return acc


def _tokenize(query: str) -> list[_Token]:
    tokens: list[_Token] = []
    for raw in _BOOLEAN_TOKEN_RE.findall(query):
        if raw == "(":
            tokens.append(_Token("LPAREN", raw))
        elif raw == ")":
            tokens.append(_Token("RPAREN", raw))
        else:
            upper = raw.upper()
            if upper in _OPERATORS:
                tokens.append(_Token(upper, raw))
            else:
                tokens.append(_Token("TERM", raw))
    return tokens


def _term_postings(collection: Collection, terms: list[str]) -> list[int]:
    if not terms:
        return []
    unique_postings = [
        collection.index.get_postings(term)[0]
        for term in dict.fromkeys(terms)
    ]
    return _intersect_all(unique_postings)


def search_boolean(collection: Collection, query: str, k: int) -> BooleanSearchResult:
    """Evaluate a Boolean query using two-pointer posting merges and ascending book ID order."""
    tokens = _tokenize(query)
    if not tokens:
        return BooleanSearchResult(
            total_matches=0,
            books=[],
            implicit_and_used=False,
            query_terms=[],
            empty_after_preprocessing=True,
        )

    pos = 0
    implicit_and_used = False
    positive_terms: list[str] = []
    has_normalized_terms = False

    def peek() -> _Token | None:
        return tokens[pos] if pos < len(tokens) else None

    def consume() -> _Token:
        nonlocal pos
        tok = tokens[pos]
        pos += 1
        return tok

    def _syntax_error(detail: str) -> BooleanQuerySyntaxError:
        return BooleanQuerySyntaxError(
            f"Sintaks Boolean Query tidak valid: {detail} {BOOLEAN_SYNTAX_EXAMPLE}"
        )

    def parse_or(negated: bool = False) -> list[int]:
        left = parse_and(negated=negated)
        while (tok := peek()) is not None and tok.kind == "OR":
            _, raw_op = consume()
            left = union_postings(left, parse_and(after_op=raw_op, negated=negated))
        return left

    def parse_and(after_op: str | None = None, negated: bool = False) -> list[int]:
        nonlocal implicit_and_used
        operands = [parse_not(after_op=after_op, negated=negated)]
        while (tok := peek()) is not None:
            if tok.kind == "AND":
                _, raw_op = consume()
                operands.append(parse_not(after_op=raw_op, negated=negated))
            elif tok.kind in {"TERM", "LPAREN", "NOT"}:
                implicit_and_used = True
                operands.append(parse_not(negated=negated))
            else:
                break
        return _intersect_all(operands)

    def parse_not(after_op: str | None = None, negated: bool = False) -> list[int]:
        if (tok := peek()) is not None and tok.kind == "NOT":
            _, raw_op = consume()
            return complement_postings(
                collection.universe,
                parse_not(after_op=raw_op, negated=not negated),
            )
        return parse_primary(after_op=after_op, negated=negated)

    def parse_primary(after_op: str | None = None, negated: bool = False) -> list[int]:
        nonlocal has_normalized_terms
        tok = peek()
        if tok is None:
            op_label = after_op or "query"
            raise _syntax_error(
                f"operator '{op_label}' membutuhkan kata kunci atau ekspresi setelahnya."
            )
        if tok.kind == "LPAREN":
            consume()
            if (next_tok := peek()) is not None and next_tok.kind == "RPAREN":
                raise _syntax_error("tanda kurung kosong '()' tidak diperbolehkan.")
            val = parse_or(negated=negated)
            closing = peek()
            if closing is None or closing.kind != "RPAREN":
                raise _syntax_error("tanda kurung buka '(' tidak memiliki penutup ')'.")
            consume()
            return val
        if tok.kind == "RPAREN":
            if after_op is not None:
                raise _syntax_error(
                    f"operator '{after_op}' tidak boleh langsung diikuti tanda kurung tutup ')'."
                )
            raise _syntax_error("tanda kurung tutup ')' tidak berpasangan.")
        if tok.kind in {"AND", "OR"}:
            raise _syntax_error(f"operator '{tok.raw}' berada pada posisi yang tidak sah.")
        consume()
        terms = normalize_terms(tok.raw)
        if terms:
            has_normalized_terms = True
            if not negated:
                positive_terms.extend(terms)
        return _term_postings(collection, terms)

    matched_ids = parse_or()
    if (leftover := peek()) is not None:
        if leftover.kind == "RPAREN":
            raise _syntax_error("tanda kurung tutup ')' tidak berpasangan.")
        raise _syntax_error(f"token '{leftover.raw}' tidak terduga.")
    if not has_normalized_terms:
        return BooleanSearchResult(
            total_matches=0,
            books=[],
            implicit_and_used=False,
            query_terms=[],
            empty_after_preprocessing=True,
        )
    display_books = [collection.books_by_id[book_id] for book_id in matched_ids[:k]]
    return BooleanSearchResult(
        total_matches=len(matched_ids),
        books=display_books,
        implicit_and_used=implicit_and_used,
        query_terms=list(dict.fromkeys(positive_terms)),
        empty_after_preprocessing=False,
    )
