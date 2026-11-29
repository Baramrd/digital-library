"use client";

import { Fragment } from "react";

import { splitHighlightedSegments } from "@/lib/highlight";

/** Render text with `#F5E1C8` `<mark>` highlights for stems matching `terms`. */
export function HighlightedTermText({
  text,
  terms,
}: {
  text: string;
  terms: readonly string[];
}) {
  const segments = splitHighlightedSegments(text, terms);
  return (
    <>
      {segments.map((segment, index) =>
        segment.highlighted ? (
          <mark
            key={index}
            className="rounded-xs bg-[#F5E1C8] px-0.5 font-medium text-[#1B1C1E]"
          >
            {segment.text}
          </mark>
        ) : (
          <Fragment key={index}>{segment.text}</Fragment>
        ),
      )}
    </>
  );
}
