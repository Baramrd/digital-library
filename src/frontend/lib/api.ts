export type SearchMethod = "vsm" | "bm25" | "boolean";
export type TopK = number;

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

export interface BookResult extends CatalogBook {
  rank: number | null;
  score: number | null;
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

export interface CatalogResponse {
  collection_size: number;
  vocab_size: number;
  featured_books: CatalogBook[];
}

export type ApiErrorKind = "validation" | "server" | "network";
export type SearchErrorKind = ApiErrorKind;

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export const NETWORK_ERROR_MESSAGE =
  "Gagal terhubung ke layanan pencarian. Pastikan koneksi atau server lokal aktif lalu coba lagi.";

export const SERVER_ERROR_MESSAGE =
  "Layanan pencarian sedang mengalami gangguan sementara. Silakan coba lagi beberapa saat lagi.";

export class ApiError extends Error {
  readonly kind: ApiErrorKind;

  constructor(message: string, kind: ApiErrorKind) {
    super(message);
    this.name = "ApiError";
    this.kind = kind;
  }
}

export { ApiError as SearchApiError };

interface RequestApiJsonOptions {
  signal?: AbortSignal;
  networkErrorMessage: string;
  serverErrorMessage: string;
  clientErrorMessage?: (status: number, detail?: string) => string;
}

async function parseErrorDetail(res: Response): Promise<string | undefined> {
  try {
    const errBody = (await res.json()) as { detail?: string };
    if (typeof errBody.detail === "string" && errBody.detail.trim()) {
      return errBody.detail;
    }
  } catch {
    // Ignore non-JSON error body
  }
  return undefined;
}

async function requestApiJson<T>(
  path: string,
  options: RequestApiJsonOptions,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      cache: "no-store",
      signal: options.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new ApiError(options.networkErrorMessage, "network");
  }

  if (!res.ok) {
    if (options.clientErrorMessage && res.status >= 400 && res.status < 500) {
      const parsedDetail = await parseErrorDetail(res);
      throw new ApiError(
        options.clientErrorMessage(res.status, parsedDetail),
        "validation",
      );
    }

    throw new ApiError(options.serverErrorMessage, "server");
  }

  return (await res.json()) as T;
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

  return requestApiJson<SearchResponse>(`/api/search?${params.toString()}`, {
    signal,
    networkErrorMessage: NETWORK_ERROR_MESSAGE,
    serverErrorMessage: SERVER_ERROR_MESSAGE,
    clientErrorMessage: (status, detail) =>
      detail ?? `Permintaan pencarian tidak valid (HTTP ${status}).`,
  });
}

export async function fetchCatalog(
  signal?: AbortSignal,
): Promise<CatalogResponse> {
  return requestApiJson<CatalogResponse>("/api/catalog", {
    signal,
    networkErrorMessage: "Tidak dapat memuat daftar buku pilihan dari server.",
    serverErrorMessage: "Daftar buku pilihan belum dapat dimuat.",
  });
}
