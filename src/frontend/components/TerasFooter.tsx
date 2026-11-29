"use client";

import { AboutModal } from "@/components/TerasHeader";

/** Minimal one-line footer summarizing the indexed Collection and retrieval methods. */
export function TerasFooter({
  collectionSize,
  vocabSize,
}: {
  collectionSize: number;
  vocabSize: number;
}) {
  return (
    <footer className="border-t border-border bg-card/70">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-muted-foreground sm:px-8">
        <span className="tabular-nums">
          {collectionSize.toLocaleString("id-ID")} buku terindeks · Goodreads
        </span>
        <div className="flex items-center gap-2">
          <span>VSM · BM25 · Boolean</span>
          <AboutModal collectionSize={collectionSize} vocabSize={vocabSize} />
        </div>
      </div>
    </footer>
  );
}
