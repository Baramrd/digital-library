export type SearchMethod = "vsm" | "bm25" | "boolean";
export type TopK = 5 | 10;

export interface BookResult {
  rank: number | null;
  score: number | null;
  book_id: number;
  title: string;
  author: string;
  genres: string[];
  avg_rating: number;
  num_ratings: number;
  snippet: string;
  description: string;
  url: string;
}

export interface SearchResponse {
  query: string;
  query_terms: string[];
  method: SearchMethod;
  k: TopK;
  total_matches: number;
  collection_size: number;
  implicit_and_used: boolean;
  empty_after_preprocessing: boolean;
  message: string | null;
  results: BookResult[];
}

export interface CatalogBook {
  book_id: number;
  title: string;
  author: string;
  genres: string[];
  avg_rating: number;
  num_ratings: number;
  snippet: string;
  description: string;
  url: string;
}

export interface CatalogResponse {
  collection_size: number;
  vocab_size: number;
  featured_books: CatalogBook[];
}

export type SearchErrorKind = "validation" | "server" | "network";

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export const NETWORK_ERROR_MESSAGE = `Tidak dapat terhubung ke layanan pencarian (${API_URL}). Pastikan server backend sedang berjalan lalu coba ulang.`;

export class SearchApiError extends Error {
  readonly kind: SearchErrorKind;

  constructor(message: string, kind: SearchErrorKind) {
    super(message);
    this.name = "SearchApiError";
    this.kind = kind;
  }
}

export async function searchBooks(
  query: string,
  method: SearchMethod,
  k: TopK,
  signal?: AbortSignal,
): Promise<SearchResponse> {
  const params = new URLSearchParams({
    q: query,
    method,
    k: String(k),
  });

  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/search?${params.toString()}`, {
      cache: "no-store",
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new SearchApiError(NETWORK_ERROR_MESSAGE, "network");
  }

  if (!res.ok) {
    let parsedDetail: string | undefined;
    try {
      const errBody = (await res.json()) as { detail?: string };
      if (typeof errBody.detail === "string" && errBody.detail.trim()) {
        parsedDetail = errBody.detail;
      }
    } catch {
      // Ignore non-JSON error body
    }

    if (res.status >= 400 && res.status < 500) {
      throw new SearchApiError(
        parsedDetail ?? `Permintaan pencarian tidak valid (HTTP ${res.status}).`,
        "validation",
      );
    }

    throw new SearchApiError(
      parsedDetail ??
        `Layanan pencarian sedang mengalami gangguan (HTTP ${res.status}). Silakan coba ulang.`,
      "server",
    );
  }

  return (await res.json()) as SearchResponse;
}

export async function fetchCatalog(
  signal?: AbortSignal,
): Promise<CatalogResponse> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/catalog`, {
      cache: "no-store",
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new SearchApiError(
      "Tidak dapat memuat katalog rekomendasi dari server.",
      "network",
    );
  }

  if (!res.ok) {
    throw new SearchApiError(
      `Katalog rekomendasi belum dapat dimuat (HTTP ${res.status}).`,
      res.status >= 400 && res.status < 500 ? "validation" : "server",
    );
  }

  return (await res.json()) as CatalogResponse;
}
