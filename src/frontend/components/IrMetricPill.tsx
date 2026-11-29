"use client";

import type { BookResult } from "@/lib/api";

/** Minimal IR metric pill showing ranked Similarity Score or unranked Binary Match. */
export function IrMetricPill({ book }: { book: BookResult }) {
  if (book.rank !== null && book.score !== null) {
    return (
      <span
        aria-label={`Peringkat ${book.rank}`}
        title="Similarity Score"
        className="inline-flex shrink-0 items-center rounded-full bg-accent px-2.5 py-1 font-mono text-xs font-semibold text-accent-foreground tabular-nums"
      >
        #{book.rank} · Skor {book.score.toFixed(4)}
      </span>
    );
  }

  return (
    <span
      title="Cocok secara logika — tanpa skor & tanpa peringkat"
      className="inline-flex shrink-0 items-center rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground"
    >
      Binary Match
    </span>
  );
}
