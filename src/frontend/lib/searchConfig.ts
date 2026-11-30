import type { SearchMethod, TopK } from "@/lib/api";

export const DEFAULT_COLLECTION_SIZE = 9820;
export const DEFAULT_VOCAB_SIZE = 47056;

export const CEDAR_FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E2A17] focus-visible:ring-offset-2 focus-visible:ring-offset-background";

export const METHOD_SHORT_LABELS: Record<SearchMethod, string> = {
  vsm: "VSM",
  bm25: "BM25",
  boolean: "Boolean",
};

export const METHOD_FULL_LABELS: Record<SearchMethod, string> = {
  vsm: "VSM (TF-IDF)",
  bm25: "BM25 (Okapi)",
  boolean: "Boolean (Logika)",
};

export interface MethodOption {
  value: SearchMethod;
  label: string;
  description: string;
}

export const METHOD_OPTIONS: readonly MethodOption[] = [
  { value: "vsm", label: "VSM (TF-IDF)", description: "Cosine" },
  { value: "bm25", label: "BM25 (Okapi)", description: "Probabilistik" },
  { value: "boolean", label: "Boolean (Logika)", description: "Binary Match" },
];

export const MIN_TOP_K = 1;
export const MAX_TOP_K = 50;

export const TOP_K_OPTIONS: readonly { value: TopK; label: string }[] = [
  { value: 5, label: "Top-5" },
  { value: 10, label: "Top-10" },
];

export interface QueryChip {
  label: string;
  query: string;
}

export const NATURAL_QUERY_CHIPS: readonly QueryChip[] = [
  {
    label: "wizard magic school fantasy",
    query: "wizard magic school fantasy",
  },
  {
    label: "dystopian totalitarian society surveillance",
    query: "dystopian totalitarian society surveillance",
  },
  {
    label: "world war ii holocaust survival",
    query: "world war ii holocaust survival",
  },
  {
    label: "personal finance wealth investing habits",
    query: "personal finance wealth investing habits",
  },
  {
    label: "detective murder mystery london",
    query: "detective murder mystery london",
  },
];

export const BOOLEAN_QUERY_CHIPS: readonly QueryChip[] = [
  {
    label: "(wizard OR magic) AND school AND fantasy",
    query: "(wizard OR magic) AND school AND fantasy",
  },
  {
    label: "(dystopian OR totalitarian) AND NOT fiction",
    query: "(dystopian OR totalitarian) AND NOT fiction",
  },
  {
    label: "detective AND murder AND (london OR mystery)",
    query: "detective AND murder AND (london OR mystery)",
  },
];

export const RANKED_PLACEHOLDER =
  "Cari judul, penulis, atau tema (dalam bahasa Inggris)…";

export const BOOLEAN_PLACEHOLDER =
  "Tulis ekspresi Boolean, mis. (wizard OR magic) AND fantasy…";

export const EMPTY_QUERY_MESSAGE =
  "Masukkan query pencarian dalam bahasa Inggris atau pilih salah satu contoh di bawah.";

/** Heading label above the preset query chip strip for the active search mode. */
export function getExampleChipsHeading(isBoolean: boolean): string {
  return isBoolean ? "Contoh ekspresi Boolean:" : "Contoh query:";
}
