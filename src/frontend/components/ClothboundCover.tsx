"use client";

import { cn } from "@/lib/utils";

export type ClothboundCoverSize = "xs" | "sm" | "md" | "lg";

export type GenreBucket =
  | "classics"
  | "nonfiction"
  | "fantasy"
  | "mystery"
  | "scifi"
  | "romance"
  | "philosophy"
  | "young_adult"
  | "neutral_0"
  | "neutral_1"
  | "neutral_2"
  | "neutral_3";

interface ClothboundPalette {
  bg: string;
  surface: string;
  accent: string;
  text: string;
  muted: string;
}

const HERITAGE_PALETTES: Record<GenreBucket, ClothboundPalette> = {
  classics: {
    bg: "#233952",
    surface: "#18283B",
    accent: "#E2BA74",
    text: "#F8F4EC",
    muted: "#C4D1DF",
  },
  nonfiction: {
    bg: "#2B4638",
    surface: "#1E3328",
    accent: "#E0C078",
    text: "#F7F4EA",
    muted: "#C3D3C9",
  },
  fantasy: {
    bg: "#4B2B45",
    surface: "#371E33",
    accent: "#E5BC78",
    text: "#FBF5EA",
    muted: "#DEC8D3",
  },
  mystery: {
    bg: "#5C222A",
    surface: "#44171D",
    accent: "#E4BD7C",
    text: "#FAF3EB",
    muted: "#DFC2C6",
  },
  scifi: {
    bg: "#1B4952",
    surface: "#12353C",
    accent: "#E6B966",
    text: "#F5F7F4",
    muted: "#BDD5D9",
  },
  romance: {
    bg: "#743944",
    surface: "#582932",
    accent: "#F0CA8B",
    text: "#FBF5EE",
    muted: "#E8CED2",
  },
  philosophy: {
    bg: "#4E4627",
    surface: "#3A331B",
    accent: "#E8C67D",
    text: "#F9F5EB",
    muted: "#DAD2BC",
  },
  young_adult: {
    bg: "#35445E",
    surface: "#253145",
    accent: "#E5BD76",
    text: "#F7F5EE",
    muted: "#C7D0E0",
  },
  neutral_0: {
    bg: "#453E38",
    surface: "#322C27",
    accent: "#E2B972",
    text: "#F8F3EA",
    muted: "#D4CBC2",
  },
  neutral_1: {
    bg: "#36383B",
    surface: "#25272A",
    accent: "#DEC07C",
    text: "#F6F4EF",
    muted: "#C9CDD2",
  },
  neutral_2: {
    bg: "#52443A",
    surface: "#3C3129",
    accent: "#E6BE78",
    text: "#F9F4EC",
    muted: "#DBD0C6",
  },
  neutral_3: {
    bg: "#3F454A",
    surface: "#2D3236",
    accent: "#E0BD7B",
    text: "#F6F5F0",
    muted: "#CCD3D8",
  },
};

const NEUTRAL_BUCKETS = [
  "neutral_0",
  "neutral_1",
  "neutral_2",
  "neutral_3",
] as const;

const UMBRELLA_TAGS: ReadonlySet<string> = new Set([
  "fiction",
  "audiobook",
  "novels",
  "adult",
  "adult fiction",
  "contemporary",
  "school",
  "high school",
  "read for school",
  "book club",
]);

