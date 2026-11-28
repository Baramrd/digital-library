from ir.collection import Book


def make_book(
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
    """Create a Book fixture with sensible defaults for search tests."""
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
