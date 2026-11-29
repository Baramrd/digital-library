import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { NETWORK_ERROR_MESSAGE, SearchApiError, searchBooks } from "../lib/api";

interface ConsoleGuard {
  allowNetworkError: boolean;
  allowServer500: boolean;
  allowValidation400: boolean;
  pageErrors: string[];
  unexpectedConsoleErrors: string[];
}

function attachErrorGuards(page: Page): ConsoleGuard {
  const guard: ConsoleGuard = {
    allowNetworkError: false,
    allowServer500: false,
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
    if (
      guard.allowServer500 &&
      (text.includes("Failed to load resource") ||
        text.includes("status of 500"))
    ) {
      return;
    }
    if (
      guard.allowValidation400 &&
      (text.includes("Failed to load resource") ||
        text.includes("status of 400"))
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

async function gotoHome(page: Page) {
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(
    page.getByRole("heading", { level: 1, name: "Penelusuran Koleksi Buku" }),
  ).toBeVisible();
}

test.describe("Ticket 12: Edge States, Responsive Breakpoints & WCAG 2.1 A11y", () => {
  test("Slice 1: HTTP 500 & network error replace old results without raw URL or stack leak, recover via Coba lagi and Kembali ke Beranda", async ({
    page,
  }) => {
    expect(NETWORK_ERROR_MESSAGE).not.toMatch(
      /https?:\/\/|localhost|127\.0\.0\.1/i,
    );

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          detail:
            'Traceback (most recent call last): File "main.py", line 42 at http://127.0.0.1:8100/api/search',
        }),
        { status: 500, headers: { "Content-Type": "application/json" } },
      );
    let caughtServerErr: unknown = null;
    try {
      await searchBooks("wizard", "vsm", 10);
    } catch (err) {
      caughtServerErr = err;
    } finally {
      globalThis.fetch = originalFetch;
    }
    expect(caughtServerErr).toBeInstanceOf(SearchApiError);
    expect((caughtServerErr as SearchApiError).kind).toBe("server");
    expect((caughtServerErr as SearchApiError).message).not.toMatch(
      /https?:\/\/|Traceback|main\.py|HTTP 500|127\.0\.0\.1/i,
    );

    const guard = attachErrorGuards(page);
    await gotoHome(page);

    // Run real search with BM25 · Top-5 first so prior results exist
    await page
      .getByRole("button", { name: /Setelan pencarian aktif:/ })
      .click();
    const popover = page.getByRole("dialog", { name: "Setelan pencarian" });
    await popover.getByRole("button", { name: /BM25 \(Okapi\)/ }).click();
    await popover.getByRole("button", { name: "Top-5", exact: true }).click();
    await page.keyboard.press("Escape");

    await page
      .getByRole("button", { name: "wizard magic school fantasy", exact: true })
      .click();
    await expect(page.locator("ol > li")).toHaveCount(5);

    // Trigger HTTP 500 containing raw URL + Python traceback on second search
    guard.allowServer500 = true;
    await page.route("**/api/search*", async (route) => {
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({
          detail:
            'Traceback (most recent call last): File "main.py", line 88\nRuntimeError: http://127.0.0.1:8100/api/search',
        }),
      });
    });

    await page.getByRole("button", { name: "Cari", exact: true }).click();

    const alertBox = page.locator("main [role='alert']");
    await expect(alertBox).toBeVisible();
    await expect(page.locator("ol > li")).toHaveCount(0);
    await expect(alertBox).toHaveCSS(
      "background-color",
      "rgb(253, 242, 242)",
    );
    await expect(alertBox).toHaveCSS("color", "rgb(147, 0, 10)");
    await expect(alertBox).toContainText("Layanan pencarian sedang bermasalah");
    await expect(alertBox).not.toContainText(/127\.0\.0\.1|8100|http:\/\/|Traceback|main\.py|RuntimeError/i);

    // Retry via Coba lagi preserves last query and BM25 · Top-5
    await page.unroute("**/api/search*");
    guard.allowServer500 = false;
    await alertBox.getByRole("button", { name: "Coba lagi" }).click();

    await expect(alertBox).toHaveCount(0);
    await expect(page.locator("ol > li")).toHaveCount(5);
    await expect(
      page.locator("ol > li").first().getByLabel("Peringkat 1"),
    ).toHaveText("#1 · Skor 17.0851");

    // Network abort error -> Kembali ke Beranda resets to Discovery Home preserving BM25 · Top-5
    guard.allowNetworkError = true;
    await page.route("**/api/search*", (route) =>
      route.abort("connectionrefused"),
    );
    await page.getByRole("button", { name: "Cari", exact: true }).click();

    await expect(alertBox).toBeVisible();
    await expect(page.locator("ol > li")).toHaveCount(0);
    await expect(alertBox).toContainText("Gagal terhubung ke layanan pencarian");
    await expect(alertBox).not.toContainText(/127\.0\.0\.1|8100|localhost|http:\/\//i);

    await page.unroute("**/api/search*");
    guard.allowNetworkError = false;

    await alertBox.getByRole("button", { name: "Kembali ke Beranda" }).click();
    await expect(alertBox).toHaveCount(0);
    await expect(
      page.getByRole("heading", { level: 1, name: "Penelusuran Koleksi Buku" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", {
        name: /Setelan pencarian aktif: BM25 \(Okapi\), Top-5/,
      }),
    ).toBeVisible();

    assertCleanConsole(guard);
  });

  test("Slice 2: client-side blank guard with aria-describedby & typing clear, plus 4 #ECE7DD loading skeletons replacing prior results", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await gotoHome(page);

    let searchHitCount = 0;
    page.on("request", (req) => {
      if (req.url().includes("/api/search")) {
        searchHitCount += 1;
      }
    });

    const input = page.getByRole("textbox", {
      name: "Cari buku dalam bahasa Inggris",
    });
    const submitBtn = page.getByRole("button", { name: "Cari", exact: true });

    // 1. Blank/whitespace query -> zero /api/search requests, inline role="status" linked via aria-describedby, refocuses #search-query, clears immediately on typing
    await input.fill("   \t  ");
    await submitBtn.click();

    expect(searchHitCount).toBe(0);
    await expect(input).toBeFocused();

    const describedBy = await input.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    const firstId = describedBy!.split(/\s+/)[0];
    const inlineNotice = page.locator(`[id="${firstId}"]`);
    await expect(inlineNotice).toBeVisible();
    await expect(inlineNotice).toHaveAttribute("role", "status");
    await expect(inlineNotice).toContainText(
      "Masukkan query pencarian dalam bahasa Inggris atau pilih salah satu contoh di bawah.",
    );

    // Typing clears notice immediately
    await input.pressSequentially("w");
    await expect(inlineNotice).toHaveCount(0);

    // 2. Execute initial search so 10 results exist
    await input.fill("wizard magic school fantasy");
    await submitBtn.click();
    await expect(page.locator("ol > li")).toHaveCount(10);

    // 3. Submit second search with delayed response -> immediately replaces prior results with 4 #ECE7DD skeletons & disabled Mencari… button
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

    await input.fill("dystopian totalitarian society surveillance");
    await submitBtn.click();
    await intercepted;

    await expect(
      page.getByRole("heading", { level: 1, name: "Penelusuran Koleksi Buku" }),
    ).toBeHidden();
    await expect(
      page.getByRole("region", { name: "Meja Rekomendasi" }),
    ).toBeHidden();

    const loadingBtn = page.getByRole("button", { name: "Mencari…" });
    await expect(loadingBtn).toBeVisible();
    await expect(loadingBtn).toBeDisabled();

    // Prior results are completely gone during loading
    await expect(page.locator("ol > li")).toHaveCount(0);

    const skeletons = page.locator('[data-slot="result-skeleton"]');
    await expect(skeletons).toHaveCount(4);
    await expect(
      skeletons.first().locator(".teras-skeleton").first(),
    ).toHaveCSS("background-color", "rgb(236, 231, 221)");

    releaseSearch();
    await continued;
    await page.unroute("**/api/search*");

    await expect(skeletons).toHaveCount(0);
    await expect(page.locator("ol > li")).toHaveCount(10);
    await expect(page.locator("ol > li").first()).toContainText(
      "The Origins of Totalitarianism",
    );

    assertCleanConsole(guard);
  });

  test("Slice 3: empty_after_preprocessing (stopwords/digits/punctuation/NOT the) vs zero-match VSM/BM25 and Boolean Cari dengan VSM", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await gotoHome(page);

    const input = page.getByRole("textbox", {
      name: "Cari buku dalam bahasa Inggris",
    });
    const submitBtn = page.getByRole("button", { name: "Cari", exact: true });

    // 1. Stopwords only in VSM -> no summary row, 3 natural recovery chips, Kembali ke Beranda
    await input.fill("the and of");
    await submitBtn.click();

    await expect(
      page.getByRole("heading", { name: "Term tidak tersisa setelah normalisasi" }),
    ).toBeVisible();
    await expect(page.getByText(/Menampilkan\s+0/)).toHaveCount(0);
    const resultsRegion = page.getByRole("region", {
      name: "Hasil pencarian buku",
    });
    await expect(
      resultsRegion.locator('[role="group"][aria-label="Contoh query cepat"] button'),
    ).toHaveCount(3);
    await expect(
      resultsRegion.getByRole("button", { name: "Kembali ke Beranda" }),
    ).toBeVisible();

    // 2. Digits & punctuation only in BM25 -> same archive card, clicking recovery chip recovers
    await page
      .getByRole("button", { name: /Setelan pencarian aktif:/ })
      .click();
    await page
      .getByRole("dialog", { name: "Setelan pencarian" })
      .getByRole("button", { name: /BM25 \(Okapi\)/ })
      .click();
    await page.keyboard.press("Escape");

    await input.fill("12345 !!! ???");
    await submitBtn.click();
    await expect(
      page.getByRole("heading", { name: "Term tidak tersisa setelah normalisasi" }),
    ).toBeVisible();
    await expect(page.getByText(/Menampilkan\s+0/)).toHaveCount(0);

    const recoveryChips = resultsRegion.locator(
      '[role="group"][aria-label="Contoh query cepat"] button',
    );
    await expect(recoveryChips).toHaveCount(3);
    await expect(recoveryChips.first()).toHaveText("wizard magic school fantasy");
    await recoveryChips.first().click();
    await expect(page.locator("ol > li")).toHaveCount(10);

    // 3. Zero-match in BM25/VSM -> keeps summary row, NO VSM<->BM25 switch button, 3 natural chips
    await input.fill("zzzznonexistent");
    await submitBtn.click();

    await expect(
      page.getByText(/Menampilkan\s+0\s+teratas dari\s+0\s+buku relevan\s*·\s*BM25 \(Okapi\)/),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Belum ada buku yang cocok", exact: true }),
    ).toBeVisible();
    await expect(
      resultsRegion.getByRole("button", { name: /VSM|BM25/ }),
    ).toHaveCount(0);
    await expect(recoveryChips).toHaveCount(3);

    // 4. Boolean empty_after_preprocessing ("NOT the") -> 3 Boolean recovery chips, no summary row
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
    await expect(recoveryChips).toHaveCount(3);
    await expect(recoveryChips.first()).toHaveText(
      "(wizard OR magic) AND school AND fantasy",
    );

    // 5. Boolean zero-match WITH implicit_and_used -> keeps summary + implicit AND strip + 3 Boolean chips + Cari dengan VSM
    await input.fill("wizard zzzznonexistent");
    await submitBtn.click();

    await expect(
      page.getByText(/Menampilkan\s+0\s+dari\s+0\s+buku cocok\s*·\s*Boolean \(Binary Match\)/),
    ).toBeVisible();
    await expect(
      page.getByText("Kata yang berurutan tanpa operator otomatis dibaca sebagai AND."),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: "Belum ada buku yang cocok dengan kombinasi logika ini",
      }),
    ).toBeVisible();
    await expect(recoveryChips).toHaveCount(3);

    await page.getByRole("button", { name: "Cari dengan VSM" }).click();

    await expect(
      page.getByRole("button", { name: /Setelan pencarian aktif: VSM \(TF-IDF\)/ }),
    ).toContainText("VSM · Top-10");
    await expect(
      page.getByText("Dialihkan ke VSM (operator logika Boolean diabaikan)."),
    ).toBeVisible();
    await expect(page.locator("ol > li").first()).toBeVisible();

    assertCleanConsole(guard);
  });

  test("Slice 4: reduced-motion disables popover/modal/drawer/skeleton motion, skip link focuses <main>, separate live region & strict role=alert", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);
    await gotoHome(page);

    // 1. Default motion specs: 150ms ease-out (popover/modal), 220ms cubic-bezier(0.22, 1, 0.36, 1) (drawer)
    await page
      .getByRole("button", { name: /Setelan pencarian aktif:/ })
      .click();
    const popoverPanel = page.locator(".teras-popover-panel");
    await expect(popoverPanel).toBeVisible();
    const popoverMotion = await popoverPanel.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        duration: style.animationDuration,
        timing: style.animationTimingFunction,
        enterScale: style.getPropertyValue("--tw-enter-scale").trim(),
        exitScale: style.getPropertyValue("--tw-exit-scale").trim(),
        enterX: style.getPropertyValue("--tw-enter-translate-x").trim(),
        enterY: style.getPropertyValue("--tw-enter-translate-y").trim(),
        exitX: style.getPropertyValue("--tw-exit-translate-x").trim(),
        exitY: style.getPropertyValue("--tw-exit-translate-y").trim(),
      };
    });
    expect(popoverMotion.duration).toBe("0.15s");
    expect(popoverMotion.timing).toBe("ease-out");
    expect(Number(popoverMotion.enterScale)).toBe(0.97);
    expect(Number(popoverMotion.exitScale)).toBe(0.97);
    expect(popoverMotion.enterX).toBe("0");
    expect(popoverMotion.enterY).toBe("0");
    expect(popoverMotion.exitX).toBe("0");
    expect(popoverMotion.exitY).toBe("0");
    await page.keyboard.press("Escape");

    await page
      .getByRole("banner")
      .getByRole("button", { name: "Tentang" })
      .click();
    const modalPanel = page.locator(".teras-modal-panel");
    await expect(modalPanel).toBeVisible();
    const modalMotion = await modalPanel.evaluate((el) => {
      const style = getComputedStyle(el);
      const overlay = document.querySelector('[data-slot="dialog-overlay"]');
      const overlayStyle = overlay ? getComputedStyle(overlay) : null;
      return {
        duration: style.animationDuration,
        timing: style.animationTimingFunction,
        enterX: style.getPropertyValue("--tw-enter-translate-x").trim(),
        enterY: style.getPropertyValue("--tw-enter-translate-y").trim(),
        exitX: style.getPropertyValue("--tw-exit-translate-x").trim(),
        exitY: style.getPropertyValue("--tw-exit-translate-y").trim(),
        overlayDuration: overlayStyle?.animationDuration ?? null,
        overlayTiming: overlayStyle?.animationTimingFunction ?? null,
      };
    });
    expect(modalMotion.duration).toBe("0.15s");
    expect(modalMotion.timing).toBe("ease-out");
    expect(modalMotion.enterX).toBe("0");
    expect(modalMotion.enterY).toBe("0");
    expect(modalMotion.exitX).toBe("0");
    expect(modalMotion.exitY).toBe("0");
    expect(modalMotion.overlayDuration).toBe("0.15s");
    expect(["ease-out", "cubic-bezier(0, 0, 0.2, 1)"]).toContain(
      modalMotion.overlayTiming,
    );
    await page.keyboard.press("Escape");

    await page
      .getByRole("region", { name: "Meja Rekomendasi" })
      .locator('[data-slot="recommendation-card"]')
      .first()
      .click();
    const drawerPanel = page.locator(".teras-drawer-panel");
    await expect(drawerPanel).toBeVisible();
    const drawerMotion = await drawerPanel.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        duration: style.transitionDuration,
        timing: style.transitionTimingFunction,
      };
    });
    expect(drawerMotion.duration).toContain("0.22s");
    expect(drawerMotion.timing).toContain("cubic-bezier(0.22, 1, 0.36, 1)");
    await page.keyboard.press("Escape");

    // 2. Reduced motion disables animations & transitions across popover, modal+overlay, drawer+backdrop, and skeletons
    await page.emulateMedia({ reducedMotion: "reduce" });

    await page
      .getByRole("button", { name: /Setelan pencarian aktif:/ })
      .click();
    await expect(popoverPanel).toBeVisible();
    const reducedPopover = await popoverPanel.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        animationName: style.animationName,
        transitionProperty: style.transitionProperty,
      };
    });
    expect(reducedPopover.animationName).toBe("none");
    expect(reducedPopover.transitionProperty).toBe("none");
    await page.keyboard.press("Escape");

    await page
      .getByRole("banner")
      .getByRole("button", { name: "Tentang" })
      .click();
    await expect(modalPanel).toBeVisible();
    const reducedModal = await modalPanel.evaluate((el) => {
      const panelStyle = getComputedStyle(el);
      const overlay = document.querySelector('[data-slot="dialog-overlay"]');
      const overlayStyle = overlay ? getComputedStyle(overlay) : null;
      return {
        panelAnim: panelStyle.animationName,
        overlayAnim: overlayStyle?.animationName ?? null,
      };
    });
    expect(reducedModal.panelAnim).toBe("none");
    expect(reducedModal.overlayAnim).toBe("none");
    await page.keyboard.press("Escape");

    await page
      .getByRole("region", { name: "Meja Rekomendasi" })
      .locator('[data-slot="recommendation-card"]')
      .first()
      .click();
    await expect(drawerPanel).toBeVisible();
    const reducedDrawer = await drawerPanel.evaluate((el) => {
      const panelStyle = getComputedStyle(el);
      const backdrop = document.querySelector(".teras-drawer-backdrop");
      const backdropStyle = backdrop ? getComputedStyle(backdrop) : null;
      return {
        panelProp: panelStyle.transitionProperty,
        panelDur: panelStyle.transitionDuration,
        backdropProp: backdropStyle?.transitionProperty ?? null,
      };
    });
    expect(reducedDrawer.panelProp).toBe("none");
    expect(reducedDrawer.panelDur).toBe("0s");
    expect(reducedDrawer.backdropProp).toBe("none");
    await page.keyboard.press("Escape");

    // 3. Skip link "Langsung ke konten utama" focuses <main id="main-content" tabIndex={-1}>
    await page.goto("/", { waitUntil: "networkidle" });
    await page.keyboard.press("Tab");
    const skipLink = page.getByRole("link", {
      name: "Langsung ke konten utama",
    });
    await expect(skipLink).toBeFocused();
    await expect(skipLink).toBeVisible();
    const skipBox = await skipLink.boundingBox();
    expect(skipBox).not.toBeNull();
    expect(skipBox!.x).toBeGreaterThanOrEqual(0);
    expect(skipBox!.y).toBeGreaterThanOrEqual(0);

    await page.keyboard.press("Enter");
    const main = page.locator("main#main-content");
    await expect(main).toHaveAttribute("tabindex", "-1");
    await expect(main).toBeFocused();

    // 4. Separate polite live region outside <ol>/<ul> + reduced-motion skeleton + strict role="alert" boundary
    const liveRegion = page.locator(
      '[role="status"][aria-live="polite"][aria-atomic="true"]',
    );
    await expect(liveRegion).toHaveCount(1);
    expect(
      await liveRegion.evaluate((el) => el.closest("ol, ul") === null),
    ).toBe(true);

    // Blank query -> no role="alert" in app
    await page.getByRole("button", { name: "Cari", exact: true }).click();
    await expect(page.locator("main [role='alert']")).toHaveCount(0);

    // Delayed search -> reduced-motion skeleton & live announcement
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

    await page
      .getByRole("button", { name: "wizard magic school fantasy", exact: true })
      .click();
    await intercepted;

    await expect(liveRegion).toHaveText("Sedang mencari buku di koleksi.");
    const skeletonAnim = await page
      .locator(".teras-skeleton")
      .first()
      .evaluate((el) => getComputedStyle(el).animationName);
    expect(skeletonAnim).toBe("none");

    releaseSearch();
    await continued;
    await page.unroute("**/api/search*");

    await expect(liveRegion).toContainText(
      /Menampilkan 10 teratas dari 3\.304 buku relevan/,
    );
    expect(
      await liveRegion.evaluate((el) => el.closest("ol, ul") === null),
    ).toBe(true);
    await expect(page.locator("main [role='alert']")).toHaveCount(0);

    assertCleanConsole(guard);
  });

  test("Slice 5: responsive breakpoints (<640px mobile 2-row bar + card layout + >=44px targets + Bottom Sheet, 640-1023px tablet scroll-snap, >=1024px 5-col grid)", async ({
    page,
  }) => {
    const guard = attachErrorGuards(page);

    const expectMinTouchTarget = async (
      locator: ReturnType<Page["locator"]>,
      minWidth = 44,
      minHeight = 44,
    ) => {
      await expect(async () => {
        const box = await locator.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.width).toBeGreaterThanOrEqual(minWidth);
        expect(box!.height).toBeGreaterThanOrEqual(minHeight);
      }).toPass();
    };

    // 1. Mobile 390x844 (< 640px)
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoHome(page);

    const header = page.getByRole("banner");
    await expect(header.getByText(/Katalog\s+[\d.]+\s+Buku/i)).toHaveCount(0);
    await expectMinTouchTarget(header.getByRole("button", { name: "TerasBuku" }));
    await expectMinTouchTarget(header.getByRole("button", { name: "Beranda" }));
    await expectMinTouchTarget(header.getByRole("button", { name: "Tentang" }));

    await header.getByRole("button", { name: "Tentang" }).click();
    const aboutDialog = page.getByRole("dialog", { name: "Tentang TerasBuku" });
    await expect(aboutDialog).toBeVisible();
    await expectMinTouchTarget(aboutDialog.getByRole("button", { name: "Tutup" }));
    await page.keyboard.press("Escape");
    await expect(aboutDialog).toBeHidden();

    // 2-row SearchBar: input above, popover trigger left + Cari right below
    const input = page.getByRole("textbox", {
      name: "Cari buku dalam bahasa Inggris",
    });
    const trigger = page.getByRole("button", {
      name: /Setelan pencarian aktif:/,
    });
    const submitBtn = page.getByRole("button", { name: "Cari", exact: true });

    const inputBox = await input.boundingBox();
    const triggerBox = await trigger.boundingBox();
    const submitBox = await submitBtn.boundingBox();
    expect(inputBox).not.toBeNull();
    expect(triggerBox).not.toBeNull();
    expect(submitBox).not.toBeNull();

    expect(inputBox!.y + inputBox!.height).toBeLessThanOrEqual(triggerBox!.y + 2);
    expect(triggerBox!.x).toBeLessThan(submitBox!.x);
    expect(Math.abs(triggerBox!.y - submitBox!.y)).toBeLessThan(10);
    await expectMinTouchTarget(trigger);
    await expectMinTouchTarget(submitBtn);

    // Popover toggles >= 44px and zero overflow when open on mobile
    await trigger.click();
    const popover = page.getByRole("dialog", { name: "Setelan pencarian" });
    await expect(popover).toBeVisible();
    await expectMinTouchTarget(
      popover.getByRole("button", { name: /BM25 \(Okapi\)/ }),
    );
    await expectMinTouchTarget(
      popover.getByRole("button", { name: "Top-5", exact: true }),
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      ),
    ).toBe(false);
    await page.keyboard.press("Escape");

    // Clear × button >= 44x44 & QuickTopicChips >= 44px height
    await input.fill("wizard");
    await expectMinTouchTarget(page.getByRole("button", { name: "Hapus query" }));
    await expectMinTouchTarget(
      page.getByRole("button", {
        name: "wizard magic school fantasy",
        exact: true,
      }),
    );

    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      ),
    ).toBe(false);

    // Mobile ResultCard layout: IR pill top row, sm cover beside title/author/rating, action targets >= 44px
    await page
      .getByRole("button", { name: "wizard magic school fantasy", exact: true })
      .click();
    const firstCard = page.locator("ol > li > article").first();
    await expect(firstCard).toBeVisible();

    const pillBox = await firstCard.getByLabel("Peringkat 1").boundingBox();
    const coverBox = await firstCard
      .locator('[data-slot="clothbound-cover"]:visible')
      .boundingBox();
    const titleBox = await firstCard.locator("h3").boundingBox();
    expect(pillBox).not.toBeNull();
    expect(coverBox).not.toBeNull();
    expect(titleBox).not.toBeNull();

    expect(pillBox!.y + pillBox!.height).toBeLessThan(coverBox!.y);
    expect(Math.round(coverBox!.width)).toBe(80);
    expect(titleBox!.x).toBeGreaterThanOrEqual(
      coverBox!.x + coverBox!.width - 1,
    );

    const detailBtn = firstCard.getByRole("button", {
      name: "Lihat detail",
      exact: true,
    });
    const goodreadsLink = firstCard.getByRole("link", {
      name: "Buka di Goodreads",
    });
    await expectMinTouchTarget(detailBtn);
    await expectMinTouchTarget(goodreadsLink);

    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      ),
    ).toBe(false);

    // Bottom Sheet on mobile < 640px
    await detailBtn.click();
    const drawer = page.getByRole("dialog");
    await expect(drawer).toBeVisible();
    await expect(async () => {
      const box = await drawer.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBe(390);
      expect(Math.round(box!.y + box!.height)).toBe(844);
    }).toPass();
    await expectMinTouchTarget(drawer.getByRole("button", { name: "Tutup" }));
    await expectMinTouchTarget(
      drawer.getByRole("button", { name: "Berikutnya" }),
    );
    await expectMinTouchTarget(
      drawer.getByRole("link", { name: "Buka di Goodreads" }),
    );

    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      ),
    ).toBe(false);
    await page.keyboard.press("Escape");

    // Return to Discovery Home for Tablet & Desktop Meja Rekomendasi checks
    await page.getByRole("button", { name: "Beranda", exact: true }).click();
    await expect(
      page.getByRole("region", { name: "Meja Rekomendasi" }),
    ).toBeVisible();

    // 2. Tablet 768x1024 (640px-1023px): header remains clean without badge, horizontal scroll-snap on Meja Rekomendasi
    await page.setViewportSize({ width: 768, height: 1024 });
    await expect(header.getByText(/Katalog\s+[\d.]+\s+Buku/i)).toHaveCount(0);

    const shelf = page.getByRole("region", { name: "Meja Rekomendasi" });
    const shelfCards = shelf.locator('[data-slot="recommendation-card"]');
    await expect(shelfCards).toHaveCount(5);

    const tabletShelfMetrics = await shelfCards.first().evaluate((card) => {
      const track = card.parentElement!;
      const trackStyle = getComputedStyle(track);
      const cover = card.querySelector('[data-slot="clothbound-cover"]')!;
      return {
        display: trackStyle.display,
        scrollSnapType: trackStyle.scrollSnapType,
        scrollWidth: track.scrollWidth,
        clientWidth: track.clientWidth,
        cardWidth: card.getBoundingClientRect().width,
        coverWidth: cover.getBoundingClientRect().width,
      };
    });
    expect(tabletShelfMetrics.display).toBe("flex");
    expect(tabletShelfMetrics.scrollSnapType).toContain("x");
    expect(tabletShelfMetrics.scrollWidth).toBeGreaterThan(
      tabletShelfMetrics.clientWidth,
    );
    expect(Math.round(tabletShelfMetrics.cardWidth)).toBe(168);
    expect(tabletShelfMetrics.coverWidth).toBeGreaterThanOrEqual(140);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      ),
    ).toBe(false);

    // 3. Desktop 1280x900 (>= 1024px): 5-column grid on Meja Rekomendasi
    await page.setViewportSize({ width: 1280, height: 900 });
    const desktopShelfMetrics = await shelfCards.first().evaluate((card) => {
      const track = card.parentElement!;
      const trackStyle = getComputedStyle(track);
      const cards = Array.from(track.children);
      const ys = cards.map((c) => Math.round(c.getBoundingClientRect().y));
      const cover = card.querySelector('[data-slot="clothbound-cover"]')!;
      return {
        display: trackStyle.display,
        colCount: trackStyle.gridTemplateColumns.trim().split(/\s+/).length,
        scrollWidth: track.scrollWidth,
        clientWidth: track.clientWidth,
        ys,
        coverWidth: cover.getBoundingClientRect().width,
      };
    });
    expect(desktopShelfMetrics.display).toBe("grid");
    expect(desktopShelfMetrics.colCount).toBe(5);
    expect(desktopShelfMetrics.scrollWidth).toBeLessThanOrEqual(
      desktopShelfMetrics.clientWidth + 1,
    );
    expect(new Set(desktopShelfMetrics.ys).size).toBe(1);
    expect(desktopShelfMetrics.coverWidth).toBeGreaterThanOrEqual(170);

    assertCleanConsole(guard);
  });
});
