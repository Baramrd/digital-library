import type { SearchMethod } from "@/lib/api";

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

export const EMPTY_QUERY_MESSAGE =
  "Ketik query dalam bahasa Inggris untuk mulai mencari, atau pilih topik rekomendasi di bawah.";
