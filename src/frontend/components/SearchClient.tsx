"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { AlertCircle, ArrowLeft, RefreshCw, Sparkles } from "lucide-react";

import { BookDetailDrawer } from "@/components/BookDetailDrawer";
import type { DrawerBook, DrawerSource } from "@/components/BookDetailDrawer";
import { RecommendationShelf } from "@/components/RecommendationShelf";
import { ResultCard } from "@/components/ResultCard";
import { QuickTopicChips, SearchBar } from "@/components/SearchBar";
import { TerasFooter } from "@/components/TerasFooter";
import { TerasHeader } from "@/components/TerasHeader";
import { Button } from "@/components/ui/button";
import { fetchCatalog, SearchApiError, searchBooks } from "@/lib/api";
import type {
  BookResult,
  CatalogBook,
  CatalogResponse,
  SearchErrorKind,
  SearchMethod,
  SearchResponse,
  TopK,
} from "@/lib/api";
import {
  BOOLEAN_QUERY_CHIPS,
  CEDAR_FOCUS_RING,
  DEFAULT_COLLECTION_SIZE,
  DEFAULT_VOCAB_SIZE,
  EMPTY_QUERY_MESSAGE,
  METHOD_FULL_LABELS,
  NATURAL_QUERY_CHIPS,
} from "@/lib/searchConfig";
import { cn } from "@/lib/utils";

interface SearchErrorState {
  kind: Exclude<SearchErrorKind, "validation">;
  message: string;
}

const ERROR_TITLES: Record<SearchErrorState["kind"], string> = {
  network: "Gagal terhubung ke layanan pencarian",
  server: "Layanan pencarian sedang bermasalah",
};

function EditorialSkeletonResults() {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      {[0, 1, 2, 3].map((idx) => (
        <div
          key={idx}
          data-slot="result-skeleton"
          className="flex flex-col gap-3 rounded-xl border border-border/80 bg-card p-4 shadow-xs sm:flex-row sm:items-start sm:gap-5 sm:p-5"
        >
          <div className="teras-skeleton h-6 w-28 animate-pulse rounded-full bg-[#ECE7DD] sm:hidden" />

          <div className="flex items-start gap-3 sm:contents">
            <div className="teras-skeleton aspect-[2/3] w-20 shrink-0 animate-pulse rounded-md bg-[#ECE7DD] sm:w-28 md:w-32" />

            <div className="flex min-w-0 flex-1 flex-col gap-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-1 flex-col gap-2">
                  <div className="teras-skeleton h-5 w-3/4 animate-pulse rounded bg-[#ECE7DD]" />
                  <div className="teras-skeleton h-3.5 w-1/3 animate-pulse rounded bg-[#ECE7DD]" />
                </div>
                <div className="teras-skeleton hidden h-6 w-28 shrink-0 animate-pulse rounded-full bg-[#ECE7DD] sm:block" />
              </div>

              <div className="flex flex-wrap gap-2">
                <div className="teras-skeleton h-5 w-24 animate-pulse rounded-full bg-[#ECE7DD]" />
                <div className="teras-skeleton h-5 w-16 animate-pulse rounded-full bg-[#ECE7DD]" />
                <div className="teras-skeleton h-5 w-20 animate-pulse rounded-full bg-[#ECE7DD]" />
              </div>

              <div className="hidden flex-col gap-1.5 pt-1 sm:flex">
                <div className="teras-skeleton h-3.5 w-full animate-pulse rounded bg-[#ECE7DD]" />
                <div className="teras-skeleton h-3.5 w-11/12 animate-pulse rounded bg-[#ECE7DD]" />
                <div className="teras-skeleton h-3.5 w-2/3 animate-pulse rounded bg-[#ECE7DD]" />
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-1.5 sm:hidden">
            <div className="teras-skeleton h-3.5 w-full animate-pulse rounded bg-[#ECE7DD]" />
            <div className="teras-skeleton h-3.5 w-4/5 animate-pulse rounded bg-[#ECE7DD]" />
          </div>
        </div>
      ))}
    </div>
  );
}

