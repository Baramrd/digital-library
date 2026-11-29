"use client";

import { ArrowUpRight, Star } from "lucide-react";

import { ClothboundCover } from "@/components/ClothboundCover";
import { HighlightedTermText } from "@/components/HighlightedTermText";
import { IrMetricPill } from "@/components/IrMetricPill";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import type { BookResult } from "@/lib/api";
import { CEDAR_FOCUS_RING } from "@/lib/searchConfig";
import { cn } from "@/lib/utils";

/** Two-column editorial search result card with Clothbound cover, IR pill, and full snippet. */
export function ResultCard({
  book,
  queryTerms,
  onOpenDetail,
  registerDetailButton,
}: {
  book: BookResult;
  queryTerms: readonly string[];
  onOpenDetail?: (triggerEl: HTMLElement | null) => void;
  registerDetailButton?: (el: HTMLButtonElement | null) => void;
}) {
  const visibleGenres = book.genres.slice(0, 3);
  const extraGenreCount = Math.max(0, book.genres.length - 3);

  return (
    <article className="grid grid-cols-[auto_1fr] gap-x-3.5 gap-y-2.5 rounded-xl border border-border/85 bg-card p-4 shadow-xs transition-colors hover:border-border sm:grid-cols-[auto_1fr_auto] sm:grid-rows-[auto_auto_auto_1fr] sm:gap-x-5 sm:gap-y-2.5 sm:p-5">
      {/* Mobile top row / Desktop top-right cell: single IrMetricPill */}
      <div className="col-span-2 flex items-center justify-between gap-2 sm:col-span-1 sm:col-start-3 sm:row-start-1 sm:self-start sm:justify-self-end">
        <IrMetricPill book={book} />
      </div>

      {/* Left Column: clean clickable Clothbound cover */}
      <button
        type="button"
        onClick={(event) => onOpenDetail?.(event.currentTarget)}
        aria-label={`Lihat detail ${book.title}`}
        className={cn(
          "col-start-1 row-start-2 self-start shrink-0 rounded-md transition-transform hover:-translate-y-0.5 motion-reduce:hover:translate-y-0 sm:row-start-1 sm:row-span-4",
          CEDAR_FOCUS_RING,
        )}
      >
        <ClothboundCover
          bookId={book.book_id}
          title={book.title}
          author={book.author}
          genres={book.genres}
          size="sm"
          className="sm:hidden"
        />
        <ClothboundCover
          bookId={book.book_id}
          title={book.title}
          author={book.author}
          genres={book.genres}
          size="md"
          className="hidden sm:flex"
        />
      </button>

      {/* Title + Author (+ mobile rating inline beside cover) */}
      <div className="col-start-2 row-start-2 flex min-w-0 flex-col gap-1 self-start sm:row-start-1">
        <button
          type="button"
          onClick={(event) => onOpenDetail?.(event.currentTarget)}
          className={cn(
            "rounded-xs text-left hover:text-primary",
            CEDAR_FOCUS_RING,
          )}
        >
          <h3 className="font-serif text-base font-semibold leading-snug break-words text-foreground sm:text-lg">
            <HighlightedTermText text={book.title} terms={queryTerms} />
          </h3>
        </button>
        <p className="text-xs font-medium text-muted-foreground">
          {book.author}
        </p>
        <div className="flex items-center gap-1.5 pt-0.5 text-xs text-muted-foreground tabular-nums sm:hidden">
          <span className="inline-flex items-center gap-1 font-semibold text-foreground">
            <Star
              className="size-3.5 fill-[#B45309] text-[#B45309]"
              aria-hidden="true"
            />
            {book.avg_rating.toFixed(2)}
          </span>
          <span aria-hidden="true">·</span>
          <span>{book.num_ratings.toLocaleString("id-ID")} ulasan</span>
        </div>
      </div>

      {/* Desktop rating + max 3 non-clickable genre badges +N */}
      <div
        className={cn(
          "col-span-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground sm:col-span-2 sm:col-start-2 sm:row-start-2",
          book.genres.length === 0 && "hidden sm:flex",
        )}
      >
        <span className="hidden items-center gap-1 font-semibold text-foreground tabular-nums sm:inline-flex">
          <Star
            className="size-3.5 fill-[#B45309] text-[#B45309]"
            aria-hidden="true"
          />
          {book.avg_rating.toFixed(2)}
        </span>
        <span aria-hidden="true" className="hidden sm:inline">
          ·
        </span>
        <span className="hidden tabular-nums sm:inline">
          {book.num_ratings.toLocaleString("id-ID")} ulasan
        </span>
        {visibleGenres.map((genre) => (
          <Badge key={genre} variant="secondary">
            {genre}
          </Badge>
        ))}
        {extraGenreCount > 0 && (
          <Badge variant="outline" className="tabular-nums">
            +{extraGenreCount}
          </Badge>
        )}
      </div>

      {/* Full snippet without line-clamp so highlighted Terms stay visible */}
      <p
        data-slot="result-snippet"
        className="col-span-2 text-sm leading-relaxed break-words text-foreground/85 sm:col-span-2 sm:col-start-2 sm:row-start-3"
      >
        <HighlightedTermText text={book.snippet} terms={queryTerms} />
      </p>

      {/* Bottom action row */}
      <div className="col-span-2 flex flex-wrap items-center gap-2 self-start pt-1 sm:col-span-2 sm:col-start-2 sm:row-start-4">
        <Button
          ref={registerDetailButton}
          type="button"
          variant="outline"
          size="sm"
          onClick={(event) => onOpenDetail?.(event.currentTarget)}
          className={cn(
            "min-h-11 border-input px-3.5 sm:min-h-8",
            CEDAR_FOCUS_RING,
          )}
        >
          Lihat detail
        </Button>
        <a
          href={book.url}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "min-h-11 px-3 sm:min-h-8",
            CEDAR_FOCUS_RING,
          )}
        >
          <span>Buka di Goodreads</span>
          <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
        </a>
      </div>
    </article>
  );
}
