"use client";

import { useEffect, useRef } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import {
  ArrowUpRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Star,
  X,
} from "lucide-react";

import { ClothboundCover } from "@/components/ClothboundCover";
import { HighlightedTermText } from "@/components/HighlightedTermText";
import { IrMetricPill } from "@/components/IrMetricPill";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import type { BookResult, CatalogBook } from "@/lib/api";
import { CEDAR_FOCUS_RING } from "@/lib/searchConfig";
import { cn } from "@/lib/utils";

export type DrawerSource = "search" | "catalog";

export type DrawerBook = BookResult | CatalogBook;

function isRankedResult(book: DrawerBook): book is BookResult {
  return "rank" in book && "score" in book;
}

function DrawerNavControls({
  variant,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
}: {
  variant: "desktop" | "mobile";
  hasPrev: boolean;
  hasNext: boolean;
  onPrev?: () => void;
  onNext?: () => void;
}) {
  const isMobile = variant === "mobile";

  return (
    <div
      className={
        isMobile
          ? "mt-2 flex items-center justify-between gap-2 border-t border-border/60 pt-2 sm:hidden"
          : "hidden items-center gap-1 sm:flex"
      }
      role="group"
      aria-label="Navigasi antar hasil"
    >
      <Button
        type="button"
        variant={isMobile ? "outline" : "ghost"}
        size="sm"
        disabled={!hasPrev}
        onClick={onPrev}
        className={cn(
          isMobile
            ? "min-h-11 flex-1 border-input text-xs"
            : "min-h-8 px-2.5 text-xs",
          CEDAR_FOCUS_RING,
        )}
      >
        <ChevronLeft data-icon="inline-start" aria-hidden="true" />
        <span>Sebelumnya</span>
      </Button>
      <Button
        type="button"
        variant={isMobile ? "outline" : "ghost"}
        size="sm"
        disabled={!hasNext}
        onClick={onNext}
        className={cn(
          isMobile
            ? "min-h-11 flex-1 border-input text-xs"
            : "min-h-8 px-2.5 text-xs",
          CEDAR_FOCUS_RING,
        )}
      >
        <span>Berikutnya</span>
        <ChevronRight data-icon="inline-end" aria-hidden="true" />
      </Button>
    </div>
  );
}