function buildLiveAnnouncement(
  isLoading: boolean,
  response: SearchResponse | null,
): string {
  if (isLoading) {
    return "Sedang mencari buku di koleksi.";
  }
  if (!response) {
    return "";
  }
  if (response.empty_after_preprocessing) {
    return "Term tidak tersisa setelah normalisasi. Coba Term bahasa Inggris yang lebih spesifik.";
  }
  if (response.results.length === 0) {
    return `Belum ada buku yang cocok untuk ${response.query}.`;
  }
  if (response.method === "boolean") {
    return `Menampilkan ${response.results.length} dari ${response.total_matches.toLocaleString("id-ID")} buku cocok dengan Boolean Binary Match.`;
  }
  return `Menampilkan ${response.results.length} teratas dari ${response.total_matches.toLocaleString("id-ID")} buku relevan.`;
}

interface SearchResultsSectionProps {
  collectionSize: number;
  isLoading: boolean;
  error: SearchErrorState | null;
  response: SearchResponse | null;
  booleanFallbackNote: boolean;
  onRetry: () => void;
  onResetToDiscovery: () => void;
  onSelectChip: (chipQuery: string) => void;
  onFallbackToVsm: (queryText: string) => void;
  onOpenDetail: (
    book: BookResult,
    index: number,
    triggerEl: HTMLElement | null,
  ) => void;
  registerDetailButton: (
    bookId: number,
    el: HTMLButtonElement | null,
  ) => void;
}

