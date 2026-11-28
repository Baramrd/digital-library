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
  results: BookResult[];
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

  const res = await fetch(`${API_URL}/api/search?${params.toString()}`, {
    cache: "no-store",
    signal,
  });

  if (!res.ok) {
    let detail = `Permintaan gagal (HTTP ${res.status})`;
    try {
      const errBody = (await res.json()) as { detail?: string };
      if (typeof errBody.detail === "string" && errBody.detail.trim()) {
        detail = errBody.detail;
      }
    } catch {
      // Ignore non-JSON error body
    }
    throw new Error(detail);
  }

  return (await res.json()) as SearchResponse;
}
