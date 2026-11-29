"use client";

import { Star } from "lucide-react";

import { cn } from "@/lib/utils";

/** Shared rating star, formatted average rating, and Indonesian review count summary. */
export function BookRatingSummary({
  avgRating,
  numRatings,
  starClassName = "size-3.5",
  className,
}: {
  avgRating: number;
  numRatings: number;
  starClassName?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground tabular-nums",
        className,
      )}
    >
      <span className="inline-flex items-center gap-1 font-semibold text-foreground">
        <Star
          className={cn("fill-[#B45309] text-[#B45309]", starClassName)}
          aria-hidden="true"
        />
        {avgRating.toFixed(2)}
      </span>
      <span aria-hidden="true">·</span>
      <span>{numRatings.toLocaleString("id-ID")} ulasan</span>
    </div>
  );
}