// Ordered so compound phrases ("mental health", "science fiction", "true crime")
// match before shorter overlapping tokens ("health", "science", "crime").
const BUCKET_RULES: ReadonlyArray<{
  bucket: Exclude<
    GenreBucket,
    "neutral_0" | "neutral_1" | "neutral_2" | "neutral_3"
  >;
  genrePatterns: readonly (string | RegExp)[];
}> = [
  {
    bucket: "philosophy",
    genrePatterns: [
      "mental health",
      "self help",
      "philosophy",
      "psychology",
      "religion",
      "spirituality",
      "christian",
      "poetry",
      "essays",
      "leadership",
    ],
  },
  {
    bucket: "scifi",
    genrePatterns: [
      "science fiction",
      "sci-fi",
      "dystopia",
      "cyberpunk",
      "space",
      "time travel",
      "steampunk",
    ],
  },
  {
    bucket: "nonfiction",
    genrePatterns: [
      "true crime",
      "history",
      "biography",
      "memoir",
      "business",
      "economics",
      "science",
      "politics",
      "travel",
      /\bart\b/,
      "music",
      "health",
      "nature",
      "technology",
    ],
  },
  {
    bucket: "classics",
    genrePatterns: [
      "classics",
      "historical fiction",
      "literary fiction",
      "literature",
      "plays",
      "drama",
      "short stories",
      "folklore",
    ],
  },
  {
    bucket: "fantasy",
    genrePatterns: [
      "fantasy",
      "magic",
      "paranormal",
      "vampires",
      "mythology",
      "dragons",
      "fae",
      "witches",
    ],
  },
  {
    bucket: "mystery",
    genrePatterns: [
      "mystery",
      "thriller",
      "horror",
      "crime",
      "suspense",
      "detective",
      "noir",
      "espionage",
    ],
  },
  {
    bucket: "romance",
    genrePatterns: ["romance", "chick lit", "romantic", "erotica"],
  },
  {
    bucket: "young_adult",
    genrePatterns: [
      "young adult",
      "childrens",
      "middle grade",
      "picture books",
      "comics",
      "manga",
      "graphic novels",
      "humor",
      "comedy",
      "adventure",
    ],
  },
];

interface ClothboundSizeConfig {
  containerClass: string;
  paddingClass: string;
  metaTextClass: string;
  titleClampClass: string;
  titleTextClasses: {
    short: string;
    medium: string;
    long: string;
  };
  emblemDim: number;
  showSeries: boolean;
}

const SIZE_CONFIG: Record<ClothboundCoverSize, ClothboundSizeConfig> = {
  xs: {
    containerClass: "w-12 aspect-[2/3] rounded-sm",
    paddingClass: "p-1.5",
    metaTextClass: "text-[8px]",
    titleClampClass: "line-clamp-3",
    titleTextClasses: {
      short: "text-[8px]",
      medium: "text-[7px]",
      long: "text-[7px]",
    },
    emblemDim: 0,
    showSeries: false,
  },
  sm: {
    containerClass: "w-20 aspect-[2/3] rounded-md",
    paddingClass: "px-2 py-2.5",
    metaTextClass: "text-[9px]",
    titleClampClass: "line-clamp-3",
    titleTextClasses: {
      short: "text-[11px]",
      medium: "text-[10px]",
      long: "text-[9px]",
    },
    emblemDim: 14,
    showSeries: false,
  },
  md: {
    containerClass: "w-28 sm:w-32 aspect-[2/3] rounded-md",
    paddingClass: "px-3 py-3.5",
    metaTextClass: "text-[9px]",
    titleClampClass: "line-clamp-3",
    titleTextClasses: {
      short: "text-[13px]",
      medium: "text-[11.5px]",
      long: "text-[10.5px]",
    },
    emblemDim: 20,
    showSeries: true,
  },
  lg: {
    containerClass: "w-36 sm:w-44 aspect-[2/3] rounded-lg",
    paddingClass: "px-3.5 py-4",
    metaTextClass: "text-[10px]",
    titleClampClass: "line-clamp-4",
    titleTextClasses: {
      short: "text-[15px]",
      medium: "text-[13.5px]",
      long: "text-[12px]",
    },
    emblemDim: 22,
    showSeries: true,
  },
};