/** Unified responsive Book Detail Drawer (right Side Drawer on desktop, Bottom Sheet on mobile). */
export function BookDetailDrawer({
  book,
  source,
  queryTerms,
  open,
  onOpenChange,
  hasPrev = false,
  hasNext = false,
  onPrev,
  onNext,
  getFinalFocusElement,
}: {
  book: DrawerBook | null;
  source: DrawerSource;
  queryTerms: readonly string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hasPrev?: boolean;
  hasNext?: boolean;
  onPrev?: () => void;
  onNext?: () => void;
  getFinalFocusElement?: () => HTMLElement | null;
}) {
  const popupRef = useRef<HTMLDivElement | null>(null);
  const prevBookIdRef = useRef<number | null>(null);

  // If navigating to the first/last result disables a focused nav button, keep focus inside Popup
  // so ArrowLeft/ArrowRight keyboard shortcuts continue reaching handlePopupKeyDown.
  useEffect(() => {
    const currentId = open && book ? book.book_id : null;
    const previousId = prevBookIdRef.current;
    prevBookIdRef.current = currentId;

    if (
      !open ||
      currentId === null ||
      previousId === null ||
      previousId === currentId
    ) {
      return;
    }

    const popup = popupRef.current;
    if (!popup) {
      return;
    }

    const ensureFocusInsidePopup = () => {
      const active = document.activeElement;
      const isDisabledButton =
        active instanceof HTMLButtonElement && active.disabled;
      if (!active || !popup.contains(active) || isDisabledButton) {
        popup.focus({ preventScroll: true });
      }
    };

    ensureFocusInsidePopup();
    const frameId = requestAnimationFrame(ensureFocusInsidePopup);
    return () => cancelAnimationFrame(frameId);
  }, [open, book]);

  function handlePopupKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (!open || source !== "search") {
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
      return;
    }
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable)
    ) {
      return;
    }
    if (event.key === "ArrowLeft" && hasPrev && onPrev) {
      event.preventDefault();
      onPrev();
    } else if (event.key === "ArrowRight" && hasNext && onNext) {
      event.preventDefault();
      onNext();
    }
  }

  const effectiveTerms = source === "search" ? queryTerms : [];
  const ranked = book && isRankedResult(book) ? book : null;

  return (
    <DialogPrimitive.Root
      open={open && book !== null}
      onOpenChange={onOpenChange}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="teras-drawer-backdrop fixed inset-0 z-50 bg-black/30 backdrop-blur-[2px]" />
        <DialogPrimitive.Popup
          ref={popupRef}
          onKeyDown={handlePopupKeyDown}
          finalFocus={() => {
            const target = getFinalFocusElement?.();
            return target && target.isConnected ? target : true;
          }}
          className="teras-drawer-panel fixed inset-x-0 bottom-0 z-50 flex max-h-[90dvh] w-full flex-col rounded-t-2xl border-t border-border bg-card text-card-foreground shadow-2xl outline-none sm:inset-y-0 sm:right-0 sm:left-auto sm:max-h-none sm:max-w-[520px] sm:rounded-none sm:border-t-0 sm:border-l"
        >
          {book && (
            <>
              <div
                className="flex justify-center pt-2.5 sm:hidden"
                aria-hidden="true"
              >
                <span className="h-1 w-10 rounded-full bg-border" />
              </div>

              <div className="shrink-0 border-b border-border/80 bg-card/95 px-5 py-3 backdrop-blur-xs sm:px-6">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2 pt-1.5 sm:pt-0.5">
                    {source === "search" && ranked && (
                      <IrMetricPill book={ranked} />
                    )}

                    <Badge variant="outline" className="tabular-nums">
                      ID #{book.book_id}
                    </Badge>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {source === "search" && (
                      <DrawerNavControls
                        variant="desktop"
                        hasPrev={hasPrev}
                        hasNext={hasNext}
                        onPrev={onPrev}
                        onNext={onNext}
                      />
                    )}

                    <DialogPrimitive.Close
                      render={
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className={cn(
                            "size-11 min-h-11 min-w-11",
                            CEDAR_FOCUS_RING,
                          )}
                        />
                      }
                    >
                      <X aria-hidden="true" />
                      <span className="sr-only">Tutup</span>
                    </DialogPrimitive.Close>
                  </div>
                </div>

                {source === "search" && (
                  <DrawerNavControls
                    variant="mobile"
                    hasPrev={hasPrev}
                    hasNext={hasNext}
                    onPrev={onPrev}
                    onNext={onNext}
                  />
                )}
              </div>

              <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6 sm:py-6">
                <div className="flex flex-col gap-5">
                  <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:items-start sm:text-left">
                    <ClothboundCover
                      bookId={book.book_id}
                      title={book.title}
                      author={book.author}
                      genres={book.genres}
                      size="lg"
                    />

                    <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                      <DialogPrimitive.Title className="font-serif text-xl font-semibold leading-snug text-balance text-foreground sm:text-2xl">
                        <HighlightedTermText
                          text={book.title}
                          terms={effectiveTerms}
                        />
                      </DialogPrimitive.Title>

                      <DialogPrimitive.Description className="text-sm font-medium text-muted-foreground">
                        {book.author}
                      </DialogPrimitive.Description>

                      <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground sm:justify-start">
                        <span className="inline-flex items-center gap-1 font-semibold text-foreground tabular-nums">
                          <Star
                            className="size-3.5 fill-[#B45309] text-[#B45309]"
                            aria-hidden="true"
                          />
                          {book.avg_rating.toFixed(2)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {book.num_ratings.toLocaleString("id-ID")} ulasan
                        </span>
                      </div>

                      {book.genres.length > 0 ? (
                        <div className="flex flex-wrap justify-center gap-1.5 pt-1 sm:justify-start">
                          {book.genres.map((genre) => (
                            <Badge key={genre} variant="secondary">
                              {genre}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <p className="pt-1 text-xs italic text-muted-foreground">
                          Belum memiliki label genre di katalog
                        </p>
                      )}
                    </div>
                  </div>

                  <Separator />

                  <div className="flex flex-col gap-2">
                    <h3 className="text-xs font-semibold text-muted-foreground">
                      Sinopsis Buku
                    </h3>
                    <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-line">
                      <HighlightedTermText
                        text={book.description}
                        terms={effectiveTerms}
                      />
                    </p>
                  </div>
                </div>
              </div>

              <div className="shrink-0 border-t border-border/80 bg-card/95 px-5 py-3.5 backdrop-blur-xs sm:px-6">
                <a
                  href={book.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    buttonVariants({ variant: "default", size: "lg" }),
                    "min-h-11 w-full sm:w-auto",
                    CEDAR_FOCUS_RING,
                  )}
                >
                  <BookOpen data-icon="inline-start" aria-hidden="true" />
                  <span>Buka di Goodreads</span>
                  <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
                </a>
              </div>
            </>
          )}
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
