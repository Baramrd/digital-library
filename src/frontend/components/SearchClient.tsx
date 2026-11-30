"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import { BookDetailDrawer } from "@/components/BookDetailDrawer";
import { RecommendationShelf } from "@/components/RecommendationShelf";
import { SearchBar } from "@/components/SearchBar";
import { SearchResultsView } from "@/components/SearchResultsView";
import type { SearchErrorState } from "@/components/SearchResultsView";
import { TerasFooter } from "@/components/TerasFooter";
import { TerasHeader } from "@/components/TerasHeader";
import {
  ApiError,
  fetchCatalog,
  NETWORK_ERROR_MESSAGE,
  searchBooks,
} from "@/lib/api";
import type {
  BookResult,
  CatalogBook,
  CatalogResponse,
  SearchMethod,
  SearchResponse,
  TopK,
} from "@/lib/api";
import {
  CEDAR_FOCUS_RING,
  DEFAULT_COLLECTION_SIZE,
  DEFAULT_VOCAB_SIZE,
  EMPTY_QUERY_MESSAGE,
} from "@/lib/searchConfig";
import { cn } from "@/lib/utils";

type DrawerState =
  | { open: false; source: null }
  | { open: boolean; source: "catalog"; book: CatalogBook }
  | { open: boolean; source: "search"; book: BookResult; index: number };

function closeDrawer(prev: DrawerState): DrawerState {
  return prev.source === null ? prev : { ...prev, open: false };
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
  const [drawerState, setDrawerState] = useState<DrawerState>({
    open: false,
    source: null,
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
      setDrawerState(closeDrawer);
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
          if (err instanceof ApiError && err.kind === "validation") {
            setValidationError(err.message);
            requestAnimationFrame(() => {
              searchInputRef.current?.focus();
            });
          } else if (err instanceof ApiError && err.kind === "server") {
            setSearchError({
              kind: "server",
              message: err.message,
            });
          } else {
            setSearchError({
              kind: "network",
              message:
                err instanceof ApiError
                  ? err.message
                  : NETWORK_ERROR_MESSAGE,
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
    if (lastSearchedQuery) {
      void executeSearch(lastSearchedQuery, nextMethod, topK);
    }
  }

  function handleTopKChange(nextK: TopK) {
    if (nextK === topK) {
      return;
    }
    setTopK(nextK);
    if (lastSearchedQuery) {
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
    setDrawerState(closeDrawer);
  }, []);

  const handleOpenCatalogBook = useCallback(
    (book: CatalogBook, triggerEl: HTMLElement | null) => {
      lastOpenerRef.current = triggerEl;
      setDrawerState({
        open: true,
        source: "catalog",
        book,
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
          ? { open: prev.open, source: "search", book: nextBook, index: nextIndex }
          : prev;
      });
    },
    [response],
  );

  const getFinalFocusElement = useCallback((): HTMLElement | null => {
    if (drawerState.source === "search") {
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
  }, [drawerState]);

  const collectionSize = catalog?.collection_size ?? DEFAULT_COLLECTION_SIZE;
  const vocabSize = catalog?.vocab_size ?? DEFAULT_VOCAB_SIZE;
  const isCompactSearch = lastSearchedQuery !== null;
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
          aria-label="Pencarian koleksi buku"
          className={cn("flex flex-col", isCompactSearch ? "gap-3" : "gap-6")}
        >
          {isDiscoveryActive && (
            <div className="flex max-w-2xl flex-col gap-2">
              <h1 className="font-serif text-4xl font-semibold leading-[1.1] tracking-tight text-balance text-foreground sm:text-5xl">
                Penelusuran Koleksi Buku
              </h1>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                Cari judul, penulis, atau topik di antara{" "}
                <span className="tabular-nums">
                  {collectionSize.toLocaleString("id-ID")}
                </span>{" "}
                buku berbahasa Inggris dari Goodreads.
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
          <SearchResultsView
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
        book={drawerState.source === null ? null : drawerState.book}
        source={drawerState.source === "search" ? "search" : "catalog"}
        queryTerms={response?.query_terms ?? []}
        open={drawerState.open}
        onOpenChange={(open) => {
          if (!open) {
            setDrawerState(closeDrawer);
          }
        }}
        hasPrev={drawerState.source === "search" && drawerState.index > 0}
        hasNext={
          drawerState.source === "search" &&
          response !== null &&
          drawerState.index < response.results.length - 1
        }
        onPrev={() => stepSearchDrawer(-1)}
        onNext={() => stepSearchDrawer(1)}
        getFinalFocusElement={getFinalFocusElement}
      />
    </div>
  );
}
