"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import { BookCard } from "@/components/BookCard";
import { API_URL, SearchApiError, searchBooks } from "@/lib/api";
import type {
  SearchErrorKind,
  SearchMethod,
  SearchResponse,
  TopK,
} from "@/lib/api";

const METHOD_OPTIONS: { value: SearchMethod; label: string }[] = [
  { value: "vsm", label: "VSM (TF-IDF + Cosine)" },
  { value: "bm25", label: "BM25 (Okapi)" },
  { value: "boolean", label: "Boolean Retrieval" },
];

const METHOD_LABELS: Record<SearchMethod, string> = Object.fromEntries(
  METHOD_OPTIONS.map((option) => [option.value, option.label]),
) as Record<SearchMethod, string>;

const TOP_K_OPTIONS: { value: TopK; label: string }[] = [
  { value: 5, label: "Top-5" },
  { value: 10, label: "Top-10" },
];

const NATURAL_QUERY_PRESETS = [
  "wizard magic school fantasy",
  "dystopian totalitarian society surveillance",
  "world war ii holocaust survival",
  "personal finance wealth investing habits",
  "detective murder mystery london",
] as const;

const BOOLEAN_QUERY_PRESETS = [
  "(wizard OR magic) AND school AND fantasy",
  "(dystopian OR totalitarian) AND NOT fiction",
  "(holocaust OR nazi) AND survival AND NOT fiction",
  "(finance OR wealth OR investing) AND money",
  "detective AND murder AND (london OR mystery)",
] as const;

const ERROR_TITLES: Record<SearchErrorKind, string> = {
  network: "Backend tidak dapat dijangkau",
  server: "Gangguan pada server pencarian",
  validation: "Query tidak valid",
};

interface OptionGroupProps<T extends string | number> {
  label: string;
  ariaLabel: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (nextValue: T) => void;
}

function OptionGroup<T extends string | number>({
  label,
  ariaLabel,
  options,
  value,
  onChange,
}: OptionGroupProps<T>) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="text-sm font-medium text-zinc-700">{label}</span>
      <div
        role="group"
        aria-label={ariaLabel}
        className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-1"
      >
        {options.map((option) => {
          const active = value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(option.value)}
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
  );
}