function SearchResultsBody({
  collectionSize,
  isLoading,
  error,
  response,
  booleanFallbackNote,
  onRetry,
  onResetToDiscovery,
  onSelectChip,
  onFallbackToVsm,
  onOpenDetail,
  registerDetailButton,
}: SearchResultsSectionProps) {
  if (isLoading) {
    return (
      <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">
            Mencari di koleksi{" "}
            <span className="tabular-nums">
              {collectionSize.toLocaleString("id-ID")}
            </span>{" "}
            buku…
          </p>
          <button
            type="button"
            onClick={onResetToDiscovery}
            className={cn(
              "inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-primary hover:underline sm:min-h-8",
              CEDAR_FOCUS_RING,
            )}
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <span>Kembali ke Jelajah</span>
          </button>
        </div>
        <EditorialSkeletonResults />
      </>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="flex flex-col gap-4 rounded-xl border border-[#93000A]/30 bg-[#FDF2F2] p-6 text-[#93000A]"
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <div className="flex flex-col gap-1">
            <h2 className="font-serif text-lg font-semibold">
              {ERROR_TITLES[error.kind]}
            </h2>
            <p className="text-sm leading-relaxed text-[#93000A]/90">
              {error.message}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            onClick={onRetry}
            className={cn(
              "min-h-11 bg-[#93000A] text-white hover:bg-[#7A0008] sm:min-h-9",
              CEDAR_FOCUS_RING,
            )}
          >
            <RefreshCw data-icon="inline-start" aria-hidden="true" />
            <span>Coba lagi</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={onResetToDiscovery}
            className={cn(
              "min-h-11 border-[#93000A]/35 bg-white text-[#93000A] hover:bg-white/80 sm:min-h-9",
              CEDAR_FOCUS_RING,
            )}
          >
            <ArrowLeft data-icon="inline-start" aria-hidden="true" />
            <span>Kembali ke Jelajah</span>
          </Button>
        </div>
      </div>
    );
  }

  if (!response) {
    return null;
  }

  if (response.empty_after_preprocessing) {
    return (
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6 shadow-xs">
        <div className="flex flex-col gap-1.5">
          <h2 className="font-serif text-xl font-semibold text-foreground">
            Term tidak tersisa setelah normalisasi
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Kata umum bahasa Inggris (stopword), angka, atau tanda baca
            diabaikan saat pencarian. Coba <strong>Term</strong> yang lebih
            spesifik dalam bahasa Inggris, misalnya{" "}
            <code className="font-mono text-foreground">fantasy</code> atau{" "}
            <code className="font-mono text-foreground">history</code>.
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            {response.method === "boolean"
              ? "Contoh ekspresi Boolean:"
              : "Coba cari:"}
          </span>
          <QuickTopicChips
            chips={
              response.method === "boolean"
                ? BOOLEAN_QUERY_CHIPS
                : NATURAL_QUERY_CHIPS.slice(0, 3)
            }
            isBoolean={response.method === "boolean"}
            onSelectChip={onSelectChip}
          />
        </div>

        <div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onResetToDiscovery}
            className={cn("min-h-11 sm:min-h-9", CEDAR_FOCUS_RING)}
          >
            <ArrowLeft data-icon="inline-start" aria-hidden="true" />
            <span>Kembali ke Jelajah</span>
          </Button>
        </div>
      </div>
    );
  }

  const ResultsListTag = response.method === "boolean" ? "ul" : "ol";

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <p className="text-sm text-muted-foreground">
            {response.method === "boolean" ? (
              <>
                Menampilkan{" "}
                <strong className="font-semibold text-foreground tabular-nums">
                  {response.results.length}
                </strong>{" "}
                dari{" "}
                <strong className="font-semibold text-foreground tabular-nums">
                  {response.total_matches.toLocaleString("id-ID")}
                </strong>{" "}
                buku cocok · Boolean (Binary Match)
              </>
            ) : (
              <>
                Menampilkan{" "}
                <strong className="font-semibold text-foreground tabular-nums">
                  {response.results.length}
                </strong>{" "}
                teratas dari{" "}
                <strong className="font-semibold text-foreground tabular-nums">
                  {response.total_matches.toLocaleString("id-ID")}
                </strong>{" "}
                buku relevan · {METHOD_FULL_LABELS[response.method]}
              </>
            )}
          </p>
          {booleanFallbackNote && (
            <p className="text-xs text-muted-foreground">
              Dialihkan ke VSM (operator logika Boolean diabaikan).
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onResetToDiscovery}
          className={cn(
            "inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-primary hover:underline sm:min-h-8",
            CEDAR_FOCUS_RING,
          )}
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>Kembali ke Jelajah</span>
        </button>
      </div>

      {response.method === "boolean" && response.implicit_and_used && (
        <p className="flex items-center gap-2 rounded-lg border border-border bg-accent/70 px-3.5 py-2 text-xs text-foreground">
          <Sparkles
            className="size-3.5 shrink-0 text-primary"
            aria-hidden="true"
          />
          <span>
            Kata yang berurutan tanpa operator otomatis dibaca sebagai{" "}
            <code className="font-mono font-semibold">AND</code>.
          </span>
        </p>
      )}

      {response.results.length === 0 ? (
        response.method === "boolean" ? (
          <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6 shadow-xs">
            <div className="flex flex-col gap-1.5">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                Belum ada buku yang cocok dengan kombinasi logika ini
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Longgarkan operator{" "}
                <code className="font-mono text-foreground">AND</code> menjadi{" "}
                <code className="font-mono text-foreground">OR</code>, kurangi
                syarat <code className="font-mono text-foreground">NOT</code>,
                atau jalankan pencarian berperingkat agar tetap menemukan buku
                terdekat.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                onClick={() => onFallbackToVsm(response.query)}
                className={cn("min-h-11 sm:min-h-9", CEDAR_FOCUS_RING)}
              >
                <span>Cari dengan VSM</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={onResetToDiscovery}
                className={cn(
                  "min-h-11 border-input sm:min-h-9",
                  CEDAR_FOCUS_RING,
                )}
              >
                <ArrowLeft data-icon="inline-start" aria-hidden="true" />
                <span>Kembali ke Jelajah</span>
              </Button>
            </div>

            <div className="flex flex-col gap-2 border-t border-border/70 pt-3">
              <span className="text-xs font-medium text-muted-foreground">
                Contoh ekspresi Boolean:
              </span>
              <QuickTopicChips
                chips={BOOLEAN_QUERY_CHIPS}
                isBoolean
                onSelectChip={onSelectChip}
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6 shadow-xs">
            <div className="flex flex-col gap-1.5">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                Belum ada buku yang cocok
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Tidak ditemukan buku untuk{" "}
                <span className="font-medium text-foreground">
                  “{response.query}”
                </span>
                . Periksa ejaan bahasa Inggris atau sederhanakan{" "}
                <strong>Term</strong> pencarian.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                Coba cari:
              </span>
              <QuickTopicChips
                chips={NATURAL_QUERY_CHIPS.slice(0, 3)}
                isBoolean={false}
                onSelectChip={onSelectChip}
              />
            </div>

            <div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onResetToDiscovery}
                className={cn("min-h-11 sm:min-h-9", CEDAR_FOCUS_RING)}
              >
                <ArrowLeft data-icon="inline-start" aria-hidden="true" />
                <span>Kembali ke Jelajah</span>
              </Button>
            </div>
          </div>
        )
      ) : (
        <ResultsListTag className="flex flex-col gap-4">
          {response.results.map((book, index) => (
            <li
              key={`${response.method}-${response.k}-${response.query}-${book.book_id}`}
            >
              <ResultCard
                book={book}
                queryTerms={response.query_terms}
                onOpenDetail={(triggerEl) =>
                  onOpenDetail(book, index, triggerEl)
                }
                registerDetailButton={(el) =>
                  registerDetailButton(book.book_id, el)
                }
              />
            </li>
          ))}
        </ResultsListTag>
      )}
    </>
  );
}

