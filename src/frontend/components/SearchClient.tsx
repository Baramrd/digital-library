"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import { BookCard } from "@/components/BookCard";
import { API_URL, searchBooks } from "@/lib/api";
import type { SearchMethod, SearchResponse, TopK } from "@/lib/api";

const METHOD_OPTIONS: { value: SearchMethod; label: string }[] = [
  { value: "vsm", label: "VSM (TF-IDF + Cosine)" },
  { value: "bm25", label: "BM25 (Okapi)" },
];

const METHOD_LABELS: Record<SearchMethod, string> = Object.fromEntries(
  METHOD_OPTIONS.map((option) => [option.value, option.label]),
) as Record<SearchMethod, string>;

const TOP_K_OPTIONS: TopK[] = [5, 10];

export function SearchClient() {
  const [query, setQuery] = useState("");
  const [method, setMethod] = useState<SearchMethod>("vsm");
  const [topK, setTopK] = useState<TopK>(10);
  const [response, setResponse] = useState<SearchResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSearchedQuery, setLastSearchedQuery] = useState<string | null>(
    null,
  );
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  async function executeSearch(
    searchQuery: string,
    searchMethod: SearchMethod,
    k: TopK,
  ) {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setError(null);
    setLastSearchedQuery(searchQuery);

    try {
      const data = await searchBooks(
        searchQuery,
        searchMethod,
        k,
        controller.signal,
      );
      if (!controller.signal.aborted) {
        setResponse(data);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      if (!controller.signal.aborted) {
        const message =
          err instanceof Error && err.message !== "Failed to fetch"
            ? err.message
            : `Tidak dapat terhubung ke layanan pencarian (${API_URL}).`;
        setError(message);
        setResponse(null);
      }
    } finally {
      if (abortRef.current === controller) {
        setIsLoading(false);
      }
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void executeSearch(query, method, topK);
  }

  function handleMethodChange(nextMethod: SearchMethod) {
    if (nextMethod === method) {
      return;
    }
    setMethod(nextMethod);
    if (lastSearchedQuery !== null) {
      void executeSearch(lastSearchedQuery, nextMethod, topK);
    }
  }

  function handleTopKChange(nextK: TopK) {
    if (nextK === topK) {
      return;
    }
    setTopK(nextK);
    if (lastSearchedQuery !== null) {
      void executeSearch(lastSearchedQuery, method, nextK);
    }
  }

  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-8 text-zinc-900 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 sm:text-3xl">
            Pencarian Perpustakaan Digital
          </h1>
          <p className="text-sm text-zinc-600">
            Bandingkan peringkat koleksi buku digital menggunakan Vector Space
            Model (TF-IDF + Cosine Similarity) dan Okapi BM25.
          </p>
        </header>

        <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-xs">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="search-query"
                className="block text-sm font-medium text-zinc-800"
              >
                Query Pencarian
              </label>
              <div className="mt-1.5 flex flex-col gap-2.5 sm:flex-row">
                <input
                  id="search-query"
                  type="text"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Contoh: wizard magic school fantasy"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isLoading}
                  className="shrink-0 rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isLoading ? "Mencari..." : "Search"}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm font-medium text-zinc-700">
                  Metode Pencarian:
                </span>
                <div
                  role="group"
                  aria-label="Pilihan metode pencarian"
                  className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-1"
                >
                  {METHOD_OPTIONS.map((option) => {
                    const active = method === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleMethodChange(option.value)}
                        className={`rounded-md px-3 py-1 text-sm font-medium transition ${
                          active
                            ? "bg-zinc-900 text-white"
                            : "text-zinc-700 hover:bg-zinc-200/70"
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm font-medium text-zinc-700">
                  Jumlah Hasil:
                </span>
                <div
                  role="group"
                  aria-label="Pilihan jumlah hasil Top-k"
                  className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-1"
                >
                  {TOP_K_OPTIONS.map((option) => {
                    const active = topK === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleTopKChange(option)}
                        className={`rounded-md px-3 py-1 text-sm font-medium transition ${
                          active
                            ? "bg-zinc-900 text-white"
                            : "text-zinc-700 hover:bg-zinc-200/70"
                        }`}
                      >
                        Top-{option}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </form>
        </section>

        <section aria-live="polite" className="space-y-4">
          {isLoading && (
            <div className="rounded-xl border border-zinc-200 bg-white p-5 text-sm text-zinc-600">
              Mencari buku yang relevan...
            </div>
          )}

          {error && !isLoading && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
            >
              Terjadi kesalahan: {error}
            </div>
          )}

          {response && !isLoading && !error && (
            <div className="space-y-4">
              <p className="text-sm text-zinc-700">
                Menampilkan{" "}
                <span className="font-semibold text-zinc-900">
                  {response.results.length}
                </span>{" "}
                dari{" "}
                <span className="font-semibold text-zinc-900">
                  {response.total_matches.toLocaleString("id-ID")}
                </span>{" "}
                buku cocok menggunakan metode{" "}
                <span className="font-semibold text-zinc-900">
                  {METHOD_LABELS[response.method]}
                </span>{" "}
                (total koleksi{" "}
                {response.collection_size.toLocaleString("id-ID")} buku).
              </p>

              {response.results.length === 0 ? (
                <div className="rounded-xl border border-zinc-200 bg-white p-6 text-sm text-zinc-600">
                  Tidak ditemukan buku yang cocok untuk pencarian tersebut.
                </div>
              ) : (
                <ol className="space-y-4">
                  {response.results.map((book) => (
                    <BookCard key={book.book_id} book={book} />
                  ))}
                </ol>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
