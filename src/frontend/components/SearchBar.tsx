"use client";

import { useId, useRef, useState } from "react";
import type { FormEvent, RefObject } from "react";
import { AlertCircle, Search, SlidersHorizontal, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { SearchMethod, TopK } from "@/lib/api";
import {
  BOOLEAN_PLACEHOLDER,
  BOOLEAN_QUERY_CHIPS,
  CEDAR_FOCUS_RING,
  getExampleChipsHeading,
  METHOD_FULL_LABELS,
  METHOD_OPTIONS,
  METHOD_SHORT_LABELS,
  MAX_TOP_K,
  MIN_TOP_K,
  NATURAL_QUERY_CHIPS,
  RANKED_PLACEHOLDER,
  TOP_K_OPTIONS,
} from "@/lib/searchConfig";
import type { QueryChip } from "@/lib/searchConfig";
import { cn } from "@/lib/utils";

/** Clickable preset query chip strip used on Discovery Home and recovery panels. */
export function QuickTopicChips({
  chips,
  isBoolean,
  disabled = false,
  onSelectChip,
}: {
  chips: readonly QueryChip[];
  isBoolean: boolean;
  disabled?: boolean;
  onSelectChip: (chipQuery: string) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Contoh query cepat"
      className="flex flex-wrap gap-2"
    >
      {chips.map((chip) => (
        <button
          key={chip.query}
          type="button"
          disabled={disabled}
          onClick={() => onSelectChip(chip.query)}
          className={cn(
            "min-h-11 min-w-11 rounded-lg border border-input bg-card px-3 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-8 sm:min-w-0",
            isBoolean && "font-mono",
            CEDAR_FOCUS_RING,
          )}
        >
          {chip.label}
        </button>
      ))}
    </div>
  );
}

function SearchSettingsPopover({
  method,
  topK,
  onMethodChange,
  onTopKChange,
}: {
  method: SearchMethod;
  topK: TopK;
  onMethodChange: (nextMethod: SearchMethod) => void;
  onTopKChange: (nextK: TopK) => void;
}) {
  const isPresetTopK = topK === 5 || topK === 10;
  const [customMode, setCustomMode] = useState(!isPresetTopK);
  const [customInput, setCustomInput] = useState(String(topK));
  const [customError, setCustomError] = useState<string | null>(null);
  const customInputRef = useRef<HTMLInputElement | null>(null);
  const isCustomized = method !== "vsm" || topK !== 10;

  function applyCustomTopK() {
    const trimmed = customInput.trim();
    const parsed = Number(trimmed);
    if (
      trimmed === "" ||
      !Number.isInteger(parsed) ||
      parsed < MIN_TOP_K ||
      parsed > MAX_TOP_K
    ) {
      setCustomError(`Masukkan angka ${MIN_TOP_K}–${MAX_TOP_K}.`);
      return;
    }
    setCustomError(null);
    if (parsed !== topK) {
      onTopKChange(parsed);
    }
  }

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`Setelan pencarian aktif: ${METHOD_FULL_LABELS[method]}, Top-${topK}`}
            className={cn(
              "min-h-11 shrink-0 gap-1.5 px-3 text-xs font-medium tabular-nums sm:min-h-9",
              isCustomized
                ? "border-primary bg-accent text-accent-foreground hover:bg-accent/80 hover:text-accent-foreground"
                : "border-input bg-background text-foreground hover:bg-muted",
              CEDAR_FOCUS_RING,
            )}
          />
        }
      >
        <SlidersHorizontal data-icon="inline-start" aria-hidden="true" />
        <span>
          {METHOD_SHORT_LABELS[method]} · Top-{topK}
        </span>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        className="teras-popover-panel w-80 max-w-[calc(100vw-2rem)] p-4"
      >
        <div className="flex flex-col gap-4">
          <PopoverHeader>
            <PopoverTitle className="text-sm font-semibold">
              Setelan pencarian
            </PopoverTitle>
            <p className="text-xs text-muted-foreground">
              Perubahan langsung diterapkan tanpa menutup panel ini.
            </p>
          </PopoverHeader>

          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-foreground">
              Metode pencarian
            </span>
            <ToggleGroup
              value={[method]}
              onValueChange={(vals) => {
                const next = vals[0] as SearchMethod | undefined;
                if (next && next !== method) {
                  onMethodChange(next);
                }
              }}
              orientation="vertical"
              className="w-full flex-col items-stretch"
              aria-label="Metode pencarian"
            >
              {METHOD_OPTIONS.map((option) => (
                <ToggleGroupItem
                  key={option.value}
                  value={option.value}
                  variant="outline"
                  className={cn(
                    "min-h-11 w-full justify-between border-input px-3 sm:min-h-9 aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-accent-foreground",
                    CEDAR_FOCUS_RING,
                  )}
                >
                  <span>{option.label}</span>
                  <span className="text-xs text-muted-foreground">
                    {option.description}
                  </span>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          <Separator />

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-foreground">
                Batas tampilan
              </span>
              <ToggleGroup
                value={[customMode || !isPresetTopK ? "custom" : String(topK)]}
                onValueChange={(vals) => {
                  const next = vals[0];
                  if (next === "5" || next === "10") {
                    setCustomMode(false);
                    setCustomError(null);
                    const parsed = Number(next) as TopK;
                    if (parsed !== topK) {
                      onTopKChange(parsed);
                    }
                  } else if (next === "custom") {
                    setCustomMode(true);
                    setCustomInput(String(topK));
                    setCustomError(null);
                    setTimeout(() => customInputRef.current?.focus(), 0);
                  }
                }}
                aria-label="Batas tampilan Top-k"
              >
                {TOP_K_OPTIONS.map((option) => (
                  <ToggleGroupItem
                    key={option.value}
                    value={String(option.value)}
                    variant="outline"
                    size="sm"
                    className={cn(
                      "min-h-11 min-w-11 border-input px-2.5 sm:min-h-8 sm:min-w-0 aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-accent-foreground",
                      CEDAR_FOCUS_RING,
                    )}
                  >
                    {option.label}
                  </ToggleGroupItem>
                ))}
                <ToggleGroupItem
                  value="custom"
                  variant="outline"
                  size="sm"
                  className={cn(
                    "min-h-11 min-w-11 border-input px-2.5 sm:min-h-8 sm:min-w-0 aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-accent-foreground",
                    CEDAR_FOCUS_RING,
                  )}
                >
                  Kustom
                </ToggleGroupItem>
              </ToggleGroup>
            </div>

            {(customMode || !isPresetTopK) && (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2">
                  <input
                    ref={customInputRef}
                    type="number"
                    min={MIN_TOP_K}
                    max={MAX_TOP_K}
                    value={customInput}
                    onChange={(event) => {
                      setCustomInput(event.target.value);
                      if (customError) setCustomError(null);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        applyCustomTopK();
                      }
                    }}
                    onBlur={applyCustomTopK}
                    aria-label="Jumlah hasil Top-k kustom"
                    className={cn(
                      "h-9 w-24 rounded-md border border-input bg-background px-2.5 text-sm tabular-nums text-foreground outline-none",
                      CEDAR_FOCUS_RING,
                    )}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={applyCustomTopK}
                    className={cn("h-9 px-3 text-xs", CEDAR_FOCUS_RING)}
                  >
                    Terapkan
                  </Button>
                </div>
                {customError && (
                  <p role="alert" className="text-xs text-destructive">
                    {customError}
                  </p>
                )}
              </div>
            )}
          </div>

          {method === "boolean" && (
            <p className="rounded-lg bg-accent px-3 py-2 text-xs leading-relaxed text-foreground">
              Mode Boolean menghasilkan <strong>Binary Match</strong> tanpa skor
              maupun peringkat. Kata berurutan otomatis dibaca sebagai{" "}
              <code className="font-mono font-semibold">AND</code> implisit.
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Unified TerasBuku search bar with integrated IR popover, Boolean guide, and validation feedback. */
export function SearchBar({
  inputRef,
  query,
  method,
  topK,
  isLoading,
  showExampleChips,
  emptyQueryNotice,
  validationError,
  onQueryChange,
  onClear,
  onSubmit,
  onMethodChange,
  onTopKChange,
  onSelectChip,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  query: string;
  method: SearchMethod;
  topK: TopK;
  isLoading: boolean;
  showExampleChips: boolean;
  emptyQueryNotice: string | null;
  validationError: string | null;
  onQueryChange: (nextQuery: string) => void;
  onClear: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onMethodChange: (nextMethod: SearchMethod) => void;
  onTopKChange: (nextK: TopK) => void;
  onSelectChip: (chipQuery: string) => void;
}) {
  const inlineNoticeId = useId();
  const booleanGuideId = useId();

  const isBoolean = method === "boolean";
  const activeExampleChips = isBoolean
    ? BOOLEAN_QUERY_CHIPS
    : NATURAL_QUERY_CHIPS;

  const describedByIds = [
    emptyQueryNotice || validationError ? inlineNoticeId : null,
    isBoolean ? booleanGuideId : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2.5">
      <div
        className={cn(
          "flex flex-col gap-2 rounded-xl border bg-card p-2 shadow-xs transition-colors sm:flex-row sm:items-center",
          validationError
            ? "border-destructive ring-2 ring-destructive/20"
            : "border-input focus-within:border-[#6E2A17] focus-within:ring-2 focus-within:ring-[#6E2A17]/20",
        )}
      >
        <div className="relative flex min-w-0 flex-1 items-center">
          <Search
            className="pointer-events-none absolute left-3 size-4 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            id="search-query"
            name="q"
            type="text"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            aria-label="Cari buku dalam bahasa Inggris"
            aria-invalid={validationError ? true : undefined}
            aria-describedby={describedByIds || undefined}
            autoComplete="off"
            spellCheck={false}
            placeholder={isBoolean ? BOOLEAN_PLACEHOLDER : RANKED_PLACEHOLDER}
            className="h-11 w-full bg-transparent pr-11 pl-9 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none sm:h-10 sm:pr-9"
          />
          {query.length > 0 && (
            <button
              type="button"
              aria-label="Hapus query"
              onClick={onClear}
              className={cn(
                "absolute right-0 inline-flex size-11 items-center justify-center rounded-md text-muted-foreground hover:text-foreground sm:right-0.5 sm:size-8",
                CEDAR_FOCUS_RING,
              )}
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
          <SearchSettingsPopover
            method={method}
            topK={topK}
            onMethodChange={onMethodChange}
            onTopKChange={onTopKChange}
          />
          <Button
            type="submit"
            disabled={isLoading}
            className={cn(
              "min-h-11 min-w-11 px-5 font-medium sm:min-h-9 sm:min-w-0",
              CEDAR_FOCUS_RING,
            )}
          >
            {isLoading ? "Mencari…" : "Cari"}
          </Button>
        </div>
      </div>

      {emptyQueryNotice && !validationError && (
        <p
          id={inlineNoticeId}
          role="status"
          className="text-xs font-medium text-foreground/85"
        >
          {emptyQueryNotice}
        </p>
      )}

      {validationError && (
        <div
          id={inlineNoticeId}
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-[#FDF2F2] px-3.5 py-2.5 text-xs text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div className="flex flex-col gap-0.5">
            <span className="font-semibold">
              Periksa sintaks ekspresi Boolean
            </span>
            <span>{validationError}</span>
          </div>
        </div>
      )}

      {isBoolean && (
        <p
          id={booleanGuideId}
          className="rounded-lg border border-border/80 bg-accent/65 px-3 py-2 text-xs leading-relaxed text-foreground/90"
        >
          Operator:{" "}
          <code className="font-mono font-semibold">
            AND · OR · NOT · (...)
          </code>{" "}
          · Prioritas <code className="font-mono">NOT &gt; AND &gt; OR</code> ·
          Hasil berupa <strong>Binary Match</strong> tanpa skor dan tanpa
          peringkat (urut ID buku menaik).
        </p>
      )}

      {showExampleChips && (
        <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
          <span className="text-xs font-medium text-muted-foreground">
            {getExampleChipsHeading(isBoolean)}
          </span>
          <QuickTopicChips
            chips={activeExampleChips}
            isBoolean={isBoolean}
            disabled={isLoading}
            onSelectChip={onSelectChip}
          />
        </div>
      )}
    </form>
  );
}
