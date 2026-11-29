"use client";

import { RefreshCw } from "lucide-react";

import { BookRatingSummary } from "@/components/BookRatingSummary";
import { ClothboundCover } from "@/components/ClothboundCover";
import { Button } from "@/components/ui/button";
import type { CatalogBook } from "@/lib/api";
import { CEDAR_FOCUS_RING } from "@/lib/searchConfig";
import { cn } from "@/lib/utils";

function RecommendationSkeletonShelf() {
  return (
    <div
      data-slot="recommendation-skeletons"
      className="flex gap-4 overflow-x-auto pb-2 lg:grid lg:grid-cols-5 lg:overflow-visible lg:pb-0"
      aria-hidden="true"
    >
      {[0, 1, 2, 3, 4].map((idx) => (
        <div
          key={idx}
          data-slot="recommendation-skeleton"
          className="flex w-[168px] shrink-0 flex-col gap-2.5 rounded-xl border border-border/75 bg-card p-3 lg:w-auto"
        >
          <div className="teras-skeleton aspect-[2/3] w-full animate-pulse rounded-md bg-[#ECE7DD]" />
          <div className="teras-skeleton h-4 w-5/6 animate-pulse rounded bg-[#ECE7DD]" />
          <div className="teras-skeleton h-3 w-2/3 animate-pulse rounded bg-[#ECE7DD]" />
          <div className="teras-skeleton h-3 w-1/2 animate-pulse rounded bg-[#ECE7DD]" />
        </div>
      ))}
    </div>
  );
}

function RecommendationCardContent({ book }: { book: CatalogBook }) {
  return (
    <>
      <ClothboundCover
        bookId={book.book_id}
        title={book.title}
        author={book.author}
        genres={book.genres}
        size="md"
        className="w-full sm:w-full"
      />
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="line-clamp-2 font-serif text-sm font-semibold leading-snug text-foreground group-hover:text-primary">
            {book.title}
          </span>
          <span className="truncate text-xs text-muted-foreground">
            {book.author}
          </span>
        </div>
        <BookRatingSummary
          avgRating={book.avg_rating}
          numRatings={book.num_ratings}
          starClassName="size-3"
        />
      </div>
    </>
  );
}

/** Curated 5-book Meja Rekomendasi shelf with loading skeletons and non-blocking recovery. */
export function RecommendationShelf({
  status,
  books,
  onRetry,
  onSelectBook,
}: {
  status: "loading" | "ready" | "error";
  books: readonly CatalogBook[];
  onRetry: () => void;
  onSelectBook: (book: CatalogBook, triggerEl: HTMLElement | null) => void;
}) {
  return (
    <section
      aria-labelledby="meja-rekomendasi-heading"
      className="mt-10 flex flex-col gap-5 sm:mt-12"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="flex items-center gap-3">
          <span
            className="h-7 w-1 rounded-full bg-primary"
            aria-hidden="true"
          />
          <div>
            <h2
              id="meja-rekomendasi-heading"
              className="font-serif text-2xl font-semibold text-foreground"
            >
              Meja Rekomendasi
            </h2>
            <p className="text-xs text-muted-foreground">
              Lima buku terkurasi lintas genre dari katalog Goodreads
            </p>
          </div>
        </div>
        <span className="text-xs text-muted-foreground">
          Pilih buku untuk membaca sinopsis lengkap
        </span>
      </div>

      {status === "loading" && <RecommendationSkeletonShelf />}

      {status === "error" && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-border bg-card p-5 sm:flex-row sm:items-center">
          <div className="flex flex-col gap-1">
            <p className="text-sm font-semibold text-foreground">
              Rekomendasi pilihan belum dapat dimuat
            </p>
            <p className="text-xs text-muted-foreground">
              Kolom pencarian di atas tetap siap digunakan seperti biasa.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRetry}
            className={cn(
              "min-h-11 shrink-0 border-input sm:min-h-9",
              CEDAR_FOCUS_RING,
            )}
          >
            <RefreshCw data-icon="inline-start" aria-hidden="true" />
            <span>Muat ulang rekomendasi</span>
          </Button>
        </div>
      )}

      {status === "ready" && (
        <div className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 lg:grid lg:grid-cols-5 lg:overflow-visible lg:pb-0">
          {books.map((book) => (
            <button
              key={book.book_id}
              data-slot="recommendation-card"
              type="button"
              onClick={(e) => onSelectBook(book, e.currentTarget)}
              className={cn(
                "group flex w-[168px] shrink-0 snap-start flex-col gap-2.5 rounded-xl border border-border/80 bg-card p-3 text-left transition-colors hover:border-primary/60 lg:w-auto",
                CEDAR_FOCUS_RING,
              )}
            >
              <RecommendationCardContent book={book} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
