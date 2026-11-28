const VOWELS = new Set(["a", "e", "i", "o", "u"]);

// Matches NLTK PorterStemmer(mode="NLTK_EXTENSIONS") irregular_forms table.
// Kept in a Map so prototype keys like "constructor" or "toString" never collide.
const IRREGULAR_FORMS = new Map<string, string>([
  ["sky", "sky"],
  ["skies", "sky"],
  ["dying", "die"],
  ["lying", "lie"],
  ["tying", "tie"],
  ["news", "news"],
  ["innings", "inning"],
  ["inning", "inning"],
  ["outings", "outing"],
  ["outing", "outing"],
  ["cannings", "canning"],
  ["canning", "canning"],
  ["howe", "howe"],
  ["proceed", "proceed"],
  ["exceed", "exceed"],
  ["succeed", "succeed"],
]);

type Rule = readonly [
  suffix: string,
  replacement: string,
  condition: ((stem: string) => boolean) | null,
];

function isConsonant(word: string, index: number): boolean {
  const ch = word[index];
  if (VOWELS.has(ch)) {
    return false;
  }
  if (ch === "y") {
    let negate = false;
    let i = index;
    while (i > 0 && word[i] === "y") {
      negate = !negate;
      i -= 1;
    }
    return !VOWELS.has(word[i]) !== negate;
  }
  return true;
}

function consonantFlags(word: string): boolean[] {
  const flags: boolean[] = [];
  for (let i = 0; i < word.length; i += 1) {
    const ch = word[i];
    if (VOWELS.has(ch)) {
      flags.push(false);
    } else if (ch === "y") {
      flags.push(i === 0 ? true : !flags[i - 1]);
    } else {
      flags.push(true);
    }
  }
  return flags;
}

function measure(stem: string): number {
  const flags = consonantFlags(stem);
  let count = 0;
  for (let i = 0; i < flags.length - 1; i += 1) {
    if (!flags[i] && flags[i + 1]) {
      count += 1;
    }
  }
  return count;
}

function hasPositiveMeasure(stem: string): boolean {
  return measure(stem) > 0;
}

function measureGt1(stem: string): boolean {
  return measure(stem) > 1;
}

function containsVowel(stem: string): boolean {
  return consonantFlags(stem).some((isCons) => !isCons);
}

function endsDoubleConsonant(word: string): boolean {
  const n = word.length;
  return n >= 2 && word[n - 1] === word[n - 2] && isConsonant(word, n - 1);
}

function endsCvc(word: string): boolean {
  const n = word.length;
  if (
    n >= 3 &&
    isConsonant(word, n - 3) &&
    !isConsonant(word, n - 2) &&
    isConsonant(word, n - 1) &&
    word[n - 1] !== "w" &&
    word[n - 1] !== "x" &&
    word[n - 1] !== "y"
  ) {
    return true;
  }
  return n === 2 && !isConsonant(word, 0) && isConsonant(word, 1);
}

function replaceSuffix(word: string, suffix: string, replacement: string): string {
  return suffix === "" ? word + replacement : word.slice(0, -suffix.length) + replacement;
}

function applyRuleList(word: string, rules: readonly Rule[]): string {
  for (const [suffix, replacement, condition] of rules) {
    if (suffix === "*d") {
      if (endsDoubleConsonant(word)) {
        const stem = word.slice(0, -2);
        return condition === null || condition(stem) ? stem + replacement : word;
      }
      continue;
    }
    if (word.endsWith(suffix)) {
      const stem = replaceSuffix(word, suffix, "");
      return condition === null || condition(stem) ? stem + replacement : word;
    }
  }
  return word;
}

function step1a(word: string): string {
  if (word.endsWith("ies") && word.length === 4) {
    return replaceSuffix(word, "ies", "ie");
  }
  return applyRuleList(word, [
    ["sses", "ss", null],
    ["ies", "i", null],
    ["ss", "ss", null],
    ["s", "", null],
  ]);
}

function step1b(word: string): string {
  if (word.endsWith("ied")) {
    return word.length === 4
      ? replaceSuffix(word, "ied", "ie")
      : replaceSuffix(word, "ied", "i");
  }

  if (word.endsWith("eed")) {
    const stem = replaceSuffix(word, "eed", "");
    return measure(stem) > 0 ? `${stem}ee` : word;
  }

  let intermediateStem: string | null = null;
  for (const suffix of ["ed", "ing"]) {
    if (word.endsWith(suffix)) {
      const candidate = replaceSuffix(word, suffix, "");
      if (containsVowel(candidate)) {
        intermediateStem = candidate;
        break;
      }
    }
  }

  if (intermediateStem === null) {
    return word;
  }

  const lastChar = intermediateStem[intermediateStem.length - 1];
  return applyRuleList(intermediateStem, [
    ["at", "ate", null],
    ["bl", "ble", null],
    ["iz", "ize", null],
    [
      "*d",
      lastChar,
      () => lastChar !== "l" && lastChar !== "s" && lastChar !== "z",
    ],
    ["", "e", (stem) => measure(stem) === 1 && endsCvc(stem)],
  ]);
}

