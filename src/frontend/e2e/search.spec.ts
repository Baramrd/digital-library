import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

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
  "(holocaust OR nazi) AND survival AND NOT fiction",
  "(finance OR wealth OR investing) AND money",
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

function getPresetGroup(page: Page): Locator {
  return page.getByRole("group", { name: "Contoh query cepat" });
}

async function gotoHome(page: Page) {
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(
    page.getByRole("heading", { name: "Pencarian Perpustakaan Digital" }),
  ).toBeVisible();
}

async function runNaturalPreset(page: Page, preset: string) {
  await getPresetGroup(page).getByRole("button", { name: preset, exact: true }).click();
  await expect(page.locator("ol > li")).toHaveCount(10);
}

test.describe("Digital Library Search E2E", () => {
  test("renders initial Natural presets, loading indicator, VSM results, highlights, and Goodreads link", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await gotoHome(page);

    await expect(
      page.getByRole("heading", { name: "Pencarian Perpustakaan Digital" }),
    ).toBeVisible();
    await expect(page.getByText("Contoh Natural Query:")).toBeVisible();

    const presetGroup = getPresetGroup(page);
    for (const preset of NATURAL_PRESETS) {
      await expect(
        presetGroup.getByRole("button", { name: preset, exact: true }),
      ).toBeVisible();
    }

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

    await presetGroup
      .getByRole("button", { name: NATURAL_PRESETS[0], exact: true })
      .click();
    await intercepted;

    await expect(page.locator("#search-query")).toHaveValue(NATURAL_PRESETS[0]);
    const loadingButton = page.getByRole("button", { name: "Mencari..." });
    await expect(loadingButton).toBeVisible();
    await expect(loadingButton).toBeDisabled();
    await expect(
      page.getByRole("status").filter({ hasText: "Mencari buku yang relevan..." }),
    ).toBeVisible();

    releaseSearch();
    await continued;
    await page.unroute("**/api/search*");

    const vsmCards = page.locator("ol > li");
    await expect(vsmCards).toHaveCount(10);

    const summary = page.locator("p").filter({ hasText: "Menampilkan" });
    await expect(summary).toContainText(/Menampilkan\s+10\s+dari\s+3\.304\s+buku cocok/);
    await expect(summary).toContainText(/9\.820 buku/);

    const firstCard = vsmCards.first();
    await expect(firstCard).toContainText(/Peringkat #1/);
    await expect(firstCard).toContainText(/ID Buku #7809/);
    await expect(firstCard).toContainText(/Skor Kemiripan:\s*0\.3993/);
    expect(await page.locator("ol mark").count()).toBeGreaterThan(0);

    const goodreadsHref = await firstCard
      .getByRole("link", { name: "Lihat di Goodreads" })
      .getAttribute("href");
    expect(goodreadsHref).toMatch(/^https:\/\//);

    assertCleanConsole(guard);
  });

  test("toggles Top-5/Top-10 and expands/collapses full book description", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await gotoHome(page);
    await runNaturalPreset(page, NATURAL_PRESETS[0]);

    const vsmCards = page.locator("ol > li");
    const summary = page.locator("p").filter({ hasText: "Menampilkan" });

    await page.getByRole("button", { name: "Top-5", exact: true }).click();
    await expect(vsmCards).toHaveCount(5);
    await expect(summary).toContainText(/Menampilkan\s+5\s+dari\s+3\.304\s+buku cocok/);

    await page.getByRole("button", { name: "Top-10", exact: true }).click();
    await expect(vsmCards).toHaveCount(10);

    const firstCard = vsmCards.first();
    const firstDescription = firstCard.locator('p[id^="book-description-"]');
    const collapsedText = await firstDescription.innerText();

    await firstCard.getByRole("button", { name: "Lihat deskripsi lengkap" }).click();
    const collapseButton = firstCard.getByRole("button", {
      name: "Tutup deskripsi lengkap",
    });
    await expect(collapseButton).toBeVisible();
    await expect(collapseButton).toHaveAttribute("aria-expanded", "true");

    const expandedText = await firstDescription.innerText();
    expect(expandedText.length).toBeGreaterThan(collapsedText.length);
    await expect(page.locator("#search-query")).toHaveValue(NATURAL_PRESETS[0]);
    await expect(vsmCards).toHaveCount(10);

    await collapseButton.click();
    const expandButton = firstCard.getByRole("button", {
      name: "Lihat deskripsi lengkap",
    });
    await expect(expandButton).toBeVisible();
    await expect(expandButton).toHaveAttribute("aria-expanded", "false");
    await expect(firstDescription).toHaveText(collapsedText);

    assertCleanConsole(guard);
  });

  test("switches to BM25 and updates ranking, scores, and stem highlights", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await gotoHome(page);
    await runNaturalPreset(page, NATURAL_PRESETS[0]);

    await page.getByRole("button", { name: "BM25 (Okapi)", exact: true }).click();
    await expect(page.getByText("Contoh Natural Query:")).toBeVisible();

    const firstCard = page.locator("ol > li").first();
    await expect(firstCard).toContainText(/ID Buku #284/);
    await expect(firstCard).toContainText(/Skor Kemiripan:\s*17\.0851/);

    const firstMarks = await firstCard.locator("mark").allInnerTexts();
    expect(firstMarks.some((token) => /magic/i.test(token))).toBe(true);

    assertCleanConsole(guard);
  });

  test("switches to Boolean mode, shows implicit AND and Binary Match, and runs Boolean preset", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await gotoHome(page);
    await runNaturalPreset(page, NATURAL_PRESETS[0]);

    await page.getByRole("button", { name: "Boolean Retrieval", exact: true }).click();

    const booleanCards = page.locator("ul > li > article");
    await expect(booleanCards).toHaveCount(5);
    await expect(page.getByText("Contoh Boolean Query:")).toBeVisible();

    const presetGroup = getPresetGroup(page);
    for (const preset of BOOLEAN_PRESETS) {
      await expect(
        presetGroup.getByRole("button", { name: preset, exact: true }),
      ).toBeVisible();
    }

    await expect(page.getByText("Catatan Boolean Retrieval:")).toBeVisible();
    await expect(
      page.getByRole("status").filter({ hasText: "implisit" }),
    ).toBeVisible();
    await expect(
      booleanCards.filter({ hasText: "N/A — Binary Match" }),
    ).toHaveCount(5);
    await expect(booleanCards.filter({ hasText: "Peringkat #" })).toHaveCount(0);

    await presetGroup
      .getByRole("button", { name: BOOLEAN_PRESETS[1], exact: true })
      .click();
    await expect(booleanCards).toHaveCount(10);
    await expect(page.locator("#search-query")).toHaveValue(BOOLEAN_PRESETS[1]);
    await expect(
      page.getByRole("status").filter({ hasText: "implisit" }),
    ).toHaveCount(0);
    await expect(page.locator("p").filter({ hasText: "Menampilkan" })).toContainText(
      /Menampilkan\s+10\s+dari\s+18\s+buku cocok/,
    );

    const booleanMarks = await page.locator("article mark").allInnerTexts();
    expect(booleanMarks.length).toBeGreaterThan(0);
    expect(booleanMarks.some((token) => /^fiction$/i.test(token.trim()))).toBe(false);

    assertCleanConsole(guard);
  });

  test("rejects malformed Boolean syntax with Indonesian validation alert and no retry button", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await gotoHome(page);

    await page.getByRole("button", { name: "Boolean Retrieval", exact: true }).click();
    guard.allowValidation400 = true;

    await page.locator("#search-query").fill("(dystopian AND");
    await page.getByRole("button", { name: "Search", exact: true }).click();

    const alertBox = page.locator("main [role='alert']");
    await expect(alertBox).toBeVisible();
    guard.allowValidation400 = false;

    await expect(alertBox).toContainText(/Query tidak valid/);
    await expect(alertBox).toContainText(/Sintaks Boolean Query tidak valid/);
    await expect(alertBox).toContainText(/Contoh/);
    await expect(page.getByRole("button", { name: "Coba ulang" })).toHaveCount(0);

    assertCleanConsole(guard);
  });

  test("handles blank, stopword-only, Boolean NOT-stopword, and zero-match states cleanly", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await gotoHome(page);

    const queryInput = page.locator("#search-query");
    const searchButton = page.getByRole("button", { name: "Search", exact: true });
    const alertBox = page.locator("main [role='alert']");

    await queryInput.fill("");
    await Promise.all([
      page.waitForResponse(
        (resp) =>
          resp.url().includes("/api/search") &&
          new URL(resp.url()).searchParams.get("q") === "",
      ),
      searchButton.click(),
    ]);
    await expect(
      page.getByRole("status").filter({ hasText: "Query pencarian kosong" }),
    ).toBeVisible();
    await expect(alertBox).toHaveCount(0);
    await expect(page.locator("article")).toHaveCount(0);

    await queryInput.fill("the and of");
    await Promise.all([
      page.waitForResponse(
        (resp) =>
          resp.url().includes("/api/search") &&
          new URL(resp.url()).searchParams.get("q") === "the and of",
      ),
      searchButton.click(),
    ]);
    const stopwordStatus = page
      .getByRole("status")
      .filter({ hasText: "Query kosong setelah normalisasi" });
    await expect(stopwordStatus).toBeVisible();
    await expect(stopwordStatus).toContainText(/normalisasi/i);
    await expect(stopwordStatus).toContainText(/stopword/i);
    await expect(alertBox).toHaveCount(0);
    await expect(page.locator("article")).toHaveCount(0);

    await page.getByRole("button", { name: "Boolean Retrieval", exact: true }).click();
    await queryInput.fill("NOT the");
    await Promise.all([
      page.waitForResponse(
        (resp) =>
          resp.url().includes("/api/search") &&
          new URL(resp.url()).searchParams.get("q") === "NOT the" &&
          new URL(resp.url()).searchParams.get("method") === "boolean",
      ),
      searchButton.click(),
    ]);
    await expect(stopwordStatus).toBeVisible();
    await expect(alertBox).toHaveCount(0);
    await expect(page.locator("article")).toHaveCount(0);

    await page
      .getByRole("button", { name: "VSM (TF-IDF + Cosine)", exact: true })
      .click();
    await queryInput.fill("zzzznonexistent");
    await searchButton.click();

    const zeroMatchStatus = page
      .getByRole("status")
      .filter({ hasText: "Tidak ada buku yang cocok" });
    await expect(zeroMatchStatus).toBeVisible();
    await expect(zeroMatchStatus).toContainText(/zzzznonexistent/);
    await expect(page.locator("p").filter({ hasText: "Menampilkan" })).toContainText(
      /Menampilkan\s+0\s+dari\s+0\s+buku cocok/,
    );
    await expect(alertBox).toHaveCount(0);
    await expect(stopwordStatus).toHaveCount(0);

    assertCleanConsole(guard);
  });

  test("shows Indonesian offline error banner and recovers on retry", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await gotoHome(page);

    guard.allowNetworkError = true;
    await page.route("**/api/search*", (route) => route.abort("connectionrefused"));

    await page.locator("#search-query").fill(NATURAL_PRESETS[0]);
    await page.getByRole("button", { name: "Search", exact: true }).click();

    const alertBox = page.locator("main [role='alert']");
    await expect(alertBox).toBeVisible();
    await expect(alertBox).toContainText(/Backend tidak dapat dijangkau/);

    const retryButton = page.getByRole("button", { name: "Coba ulang" });
    await expect(retryButton).toBeVisible();

    await page.unroute("**/api/search*");
    guard.allowNetworkError = false;
    await retryButton.click();

    const vsmCards = page.locator("ol > li");
    await expect(vsmCards).toHaveCount(10);
    await expect(alertBox).toHaveCount(0);
    await expect(vsmCards.first()).toContainText(/ID Buku #7809/);
    await expect(vsmCards.first()).toContainText(/Peringkat #1/);

    assertCleanConsole(guard);
  });
});
