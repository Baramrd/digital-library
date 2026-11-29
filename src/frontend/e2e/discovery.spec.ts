import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

interface ConsoleGuard {
  allowCatalogError: boolean;
  pageErrors: string[];
  unexpectedConsoleErrors: string[];
}

function attachErrorGuards(page: Page): ConsoleGuard {
  const guard: ConsoleGuard = {
    allowCatalogError: false,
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
    if (
      guard.allowCatalogError &&
      (text.includes("Failed to load resource") ||
        text.includes("status of 500"))
    ) {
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

test.describe("TerasBuku Discovery Home E2E", () => {
  test("renders TerasBuku header, hero, and one-line footer on /", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await page.goto("/", { waitUntil: "networkidle" });

    await expect(page).toHaveTitle("TerasBuku — Penelusuran Koleksi Buku");

    const header = page.getByRole("banner");
    const brand = header.getByRole("button", { name: "TerasBuku" });
    await expect(brand).toBeVisible();
    await expect(brand.locator('[translate="no"]')).toHaveText("TerasBuku");
    await expect(header.getByText(/Katalog\s+[\d.]+\s+Buku/i)).toHaveCount(0);

    const nav = header.getByRole("navigation", { name: "Navigasi utama" });
    await expect(nav.getByRole("button", { name: "Beranda" })).toBeVisible();
    await expect(nav.getByRole("button", { name: "Tentang" })).toBeVisible();

    await expect(
      page.getByRole("heading", { level: 1, name: "Penelusuran Koleksi Buku" }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Cari judul, penulis, atau topik di antara 9.820 buku berbahasa Inggris dari Goodreads.",
      ),
    ).toBeVisible();

    const footer = page.getByRole("contentinfo");
    await expect(footer).toContainText("9.820 buku terindeks · Goodreads");
    await expect(footer).toContainText("VSM · BM25 · Boolean");
    await expect(footer.getByRole("button", { name: "Tentang" })).toBeVisible();

    assertCleanConsole(guard);
  });

  test("opens 3-block Tentang modal using live /api/catalog metrics and closes via Tutup", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);

    await page.route("**/api/catalog", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          collection_size: 4321,
          vocab_size: 12345,
          featured_books: [],
        }),
      });
    });

    await page.goto("/", { waitUntil: "networkidle" });

    const header = page.getByRole("banner");
    await expect(header.getByText(/Katalog\s+[\d.]+\s+Buku/i)).toHaveCount(0);
    await expect(
      page.getByText(
        "Cari judul, penulis, atau topik di antara 4.321 buku berbahasa Inggris dari Goodreads.",
      ),
    ).toBeVisible();

    await header.getByRole("button", { name: "Tentang" }).click();

    const dialog = page.getByRole("dialog", { name: "Tentang TerasBuku" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(
      "Koleksi buku digital dan arsitektur pencarian Information Retrieval.",
    );
    await expect(
      dialog.getByRole("heading", { name: "1. Tentang Koleksi" }),
    ).toBeVisible();
    await expect(dialog).toContainText("4.321 Book");
    await expect(dialog).toContainText("dari koleksi Goodreads");
    await expect(dialog).toContainText("12.345 Term unik");
    await expect(dialog).toContainText("Inverted Index");

    await expect(
      dialog.getByRole("heading", {
        name: "2. Metode Pencarian & Pemeringkatan",
      }),
    ).toBeVisible();
    await expect(dialog).toContainText("VSM (TF-IDF)");
    await expect(dialog).toContainText("BM25 (Okapi)");
    await expect(dialog).toContainText("Boolean (Logika)");
    await expect(dialog).toContainText("Binary Match");
    await expect(dialog).toContainText("Tie-Breaking");

    await expect(
      dialog.getByRole("heading", { name: "3. Konteks Proyek" }),
    ).toBeVisible();
    await expect(dialog).toContainText("Clothbound Classic Folio");

    await dialog.getByRole("button", { name: "Tutup" }).click();
    await expect(dialog).toBeHidden();

    await page.getByRole("contentinfo").getByRole("button", { name: "Tentang" }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Tutup" }).click();
    await expect(dialog).toBeHidden();

    assertCleanConsole(guard);
  });

  test("loads real 5-book Buku Pilihan from GET /api/catalog with Clothbound covers", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);

    const catalogResponsePromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/catalog") &&
        res.request().method() === "GET" &&
        res.status() === 200,
    );

    await page.goto("/", { waitUntil: "networkidle" });
    const catalogResponse = await catalogResponsePromise;
    const catalogJson = (await catalogResponse.json()) as {
      collection_size: number;
      vocab_size: number;
      featured_books: Array<{ book_id: number; rank?: number; score?: number }>;
    };

    expect(catalogJson.collection_size).toBe(9820);
    expect(catalogJson.vocab_size).toBeGreaterThan(0);
    expect(catalogJson.featured_books.map((b) => b.book_id)).toEqual([
      16, 670, 3748, 44, 7677,
    ]);
    for (const book of catalogJson.featured_books) {
      expect(book.rank).toBeUndefined();
      expect(book.score).toBeUndefined();
    }

    const shelf = page.getByRole("region", { name: "Buku Pilihan" });
    await expect(shelf).toBeVisible();
    await expect(
      shelf.getByRole("heading", { name: "Buku Pilihan" }),
    ).toBeVisible();
    await expect(
      shelf.getByText("Kurasi lima buku lintas genre dari koleksi Goodreads."),
    ).toBeVisible();
    await expect(
      shelf.getByText("Pilih buku untuk membaca sinopsis lengkap"),
    ).toHaveCount(0);

    const cards = shelf.locator('[data-slot="recommendation-card"]');
    await expect(cards).toHaveCount(5);

    // #16 Harry Potter (splits series label + Fantasy heritage palette)
    const firstCard = cards.nth(0);
    await expect(firstCard).toContainText(
      "Harry Potter and the Deathly Hallows (Harry Potter, #7)",
    );
    await expect(firstCard).toContainText("J.K. Rowling");
    await expect(firstCard).toContainText("4.62");
    await expect(firstCard).toContainText("3.468.276 ulasan");
    const firstCover = firstCard.locator('[data-slot="clothbound-cover"]');
    await expect(firstCover).toHaveAttribute("aria-hidden", "true");
    await expect(firstCover).toContainText("Fantasy");
    await expect(firstCover).toContainText("Harry Potter and the Deathly Hallows");
    await expect(firstCover).toContainText("Harry Potter, #7");
    await expect(firstCover).toHaveCSS("background-color", "rgb(75, 43, 69)");
    await expect(firstCover.locator("svg")).toHaveCount(1);

    // #670 The Nightingale
    await expect(cards.nth(1)).toContainText("The Nightingale");
    await expect(cards.nth(1)).toContainText("Kristin Hannah");
    await expect(cards.nth(1)).toContainText("4.60");
    await expect(cards.nth(1)).toContainText("1.113.296 ulasan");

    // #3748 Know My Name (skips Nonfiction umbrella -> Memoir, nonfiction palette #2B4638)
    const thirdCard = cards.nth(2);
    await expect(thirdCard).toContainText("Know My Name");
    await expect(thirdCard).toContainText("Chanel Miller");
    await expect(thirdCard).toContainText("4.72");
    await expect(thirdCard).toContainText("165.416 ulasan");
    const thirdCover = thirdCard.locator('[data-slot="clothbound-cover"]');
    await expect(thirdCover).toContainText("Memoir");
    await expect(thirdCover).toHaveCSS("background-color", "rgb(43, 70, 56)");

    // #44 The Help (skips Fiction umbrella -> Historical Fiction, classics palette #233952)
    const fourthCard = cards.nth(3);
    await expect(fourthCard).toContainText("The Help");
    await expect(fourthCard).toContainText("Kathryn Stockett");
    await expect(fourthCard).toContainText("4.47");
    await expect(fourthCard).toContainText("2.600.987 ulasan");
    const fourthCover = fourthCard.locator('[data-slot="clothbound-cover"]');
    await expect(fourthCover).toContainText("Historical Fiction");
    await expect(fourthCover).toHaveCSS("background-color", "rgb(35, 57, 82)");

    // #7677 The Hate U Give
    await expect(cards.nth(4)).toContainText("The Hate U Give");
    await expect(cards.nth(4)).toContainText("Angie Thomas");
    await expect(cards.nth(4)).toContainText("4.49");
    await expect(cards.nth(4)).toContainText("815.533 ulasan");

    assertCleanConsole(guard);
  });

  test("applies Clothbound neutral archive rotation and compound genre precedence", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);

    await page.route("**/api/catalog", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          collection_size: 9820,
          vocab_size: 47056,
          featured_books: [
            {
              book_id: 12,
              title: "Archive Volume Without Genres",
              author: "Anon Archivist",
              genres: [],
              avg_rating: 4.1,
              num_ratings: 1200,
              snippet: "Empty genre fallback test.",
              description: "Empty genre fallback test.",
              url: "https://www.goodreads.com/book/show/12",
            },
            {
              book_id: 7,
              title: "Mindful Paths",
              author: "Author Seven",
              genres: ["Fiction", "Mental Health", "Health"],
              avg_rating: 4.25,
              num_ratings: 2500,
              snippet: "Mental health precedence test.",
              description: "Mental health precedence test.",
              url: "https://www.goodreads.com/book/show/7",
            },
            {
              book_id: 8,
              title: "Orbital Horizon",
              author: "Author Eight",
              genres: ["Science Fiction", "Science"],
              avg_rating: 4.35,
              num_ratings: 3400,
              snippet: "Science fiction precedence test.",
              description: "Science fiction precedence test.",
              url: "https://www.goodreads.com/book/show/8",
            },
            {
              book_id: 9,
              title: "Cold Case Ledger",
              author: "Author Nine",
              genres: ["Nonfiction", "True Crime", "Crime"],
              avg_rating: 4.4,
              num_ratings: 4500,
              snippet: "True crime precedence test.",
              description: "True crime precedence test.",
              url: "https://www.goodreads.com/book/show/9",
            },
            {
              book_id: 10,
              title: "General Essay",
              author: "Author Ten",
              genres: ["Nonfiction"],
              avg_rating: 4.05,
              num_ratings: 800,
              snippet: "Nonfiction fallback test.",
              description: "Nonfiction fallback test.",
              url: "https://www.goodreads.com/book/show/10",
            },
          ],
        }),
      });
    });

    await page.goto("/", { waitUntil: "networkidle" });

    const shelf = page.getByRole("region", { name: "Buku Pilihan" });
    const covers = shelf.locator('[data-slot="clothbound-cover"]');
    await expect(covers).toHaveCount(5);

    // book_id=12, genres=[] -> Koleksi + neutral_2 (#52443A => rgb(82, 68, 58))
    await expect(covers.nth(0)).toContainText("Koleksi");
    await expect(covers.nth(0)).toHaveCSS("background-color", "rgb(82, 68, 58)");

    // mental health -> philosophy (#4E4627 => rgb(78, 70, 39))
    await expect(covers.nth(1)).toContainText("Mental Health");
    await expect(covers.nth(1)).toHaveCSS("background-color", "rgb(78, 70, 39)");

    // science fiction -> scifi (#1B4952 => rgb(27, 73, 82))
    await expect(covers.nth(2)).toContainText("Science Fiction");
    await expect(covers.nth(2)).toHaveCSS("background-color", "rgb(27, 73, 82)");

    // true crime -> nonfiction (#2B4638 => rgb(43, 70, 56))
    await expect(covers.nth(3)).toContainText("True Crime");
    await expect(covers.nth(3)).toHaveCSS("background-color", "rgb(43, 70, 56)");

    // Nonfiction only -> nonfiction (#2B4638 => rgb(43, 70, 56))
    await expect(covers.nth(4)).toContainText("Nonfiction");
    await expect(covers.nth(4)).toHaveCSS("background-color", "rgb(43, 70, 56)");

    assertCleanConsole(guard);
  });

  test("does not misclassify Arthurian, Artificial Intelligence, or Dying Earth as nonfiction (#2B4638)", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);

    await page.route("**/api/catalog", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          collection_size: 9820,
          vocab_size: 47056,
          featured_books: [
            {
              book_id: 1,
              title: "Camelot Chronicles",
              author: "Author One",
              genres: ["Arthurian", "Fantasy"],
              avg_rating: 4.2,
              num_ratings: 1200,
              snippet: "Arthurian fantasy test.",
              description: "Arthurian fantasy test.",
              url: "https://www.goodreads.com/book/show/1",
            },
            {
              book_id: 2,
              title: "Sunless Horizon",
              author: "Author Two",
              genres: ["Dying Earth"],
              avg_rating: 4.15,
              num_ratings: 1500,
              snippet: "Dying Earth test.",
              description: "Dying Earth test.",
              url: "https://www.goodreads.com/book/show/2",
            },
            {
              book_id: 3,
              title: "Silicon Minds",
              author: "Author Three",
              genres: ["Artificial Intelligence"],
              avg_rating: 4.3,
              num_ratings: 2200,
              snippet: "Artificial intelligence test.",
              description: "Artificial intelligence test.",
              url: "https://www.goodreads.com/book/show/3",
            },
            {
              book_id: 4,
              title: "Canvas & Form",
              author: "Author Four",
              genres: ["Visual Art"],
              avg_rating: 4.4,
              num_ratings: 1800,
              snippet: "Visual art word-boundary match test.",
              description: "Visual art word-boundary match test.",
              url: "https://www.goodreads.com/book/show/4",
            },
            {
              book_id: 5,
              title: "Studio Monograph",
              author: "Author Five",
              genres: ["Art"],
              avg_rating: 4.1,
              num_ratings: 900,
              snippet: "Exact art match test.",
              description: "Exact art match test.",
              url: "https://www.goodreads.com/book/show/5",
            },
          ],
        }),
      });
    });

    await page.goto("/", { waitUntil: "networkidle" });

    const shelf = page.getByRole("region", { name: "Buku Pilihan" });
    const covers = shelf.locator('[data-slot="clothbound-cover"]');
    await expect(covers).toHaveCount(5);

    // Arthurian + Fantasy -> skips Arthurian, resolves to fantasy (#4B2B45 => rgb(75, 43, 69)), NOT nonfiction
    await expect(covers.nth(0)).not.toHaveCSS("background-color", "rgb(43, 70, 56)");
    await expect(covers.nth(0)).toHaveCSS("background-color", "rgb(75, 43, 69)");
    await expect(covers.nth(0)).toContainText("Fantasy");

    // Dying Earth -> neutral_0 (#453E38 => rgb(69, 62, 56)), NOT nonfiction
    await expect(covers.nth(1)).not.toHaveCSS("background-color", "rgb(43, 70, 56)");
    await expect(covers.nth(1)).toHaveCSS("background-color", "rgb(69, 62, 56)");
    await expect(covers.nth(1)).toContainText("Dying Earth");

    // Artificial Intelligence -> neutral_0, NOT nonfiction
    await expect(covers.nth(2)).not.toHaveCSS("background-color", "rgb(43, 70, 56)");
    await expect(covers.nth(2)).toHaveCSS("background-color", "rgb(69, 62, 56)");
    await expect(covers.nth(2)).toContainText("Artificial Intelligence");

    // Genuine word-boundary "Visual Art" and "Art" -> nonfiction (#2B4638 => rgb(43, 70, 56))
    await expect(covers.nth(3)).toHaveCSS("background-color", "rgb(43, 70, 56)");
    await expect(covers.nth(4)).toHaveCSS("background-color", "rgb(43, 70, 56)");

    assertCleanConsole(guard);
  });

  test("shows 5 warm #ECE7DD skeletons while /api/catalog loads and recovers from 500/abort without blocking search", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);

    let releaseCatalog!: () => void;
    const catalogGate = new Promise<void>((resolve) => {
      releaseCatalog = resolve;
    });
    let markIntercepted!: () => void;
    const intercepted = new Promise<void>((resolve) => {
      markIntercepted = resolve;
    });

    await page.route("**/api/catalog", async (route) => {
      markIntercepted();
      await catalogGate;
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ detail: "Catalog error" }),
      });
    });

    guard.allowCatalogError = true;
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await intercepted;

    const shelf = page.getByRole("region", { name: "Buku Pilihan" });
    const skeletons = shelf.locator('[data-slot="recommendation-skeleton"]');
    await expect(skeletons).toHaveCount(5);
    await expect(skeletons.first().locator(".teras-skeleton").first()).toHaveCSS(
      "background-color",
      "rgb(236, 231, 221)",
    );

    releaseCatalog();

    await expect(
      shelf.getByText("Daftar buku pilihan belum dapat dimuat"),
    ).toBeVisible();
    await expect(
      shelf.getByText(
        "Kolom pencarian di atas tetap siap digunakan seperti biasa.",
      ),
    ).toBeVisible();
    await expect(page.locator("main [role='alert']")).toHaveCount(0);

    // Fallback collection size remains visible in hero & footer; header stays clean
    await expect(
      page.getByRole("banner").getByText(/Katalog\s+[\d.]+\s+Buku/i),
    ).toHaveCount(0);
    await expect(
      page.getByText(
        "Cari judul, penulis, atau topik di antara 9.820 buku berbahasa Inggris dari Goodreads.",
      ),
    ).toBeVisible();
    await expect(
      page.getByRole("contentinfo"),
    ).toContainText("9.820 buku terindeks · Goodreads");

    // Search remains completely unblocked while catalog failed
    await page.locator("#search-query").fill("wizard magic school fantasy");
    await page.getByRole("button", { name: "Cari", exact: true }).click();
    await expect(page.locator("ol > li")).toHaveCount(10);

    // Clicking Beranda resets search and returns to Discovery Home
    await page.getByRole("button", { name: "Beranda", exact: true }).click();
    await expect(page.locator("ol > li")).toHaveCount(0);
    await expect(
      page.getByRole("heading", { level: 1, name: "Penelusuran Koleksi Buku" }),
    ).toBeVisible();

    // Recover from HTTP 500 -> real 5 books
    await page.unroute("**/api/catalog");
    guard.allowCatalogError = false;
    await shelf
      .getByRole("button", { name: "Muat ulang" })
      .click();

    await expect(
      shelf.locator('[data-slot="recommendation-card"]'),
    ).toHaveCount(5);
    await expect(shelf).toContainText("Harry Potter and the Deathly Hallows");

    // Also verify network abort recovery via Muat ulang
    guard.allowCatalogError = true;
    await page.route("**/api/catalog", (route) =>
      route.abort("connectionrefused"),
    );
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(
      shelf.getByRole("button", { name: "Muat ulang" }),
    ).toBeVisible();

    await page.unroute("**/api/catalog");
    guard.allowCatalogError = false;
    await shelf
      .getByRole("button", { name: "Muat ulang" })
      .click();
    await expect(
      shelf.locator('[data-slot="recommendation-card"]'),
    ).toHaveCount(5);

    assertCleanConsole(guard);
  });

  test("keeps mobile discovery layout free of horizontal overflow and hides collection badge < 640px", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/", { waitUntil: "networkidle" });

    const header = page.getByRole("banner");
    await expect(header.getByRole("button", { name: "TerasBuku" })).toBeVisible();
    await expect(header.getByText(/Katalog\s+[\d.]+\s+Buku/i)).toHaveCount(0);

    const shelf = page.getByRole("region", { name: "Buku Pilihan" });
    const cards = shelf.locator('[data-slot="recommendation-card"]');
    await expect(cards).toHaveCount(5);

    const assertFullReviewCounts = async () => {
      const reviewMetrics = await cards.evaluateAll((cardEls) =>
        cardEls.map((card) => {
          const span = Array.from(card.querySelectorAll("span")).find((el) =>
            /\bulasan$/.test(el.textContent?.trim() ?? ""),
          );
          if (!span) {
            return null;
          }
          return {
            text: span.textContent?.trim() ?? "",
            scrollWidth: span.scrollWidth,
            clientWidth: span.clientWidth,
            textOverflow: getComputedStyle(span).textOverflow,
            cardWidth: Math.round(card.getBoundingClientRect().width),
          };
        }),
      );
      expect(reviewMetrics.length).toBe(5);
      for (const metric of reviewMetrics) {
        expect(metric).not.toBeNull();
        expect(metric!.cardWidth).toBe(168);
        expect(metric!.scrollWidth).toBeLessThanOrEqual(metric!.clientWidth);
        expect(metric!.textOverflow).not.toBe("ellipsis");
      }
    };

    await assertFullReviewCounts();

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflow).toBe(false);

    // Also verify w-[168px] cards at tablet < 1024px (768x1024) never clip review counts
    await page.setViewportSize({ width: 768, height: 1024 });
    await assertFullReviewCounts();

    assertCleanConsole(guard);
  });

  test("opens catalog BookDetailDrawer from Buku Pilihan without IR pill, nav, or marks, and restores focus on Escape", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await page.goto("/", { waitUntil: "networkidle" });

    const shelf = page.getByRole("region", { name: "Buku Pilihan" });
    const firstCard = shelf.locator('[data-slot="recommendation-card"]').nth(0);
    await expect(firstCard).toBeVisible();

    await firstCard.click();

    const dialog = page.getByRole("dialog", {
      name: "Harry Potter and the Deathly Hallows (Harry Potter, #7)",
    });
    await expect(dialog).toBeVisible();

    // Header: only ID #16 + Tutup (no IR pill, no prev/next navigation)
    await expect(dialog.getByText("ID #16", { exact: true })).toBeVisible();
    await expect(dialog.getByText(/Skor|Binary Match/)).toHaveCount(0);
    await expect(
      dialog.getByRole("button", { name: /Sebelumnya|Berikutnya/ }),
    ).toHaveCount(0);

    const closeButton = dialog.getByRole("button", { name: "Tutup" });
    await expect(closeButton).toBeVisible();
    const closeBox = await closeButton.boundingBox();
    expect(closeBox).not.toBeNull();
    expect(closeBox!.width).toBeGreaterThanOrEqual(44);
    expect(closeBox!.height).toBeGreaterThanOrEqual(44);

    // Body: Clothbound cover, title, author, rating, all genres, full description, NO <mark>
    await expect(dialog.locator('[data-slot="clothbound-cover"]')).toBeVisible();
    await expect(dialog).toContainText("J.K. Rowling");
    await expect(dialog.getByText("4.62")).toBeVisible();
    await expect(dialog.getByText("3.468.276 ulasan")).toBeVisible();
    await expect(dialog.locator("mark")).toHaveCount(0);
    await expect(
      dialog.getByRole("heading", { name: "Sinopsis Buku" }),
    ).toBeVisible();
    await expect(dialog.locator("p.whitespace-pre-line")).toContainText(
      /Harry Potter/i,
    );
    expect(await dialog.locator('[data-slot="badge"]').count()).toBeGreaterThan(
      3,
    );

    // Sticky Goodreads CTA link
    const goodreadsLink = dialog.getByRole("link", {
      name: "Buka di Goodreads",
    });
    await expect(goodreadsLink).toBeVisible();
    await expect(goodreadsLink).toHaveAttribute("target", "_blank");
    await expect(goodreadsLink).toHaveAttribute("href", /^https:\/\//);

    // Escape closes drawer and restores focus to the Buku Pilihan card
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(firstCard).toBeFocused();

    // Open third card (#3748 Know My Name) and close via Tutup button
    const thirdCard = shelf.locator('[data-slot="recommendation-card"]').nth(2);
    await thirdCard.click();
    const thirdDialog = page.getByRole("dialog", { name: "Know My Name" });
    await expect(thirdDialog).toBeVisible();
    await expect(thirdDialog.getByText("ID #3748", { exact: true })).toBeVisible();
    await thirdDialog.getByRole("button", { name: "Tutup" }).click();
    await expect(thirdDialog).toBeHidden();
    await expect(thirdCard).toBeFocused();

    assertCleanConsole(guard);
  });

  test("shows fallback genre label for genres=[] catalog book and opens as Bottom Sheet on mobile", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await page.setViewportSize({ width: 390, height: 844 });

    await page.route("**/api/catalog", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          collection_size: 9820,
          vocab_size: 47056,
          featured_books: [
            {
              book_id: 12,
              title: "Archive Volume Without Genres",
              author: "Anon Archivist",
              genres: [],
              avg_rating: 4.1,
              num_ratings: 1200,
              snippet: "Empty genre fallback test.",
              description: "Line one of synopsis.\nLine two of synopsis.",
              url: "https://www.goodreads.com/book/show/12",
            },
          ],
        }),
      });
    });

    await page.goto("/", { waitUntil: "networkidle" });

    const shelf = page.getByRole("region", { name: "Buku Pilihan" });
    const card = shelf.locator('[data-slot="recommendation-card"]').first();
    await card.click();

    const dialog = page.getByRole("dialog", {
      name: "Archive Volume Without Genres",
    });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("ID #12", { exact: true })).toBeVisible();
    await expect(
      dialog.getByText("Belum memiliki label genre di koleksi"),
    ).toBeVisible();
    await expect(dialog.locator("p.whitespace-pre-line")).toContainText(
      "Line one of synopsis.\nLine two of synopsis.",
    );

    await expect(async () => {
      const dialogBox = await dialog.boundingBox();
      expect(dialogBox).not.toBeNull();
      expect(dialogBox!.width).toBe(390);
      expect(Math.round(dialogBox!.y + dialogBox!.height)).toBe(844);
    }).toPass();

    const closeButton = dialog.getByRole("button", { name: "Tutup" });
    const closeBox = await closeButton.boundingBox();
    expect(closeBox).not.toBeNull();
    expect(closeBox!.width).toBeGreaterThanOrEqual(44);
    expect(closeBox!.height).toBeGreaterThanOrEqual(44);

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflow).toBe(false);

    await closeButton.click();
    await expect(dialog).toBeHidden();
    await expect(card).toBeFocused();

    assertCleanConsole(guard);
  });
});
