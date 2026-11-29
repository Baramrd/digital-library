from dataclasses import dataclass
import html
import re
from typing import NamedTuple

from ir.collection import Book, Collection
from ir.preprocessing import normalize_terms

BOOLEAN_SYNTAX_EXAMPLE = (
    'Contoh sintaks yang benar: "wizard AND magic", '
    '"(dystopian OR totalitarian) AND NOT fiction".'
)

_URL_RE = re.compile(r"https?://[^\s()]+|www\.[^\s()]+", re.IGNORECASE)
_LEX_RE = re.compile(
    r"""
    (?P<WS>\s+)
    | (?P<LPAREN>\()
    | (?P<RPAREN>\))
    | (?P<SYMBOL_OP>&&|\|\||[|~])
    | (?P<AMP>&)
    | (?P<BANG>!+)
    | (?P<WORD>[A-Za-z0-9_'’`-]+)
    | (?P<OTHER>.)
    """,
    re.VERBOSE,
)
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


def _syntax_error(detail: str) -> BooleanQuerySyntaxError:
    return BooleanQuerySyntaxError(
        f"Sintaks Boolean Query tidak valid: {detail} {BOOLEAN_SYNTAX_EXAMPLE}"
    )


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


def _next_non_ws_kind(raw_tokens: list[tuple[str, str]], start: int) -> str | None:
    for idx in range(start + 1, len(raw_tokens)):
        if raw_tokens[idx][0] != "WS":
            return raw_tokens[idx][0]
    return None


def _tokenize(query: str) -> list[_Token]:
    cleaned = _URL_RE.sub(" ", html.unescape(str(query)))
    raw_tokens = [
        (match.lastgroup or "OTHER", match.group())
        for match in _LEX_RE.finditer(cleaned)
    ]

    for kind, raw in raw_tokens:
        if kind == "SYMBOL_OP":
            raise _syntax_error(
                f"simbol '{raw}' tidak didukung; gunakan operator AND, OR, atau NOT."
            )

    has_expr = any(kind in {"WORD", "LPAREN", "RPAREN"} for kind, _ in raw_tokens)
    tokens: list[_Token] = []
    for idx, (kind, raw) in enumerate(raw_tokens):
        if kind == "AMP":
            if has_expr:
                raise _syntax_error(
                    f"simbol '{raw}' tidak didukung; gunakan operator AND, OR, atau NOT."
                )
            continue
        if kind == "BANG":
            if has_expr:
                preceded_by_ws_or_start = idx == 0 or raw_tokens[idx - 1][0] == "WS"
                next_kind = _next_non_ws_kind(raw_tokens, idx)
                if preceded_by_ws_or_start or next_kind in {"WORD", "LPAREN"}:
                    raise _syntax_error(
                        f"simbol '{raw}' tidak didukung; gunakan operator AND, OR, atau NOT."
                    )
            continue
        if kind == "LPAREN":
            tokens.append(_Token("LPAREN", raw))
        elif kind == "RPAREN":
            tokens.append(_Token("RPAREN", raw))
        elif kind == "WORD":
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


def _empty_boolean_result() -> BooleanSearchResult:
    return BooleanSearchResult(
        total_matches=0,
        books=[],
        implicit_and_used=False,
        query_terms=[],
        empty_after_preprocessing=True,
    )


def search_boolean(collection: Collection, query: str, k: int) -> BooleanSearchResult:
    """Evaluate a Boolean query using two-pointer posting merges and ascending book ID order."""
    tokens = _tokenize(query)
    if not tokens:
        return _empty_boolean_result()

    pos = 0
    implicit_and_used = False
    positive_terms: list[str] = []

    def peek() -> _Token | None:
        return tokens[pos] if pos < len(tokens) else None

    def consume() -> _Token:
        nonlocal pos
        tok = tokens[pos]
        pos += 1
        return tok

    def parse_or(negated: bool = False) -> list[int] | None:
        left = parse_and(negated=negated)
        while (tok := peek()) is not None and tok.kind == "OR":
            _, raw_op = consume()
            right = parse_and(after_op=raw_op, negated=negated)
            if left is None:
                left = right
            elif right is not None:
                left = union_postings(left, right)
        return left

    def parse_and(after_op: str | None = None, negated: bool = False) -> list[int] | None:
        nonlocal implicit_and_used
        operands: list[list[int] | None] = [parse_not(after_op=after_op, negated=negated)]
        had_implicit_adjacency = False
        while (tok := peek()) is not None:
            if tok.kind == "AND":
                _, raw_op = consume()
                operands.append(parse_not(after_op=raw_op, negated=negated))
            elif tok.kind in {"TERM", "LPAREN", "NOT"}:
                had_implicit_adjacency = True
                operands.append(parse_not(negated=negated))
            else:
                break
        active = [op for op in operands if op is not None]
        if not active:
            return None
        if had_implicit_adjacency and len(active) >= 2:
            implicit_and_used = True
        return _intersect_all(active)

    def parse_not(after_op: str | None = None, negated: bool = False) -> list[int] | None:
        if (tok := peek()) is not None and tok.kind == "NOT":
            _, raw_op = consume()
            inner = parse_not(after_op=raw_op, negated=not negated)
            if inner is None:
                return None
            return complement_postings(collection.universe, inner)
        return parse_primary(after_op=after_op, negated=negated)

    def parse_primary(after_op: str | None = None, negated: bool = False) -> list[int] | None:
        tok = peek()
        if tok is None:
            op_label = after_op or "query"
            raise _syntax_error(
                f"operator '{op_label}' membutuhkan Term atau ekspresi setelahnya."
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
        if not terms:
            return None
        if not negated:
            positive_terms.extend(terms)
        return _term_postings(collection, terms)

    matched_ids = parse_or()
    if (leftover := peek()) is not None:
        if leftover.kind == "RPAREN":
            raise _syntax_error("tanda kurung tutup ')' tidak berpasangan.")
        raise _syntax_error(f"token '{leftover.raw}' tidak terduga.")
    if matched_ids is None:
        return _empty_boolean_result()
    display_books = [collection.books_by_id[book_id] for book_id in matched_ids[:k]]
    return BooleanSearchResult(
        total_matches=len(matched_ids),
        books=display_books,
        implicit_and_used=implicit_and_used,
        query_terms=list(dict.fromkeys(positive_terms)),
        empty_after_preprocessing=False,
    )
