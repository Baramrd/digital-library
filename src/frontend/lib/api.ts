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

export type SearchErrorKind = "validation" | "server" | "network";

export class SearchApiError extends Error {
  readonly kind: SearchErrorKind;
  readonly status?: number;

  constructor(message: string, kind: SearchErrorKind, status?: number) {
    super(message);
    this.name = "SearchApiError";
    this.kind = kind;
    this.status = status;
  }
}

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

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
    throw new SearchApiError(
      `Tidak dapat terhubung ke layanan pencarian (${API_URL}). Pastikan server backend sedang berjalan lalu coba ulang.`,
      "network",
    );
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
        res.status,
      );
    }

    throw new SearchApiError(
      parsedDetail ??
        `Layanan pencarian sedang mengalami gangguan (HTTP ${res.status}). Silakan coba ulang.`,
      "server",
      res.status,
    );
  }

  return (await res.json()) as SearchResponse;
}