function step1c(word: string): string {
  return applyRuleList(word, [
    [
      "y",
      "i",
      (stem) => stem.length > 1 && isConsonant(stem, stem.length - 1),
    ],
  ]);
}

function step2(word: string): string {
  if (
    word.endsWith("alli") &&
    hasPositiveMeasure(replaceSuffix(word, "alli", ""))
  ) {
    return step2(replaceSuffix(word, "alli", "al"));
  }

  return applyRuleList(word, [
    ["ational", "ate", hasPositiveMeasure],
    ["tional", "tion", hasPositiveMeasure],
    ["enci", "ence", hasPositiveMeasure],
    ["anci", "ance", hasPositiveMeasure],
    ["izer", "ize", hasPositiveMeasure],
    ["bli", "ble", hasPositiveMeasure],
    ["alli", "al", hasPositiveMeasure],
    ["entli", "ent", hasPositiveMeasure],
    ["eli", "e", hasPositiveMeasure],
    ["ousli", "ous", hasPositiveMeasure],
    ["ization", "ize", hasPositiveMeasure],
    ["ation", "ate", hasPositiveMeasure],
    ["ator", "ate", hasPositiveMeasure],
    ["alism", "al", hasPositiveMeasure],
    ["iveness", "ive", hasPositiveMeasure],
    ["fulness", "ful", hasPositiveMeasure],
    ["ousness", "ous", hasPositiveMeasure],
    ["aliti", "al", hasPositiveMeasure],
    ["iviti", "ive", hasPositiveMeasure],
    ["biliti", "ble", hasPositiveMeasure],
    ["fulli", "ful", hasPositiveMeasure],
    ["logi", "log", () => hasPositiveMeasure(word.slice(0, -3))],
  ]);
}

function step3(word: string): string {
  return applyRuleList(word, [
    ["icate", "ic", hasPositiveMeasure],
    ["ative", "", hasPositiveMeasure],
    ["alize", "al", hasPositiveMeasure],
    ["iciti", "ic", hasPositiveMeasure],
    ["ical", "ic", hasPositiveMeasure],
    ["ful", "", hasPositiveMeasure],
    ["ness", "", hasPositiveMeasure],
  ]);
}

function step4(word: string): string {
  return applyRuleList(word, [
    ["al", "", measureGt1],
    ["ance", "", measureGt1],
    ["ence", "", measureGt1],
    ["er", "", measureGt1],
    ["ic", "", measureGt1],
    ["able", "", measureGt1],
    ["ible", "", measureGt1],
    ["ant", "", measureGt1],
    ["ement", "", measureGt1],
    ["ment", "", measureGt1],
    ["ent", "", measureGt1],
    [
      "ion",
      "",
      (stem) =>
        measure(stem) > 1 && (stem.endsWith("s") || stem.endsWith("t")),
    ],
    ["ou", "", measureGt1],
    ["ism", "", measureGt1],
    ["ate", "", measureGt1],
    ["iti", "", measureGt1],
    ["ous", "", measureGt1],
    ["ive", "", measureGt1],
    ["ize", "", measureGt1],
  ]);
}

function step5a(word: string): string {
  if (word.endsWith("e")) {
    const stem = replaceSuffix(word, "e", "");
    const m = measure(stem);
    if (m > 1 || (m === 1 && !endsCvc(stem))) {
      return stem;
    }
  }
  return word;
}

function step5b(word: string): string {
  return applyRuleList(word, [
    ["ll", "l", () => measure(word.slice(0, -1)) > 1],
  ]);
}

/**
 * Stem a lowercase English token identically to NLTK's default
 * `PorterStemmer(mode="NLTK_EXTENSIONS")`.
 */
export function porterStem(word: string): string {
  let stem = word.toLowerCase();
  const irregular = IRREGULAR_FORMS.get(stem);
  if (irregular !== undefined) {
    return irregular;
  }
  if (word.length <= 2) {
    return stem;
  }

  stem = step1a(stem);
  stem = step1b(stem);
  stem = step1c(stem);
  stem = step2(stem);
  stem = step3(stem);
  stem = step4(stem);
  stem = step5a(stem);
  stem = step5b(stem);
  return stem;
}
