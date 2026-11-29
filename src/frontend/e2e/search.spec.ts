import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const NATURAL_PRESETS = [
  "wizard magic school fantasy",
  "dystopian totalitarian society surveillance",
  "world war ii holocaust survival",
  "personal finance wealth investing habits",
  "detective murder mystery london",
] as const;

const BOOLEAN_PRESETS = [
  "(wizard OR magic) AND school AND fantasy",
  "(dystopian OR totalitarian) AND NOT fiction",
  "detective AND murder AND (london OR mystery)",
] as const;

interface ConsoleGuard {
  allowNetworkError: boolean;
  allowValidation400: boolean;
  pageErrors: string[];
  unexpectedConsoleErrors: string[];
}

function attachErrorGuards(page: Page): ConsoleGuard {
  const guard: ConsoleGuard = {
    allowNetworkError: false,
    allowValidation400: false,
    pageErrors: [],
    unexpectedConsoleErrors: [],
  };

  page.on("pageerror", (err) => {
    guard.pageErrors.push(String(err));
  });

  page.on("console", (msg) => {
    if (msg.type() !== "error") {
      return;
    }
    const text = msg.text();
    if (guard.allowNetworkError && text.includes("Failed to load resource")) {
      return;
    }
    if (guard.allowValidation400 && text.includes("status of 400 (Bad Request)")) {
      return;
    }
    guard.unexpectedConsoleErrors.push(text);
  });

  return guard;
}

function assertCleanConsole(guard: ConsoleGuard) {
  expect(guard.pageErrors).toEqual([]);
  expect(guard.unexpectedConsoleErrors).toEqual([]);
}

async function gotoHome(page: Page) {
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(
    page.getByRole("heading", { level: 1, name: "Penelusuran Koleksi Buku" }),
  ).toBeVisible();
}

