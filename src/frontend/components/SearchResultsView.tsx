"use client";

import type { ReactNode } from "react";
import { AlertCircle, ArrowLeft, RefreshCw, Sparkles } from "lucide-react";

import { ResultCard } from "@/components/ResultCard";
import { QuickTopicChips } from "@/components/SearchBar";
import { Button } from "@/components/ui/button";
import type { ApiErrorKind, BookResult, SearchResponse } from "@/lib/api";
import {
  BOOLEAN_QUERY_CHIPS,
  CEDAR_FOCUS_RING,
  getExampleChipsHeading,
  METHOD_FULL_LABELS,
  NATURAL_QUERY_CHIPS,
} from "@/lib/searchConfig";
import { cn } from "@/lib/utils";

export interface SearchErrorState {
  kind: Exclude<ApiErrorKind, "validation">;
  message: string;
}

const BACK_TO_HOME_LABEL = "Kembali ke Beranda";

const ERROR_TITLES: Record<SearchErrorState["kind"], string> = {
  network: "Gagal terhubung ke layanan pencarian",
  server: "Layanan pencarian sedang bermasalah",
};

/** Four warm skeleton cards displayed in the results slot while a search request is in flight. */
export function EditorialSkeletonResults() {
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

/** Compact action button returning from Compact Search State to Discovery Home. */
export function BackToDiscoveryButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-primary hover:underline sm:min-h-8",
        CEDAR_FOCUS_RING,
      )}
    >
      <ArrowLeft className="size-3.5" aria-hidden="true" />
      <span>{BACK_TO_HOME_LABEL}</span>
    </button>
  );
}

/** Shared warm archive card shell for empty-after-preprocessing and zero-match search states. */
export function ArchiveStateCard({
  title,
  description,
  isBoolean,
  onSelectChip,
  onResetToDiscovery,
  fallbackAction,
}: {
  title: string;
  description: ReactNode;
  isBoolean: boolean;
  onSelectChip: (chipQuery: string) => void;
  onResetToDiscovery: () => void;
  fallbackAction?: { label: string; onClick: () => void };
}) {
  const chipsBlock = (
    <div
      className={cn(
        "flex flex-col gap-2",
        fallbackAction && "border-t border-border/70 pt-3",
      )}
    >
      <span className="text-xs font-medium text-muted-foreground">
        {getExampleChipsHeading(isBoolean)}
      </span>
      <QuickTopicChips
        chips={
          isBoolean ? BOOLEAN_QUERY_CHIPS : NATURAL_QUERY_CHIPS.slice(0, 3)
        }
        isBoolean={isBoolean}
        onSelectChip={onSelectChip}
      />
    </div>
  );

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6 shadow-xs">
      <div className="flex flex-col gap-1.5">
        <h2 className="font-serif text-xl font-semibold text-foreground">
          {title}
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      </div>

      {fallbackAction ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              onClick={fallbackAction.onClick}
              className={cn("min-h-11 sm:min-h-9", CEDAR_FOCUS_RING)}
            >
              <span>{fallbackAction.label}</span>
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
              <span>{BACK_TO_HOME_LABEL}</span>
            </Button>
          </div>
          {chipsBlock}
        </>
      ) : (
        <>
          {chipsBlock}
          <div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onResetToDiscovery}
              className={cn("min-h-11 sm:min-h-9", CEDAR_FOCUS_RING)}
            >
              <ArrowLeft data-icon="inline-start" aria-hidden="true" />
              <span>{BACK_TO_HOME_LABEL}</span>
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

export interface SearchResultsViewProps {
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

/** Search results region handling loading skeletons, errors, archive states, and result lists. */
export function SearchResultsView({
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
}: SearchResultsViewProps) {
  function renderContent(): ReactNode {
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
            <BackToDiscoveryButton onClick={onResetToDiscovery} />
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
            <AlertCircle
              className="mt-0.5 size-5 shrink-0"
              aria-hidden="true"
            />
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
              <span>{BACK_TO_HOME_LABEL}</span>
            </Button>
          </div>
        </div>
      );
    }

    if (!response) {
      return (
        <div className="flex justify-end">
          <BackToDiscoveryButton onClick={onResetToDiscovery} />
        </div>
      );
    }

    if (response.empty_after_preprocessing) {
      return (
        <ArchiveStateCard
          title="Term tidak tersisa setelah normalisasi"
          description={
            <>
              Kata umum bahasa Inggris (stopword), angka, atau tanda baca
              diabaikan saat pencarian. Coba <strong>Term</strong> yang lebih
              spesifik dalam bahasa Inggris, misalnya{" "}
              <code className="font-mono text-foreground">fantasy</code> atau{" "}
              <code className="font-mono text-foreground">history</code>.
            </>
          }
          isBoolean={response.method === "boolean"}
          onSelectChip={onSelectChip}
          onResetToDiscovery={onResetToDiscovery}
        />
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

          <BackToDiscoveryButton onClick={onResetToDiscovery} />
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
            <ArchiveStateCard
              title="Belum ada buku yang cocok dengan kombinasi logika ini"
              description={
                <>
                  Longgarkan operator{" "}
                  <code className="font-mono text-foreground">AND</code> menjadi{" "}
                  <code className="font-mono text-foreground">OR</code>, kurangi
                  syarat <code className="font-mono text-foreground">NOT</code>,
                  atau jalankan pencarian berperingkat agar tetap menemukan buku
                  terdekat.
                </>
              }
              isBoolean
              onSelectChip={onSelectChip}
              onResetToDiscovery={onResetToDiscovery}
              fallbackAction={{
                label: "Cari dengan VSM",
                onClick: () => onFallbackToVsm(response.query),
              }}
            />
          ) : (
            <ArchiveStateCard
              title="Belum ada buku yang cocok"
              description={
                <>
                  Tidak ditemukan buku untuk{" "}
                  <span className="font-medium text-foreground">
                    “{response.query}”
                  </span>
                  . Periksa ejaan bahasa Inggris atau sederhanakan{" "}
                  <strong>Term</strong> pencarian.
                </>
              }
              isBoolean={false}
              onSelectChip={onSelectChip}
              onResetToDiscovery={onResetToDiscovery}
            />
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

  return (
    <section
      aria-label="Hasil pencarian buku"
      aria-busy={isLoading}
      className="mt-6 flex flex-col gap-4"
    >
      {renderContent()}
    </section>
  );
}