function SearchResultsSection(props: SearchResultsSectionProps) {
  return (
    <section
      aria-label="Hasil pencarian buku"
      aria-busy={props.isLoading}
      className="mt-6 flex flex-col gap-4"
    >
      <SearchResultsBody {...props} />
    </section>
  );
}

/** Root client shell managing Discovery Home, Compact Search State, and catalog curation. */
export function SearchClient() {
  const [query, setQuery] = useState("");
  const [method, setMethod] = useState<SearchMethod>("vsm");
  const [topK, setTopK] = useState<TopK>(10);
  const [response, setResponse] = useState<SearchResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [emptyQueryNotice, setEmptyQueryNotice] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<SearchErrorState | null>(null);
  const [booleanFallbackNote, setBooleanFallbackNote] = useState(false);
  const [lastSearchedQuery, setLastSearchedQuery] = useState<string | null>(
    null,
  );
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [catalogStatus, setCatalogStatus] = useState<
    "loading" | "ready" | "error"
  >("loading");
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [drawerState, setDrawerState] = useState<{
    open: boolean;
    source: DrawerSource;
    book: DrawerBook | null;
    index: number;
  }>({
    open: false,
    source: "catalog",
    book: null,
    index: -1,
  });

  const abortRef = useRef<AbortController | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const lastOpenerRef = useRef<HTMLElement | null>(null);
  const resultDetailButtonRefs = useRef<Map<number, HTMLButtonElement>>(
    new Map(),
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchCatalog(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setCatalog(data);
          setCatalogStatus("ready");
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (!controller.signal.aborted) {
          setCatalogStatus("error");
        }
      });

    return () => {
      controller.abort();
    };
  }, [catalogAttempt]);

  const handleRetryCatalog = useCallback(() => {
    setCatalogStatus("loading");
    setCatalogAttempt((prev) => prev + 1);
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const executeSearch = useCallback(
    async (
      rawQuery: string,
      searchMethod: SearchMethod,
      k: TopK,
      options?: { fromBooleanFallback?: boolean },
    ) => {
      const trimmed = rawQuery.trim();
      if (!trimmed) {
        setEmptyQueryNotice(EMPTY_QUERY_MESSAGE);
        setValidationError(null);
        searchInputRef.current?.focus();
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setEmptyQueryNotice(null);
      setValidationError(null);
      setSearchError(null);
      setLastSearchedQuery(trimmed);
      setBooleanFallbackNote(Boolean(options?.fromBooleanFallback));
      setDrawerState((prev) => ({ ...prev, open: false }));
      setIsLoading(true);

      try {
        const data = await searchBooks(
          trimmed,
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
          setResponse(null);
          if (err instanceof SearchApiError && err.kind === "validation") {
            setValidationError(err.message);
            requestAnimationFrame(() => {
              searchInputRef.current?.focus();
            });
          } else if (err instanceof SearchApiError && err.kind === "server") {
            setSearchError({
              kind: "server",
              message:
                "Layanan pencarian sedang mengalami gangguan sementara. Silakan coba lagi beberapa saat lagi.",
            });
          } else {
            setSearchError({
              kind: "network",
              message:
                "Gagal terhubung ke layanan pencarian. Pastikan koneksi atau server lokal aktif lalu coba lagi.",
            });
          }
        }
      } finally {
        if (abortRef.current === controller) {
          setIsLoading(false);
        }
      }
    },
    [],
  );

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void executeSearch(query, method, topK);
  }

  function handlePresetClick(presetQuery: string) {
    setQuery(presetQuery);
    void executeSearch(presetQuery, method, topK);
  }

  function handleClearInput() {
    setQuery("");
    setEmptyQueryNotice(null);
    setValidationError(null);
    searchInputRef.current?.focus();
  }

  function handleQueryChange(nextQuery: string) {
    setQuery(nextQuery);
    if (emptyQueryNotice) {
      setEmptyQueryNotice(null);
    }
    if (validationError) {
      setValidationError(null);
    }
  }

  function handleRetry() {
    void executeSearch(lastSearchedQuery ?? query, method, topK);
  }

  function handleMethodChange(nextMethod: SearchMethod) {
    if (nextMethod === method) {
      return;
    }
    setMethod(nextMethod);
    setBooleanFallbackNote(false);
    if (lastSearchedQuery && (response || validationError || searchError)) {
      void executeSearch(lastSearchedQuery, nextMethod, topK);
    }
  }

  function handleTopKChange(nextK: TopK) {
    if (nextK === topK) {
      return;
    }
    setTopK(nextK);
    if (lastSearchedQuery && (response || validationError || searchError)) {
      void executeSearch(lastSearchedQuery, method, nextK);
    }
  }

  function handleFallbackToVsm(queryText: string) {
    setQuery(queryText);
    setMethod("vsm");
    void executeSearch(queryText, "vsm", topK, { fromBooleanFallback: true });
  }

  const handleResetToDiscovery = useCallback(() => {
    abortRef.current?.abort();
    setQuery("");
    setResponse(null);
    setLastSearchedQuery(null);
    setIsLoading(false);
    setEmptyQueryNotice(null);
    setValidationError(null);
    setSearchError(null);
    setBooleanFallbackNote(false);
    setDrawerState((prev) => ({ ...prev, open: false }));
  }, []);

  const handleOpenCatalogBook = useCallback(
    (book: CatalogBook, triggerEl: HTMLElement | null) => {
      lastOpenerRef.current = triggerEl;
      setDrawerState({
        open: true,
        source: "catalog",
        book,
        index: -1,
      });
    },
    [],
  );

  const registerResultDetailButton = useCallback(
    (bookId: number, el: HTMLButtonElement | null) => {
      if (el) {
        resultDetailButtonRefs.current.set(bookId, el);
      } else {
        resultDetailButtonRefs.current.delete(bookId);
      }
    },
    [],
  );

  const handleOpenSearchBook = useCallback(
    (book: BookResult, index: number, triggerEl: HTMLElement | null) => {
      lastOpenerRef.current = triggerEl;
      setDrawerState({
        open: true,
        source: "search",
        book,
        index,
      });
    },
    [],
  );

  const stepSearchDrawer = useCallback(
    (delta: -1 | 1) => {
      setDrawerState((prev) => {
        if (prev.source !== "search" || !response) {
          return prev;
        }
        const nextIndex = prev.index + delta;
        if (nextIndex < 0 || nextIndex >= response.results.length) {
          return prev;
        }
        const nextBook = response.results[nextIndex];
        return nextBook
          ? { open: true, source: "search", book: nextBook, index: nextIndex }
          : prev;
      });
    },
    [response],
  );

  const getFinalFocusElement = useCallback((): HTMLElement | null => {
    if (drawerState.source === "search" && drawerState.book) {
      const detailButton = resultDetailButtonRefs.current.get(
        drawerState.book.book_id,
      );
      if (detailButton && detailButton.isConnected) {
        return detailButton;
      }
    }
    if (lastOpenerRef.current && lastOpenerRef.current.isConnected) {
      return lastOpenerRef.current;
    }
    return null;
  }, [drawerState.book, drawerState.source]);

  const collectionSize = catalog?.collection_size ?? DEFAULT_COLLECTION_SIZE;
  const vocabSize = catalog?.vocab_size ?? DEFAULT_VOCAB_SIZE;
  const isCompactSearch =
    isLoading || response !== null || searchError !== null;
  const isDiscoveryActive = !isCompactSearch;
  const liveAnnouncement = buildLiveAnnouncement(isLoading, response);

  return (
    <div className="flex min-h-screen flex-col bg-background font-sans text-foreground">
      <a
        href="#main-content"
        className={cn(
          "sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:border focus:border-border focus:bg-card focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-foreground focus:shadow-lg",
          CEDAR_FOCUS_RING,
        )}
      >
        Langsung ke konten utama
      </a>

      <TerasHeader
        collectionSize={collectionSize}
        vocabSize={vocabSize}
        isDiscoveryActive={isDiscoveryActive}
        onResetToDiscovery={handleResetToDiscovery}
      />

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 focus:outline-none sm:px-8 sm:py-10"
      >
        <section
          aria-label="Pencarian katalog buku"
          className={cn("flex flex-col", isCompactSearch ? "gap-3" : "gap-6")}
        >
          {isDiscoveryActive && (
            <div className="flex max-w-2xl flex-col gap-2">
              <h1 className="font-serif text-4xl font-semibold leading-[1.1] tracking-tight text-balance text-foreground sm:text-5xl">
                Temukan bacaan berikutnya.
              </h1>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                Jelajahi{" "}
                <span className="tabular-nums">
                  {collectionSize.toLocaleString("id-ID")}
                </span>{" "}
                buku pilihan dari katalog Goodreads.
              </p>
            </div>
          )}

          <SearchBar
            inputRef={searchInputRef}
            query={query}
            method={method}
            topK={topK}
            isLoading={isLoading}
            showExampleChips={isDiscoveryActive}
            emptyQueryNotice={emptyQueryNotice}
            validationError={validationError}
            onQueryChange={handleQueryChange}
            onClear={handleClearInput}
            onSubmit={handleSubmit}
            onMethodChange={handleMethodChange}
            onTopKChange={handleTopKChange}
            onSelectChip={handlePresetClick}
          />
        </section>

        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="sr-only"
        >
          {liveAnnouncement}
        </div>

        {isCompactSearch && (
          <SearchResultsSection
            collectionSize={collectionSize}
            isLoading={isLoading}
            error={searchError}
            response={response}
            booleanFallbackNote={booleanFallbackNote}
            onRetry={handleRetry}
            onResetToDiscovery={handleResetToDiscovery}
            onSelectChip={handlePresetClick}
            onFallbackToVsm={handleFallbackToVsm}
            onOpenDetail={handleOpenSearchBook}
            registerDetailButton={registerResultDetailButton}
          />
        )}

        {isDiscoveryActive && (
          <RecommendationShelf
            status={catalogStatus}
            books={catalog?.featured_books ?? []}
            onRetry={handleRetryCatalog}
            onSelectBook={handleOpenCatalogBook}
          />
        )}
      </main>

      <TerasFooter collectionSize={collectionSize} vocabSize={vocabSize} />

      <BookDetailDrawer
        book={drawerState.book}
        source={drawerState.source}
        queryTerms={response?.query_terms ?? []}
        open={drawerState.open}
        onOpenChange={(open) => {
          if (!open) {
            setDrawerState((prev) => ({ ...prev, open: false }));
          }
        }}
        hasPrev={drawerState.source === "search" && drawerState.index > 0}
        hasNext={
          drawerState.source === "search" &&
          response !== null &&
          drawerState.index >= 0 &&
          drawerState.index < response.results.length - 1
        }
        onPrev={() => stepSearchDrawer(-1)}
        onNext={() => stepSearchDrawer(1)}
        getFinalFocusElement={getFinalFocusElement}
      />
    </div>
  );
}
