import { porterStem } from "./porterStemmer";

// Exact 179 NLTK English stopwords matching src/backend/ir/preprocessing.py.
export const ENGLISH_STOPWORDS: ReadonlySet<string> = new Set([
  "i",
  "me",
  "my",
  "myself",
  "we",
  "our",
  "ours",
  "ourselves",
  "you",
  "you're",
  "you've",
  "you'll",
  "you'd",
  "your",
  "yours",
  "yourself",
  "yourselves",
  "he",
  "him",
  "his",
  "himself",
  "she",
  "she's",
  "her",
  "hers",
  "herself",
  "it",
  "it's",
  "its",
  "itself",
  "they",
  "them",
  "their",
  "theirs",
  "themselves",
  "what",
  "which",
  "who",
  "whom",
  "this",
  "that",
  "that'll",
  "these",
  "those",
  "am",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "being",
  "have",
  "has",
  "had",
  "having",
  "do",
  "does",
  "did",
  "doing",
  "a",
  "an",
  "the",
  "and",
  "but",
  "if",
  "or",
  "because",
  "as",
  "until",
  "while",
  "of",
  "at",
  "by",
  "for",
  "with",
  "about",
  "against",
  "between",
  "into",
  "through",
  "during",
  "before",
  "after",
  "above",
  "below",
  "to",
  "from",
  "up",
  "down",
  "in",
  "out",
  "on",
  "off",
  "over",
  "under",
  "again",
  "further",
  "then",
  "once",
  "here",
  "there",
  "when",
  "where",
  "why",
  "how",
  "all",
  "any",
  "both",
  "each",
  "few",
  "more",
  "most",
  "other",
  "some",
  "such",
  "no",
  "nor",
  "not",
  "only",
  "own",
  "same",
  "so",
  "than",
  "too",
  "very",
  "s",
  "t",
  "can",
  "will",
  "just",
  "don",
  "don't",
  "should",
  "should've",
  "now",
  "d",
  "ll",
  "m",
  "o",
  "re",
  "ve",
  "y",
  "ain",
  "aren",
  "aren't",
  "couldn",
  "couldn't",
  "didn",
  "didn't",
  "doesn",
  "doesn't",
  "hadn",
  "hadn't",
  "hasn",
  "hasn't",
  "haven",
  "haven't",
  "isn",
  "isn't",
  "ma",
  "mightn",
  "mightn't",
  "mustn",
  "mustn't",
  "needn",
  "needn't",
  "shan",
  "shan't",
  "shouldn",
  "shouldn't",
  "wasn",
  "wasn't",
  "weren",
  "weren't",
  "won",
  "won't",
  "wouldn",
  "wouldn't",
]);

const TOKEN_OR_URL_RE =
  /https?:\/\/\S+|www\.\S+|[A-Za-z0-9]+(?:['’`][A-Za-z0-9]+)*/gi;
const URL_PREFIX_RE = /^(?:https?:\/\/|www\.)/i;
const APOSTROPHE_RE = /['’`]/g;
const DIGITS_ONLY_RE = /^\d+$/;

export interface HighlightSegment {
  text: string;
  highlighted: boolean;
}

function appendSegment(
  segments: HighlightSegment[],
  text: string,
  highlighted: boolean,
): void {
  if (!text) {
    return;
  }
  const previous = segments[segments.length - 1];
  if (previous && !previous.highlighted && !highlighted) {
    previous.text += text;
    return;
  }
  segments.push({ text, highlighted });
}

function isMatchedToken(rawToken: string, termSet: ReadonlySet<string>): boolean {
  if (URL_PREFIX_RE.test(rawToken)) {
    return false;
  }
  const cleaned = rawToken.replace(APOSTROPHE_RE, "").toLowerCase();
  if (
    cleaned.length < 2 ||
    DIGITS_ONLY_RE.test(cleaned) ||
    ENGLISH_STOPWORDS.has(cleaned)
  ) {
    return false;
  }
  return termSet.has(porterStem(cleaned));
}

/**
 * Split description text into ordered segments, marking words whose normalized
 * Porter stem matches any stem in `queryTerms`.
 */
export function splitHighlightedSegments(
  text: string,
  queryTerms: readonly string[],
): HighlightSegment[] {
  if (!text) {
    return [];
  }
  if (queryTerms.length === 0) {
    return [{ text, highlighted: false }];
  }

  const termSet = new Set(queryTerms);
  const segments: HighlightSegment[] = [];
  let cursor = 0;

  for (const match of text.matchAll(TOKEN_OR_URL_RE)) {
    const index = match.index ?? 0;
    if (index > cursor) {
      appendSegment(segments, text.slice(cursor, index), false);
    }

    const token = match[0];
    appendSegment(segments, token, isMatchedToken(token, termSet));
    cursor = index + token.length;
  }

  if (cursor < text.length) {
    appendSegment(segments, text.slice(cursor), false);
  }

  return segments;
}