test.describe("TerasBuku Search Popover & Results E2E", () => {
  test("Slice 1: unified SearchBar, instant-apply Popover without closing, and Boolean Discovery ergonomics", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await gotoHome(page);

    const searchRequests: string[] = [];
    page.on("request", (req) => {
      if (req.url().includes("/api/search")) {
        searchRequests.push(req.url());
      }
    });

    const input = page.getByRole("textbox", {
      name: "Cari buku dalam bahasa Inggris",
    });
    await expect(input).toBeVisible();
    await expect(input).toHaveAttribute(
      "placeholder",
      "Cari judul, penulis, atau tema (dalam bahasa Inggris)…",
    );
    await expect(
      page.getByRole("button", { name: "Cari", exact: true }),
    ).toBeVisible();

    // 5 Natural presets under "Contoh query:"
    await expect(page.getByText("Contoh query:")).toBeVisible();
    for (const preset of NATURAL_PRESETS) {
      await expect(
        page.getByRole("button", { name: preset, exact: true }),
      ).toBeVisible();
    }

    // Default popover trigger is neutral VSM · Top-10
    const trigger = page.getByRole("button", {
      name: /Setelan pencarian aktif: VSM \(TF-IDF\), Top-10/,
    });
    await expect(trigger).toBeVisible();
    await expect(trigger).toContainText("VSM · Top-10");
    await expect(trigger).not.toHaveClass(/border-primary/);

    // Open popover, select BM25 + Top-5 -> instant apply & stays open, no /api/search call on Discovery Home
    await trigger.click();
    const popover = page.getByRole("dialog", { name: "Setelan pencarian" });
    await expect(popover).toBeVisible();
    await expect(
      popover.getByRole("button", { name: /Terapkan/i }),
    ).toHaveCount(0);

    await popover.getByRole("button", { name: /BM25 \(Okapi\)/ }).click();
    await expect(popover).toBeVisible();
    await expect(
      page.getByRole("button", {
        name: /Setelan pencarian aktif: BM25 \(Okapi\), Top-10/,
      }),
    ).toContainText("BM25 · Top-10");

    await popover.getByRole("button", { name: "Top-5", exact: true }).click();
    await expect(popover).toBeVisible();

    const cedarTrigger = page.getByRole("button", {
      name: /Setelan pencarian aktif: BM25 \(Okapi\), Top-5/,
    });
    await expect(cedarTrigger).toContainText("BM25 · Top-5");
    await expect(cedarTrigger).toHaveClass(/border-primary/);

    // Switch to Boolean inside still-open popover
    await popover.getByRole("button", { name: /Boolean \(Logika\)/ }).click();
    await expect(popover).toBeVisible();
    await expect(
      page.getByRole("button", {
        name: /Setelan pencarian aktif: Boolean \(Logika\), Top-5/,
      }),
    ).toContainText("Boolean · Top-5");

    // Close popover with Escape, then verify clicking outside also closes it
    await page.keyboard.press("Escape");
    await expect(popover).toBeHidden();

    await page
      .getByRole("button", {
        name: /Setelan pencarian aktif: Boolean \(Logika\), Top-5/,
      })
      .click();
    await expect(popover).toBeVisible();
    await page
      .getByRole("heading", { level: 1, name: "Penelusuran Koleksi Buku" })
      .click();
    await expect(popover).toBeHidden();

    // Boolean placeholder, 1-line guide, and exact 3 Boolean chips
    await expect(input).toHaveAttribute(
      "placeholder",
      "Tulis ekspresi Boolean, mis. (wizard OR magic) AND fantasy…",
    );
    await expect(page.getByText(/AND · OR · NOT · \(\.\.\.\)/)).toBeVisible();
    await expect(page.getByText(/NOT > AND > OR/)).toBeVisible();
    await expect(page.getByText("Contoh ekspresi Boolean:")).toBeVisible();
    for (const preset of BOOLEAN_PRESETS) {
      await expect(
        page.getByRole("button", { name: preset, exact: true }),
      ).toBeVisible();
    }
    await expect(
      page.getByRole("button", { name: NATURAL_PRESETS[0], exact: true }),
    ).toHaveCount(0);

    // Still on Discovery Home, no search API calls fired
    expect(searchRequests).toEqual([]);
    expect(new URL(page.url()).searchParams.get("q")).toBeNull();

    assertCleanConsole(guard);
  });

  test("Slice 2: Compact Search State, 2-column ResultCard, full snippet & title marks, clear button, and reset preserving settings", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await gotoHome(page);

    let releaseSearch!: () => void;
    const searchGate = new Promise<void>((resolve) => {
      releaseSearch = resolve;
    });
    let markIntercepted!: () => void;
    const intercepted = new Promise<void>((resolve) => {
      markIntercepted = resolve;
    });
    let markContinued!: () => void;
    const continued = new Promise<void>((resolve) => {
      markContinued = resolve;
    });

    await page.route("**/api/search*", async (route) => {
      markIntercepted();
      await searchGate;
      await route.continue();
      markContinued();
    });

    await page.getByRole("button", { name: NATURAL_PRESETS[0], exact: true }).click();
    await intercepted;

    // Immediately enters Compact Search State while loading
    await expect(
      page.getByRole("heading", { level: 1, name: "Penelusuran Koleksi Buku" }),
    ).toBeHidden();
    await expect(page.getByText("Contoh query:")).toBeHidden();
    await expect(
      page.getByRole("region", { name: "Meja Rekomendasi" }),
    ).toBeHidden();

    const loadingButton = page.getByRole("button", { name: "Mencari…" });
    await expect(loadingButton).toBeVisible();
    await expect(loadingButton).toBeDisabled();
    await expect(page.locator('[data-slot="result-skeleton"]')).toHaveCount(4);

    releaseSearch();
    await continued;
    await page.unroute("**/api/search*");

    const vsmCards = page.locator("ol > li");
    await expect(vsmCards).toHaveCount(10);
    await expect(page.locator('[data-slot="result-skeleton"]')).toHaveCount(0);

    // Exact Spec §2 ranked summary + Kembali ke Beranda
    await expect(
      page.getByText(/Menampilkan\s+10\s+teratas dari\s+3\.304\s+buku relevan\s*·\s*VSM \(TF-IDF\)/),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Kembali ke Beranda" }),
    ).toBeVisible();

    // First ResultCard (#7809) assertions
    const firstCard = vsmCards.first();
    await expect(firstCard.locator('[data-slot="clothbound-cover"]:visible')).toHaveCount(1);
    await expect(
      firstCard.getByRole("button", {
        name: "Lihat detail Wizard at Large (Magic Kingdom of Landover, #3)",
      }),
    ).toBeVisible();

    const pill = firstCard.getByLabel("Peringkat 1");
    await expect(pill).toHaveText("#1 · Skor 0.3993");
    await expect(pill).toHaveAttribute("title", "Similarity Score");

    // Title <mark> & Noto Serif heading
    const titleHeading = firstCard.locator("h3");
    await expect(titleHeading).toContainText("Wizard at Large (Magic Kingdom of Landover, #3)");
    const titleMarks = await titleHeading.locator("mark").allInnerTexts();
    expect(titleMarks).toEqual(["Wizard", "Magic"]);

    await expect(firstCard).toContainText("Terry Brooks");
    await expect(firstCard).toContainText("3.85");
    await expect(firstCard).toContainText("16.314 ulasan");

    // Max 3 non-clickable genre badges + "+4"
    const genreBadges = firstCard.locator('[data-slot="badge"]');
    await expect(genreBadges).toHaveText([
      "Fantasy",
      "Fiction",
      "Science Fiction Fantasy",
      "+4",
    ]);
    await expect(firstCard.locator('button[data-slot="badge"], a[data-slot="badge"]')).toHaveCount(0);

    // Full snippet without line-clamp-2 and highlighted marks
    const snippetEl = firstCard.locator('[data-slot="result-snippet"]');
    await expect(snippetEl).toContainText("magic dust of his spell and suddenly...");
    await expect(snippetEl).not.toHaveClass(/line-clamp-2/);
    const snippetMarks = await snippetEl.locator("mark").allInnerTexts();
    expect(snippetMarks.map((m) => m.toLowerCase())).toEqual([
      "wizard",
      "wizard",
      "magic",
    ]);
    await expect(snippetEl.locator("mark").first()).toHaveCSS(
      "background-color",
      "rgb(245, 225, 200)",
    );
    await expect(snippetEl.locator("mark").first()).toHaveCSS(
      "color",
      "rgb(27, 28, 30)",
    );

    // No ID Buku # on card surface, always-visible Lihat detail + Buka di Goodreads
    await expect(firstCard).not.toContainText(/ID Buku #/);
    await expect(
      firstCard.getByRole("button", { name: "Lihat detail", exact: true }),
    ).toBeVisible();
    const goodreadsHref = await firstCard
      .getByRole("link", { name: "Buka di Goodreads" })
      .getAttribute("href");
    expect(goodreadsHref).toMatch(/^https:\/\//);

    // Verify clear × clears & refocuses input WITHOUT leaving results view
    const clearButton = page.getByRole("button", { name: "Hapus query" });
    await expect(clearButton).toBeVisible();
    await clearButton.click();
    const input = page.getByRole("textbox", {
      name: "Cari buku dalam bahasa Inggris",
    });
    await expect(input).toHaveValue("");
    await expect(input).toBeFocused();
    await expect(vsmCards).toHaveCount(10);

    // Switch to BM25 · Top-5 while in search view, then verify reset preserves BM25 · Top-5
    await page
      .getByRole("button", { name: /Setelan pencarian aktif:/ })
      .click();
    const popover = page.getByRole("dialog", { name: "Setelan pencarian" });
    await popover.getByRole("button", { name: /BM25 \(Okapi\)/ }).click();
    await popover.getByRole("button", { name: "Top-5", exact: true }).click();
    await page.keyboard.press("Escape");
    const bm25Cards = page.locator("ol > li");
    await expect(bm25Cards).toHaveCount(5);

    // Reset via ← Kembali ke Beranda
    await page.getByRole("button", { name: "Kembali ke Beranda" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Penelusuran Koleksi Buku" }),
    ).toBeVisible();
    await expect(page.getByRole("region", { name: "Meja Rekomendasi" })).toBeVisible();
    await expect(bm25Cards).toHaveCount(0);
    await expect(input).toHaveValue("");
    await expect(
      page.getByRole("button", {
        name: /Setelan pencarian aktif: BM25 \(Okapi\), Top-5/,
      }),
    ).toContainText("BM25 · Top-5");
    expect(new URL(page.url()).searchParams.get("q")).toBeNull();

    // Reset via Beranda & TerasBuku also preserve BM25 · Top-5
    await page.getByRole("button", { name: NATURAL_PRESETS[0], exact: true }).click();
    await expect(bm25Cards).toHaveCount(5);
    await page.getByRole("banner").getByRole("button", { name: "Beranda" }).click();
    await expect(bm25Cards).toHaveCount(0);
    await expect(
      page.getByRole("button", {
        name: /Setelan pencarian aktif: BM25 \(Okapi\), Top-5/,
      }),
    ).toContainText("BM25 · Top-5");

    await page.getByRole("button", { name: NATURAL_PRESETS[0], exact: true }).click();
    await expect(bm25Cards).toHaveCount(5);
    await page.getByRole("banner").getByRole("button", { name: "TerasBuku" }).click();
    await expect(bm25Cards).toHaveCount(0);
    await expect(
      page.getByRole("button", {
        name: /Setelan pencarian aktif: BM25 \(Okapi\), Top-5/,
      }),
    ).toContainText("BM25 · Top-5");

    assertCleanConsole(guard);
  });

  test("Slice 3: instant-apply Popover re-queries across Top-5, BM25, and Boolean with implicit AND and Binary Match", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await gotoHome(page);

    await page.getByRole("button", { name: NATURAL_PRESETS[0], exact: true }).click();
    const rankedCards = page.locator("ol > li");
    await expect(rankedCards).toHaveCount(10);

    // Open popover while search results are active
    await page
      .getByRole("button", {
        name: /Setelan pencarian aktif: VSM \(TF-IDF\), Top-10/,
      })
      .click();
    const popover = page.getByRole("dialog", { name: "Setelan pencarian" });
    await expect(popover).toBeVisible();

    // Top-5 instant re-query keeping popover open
    await popover.getByRole("button", { name: "Top-5", exact: true }).click();
    await expect(popover).toBeVisible();
    await expect(rankedCards).toHaveCount(5);
    await expect(
      page.getByText(/Menampilkan\s+5\s+teratas dari\s+3\.304\s+buku relevan\s*·\s*VSM \(TF-IDF\)/),
    ).toBeVisible();

    // Switch to BM25 inside open popover -> re-queries #284 (17.0851)
    await popover.getByRole("button", { name: /BM25 \(Okapi\)/ }).click();
    await expect(popover).toBeVisible();
    const bm25First = rankedCards.first();
    await expect(bm25First.getByLabel("Peringkat 1")).toHaveText("#1 · Skor 17.0851");
    await expect(bm25First).toContainText("The Name of the Wind");
    await expect(
      page.getByText(/Menampilkan\s+5\s+teratas dari\s+3\.304\s+buku relevan\s*·\s*BM25 \(Okapi\)/),
    ).toBeVisible();

    // Switch to Boolean inside open popover -> re-queries in <ul> with Binary Match & implicit AND strip
    await popover.getByRole("button", { name: /Boolean \(Logika\)/ }).click();
    await expect(popover).toBeVisible();
    await expect(
      popover.getByText(/Mode Boolean menghasilkan Binary Match tanpa skor/i),
    ).toBeVisible();

    const booleanCards = page.locator("ul > li > article");
    await expect(booleanCards).toHaveCount(5);
    await expect(rankedCards).toHaveCount(0);
    await expect(
      page.getByText(/Menampilkan\s+5\s+dari\s+5\s+buku cocok\s*·\s*Boolean \(Binary Match\)/),
    ).toBeVisible();
    await expect(
      page.getByText(/Kata yang berurutan tanpa operator otomatis dibaca sebagai AND\./),
    ).toBeVisible();

    const pills = booleanCards.getByText("Binary Match", { exact: true });
    await expect(pills).toHaveCount(5);
    await expect(pills.first()).toHaveAttribute(
      "title",
      "Cocok secara logika — tanpa skor & tanpa peringkat",
    );
    await expect(booleanCards.filter({ hasText: "Skor" })).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(popover).toBeHidden();

    // Reset back to Discovery Home -> preserves Boolean · Top-5
    await page.getByRole("button", { name: "Kembali ke Beranda" }).click();
    await expect(page.getByText("Contoh ekspresi Boolean:")).toBeVisible();
    await expect(page.getByText(/AND · OR · NOT · \(\.\.\.\)/)).toBeVisible();

    // Run Boolean preset -> Top-5 preserved, no implicit AND strip, no "fiction" <mark>
    await page.getByRole("button", { name: BOOLEAN_PRESETS[1], exact: true }).click();
    await expect(booleanCards).toHaveCount(5);
    await expect(
      page.getByText(/Menampilkan\s+5\s+dari\s+18\s+buku cocok\s*·\s*Boolean \(Binary Match\)/),
    ).toBeVisible();
    await expect(
      page.getByText(/Kata yang berurutan tanpa operator otomatis dibaca sebagai AND\./),
    ).toHaveCount(0);

    const booleanMarks = await page.locator("article mark").allInnerTexts();
    expect(booleanMarks.length).toBeGreaterThan(0);
    expect(booleanMarks.some((t) => /^fiction$/i.test(t.trim()))).toBe(false);

    // Switch Top-10 in popover -> shows all 10 results of 18 matches
    await page
      .getByRole("button", {
        name: /Setelan pencarian aktif: Boolean \(Logika\), Top-5/,
      })
      .click();
    await page
      .getByRole("dialog", { name: "Setelan pencarian" })
      .getByRole("button", { name: "Top-10", exact: true })
      .click();
    await expect(booleanCards).toHaveCount(10);
    await expect(
      page.getByText(/Menampilkan\s+10\s+dari\s+18\s+buku cocok\s*·\s*Boolean \(Binary Match\)/),
    ).toBeVisible();

    assertCleanConsole(guard);
  });

  test("Slice 4: inline Boolean 400 error & recovery, client-side blank guard, empty preprocessing, zero matches, and offline retry", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await gotoHome(page);

    const input = page.getByRole("textbox", {
      name: "Cari buku dalam bahasa Inggris",
    });
    const submitBtn = page.getByRole("button", { name: "Cari", exact: true });

    // 1. Blank/whitespace query stays client-side without hitting /api/search
    let searchHitCount = 0;
    page.on("request", (req) => {
      if (req.url().includes("/api/search")) {
        searchHitCount += 1;
      }
    });

    await input.fill("   ");
    await submitBtn.click();
    await expect(
      page.getByRole("status").filter({
        hasText:
          /Masukkan query pencarian dalam bahasa Inggris atau pilih salah satu contoh di bawah\./,
      }),
    ).toBeVisible();
    await expect(input).toBeFocused();
    expect(searchHitCount).toBe(0);

    // 2. Active Boolean search -> malformed Boolean HTTP 400 hides old results & refocuses input
    await page
      .getByRole("button", { name: /Setelan pencarian aktif:/ })
      .click();
    await page
      .getByRole("dialog", { name: "Setelan pencarian" })
      .getByRole("button", { name: /Boolean \(Logika\)/ })
      .click();
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: BOOLEAN_PRESETS[1], exact: true }).click();
    await expect(page.locator("ul > li")).toHaveCount(10);

    guard.allowValidation400 = true;
    await input.fill("(dystopian AND");
    await submitBtn.click();

    const alertBox = page.locator("main [role='alert']");
    await expect(alertBox).toBeVisible();
    guard.allowValidation400 = false;

    await expect(alertBox).toContainText("Periksa sintaks ekspresi Boolean");
    await expect(alertBox).toContainText(/Sintaks Boolean Query tidak valid/);
    await expect(input).toHaveValue("(dystopian AND");
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(input).toBeFocused();
    await expect(page.locator("ul > li")).toHaveCount(0);
    await expect(page.locator("ol > li")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Coba lagi|Coba ulang/ })).toHaveCount(0);

    // Switching from Boolean -> VSM while syntax error is active re-runs query cleanly
    await page
      .getByRole("button", { name: /Setelan pencarian aktif: Boolean/ })
      .click();
    await page
      .getByRole("dialog", { name: "Setelan pencarian" })
      .getByRole("button", { name: /VSM \(TF-IDF\)/ })
      .click();
    await page.keyboard.press("Escape");

    await expect(alertBox).toHaveCount(0);
    await expect(page.locator("ol > li").first()).toBeVisible();

    // 3. Empty after preprocessing ("the and of" and Boolean "NOT the") without summary row
    await input.fill("the and of");
    await submitBtn.click();
    await expect(
      page.getByRole("heading", { name: "Term tidak tersisa setelah normalisasi" }),
    ).toBeVisible();
    await expect(page.getByText(/Menampilkan\s+0/)).toHaveCount(0);

    await page
      .getByRole("button", { name: /Setelan pencarian aktif:/ })
      .click();
    await page
      .getByRole("dialog", { name: "Setelan pencarian" })
      .getByRole("button", { name: /Boolean \(Logika\)/ })
      .click();
    await page.keyboard.press("Escape");

    await input.fill("NOT the");
    await submitBtn.click();
    await expect(
      page.getByRole("heading", { name: "Term tidak tersisa setelah normalisasi" }),
    ).toBeVisible();
    await expect(page.getByText(/Menampilkan\s+0/)).toHaveCount(0);

    // 4. Zero-match Boolean -> "Cari dengan VSM" action switches to VSM
    await input.fill("zzzznonexistent");
    await submitBtn.click();
    await expect(
      page.getByRole("heading", {
        name: "Belum ada buku yang cocok dengan kombinasi logika ini",
      }),
    ).toBeVisible();
    await expect(
      page.getByText(/Menampilkan\s+0\s+dari\s+0\s+buku cocok\s*·\s*Boolean/),
    ).toBeVisible();

    await page.getByRole("button", { name: "Cari dengan VSM" }).click();
    await expect(
      page.getByRole("heading", { name: "Belum ada buku yang cocok", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("Dialihkan ke VSM (operator logika Boolean diabaikan)."),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Setelan pencarian aktif: VSM/ }),
    ).toContainText("VSM · Top-10");

    // 5. Offline error card (no raw URL) + recovery via Coba lagi
    guard.allowNetworkError = true;
    await page.route("**/api/search*", (route) => route.abort("connectionrefused"));

    await input.fill(NATURAL_PRESETS[0]);
    await submitBtn.click();

    await expect(alertBox).toBeVisible();
    await expect(alertBox).toContainText("Gagal terhubung ke layanan pencarian");
    await expect(alertBox).not.toContainText("127.0.0.1");

    await page.unroute("**/api/search*");
    guard.allowNetworkError = false;
    await page.getByRole("button", { name: "Coba lagi" }).click();

    await expect(page.locator("ol > li")).toHaveCount(10);
    await expect(alertBox).toHaveCount(0);

    assertCleanConsole(guard);
  });

  test("Slice 5: search BookDetailDrawer via cover/title/Lihat detail, nav & ArrowLeft/ArrowRight, and finalFocus onto last-viewed card", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await gotoHome(page);

    const searchResponsePromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/search") &&
        res.request().method() === "GET" &&
        res.status() === 200,
    );
    await page.getByRole("button", { name: NATURAL_PRESETS[0], exact: true }).click();
    const searchJson = (await (await searchResponsePromise).json()) as {
      results: Array<{
        book_id: number;
        rank: number;
        score: number;
        title: string;
        author: string;
        genres: string[];
        description: string;
        url: string;
      }>;
    };
    expect(searchJson.results.length).toBe(10);
    const [first, second, third, fourth, fifth] = searchJson.results;

    const cards = page.locator("ol > li > article");
    await expect(cards).toHaveCount(10);

    // 1. Open via Cover button on card #1
    await cards
      .nth(0)
      .getByRole("button", { name: `Lihat detail ${first.title}` })
      .click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(async () => {
      const box = await dialog.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeLessThanOrEqual(520);
      expect(Math.round(box!.x + box!.width)).toBe(1280);
    }).toPass();

    // Header: IR pill + ID #book_id + disabled Sebelumnya + enabled Berikutnya + sr-only Tutup
    const pill = dialog.getByLabel(`Peringkat ${first.rank}`);
    await expect(pill).toHaveText(
      `#${first.rank} · Skor ${first.score.toFixed(4)}`,
    );
    await expect(pill).toHaveAttribute("title", "Similarity Score");
    await expect(
      dialog.getByText(`ID #${first.book_id}`, { exact: true }),
    ).toBeVisible();

    const prevBtn = dialog.getByRole("button", { name: "Sebelumnya" });
    const nextBtn = dialog.getByRole("button", { name: "Berikutnya" });
    await expect(prevBtn).toBeDisabled();
    await expect(nextBtn).toBeEnabled();
    await expect(dialog.getByRole("button", { name: "Tutup" })).toBeVisible();

    // Body: lg Clothbound cover, highlighted title, all genres (not truncated), full synopsis with marks
    await expect(dialog.locator('[data-slot="clothbound-cover"]')).toBeVisible();
    const dialogTitle = dialog.locator("h2, [role='heading']").first();
    await expect(dialogTitle).toContainText(first.title);
    expect((await dialogTitle.locator("mark").allInnerTexts()).length).toBeGreaterThan(0);

    expect(first.genres.length).toBeGreaterThan(3);
    for (const genre of first.genres) {
      await expect(
        dialog.locator('[data-slot="badge"]', { hasText: genre }).first(),
      ).toBeVisible();
    }

    const synopsis = dialog.locator("p.whitespace-pre-line");
    await expect(synopsis).toContainText(first.description.slice(0, 80));
    expect((await synopsis.locator("mark").allInnerTexts()).length).toBeGreaterThan(0);

    const goodreadsCta = dialog.getByRole("link", { name: "Buka di Goodreads" });
    await expect(goodreadsCta).toHaveAttribute("target", "_blank");
    await expect(goodreadsCta).toHaveAttribute("href", first.url);

    // 2. Navigate via Berikutnya button -> card #2
    await nextBtn.click();
    await expect(
      dialog.getByText(`ID #${second.book_id}`, { exact: true }),
    ).toBeVisible();
    await expect(dialog.getByLabel(`Peringkat ${second.rank}`)).toHaveText(
      `#${second.rank} · Skor ${second.score.toFixed(4)}`,
    );
    await expect(prevBtn).toBeEnabled();

    // 3. Navigate via ArrowRight -> card #3, ignore modified ArrowLeft, then ArrowLeft -> card #2
    await page.keyboard.press("ArrowRight");
    await expect(
      dialog.getByText(`ID #${third.book_id}`, { exact: true }),
    ).toBeVisible();

    await page.keyboard.press("Shift+ArrowLeft");
    await page.keyboard.press("Control+ArrowLeft");
    await expect(
      dialog.getByText(`ID #${third.book_id}`, { exact: true }),
    ).toBeVisible();

    await page.keyboard.press("ArrowLeft");
    await expect(
      dialog.getByText(`ID #${second.book_id}`, { exact: true }),
    ).toBeVisible();

    // Escape restores focus to card #2's Lihat detail button (last-viewed card)
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(
      cards.nth(1).getByRole("button", { name: "Lihat detail", exact: true }),
    ).toBeFocused();

    // 4. Open via Title button on card #3 and close via backdrop click
    await cards
      .nth(2)
      .getByRole("button", { name: third.title, exact: true })
      .click();
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByText(`ID #${third.book_id}`, { exact: true }),
    ).toBeVisible();

    await page.mouse.click(40, 200);
    await expect(dialog).toBeHidden();
    await expect(
      cards.nth(2).getByRole("button", { name: "Lihat detail", exact: true }),
    ).toBeFocused();

    // 5. Switch to Top-5, open #4 via Lihat detail, step to #5 (disables Berikutnya), ArrowLeft back to #4, Esc
    await page.getByRole("button", { name: /Setelan pencarian aktif:/ }).click();
    await page
      .getByRole("dialog", { name: "Setelan pencarian" })
      .getByRole("button", { name: "Top-5", exact: true })
      .click();
    await page.keyboard.press("Escape");
    await expect(cards).toHaveCount(5);

    await cards
      .nth(3)
      .getByRole("button", { name: "Lihat detail", exact: true })
      .click();
    await expect(
      dialog.getByText(`ID #${fourth.book_id}`, { exact: true }),
    ).toBeVisible();

    await nextBtn.click();
    await expect(
      dialog.getByText(`ID #${fifth.book_id}`, { exact: true }),
    ).toBeVisible();
    await expect(nextBtn).toBeDisabled();

    await page.keyboard.press("ArrowLeft");
    await expect(
      dialog.getByText(`ID #${fourth.book_id}`, { exact: true }),
    ).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(
      cards.nth(3).getByRole("button", { name: "Lihat detail", exact: true }),
    ).toBeFocused();

    assertCleanConsole(guard);
  });

  test("Slice 5: Boolean BookDetailDrawer renders Binary Match without Skor, highlights excluding NOT terms, and mobile Bottom Sheet nav", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await gotoHome(page);

    await page.getByRole("button", { name: /Setelan pencarian aktif:/ }).click();
    await page
      .getByRole("dialog", { name: "Setelan pencarian" })
      .getByRole("button", { name: /Boolean \(Logika\)/ })
      .click();
    await page.keyboard.press("Escape");

    const searchResponsePromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/search") &&
        res.request().method() === "GET" &&
        res.status() === 200,
    );
    await page.getByRole("button", { name: BOOLEAN_PRESETS[1], exact: true }).click();
    const booleanJson = (await (await searchResponsePromise).json()) as {
      results: Array<{ book_id: number; title: string }>;
    };
    const [first, second] = booleanJson.results;

    const booleanCards = page.locator("ul > li > article");
    await expect(booleanCards).toHaveCount(10);

    await booleanCards
      .nth(0)
      .getByRole("button", { name: "Lihat detail", exact: true })
      .click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Binary Match", { exact: true })).toHaveAttribute(
      "title",
      "Cocok secara logika — tanpa skor & tanpa peringkat",
    );
    await expect(dialog.getByText(/Skor|Peringkat/)).toHaveCount(0);
    await expect(
      dialog.getByText(`ID #${first.book_id}`, { exact: true }),
    ).toBeVisible();

    const marks = await dialog.locator("mark").allInnerTexts();
    expect(marks.length).toBeGreaterThan(0);
    expect(marks.some((m) => /^fiction$/i.test(m.trim()))).toBe(false);

    await page.keyboard.press("ArrowRight");
    await expect(
      dialog.getByText(`ID #${second.book_id}`, { exact: true }),
    ).toBeVisible();

    await dialog.getByRole("button", { name: "Tutup" }).click();
    await expect(dialog).toBeHidden();
    await expect(
      booleanCards
        .nth(1)
        .getByRole("button", { name: "Lihat detail", exact: true }),
    ).toBeFocused();

    // Mobile Bottom Sheet (390x844) with >=44px controls & 0 overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await booleanCards
      .nth(0)
      .getByRole("button", { name: "Lihat detail", exact: true })
      .click();
    await expect(dialog).toBeVisible();

    await expect(async () => {
      const box = await dialog.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBe(390);
      expect(Math.round(box!.y + box!.height)).toBe(844);
    }).toPass();

    const mobileNextBtn = dialog.getByRole("button", { name: "Berikutnya" });
    const mobileNextBox = await mobileNextBtn.boundingBox();
    expect(mobileNextBox).not.toBeNull();
    expect(mobileNextBox!.height).toBeGreaterThanOrEqual(44);

    const mobileCloseBtn = dialog.getByRole("button", { name: "Tutup" });
    const mobileCloseBox = await mobileCloseBtn.boundingBox();
    expect(mobileCloseBox).not.toBeNull();
    expect(mobileCloseBox!.width).toBeGreaterThanOrEqual(44);
    expect(mobileCloseBox!.height).toBeGreaterThanOrEqual(44);

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflow).toBe(false);

    await mobileNextBtn.click();
    await expect(
      dialog.getByText(`ID #${second.book_id}`, { exact: true }),
    ).toBeVisible();

    await mobileCloseBtn.click();
    await expect(dialog).toBeHidden();
    await expect(
      booleanCards
        .nth(1)
        .getByRole("button", { name: "Lihat detail", exact: true }),
    ).toBeFocused();

    assertCleanConsole(guard);
  });

  test("changing method and Top-k in Popover while initial search is loading aborts stale request and renders updated settings", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await gotoHome(page);

    const abortedUrls: string[] = [];
    page.on("requestfailed", (req) => {
      if (req.url().includes("/api/search")) {
        abortedUrls.push(req.url());
      }
    });

    let releaseVsm!: () => void;
    const vsmGate = new Promise<void>((resolve) => {
      releaseVsm = resolve;
    });
    let markVsmSeen!: () => void;
    const vsmSeen = new Promise<void>((resolve) => {
      markVsmSeen = resolve;
    });

    let releaseBm25Top10!: () => void;
    const bm25Top10Gate = new Promise<void>((resolve) => {
      releaseBm25Top10 = resolve;
    });
    let markBm25Top10Seen!: () => void;
    const bm25Top10Seen = new Promise<void>((resolve) => {
      markBm25Top10Seen = resolve;
    });

    await page.route("**/api/search*", async (route) => {
      const url = route.request().url();
      if (url.includes("method=vsm")) {
        markVsmSeen();
        await vsmGate;
        await route.continue().catch(() => {});
        return;
      }
      if (url.includes("method=bm25") && url.includes("k=10")) {
        markBm25Top10Seen();
        await bm25Top10Gate;
        await route.continue().catch(() => {});
        return;
      }
      await route.continue();
    });

    await page.getByRole("button", { name: NATURAL_PRESETS[0], exact: true }).click();
    await vsmSeen;

    // Initial search is still in-flight (isLoading === true, response === null)
    await expect(page.getByRole("button", { name: "Mencari…" })).toBeDisabled();
    await expect(page.locator('[data-slot="result-skeleton"]')).toHaveCount(4);

    // Change method to BM25 while VSM is still loading -> aborts VSM, fires BM25 Top-10
    await page
      .getByRole("button", {
        name: /Setelan pencarian aktif: VSM \(TF-IDF\), Top-10/,
      })
      .click();
    const popover = page.getByRole("dialog", { name: "Setelan pencarian" });
    await popover.getByRole("button", { name: /BM25 \(Okapi\)/ }).click();
    await bm25Top10Seen;
    await expect.poll(() => abortedUrls.some((u) => u.includes("method=vsm"))).toBe(true);

    // Change Top-k to Top-5 while BM25 Top-10 is still loading -> aborts BM25 Top-10, fires BM25 Top-5
    await popover.getByRole("button", { name: "Top-5", exact: true }).click();
    await expect
      .poll(() =>
        abortedUrls.some((u) => u.includes("method=bm25") && u.includes("k=10")),
      )
      .toBe(true);

    await page.keyboard.press("Escape");

    // Final BM25 Top-5 results render accurately without stale VSM overwriting them
    const bm25Cards = page.locator("ol > li");
    await expect(bm25Cards).toHaveCount(5);
    await expect(bm25Cards.first().getByLabel("Peringkat 1")).toHaveText(
      "#1 · Skor 17.0851",
    );
    await expect(bm25Cards.first()).toContainText("The Name of the Wind");
    await expect(
      page.getByText(/Menampilkan\s+5\s+teratas dari\s+3\.304\s+buku relevan\s*·\s*BM25 \(Okapi\)/),
    ).toBeVisible();

    releaseVsm();
    releaseBm25Top10();
    await page.unroute("**/api/search*");

    assertCleanConsole(guard);
  });

  test("Boolean HTTP 400 hides prior results without snapping back to Discovery Home while editing, and Kembali ke Beranda exits cleanly", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await gotoHome(page);

    // Switch to Boolean and run an active search first
    await page
      .getByRole("button", { name: /Setelan pencarian aktif:/ })
      .click();
    await page
      .getByRole("dialog", { name: "Setelan pencarian" })
      .getByRole("button", { name: /Boolean \(Logika\)/ })
      .click();
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: BOOLEAN_PRESETS[1], exact: true }).click();
    await expect(page.locator("ul > li")).toHaveCount(10);

    const heroHeading = page.getByRole("heading", {
      level: 1,
      name: "Penelusuran Koleksi Buku",
    });
    const shelf = page.getByRole("region", { name: "Meja Rekomendasi" });
    await expect(heroHeading).toBeHidden();
    await expect(shelf).toBeHidden();

    // Submit malformed Boolean query -> HTTP 400
    const input = page.getByRole("textbox", {
      name: "Cari buku dalam bahasa Inggris",
    });
    const submitBtn = page.getByRole("button", { name: "Cari", exact: true });

    guard.allowValidation400 = true;
    await input.fill("(dystopian AND");
    await submitBtn.click();

    const alertBox = page.locator("main [role='alert']");
    await expect(alertBox).toBeVisible();
    guard.allowValidation400 = false;

    // Prior results are hidden AND Hero / Meja Rekomendasi remain hidden
    await expect(page.locator("ul > li")).toHaveCount(0);
    await expect(page.locator("ol > li")).toHaveCount(0);
    await expect(heroHeading).toBeHidden();
    await expect(shelf).toBeHidden();
    await expect(
      page.getByRole("button", { name: "Kembali ke Beranda" }),
    ).toBeVisible();

    // Typing to fix the malformed query clears the alert WITHOUT snapping back to Discovery Home
    await input.pressSequentially(" totalitarian)");
    await expect(alertBox).toHaveCount(0);
    await expect(heroHeading).toBeHidden();
    await expect(shelf).toBeHidden();

    // Kembali ke Beranda lets the user exit cleanly back to Discovery Home
    await page.getByRole("button", { name: "Kembali ke Beranda" }).click();
    await expect(heroHeading).toBeVisible();
    await expect(shelf).toBeVisible();
    await expect(input).toHaveValue("");

    assertCleanConsole(guard);
  });
});