export function SearchClient() {
  const [query, setQuery] = useState("");
  const [method, setMethod] = useState<SearchMethod>("vsm");
  const [topK, setTopK] = useState<TopK>(10);
  const [response, setResponse] = useState<SearchResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<{
    kind: SearchErrorKind;
    message: string;
  } | null>(null);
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
        if (err instanceof SearchApiError) {
          setError({ kind: err.kind, message: err.message });
        } else {
          setError({
            kind: "network",
            message: `Tidak dapat terhubung ke layanan pencarian (${API_URL}). Pastikan server backend sedang berjalan lalu coba ulang.`,
          });
        }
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

  function handlePresetClick(presetQuery: string) {
    setQuery(presetQuery);
    void executeSearch(presetQuery, method, topK);
  }

  function handleRetry() {
    void executeSearch(lastSearchedQuery ?? query, method, topK);
  }

  function applySearchOptions(nextMethod: SearchMethod, nextK: TopK) {
    if (nextMethod === method && nextK === topK) {
      return;
    }
    setMethod(nextMethod);
    setTopK(nextK);
    if (lastSearchedQuery !== null) {
      void executeSearch(lastSearchedQuery, nextMethod, nextK);
    }
  }

  const activePresets =
    method === "boolean" ? BOOLEAN_QUERY_PRESETS : NATURAL_QUERY_PRESETS;
  const ResultsListTag = response?.method === "boolean" ? "ul" : "ol";

  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-8 text-zinc-900 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 sm:text-3xl">
            Pencarian Perpustakaan Digital
          </h1>
          <p className="text-sm text-zinc-600">
            Bandingkan hasil pencarian koleksi buku digital menggunakan Vector
            Space Model (TF-IDF + Cosine Similarity), Okapi BM25, dan Boolean
            Retrieval.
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
                  placeholder={
                    method === "boolean"
                      ? "Contoh: (dystopian OR totalitarian) AND NOT fiction"
                      : "Contoh: wizard magic school fantasy"
                  }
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

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-zinc-600">
                {method === "boolean"
                  ? "Contoh Boolean Query:"
                  : "Contoh Natural Query:"}
              </span>
              <div
                role="group"
                aria-label="Contoh query cepat"
                className="flex flex-wrap gap-2"
              >
                {activePresets.map((preset) => {
                  const active = query === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      disabled={isLoading}
                      onClick={() => handlePresetClick(preset)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-60 ${
                        active
                          ? "border-zinc-900 bg-zinc-900 text-white"
                          : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-300 hover:bg-zinc-100"
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <OptionGroup
                label="Metode Pencarian:"
                ariaLabel="Pilihan metode pencarian"
                options={METHOD_OPTIONS}
                value={method}
                onChange={(nextMethod) => applySearchOptions(nextMethod, topK)}
              />
              <OptionGroup
                label="Jumlah Hasil:"
                ariaLabel="Pilihan jumlah hasil Top-k"
                options={TOP_K_OPTIONS}
                value={topK}
                onChange={(nextK) => applySearchOptions(method, nextK)}
              />
            </div>

            {method === "boolean" && (
              <p className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700">
                <span className="font-semibold text-slate-900">
                  Catatan Boolean Retrieval:
                </span>{" "}
                Metode ini menghasilkan{" "}
                <span className="font-medium">Binary Match</span> tanpa skor
                kemiripan dan tanpa pemeringkatan relevansi. Hasil diurutkan
                berdasarkan ID buku menaik, pilihan Top-5/Top-10 hanya membatasi
                jumlah tampilan, dan operator{" "}
                <code className="font-mono">AND</code>,{" "}
                <code className="font-mono">OR</code>,{" "}
                <code className="font-mono">NOT</code> bersifat tidak peka huruf
                besar/kecil dengan urutan prioritas{" "}
                <code className="font-mono">NOT &gt; AND &gt; OR</code> serta
                pengelompokan <code className="font-mono">(...)</code>.
              </p>
            )}
          </form>
        </section>

        <section aria-live="polite" aria-busy={isLoading} className="space-y-4">
          {isLoading && (
            <div
              role="status"
              className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-white p-5 text-sm text-zinc-600"
            >
              <span
                aria-hidden="true"
                className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-900"
              />
              <span>Mencari buku yang relevan...</span>
            </div>
          )}

          {error && !isLoading && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
            >
              <p className="font-semibold text-rose-900">
                {ERROR_TITLES[error.kind]}
              </p>
              <p className="mt-1">{error.message}</p>
              {(error.kind === "network" || error.kind === "server") && (
                <button
                  type="button"
                  onClick={handleRetry}
                  className="mt-3 inline-flex items-center rounded-lg border border-rose-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-rose-900 transition hover:bg-rose-100"
                >
                  Coba ulang
                </button>
              )}
            </div>
          )}

          {response &&
            !isLoading &&
            !error &&
            response.empty_after_preprocessing && (
              <div
                role="status"
                className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900"
              >
                <p className="font-semibold text-amber-950">
                  {response.query.trim()
                    ? "Query kosong setelah normalisasi"
                    : "Query pencarian kosong"}
                </p>
                <p className="mt-1 leading-relaxed">
                  {response.message ??
                    "Tidak ada Term pencarian yang tersisa setelah normalisasi dan penghapusan stopword."}
                </p>
              </div>
            )}

          {response &&
            !isLoading &&
            !error &&
            !response.empty_after_preprocessing && (
              <div className="space-y-4">
                {response.method === "boolean" &&
                  response.implicit_and_used && (
                    <div
                      role="status"
                      className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
                    >
                      Kata yang berurutan tanpa operator eksplisit pada mode
                      Boolean dievaluasi otomatis sebagai operator{" "}
                      <code className="font-mono font-semibold">AND</code>{" "}
                      implisit.
                    </div>
                  )}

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
                  <div
                    role="status"
                    className="rounded-xl border border-zinc-200 bg-white p-6 text-sm text-zinc-700"
                  >
                    <p className="font-semibold text-zinc-900">
                      Tidak ada buku yang cocok
                    </p>
                    <p className="mt-1">
                      Tidak ditemukan buku di koleksi yang cocok dengan query{" "}
                      <span className="font-medium text-zinc-900">
                        &ldquo;{response.query}&rdquo;
                      </span>
                      .
                    </p>
                    <p className="mt-1 text-xs text-zinc-500">
                      Periksa ejaan kata kunci dalam bahasa Inggris, sederhanakan
                      ekspresi pencarian, atau coba salah satu contoh query
                      cepat.
                    </p>
                  </div>
                ) : (
                  <ResultsListTag className="space-y-4">
                    {response.results.map((book) => (
                      <BookCard
                        key={`${response.method}-${response.k}-${response.query}-${book.book_id}`}
                        book={book}
                        queryTerms={response.query_terms}
                      />
                    ))}
                  </ResultsListTag>
                )}
              </div>
            )}
        </section>
      </div>
    </main>
  );
}