/** Split a trailing parenthetical series label `(Series, #N)` from the main title. */
export function splitTitleParts(rawTitle: string): {
  mainTitle: string;
  seriesLabel: string | null;
} {
  const match = rawTitle.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (!match || !match[1].trim()) {
    return { mainTitle: rawTitle, seriesLabel: null };
  }
  return {
    mainTitle: match[1].trim(),
    seriesLabel: match[2].trim(),
  };
}

/** Resolve deterministic heritage cloth palette and display genre label for a Book. */
export function resolveClothboundAppearance(
  bookId: number,
  genres: readonly string[],
): {
  bucket: GenreBucket;
  primaryGenre: string;
} {
  const absId = Math.abs(bookId);
  const neutralBucket = NEUTRAL_BUCKETS[Math.floor(absId / 6) % 4];

  if (genres.length === 0) {
    return { bucket: neutralBucket, primaryGenre: "Koleksi" };
  }

  let sawNonfiction = false;

  for (const rawGenre of genres) {
    const normalized = rawGenre.trim().toLowerCase();
    if (!normalized || UMBRELLA_TAGS.has(normalized)) {
      continue;
    }
    if (normalized === "nonfiction") {
      sawNonfiction = true;
      continue;
    }
    for (const rule of BUCKET_RULES) {
      if (
        rule.genrePatterns.some((pattern) =>
          typeof pattern === "string"
            ? normalized.includes(pattern)
            : pattern.test(normalized),
        )
      ) {
        return { bucket: rule.bucket, primaryGenre: rawGenre };
      }
    }
  }

  if (sawNonfiction) {
    return { bucket: "nonfiction", primaryGenre: "Nonfiction" };
  }

  return { bucket: neutralBucket, primaryGenre: genres[0] };
}

