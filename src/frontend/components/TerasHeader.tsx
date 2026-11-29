"use client";

import { AboutModal } from "@/components/AboutModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CEDAR_FOCUS_RING } from "@/lib/searchConfig";
import { cn } from "@/lib/utils";

/** Sticky bookstore top bar with TerasBuku brand, Collection badge, and navigation. */
export function TerasHeader({
  collectionSize,
  vocabSize,
  isDiscoveryActive = true,
  onResetToDiscovery,
}: {
  collectionSize: number;
  vocabSize: number;
  isDiscoveryActive?: boolean;
  onResetToDiscovery: () => void;
}) {
  return (
    <header className="sticky top-0 z-20 border-b border-border/75 bg-background/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onResetToDiscovery}
            className={cn(
              "inline-flex min-h-11 min-w-11 items-center rounded-md px-1 text-left sm:min-h-9 sm:min-w-0",
              CEDAR_FOCUS_RING,
            )}
          >
            <span
              translate="no"
              className="font-serif text-xl font-semibold tracking-tight text-foreground"
            >
              TerasBuku
            </span>
          </button>
          <Badge
            variant="secondary"
            className="hidden tabular-nums sm:inline-flex"
          >
            Katalog {collectionSize.toLocaleString("id-ID")} Buku
          </Badge>
        </div>

        <nav aria-label="Navigasi utama" className="flex items-center gap-1">
          <Button
            type="button"
            variant={isDiscoveryActive ? "secondary" : "ghost"}
            size="sm"
            onClick={onResetToDiscovery}
            className={cn(
              "min-h-11 min-w-11 px-3 sm:min-h-8 sm:min-w-0",
              CEDAR_FOCUS_RING,
            )}
          >
            Jelajah
          </Button>
          <AboutModal collectionSize={collectionSize} vocabSize={vocabSize} />
        </nav>
      </div>
    </header>
  );
}
