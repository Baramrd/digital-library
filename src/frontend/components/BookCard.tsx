"use client";

import { Fragment, useState } from "react";

import type { BookResult } from "@/lib/api";
import { splitHighlightedSegments } from "@/lib/highlight";

interface BookCardProps {
  book: BookResult;
  queryTerms: readonly string[];
}

export function BookCard({ book, queryTerms }: BookCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const hasMoreDescription =
    book.description.trim() !== book.snippet.trim();
  const displayedDescription = isExpanded ? book.description : book.snippet;
  const descriptionId = `book-description-${book.book_id}`;
  const segments = splitHighlightedSegments(displayedDescription, queryTerms);

  return (
    <li className="rounded-xl border border-zinc-200 bg-white p-5 shadow-xs">
      <article className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
            {book.rank !== null && (
              <span className="inline-flex items-center rounded-md bg-zinc-900 px-2.5 py-1 text-white">
                Peringkat #{book.rank}
              </span>
            )}
            <span className="inline-flex items-center rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-zinc-700">
              ID Buku #{book.book_id}
            </span>
          </div>

          {book.score !== null ? (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-900 tabular-nums">
              Skor Kemiripan: {book.score.toFixed(4)}
            </div>
          ) : (
            <div className="rounded-md border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
              N/A — Binary Match
            </div>
          )}
        </div>

        <div>
          <h2 className="text-lg font-semibold leading-snug text-zinc-900">
            {book.title}
          </h2>
          <p className="mt-0.5 text-sm text-zinc-600">oleh {book.author}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-600">
          <span className="font-medium text-zinc-800">
            Rating {book.avg_rating.toFixed(2)}
          </span>
          <span aria-hidden="true">•</span>
          <span>{book.num_ratings.toLocaleString("id-ID")} ulasan</span>
        </div>

        {book.genres.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Genre buku">
            {book.genres.map((genre) => (
              <li
                key={genre}
                className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-xs text-zinc-700"
              >
                {genre}
              </li>
            ))}
          </ul>
        )}

        <p
          id={descriptionId}
          className={`text-sm leading-relaxed text-zinc-700 ${
            isExpanded ? "whitespace-pre-line" : ""
          }`}
        >
          {segments.map((segment, index) =>
            segment.highlighted ? (
              <mark
                key={index}
                className="rounded-xs bg-amber-100 px-0.5 font-medium text-zinc-950"
              >
                {segment.text}
              </mark>
            ) : (
              <Fragment key={index}>{segment.text}</Fragment>
            ),
          )}
        </p>

        <div className="flex flex-wrap items-center gap-4 pt-1">
          {hasMoreDescription && (
            <button
              type="button"
              aria-expanded={isExpanded}
              aria-controls={descriptionId}
              onClick={() => setIsExpanded((prev) => !prev)}
              className="inline-flex items-center rounded-md border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-800 transition hover:bg-zinc-100"
            >
              {isExpanded
                ? "Tutup deskripsi lengkap"
                : "Lihat deskripsi lengkap"}
            </button>
          )}
          <a
            href={book.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center text-sm font-medium text-blue-700 underline underline-offset-4 hover:text-blue-900"
          >
            Lihat di Goodreads
          </a>
        </div>
      </article>
    </li>
  );
}