function ColophonEmblem({
  motifIndex,
  color,
  dim,
}: {
  motifIndex: number;
  color: string;
  dim: number;
}) {

  switch (motifIndex) {
    case 0:
      return (
        <svg
          width={dim}
          height={dim}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z"
            stroke={color}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 1:
      return (
        <svg
          width={dim}
          height={dim}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="8.5" stroke={color} strokeWidth="1.4" />
          <circle cx="12" cy="12" r="5" stroke={color} strokeWidth="1" />
          <circle cx="12" cy="12" r="2" fill={color} />
        </svg>
      );
    case 2:
      return (
        <svg
          width={dim}
          height={dim}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M2 6.5C2 5.4 2.9 4.5 4 4.5H9.5C10.9 4.5 12 5.6 12 7V19.5C11 18.5 9.8 18 8.5 18H4C2.9 18 2 17.1 2 16V6.5Z"
            stroke={color}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M22 6.5C22 5.4 21.1 4.5 20 4.5H14.5C13.1 4.5 12 5.6 12 7V19.5C13 18.5 14.2 18 15.5 18H20C21.1 18 22 17.1 22 16V6.5Z"
            stroke={color}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 3:
      return (
        <svg
          width={dim}
          height={dim}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M12 2.5V21.5M2.5 12H21.5M5.5 5.5L18.5 18.5M18.5 5.5L5.5 18.5"
            stroke={color}
            strokeWidth="1.35"
            strokeLinecap="round"
          />
          <circle cx="12" cy="12" r="2.2" fill={color} />
        </svg>
      );
    case 4:
      return (
        <svg
          width={dim}
          height={dim}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M12 3L21 12L12 21L3 12L12 3Z"
            stroke={color}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M12 7.5L16.5 12L12 16.5L7.5 12L12 7.5Z"
            stroke={color}
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="1.4" fill={color} />
        </svg>
      );
    default:
      return (
        <svg
          width={dim}
          height={dim}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M12 20V5M12 6C12 3.8 14.5 2.5 16.5 4C15.5 6.8 13.8 8 12 8M12 6C12 3.8 9.5 2.5 7.5 4C8.5 6.8 10.2 8 12 8"
            stroke={color}
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M12 13.5C15 13.5 17.5 11.8 18.5 9.5C16 9.5 13.5 10.8 12 13.5ZM12 13.5C9 13.5 6.5 11.8 5.5 9.5C8 9.5 10.5 10.8 12 13.5Z"
            stroke={color}
            strokeWidth="1.35"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}

/** Deterministic Clothbound Classic Folio typographic cover (`aria-hidden`). */
export function ClothboundCover({
  bookId,
  title,
  author,
  genres,
  size = "md",
  className,
}: {
  bookId: number;
  title: string;
  author: string;
  genres: readonly string[];
  size?: ClothboundCoverSize;
  className?: string;
}) {
  const { bucket, primaryGenre } = resolveClothboundAppearance(bookId, genres);
  const palette = HERITAGE_PALETTES[bucket];
  const motifIndex = Math.abs(bookId) % 6;
  const { mainTitle, seriesLabel } = splitTitleParts(title);
  const sizeConfig = SIZE_CONFIG[size];
  const titleSizeClass =
    mainTitle.length > 60
      ? sizeConfig.titleTextClasses.long
      : mainTitle.length > 36
        ? sizeConfig.titleTextClasses.medium
        : sizeConfig.titleTextClasses.short;

  if (size === "xs") {
    return (
      <div
        data-slot="clothbound-cover"
        aria-hidden="true"
        style={{
          backgroundColor: palette.bg,
          color: palette.text,
          borderColor: palette.accent,
        }}
        className={cn(
          "relative flex shrink-0 flex-col justify-between overflow-hidden border shadow-xs select-none",
          sizeConfig.containerClass,
          sizeConfig.paddingClass,
          className,
        )}
      >
        <span
          className="h-0.5 w-4 rounded-full opacity-85"
          style={{ backgroundColor: palette.accent }}
        />
        <span
          className={cn(
            "font-serif font-semibold leading-tight break-words",
            sizeConfig.titleClampClass,
            titleSizeClass,
          )}
        >
          {mainTitle}
        </span>
      </div>
    );
  }

  return (
    <div
      data-slot="clothbound-cover"
      aria-hidden="true"
      style={{
        backgroundColor: palette.bg,
        color: palette.text,
        borderLeftColor: palette.surface,
      }}
      className={cn(
        "relative flex shrink-0 flex-col justify-between overflow-hidden border-l-4 shadow-sm select-none",
        sizeConfig.containerClass,
        className,
      )}
    >
      <div className="pointer-events-none absolute inset-y-0 left-0.5 w-px bg-white/15" />
      <div
        style={{ borderColor: `${palette.accent}66` }}
        className="pointer-events-none absolute inset-1.5 rounded-[2px] border"
      />

      <div
        className={cn(
          "relative flex h-full flex-col items-center justify-between text-center",
          sizeConfig.paddingClass,
        )}
      >
        <span
          style={{ color: palette.accent }}
          className={cn(
            "max-w-full truncate font-medium tracking-[0.01em]",
            sizeConfig.metaTextClass,
          )}
        >
          {primaryGenre}
        </span>

        <div className="flex w-full min-w-0 flex-col items-center gap-1.5">
          <p
            className={cn(
              "w-full font-serif font-semibold leading-tight break-words",
              sizeConfig.titleClampClass,
              titleSizeClass,
            )}
          >
            {mainTitle}
          </p>

          {seriesLabel && sizeConfig.showSeries && (
            <p
              style={{ color: palette.muted }}
              className="line-clamp-1 w-full font-serif text-[9px] italic"
            >
              {seriesLabel}
            </p>
          )}

          <ColophonEmblem
            motifIndex={motifIndex}
            color={palette.accent}
            dim={sizeConfig.emblemDim}
          />
        </div>

        <span
          style={{ color: palette.muted }}
          className={cn(
            "max-w-full truncate font-medium",
            sizeConfig.metaTextClass,
          )}
        >
          {author}
        </span>
      </div>
    </div>
  );
}
