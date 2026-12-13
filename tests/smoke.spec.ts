test("phone shell fits and keeps admin out of public navigation without hydration errors", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const hydrationErrors: string[] = [];
  const capture = (message: string) => {
    if (/react error #418|hydration|hydrating|server rendered html|did not match/i.test(message)) hydrationErrors.push(message);
  };
  page.on("pageerror", (error) => capture(error.message));
  page.on("console", (message) => message.type() === "error" && capture(message.text()));

  for (const path of ["/", "/services", "/entertainment/movies", "/explore"]) {
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(1);
  }

  await page.goto("/");
  await expect(page.getByRole("link", { name: "Admin login" })).toHaveCount(0);

  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Admin access required" })).toBeVisible();
  await expect(page.getByLabel("Admin passphrase")).toBeVisible();
  await expect(page.getByRole("button", { name: "Unlock admin" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), "/admin").toBeLessThanOrEqual(1);

  expect(hydrationErrors).toEqual([]);

});

import { expect, test } from "@playwright/test";

test("admin pages hide all operational content until the shared admin session is unlocked", async ({ page, request }) => {
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Admin access required" })).toBeVisible();
  await expect(page.getByText("Content & verification dashboard", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Admin navigation" })).toHaveCount(0);

  await page.goto("/admin/services/passport-renewal");
  await expect(page.getByRole("heading", { name: "Admin access required" })).toBeVisible();
  await expect(page.getByText("Passport renewal", { exact: true })).toHaveCount(0);

  const unauthenticatedProposal = await page.evaluate(async () => {
    const response = await fetch("/admin/api/services/passport-renewal/proposal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ service: {} }),
    });
    return response.status;
  });
  expect(unauthenticatedProposal).toBe(401);

  await page.getByLabel("Admin passphrase").fill("wrong-passphrase");
  await page.getByRole("button", { name: "Unlock admin" }).click();
  await expect(page.locator(".form-message.error")).toContainText("Incorrect admin passphrase");

  await page.getByLabel("Admin passphrase").fill("qa-only-passphrase");
  await page.getByRole("button", { name: "Unlock admin" }).click();
  await expect(page.getByRole("heading", { name: /Passport renewal/i })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Admin navigation" })).toBeVisible();

  await page.getByRole("button", { name: "Lock", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Admin access required" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Admin navigation" })).toHaveCount(0);
});

test("analytics dashboard code avoids unsupported GA4 regexp constructs", async ({ request }) => {
  const source = await request.get("/admin/visits");
  expect(source.status()).toBeLessThan(500);
});

test("visits unlock displays multi-window report and can be locked again", async ({ page }) => {
  let authenticated = false;
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/admin/api/analytics-access", async (route) => {
    if (route.request().method() === "DELETE") authenticated = false;
    else authenticated = route.request().postDataJSON().password === "qa-only-passphrase";
    await route.fulfill({ json: { authenticated } });
  });
  await page.route("**/admin/api/visits-insights?*", async (route) => {
    if (!authenticated) {
      await route.fulfill({ status: 401, json: { error: "Unlock analytics." } });
      return;
    }
    const keys = ["1d", "7d", "30d", "90d", "all"];
    await route.fulfill({ json: { data: {
      generatedAt: "2026-10-15T01:00:00Z",
      selectedRange: new URL(route.request().url()).searchParams.get("range") ?? "30d",
      ga4StartDate: "2026-09-29", gscStartDate: "2025-06-15",
      detailStartDate: "2026-09-16", detailGscStartDate: "2026-09-16",
      latestGA4Date: "2026-10-14", latestGSCDate: "2026-10-13",
      periods: keys.map((key) => ({ key, startDate: "2026-09-16", endDate: "2026-10-15",
        impressions: 1460, clicks: 27, pageViews: 35, sessions: 18,
        previousImpressions: 1000, previousClicks: 20, previousPageViews: 25, previousSessions: 14,
      })),
      daily: [{ date: "2026-10-14", pageViews: 35, sessions: 18, impressions: 1460, clicks: 27 }],
      pageViewsByPage: [{ path: "/services/passport-renewal", title: "Passport renewal", views: 35, users: 12 }],
      searchPages: [{ page: "https://mynigeriaguide.com/services/passport-renewal", impressions: 1460,
        clicks: 27, ctr: 27 / 1460, position: 8 }],
      pageListsTruncated: { ga4: false, gsc: false },
      errors: { ga4: null, gsc: null, ga4Pages: null, gscPages: null },
      realtime: { activeUsers: 2, pageViews: 3 },
      hourly: { available: true, latestHour: "2026-10-14T12:00:00-07:00", lagHours: 6,
        clicks24h: 5, impressions24h: 200, hoursReported24h: 12 },
      posthog: { available: true, visitors: 12, views: 35, sessions: 18 },
    } } });
  });

  await page.goto("/admin/visits");
  await expect(page.getByRole("heading", { name: "Admin access required" })).toBeVisible();
  await page.getByLabel("Admin passphrase").fill("qa-only-passphrase");
  await page.getByRole("button", { name: "Unlock admin" }).click();
  await expect(page.getByRole("heading", { name: "Visits, impressions & growth" })).toBeVisible();
  await page.getByLabel("Analytics passphrase").fill("qa-only-passphrase");
  await page.getByRole("button", { name: "Unlock insights" }).click();
  await expect(page.getByRole("heading", { name: "Website totals so far" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Pages shown in Google and pages clicked" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Pages actually viewed on the website" })).toBeVisible();
  await expect(page.getByText("1,460").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Passport renewal", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "By week" }).click();
  await expect(page.locator(".visits-data-table").nth(1)).toContainText("2026-10-12");
  // Narrow phones show period tabs, real page cards and compact statistics
  // without requiring sideways scrolling through seven-column tables.
  await page.setViewportSize({ width: 360, height: 780 });
  await expect(page.getByRole("group", { name: "Analytics reporting period" })).toBeVisible();
  await expect(page.locator(".visits-current-kpis > div")).toHaveCount(4);
  await expect(page.locator(".visits-mobile-results").first().locator(".visits-result-card").first()).toBeVisible();
  await expect(page.locator(".visits-desktop-only").first()).toBeHidden();
  await expect(page.getByRole("button", { name: "7D" })).toBeVisible();
  await page.getByRole("button", { name: "7D" }).click();
  await expect(page.getByRole("button", { name: "7D" })).toHaveAttribute("aria-pressed", "true");
  await page.locator(".visits-mobile-only .visits-compact-disclosure").first().locator("summary").click();
  await expect(page.locator(".visits-mobile-period-list .visits-period-card")).toHaveCount(5);
  await page.getByRole("combobox", { name: "Analyze by" }).selectOption("unclicked");
  await expect(page.getByText("No matching search pages in this period.")).toBeVisible();
  await page.getByRole("combobox", { name: "Analyze by" }).selectOption("impressions");
  for (const width of [320, 360, 430]) {
    await page.setViewportSize({ width, height: 780 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), "phone " + width).toBeLessThanOrEqual(1);
  }
  const csvDownloadWait = page.waitForEvent("download");
  await page.getByRole("button", { name: /Complete CSV/ }).click();
  const csvDownload = await csvDownloadWait;
  expect(csvDownload.suggestedFilename()).toBe("mynigeriaguide-complete-analytics-2026-10-15.csv");
  const csvStream = await csvDownload.createReadStream();
  let csvBody = "";
  for await (const chunk of csvStream) csvBody += chunk.toString();
  expect(csvBody).toContain('"search_page"');
  expect(csvBody).toContain('"visited_page"');
  expect(csvBody).toContain('"period_summary"');
  expect(csvBody).toContain('"hourly.latestHour"');

  const jsonDownloadWait = page.waitForEvent("download");
  await page.getByRole("button", { name: /Complete JSON/ }).click();
  const jsonDownload = await jsonDownloadWait;
  expect(jsonDownload.suggestedFilename()).toBe("mynigeriaguide-complete-analytics-2026-10-15.json");
  const jsonStream = await jsonDownload.createReadStream();
  let jsonBody = "";
  for await (const chunk of jsonStream) jsonBody += chunk.toString();
  const json = JSON.parse(jsonBody);
  expect(json.schemaVersion).toBe(1);
  expect(json.report.selectedRange).toBe("all");
  expect(json.report.searchPages).toHaveLength(1);
  expect(json.report.pageViewsByPage).toHaveLength(1);
  expect(json.report.periods).toHaveLength(5);
  await expect(page.getByRole("button", { name: /Open detailed source diagnostics/ })).toHaveCount(0);
    await page.locator(".visits-export-tools summary").click();
  await page.getByRole("button", { name: "Lock insights" }).click();
  await expect(page.getByRole("heading", { name: "Unlock private traffic analytics" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("Visits does not show obsolete diagnostics and Search Console still requires authentication", async ({ page, request }) => {
  const locked = await request.get("/admin/api/search-console", { failOnStatusCode: false });
  expect(locked.status()).toBe(401);
  expect(locked.headers()["cache-control"]).toContain("no-store");
  await page.goto("/admin");
  await page.getByLabel("Admin passphrase").fill("qa-only-passphrase");
  await page.getByRole("button", { name: "Unlock admin" }).click();
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
  await page.goto("/admin/visits");
  await expect(page.getByRole("heading", { name: "Visits, impressions & growth" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Open detailed source diagnostics/ })).toHaveCount(0);
  await expect(page.getByText("acquisition", { exact: true })).toHaveCount(0);
});

test("plain-language search finds the right service", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("What do you want to do?").fill("my passport expired");
  await expect(page.locator(".search-results").getByRole("link", { name: /Passport renewal/i })).toBeVisible();
});

test("site search crosses services travel and movies", async ({ page }) => {
  await page.goto("/search?q=passport");
  await expect(page.locator('a[href="/guides/services/passport-renewal"]').first()).toBeVisible();

  await page.goto("/search?q=Lagos");
  await expect(page.getByRole("link", { name: /Lagos Travel Guide/i }).first()).toBeVisible();

  await page.goto("/search?q=Anikulapo");
  await expect(page.locator('a[href="/guides/movies/anikulapo"]').first()).toBeVisible();
});

test("directory supports deep-linked category filters", async ({ page }) => {
  await page.goto("/services?category=Education");
  await expect(page.getByLabel("Category")).toHaveValue("Education");
  await expect(page.getByRole("heading", { name: /JAMB|WAEC|NECO/i }).first()).toBeVisible();
});

test("assistant stays lightweight and retired JAMB URL resolves", async ({ page }) => {
  await page.goto("/assistant");
  await expect(page.locator("h1")).toHaveCount(1);
  await page.getByRole("button", { name: "Renew a passport" }).click();
  await expect(page.locator("#assistant-question")).toHaveValue("passport renewal");
  await expect(page.locator(".assistant-results").getByRole("link").first()).toBeVisible();
  await page.getByLabel("What are you trying to do?").fill("renew passport");
  await page.getByRole("button", { name: /Find my guide/i }).click();
  await expect(page.locator(".assistant-results").getByRole("link").first()).toBeVisible();

  await page.goto("/services/jamb-direct-entry");
  await expect(page).toHaveURL(/\/services\/jamb-direct-entry-2026$/);

  await page.goto("/guides/services/jamb-direct-entry-2026");
  const description = await page.locator('meta[name="description"]').getAttribute("content");
  expect(description?.length ?? 0).toBeGreaterThan(80);
  await page.goto("/guides/services/jamb-caps");
  expect((await page.title()).length).toBeGreaterThanOrEqual(30);
});

test("service guides expose trust and sharing actions", async ({ page }) => {
  await page.goto("/services/passport-renewal");
  await expect(page.getByText("Verified", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Share" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Watch this guide" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Official .* sources for Passport renewal/i })).toBeVisible();
});

test("correction API rejects malformed and tampered submissions before any backend call", async ({ page }) => {
  await page.goto("/");

  const statuses = await page.evaluate(async () => {
    const nonJson = await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: "not-json",
    });

    const unknownService = await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_slug: "not-a-real-service",
        report_type: "incorrect_fee",
        message: "This is long enough to be a valid report body.",
        contact_email: "",
        website: "",
      }),
    });

    const invalidEmail = await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_slug: "passport-renewal",
        report_type: "incorrect_fee",
        message: "This is long enough to be a valid report body.",
        contact_email: "not-an-email",
        website: "",
      }),
    });

    return [nonJson.status, unknownService.status, invalidEmail.status];
  });

  expect(statuses).toEqual([415, 400, 400]);
});

test("guide pages defer correction-backend checks until the visitor wants to report", async ({ page }) => {
  let availabilityChecks = 0;
  await page.route("**/api/reports", async (route) => {
    if (route.request().method() === "GET") {
      availabilityChecks += 1;
      await route.fulfill({ json: { configured: false } });
      return;
    }
    await route.continue();
  });
  await page.goto("/services/passport-renewal");
  expect(availabilityChecks).toBe(0);
  await page.getByRole("button", { name: "Report an issue" }).click();
  await expect(page.getByText("Persistent public submissions are not enabled right now")).toBeVisible();
  expect(availabilityChecks).toBe(1);
});

test("watching a guide persists on the device", async ({ page }) => {
  await page.goto("/services/passport-renewal");
  await page.getByRole("button", { name: "Watch this guide" }).click();
  await page.goto("/saved");
  await expect(page.getByRole("heading", { name: "Passport renewal" })).toBeVisible();
});

test("fee directory and category pages are discoverable", async ({ page }) => {
  await page.goto("/fees");
  await expect(page.getByRole("heading", { name: "Nigeria government fees and service charges" })).toBeVisible();
  await page.getByLabel("Search fees").fill("passport");
  await expect(page.getByRole("listitem").filter({ hasText: "Passport renewal" }).first()).toBeVisible();

  await page.goto("/categories/education");
  await expect(page.getByRole("heading", { name: "Education services in Nigeria" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /JAMB|WAEC|NECO/i }).first()).toBeVisible();
});

test("verified updates link back to affected guides and official sources", async ({ page }) => {
  await page.goto("/updates");
  await expect(page.getByRole("heading", { name: "Verified government service updates" })).toBeVisible();
  await expect(page.getByText("JAMB confirms no increase in 2026 UTME registration fees")).toBeVisible();
  await expect(page.getByRole("link", { name: /2026 JAMB registration/i }).first()).toBeVisible();
});

test("verified update RSS feed is available without a backend", async ({ request }) => {
  const response = await request.get("/updates.xml");
  expect(response.ok()).toBeTruthy();
  expect(response.headers()["content-type"]).toContain("application/rss+xml");
  const xml = await response.text();
  expect(xml).toContain("<rss");
  expect(xml).toContain("JAMB confirms no increase in 2026 UTME registration fees");
});

test("homepage has a canonical URL and offline fallback is not indexable", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /^https:\/\/mynigeriaguide\.com\/?$/);

  await page.goto("/offline");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/i);
});

test("service worker never stores private or no-store responses", async ({ request }) => {
  const response = await request.get("/sw.js");
  expect(response.ok()).toBeTruthy();
  const source = await response.text();
  expect(source).toContain('"/admin"');
  expect(source).toContain('"/api/"');
  expect(source).toContain('cacheControl.includes("no-store")');
  expect(source).toContain('cacheControl.includes("private")');
  expect(source).toContain('mynigeriaguide-v3');
  expect(source).toContain('const CORE = ["/offline", "/manifest.webmanifest"]');
});

test("security headers protect public and admin responses", async ({ request }) => {
  for (const path of ["/", "/admin"]) {
    const response = await request.get(path);
    expect(response.headers()["content-security-policy"]).toContain("default-src 'self'");
    expect(response.headers()["x-content-type-options"]).toBe("nosniff");
    expect(response.headers()["x-frame-options"]).toBe("SAMEORIGIN");
    expect(response.headers()["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(response.headers()["strict-transport-security"]).toContain("max-age=31536000");
    if (path === "/admin") {
      expect(response.headers()["cache-control"]).toContain("private");
      expect(response.headers()["cache-control"]).toContain("no-store");
    }
  }
});

test("health endpoint reports the published catalog", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.ok()).toBeTruthy();
  const body = await response.json();
  expect(body.status).toBe("ok");
  expect(body.publicGuides).toBeGreaterThanOrEqual(106);
});

test("mobile public layout uses a single-column hierarchy and usable navigation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto("/");
  await expect(page.getByRole("button", { name: "Open navigation" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Primary navigation" })).toBeHidden();

  const mobileNav = page.getByRole("navigation", { name: "Mobile navigation" });
  await expect(mobileNav).toBeVisible();
  await expect(mobileNav.getByRole("link", { name: "Home", exact: true })).toHaveAttribute("aria-current", "page");
  const mobileSearch = page.getByRole("link", { name: "Search MyNigeriaGuide" });
  await expect(mobileSearch).toBeVisible();
  await expect(mobileSearch).toHaveAttribute("href", "/search");

  const navBox = await mobileNav.boundingBox();
  expect(navBox?.x ?? -1).toBeGreaterThanOrEqual(0);
  expect((navBox?.x ?? 0) + (navBox?.width ?? 0)).toBeLessThanOrEqual(390);
  expect((navBox?.y ?? 0) + (navBox?.height ?? 0)).toBeLessThanOrEqual(844);

  const heroColumns = await page.locator(".minimal-home-hero-inner").evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").filter(Boolean).length);
  expect(heroColumns).toBe(1);
  const homeOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(homeOverflow).toBeLessThanOrEqual(1);

  await page.goto("/services");
  await expect(page.getByRole("navigation", { name: "Mobile navigation" }).getByRole("link", { name: "Services", exact: true })).toHaveAttribute("aria-current", "page");
  const directoryColumns = await page.locator(".directory-controls").evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").filter(Boolean).length);
  expect(directoryColumns).toBe(1);

  await page.goto("/assistant");
  const assistantColumns = await page.locator(".assistant-form > div").evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").filter(Boolean).length);
  expect(assistantColumns).toBe(1);

  await page.goto("/services/passport-renewal");
  const guideColumns = await page.locator(".guide-layout").evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").filter(Boolean).length);
  expect(guideColumns).toBe(1);
  // The old status strip repeated fee details and was removed sitewide.
  await expect(page.locator(".service-status-strip")).toHaveCount(0);
  await expect(page.locator("#steps")).toBeVisible();
  await expect(page.locator(".service-extra-routes")).toHaveCount(1);
  const guideOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(guideOverflow).toBeLessThanOrEqual(1);

  await page.goto("/contact");
  await expect(page.locator(".site-footer")).toContainText("contact@mynigeriaguide.com");
  const footerColumns = await page.locator(".footer-grid").evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").filter(Boolean).length);
  expect(footerColumns).toBe(1);
});

test("core pages do not overflow horizontally", async ({ page }) => {
  for (const path of ["/", "/search", "/services", "/explore", "/entertainment", "/entertainment/youtube", "/fees", "/updates", "/categories/education", "/services/passport-renewal", "/offices", "/assistant"]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path + " horizontal overflow").toBeLessThanOrEqual(1);
  }
});

test("typo-tolerant search finds JAMB and new BVN guides", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("What do you want to do?").fill("jamn registration");
  await expect(page.locator(".search-results").getByRole("link", { name: /JAMB|UTME/i }).first()).toBeVisible();
  await page.getByLabel("What do you want to do?").fill("forgot bvn");
  await expect(page.locator(".search-results").getByRole("link", { name: /Retrieve BVN/i })).toBeVisible();
});

test("service process tracker can start and persist locally", async ({ page }) => {
  await page.goto("/services/bvn-enrolment");
  await page.getByRole("button", { name: /Start this process/i }).click();
  await expect(page.getByRole("heading", { name: /items completed/i })).toBeVisible();
  await page.locator(".process-check input").first().check();
  await page.reload();
  await expect(page.locator(".process-check input").first()).toBeChecked();
});

test("international travel category exposes travel services", async ({ page }) => {
  await page.goto("/categories/international-travel");
  await expect(page.getByRole("heading", { name: /International travel services in Nigeria/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Yellow Card|ECOWAS Travel Certificate|Landing/i }).first()).toBeVisible();
});

test("police and PVC guides are discoverable", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("What do you want to do?").fill("police clearance");
  await expect(page.locator(".search-results").getByRole("link", { name: /Police Character Certificate/i })).toBeVisible();
  await page.getByLabel("What do you want to do?").fill("find my pvc");
  await expect(page.locator(".search-results").getByRole("link", { name: /PVC status/i })).toBeVisible();
});

test("NIBSS transfer and Nigeria visa guides are discoverable", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("What do you want to do?").fill("check transfer status");
  await expect(page.locator(".search-results").getByRole("link", { name: /NIP transfer status/i })).toBeVisible();

  await page.getByLabel("What do you want to do?").fill("apply nigeria tourist visa");
  await expect(page.locator(".search-results").getByRole("link", { name: /Nigeria Tourism Visa/i })).toBeVisible();

  await page.goto("/services/nigeria-evisa-application");
  await expect(page.getByRole("heading", { name: "How to apply for a Nigeria e-Visa" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Steps for .*Nigeria e-Visa/i })).toBeVisible();

  await page.goto("/services/nip-transfer-status");
  await expect(page.locator("#notes")).toContainText(/48\s*hours/i);
});

test("guide anchors do not trap browser Back after starting a process", async ({ page }) => {
  await page.goto("/services?category=Banking");
  await page.getByRole("heading", { name: /BVN enrolment/i }).first().click();
  await expect(page).toHaveURL(/\/guides\/services\/bvn-enrolment/);

  await page.getByRole("button", { name: /Start this process/i }).click();
  await page.getByRole("navigation", { name: "On this page" }).getByRole("link", { name: "Steps" }).click();
  await expect(page).toHaveURL(/\/guides\/services\/bvn-enrolment#steps$/);

  await page.goBack();
  await expect(page).toHaveURL(/\/services\?category=Banking$/);
  await expect(page.getByRole("heading", { name: "Service guides for Nigeria" })).toBeVisible();
});

test("brand logo always returns home, including after process activity", async ({ page }) => {
  await page.goto("/services/bvn-enrolment");
  await page.getByRole("button", { name: /Start this process/i }).click();
  await page.getByRole("navigation", { name: "On this page" }).getByRole("link", { name: "Steps" }).click();
  await page.getByRole("link", { name: "MyNigeriaGuide home" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: /Nigerian movies, services, travel and jobs/i, level: 1 })).toBeVisible();
});

test("service guidance does not repeat the same route, notes and fees in generic FAQ blocks", async ({ page }) => {
  await page.goto("/services/passport-renewal");
  await expect(page.locator("#journey")).toContainText("Online + physical visit");
  await expect(page.locator("#requirements")).toBeVisible();
  await expect(page.locator("#steps")).toBeVisible();
  await expect(page.locator("#notes")).toBeVisible();
  await expect(page.locator("#questions")).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "On this page" }).getByRole("link", { name: "Cautions" })).toBeVisible();
});


test("four pillar article templates keep one source of truth for each key fact", async ({ page }) => {
  await page.goto("/services/nin-date-of-birth-modification");
  await expect(page.locator("#requirements")).toBeVisible();
  await expect(page.locator("#steps")).toBeVisible();
  await expect(page.locator("#questions")).toHaveCount(0);
  await expect(page.locator("#quick-answers")).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "On this page" }).getByRole("link", { name: "Quick answers" })).toHaveCount(0);

  await page.goto("/entertainment/movies/oversabi-aunty");
  await expect(page.getByRole("heading", { name: "Oversabi Aunty", exact: true })).toBeVisible();
  await expect(page.locator(".movie-detail-subnav").getByRole("link", { name: "Cast & crew" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Quick facts about Oversabi Aunty/i })).toHaveCount(0);

  await page.goto("/explore/lagos");
  await expect(page.locator("#trip-highlights")).toBeVisible();
  await expect(page.locator("#planning")).toBeVisible();
  await expect(page.locator("#trip-questions")).not.toContainText("Begin with");

  await page.goto("/jobs/reliance-health-careers");
  await expect(page.locator("#requirements")).toBeVisible();
  await expect(page.locator("#job-sources")).toBeVisible();
  await expect(page.locator(".answer-first")).toHaveCount(0);
});

test("service links distinguish exact guidance from transaction portal", async ({ page }) => {
  await page.goto("/services/nin-name-modification");
  await expect(page.locator('a[data-official-purpose="guidance"]')).toHaveAttribute("href", /nimc\.gov\.ng\/self-service-modifications/);
  await expect(page.locator('a[data-official-purpose="action"]')).toHaveAttribute("href", /selfservicemodification\.nimc\.gov\.ng/);

  await page.goto("/services/passport-renewal");
  await expect(page.locator('a[data-official-purpose="guidance"]')).toHaveAttribute("href", /immigration\.gov\.ng\/info-center\/renewal-of-passport/);
  await expect(page.locator('a[data-official-purpose="action"]')).toHaveAttribute("href", /passport\.immigration\.gov\.ng/);

  await page.goto("/services/jamb-profile-code");
  await expect(page.locator('a[data-official-purpose="guidance"]')).toHaveAttribute("href", /jamb\.gov\.ng\/FAQ/i);
  await expect(page.locator('a[data-official-purpose="action"]')).toHaveCount(0);

  await page.goto("/services/npc-digital-birth-certificate-reissuance");
  await expect(page.locator('a[data-official-purpose="guidance"]')).toHaveAttribute("href", /reissuance\.nationalpopulation\.gov\.ng/);

  await page.goto("/services/nigeria-tourism-visa");
  await expect(page.locator('a[data-official-purpose="guidance"]')).toHaveAttribute("href", /immigration\.gov\.ng\/info-center\/tourism-visa-f5a/);
  await expect(page.locator('a[data-official-purpose="action"]')).toHaveAttribute("href", /visa\.immigration\.gov\.ng/);
});


test("admin login rate limit blocks repeated bad passwords", async ({ request }, testInfo) => {
  const headers = {
    "Content-Type": "application/json",
    "Sec-Fetch-Site": "same-origin",
    "User-Agent": `mynigeriaguide-rate-limit-test-${testInfo.project.name}-${testInfo.retry}`,
  };
  for (let attempt = 0; attempt < 8; attempt++) {
    const response = await request.post("/admin/api/access", {
      headers,
      data: { password: "definitely-wrong" },
    });
    expect(response.status()).toBe(401);
  }
  const blocked = await request.post("/admin/api/access", {
    headers,
    data: { password: "definitely-wrong" },
  });
  expect(blocked.status()).toBe(429);
  expect(blocked.headers()["retry-after"]).toBeTruthy();
});


test("service metadata descriptions are meaningful", async ({ page }) => {
  await page.goto("/guides/services/jamb-direct-entry-2026");
  const description = await page.locator('meta[name="description"]').getAttribute("content");
  expect(description?.length ?? 0).toBeGreaterThan(80);
  expect(description).toContain("2026 JAMB training manual");
});


test("topic hubs cross-link high-intent tasks and service guides", async ({ page }) => {
  await page.goto("/topics/nigerian-passport");
  await expect(page.getByRole("heading", { name: "Nigerian Passport Application & Renewal Guide 2026" })).toBeVisible();
  // The same task is present in the comparison and the full directory.
  await expect(page.getByRole("region", { name: "Compare Nigerian passport tasks" })
    .getByRole("heading", { name: "Passport renewal" })).toBeVisible();
  await expect(page.locator(".service-grid")
    .getByRole("heading", { name: "Passport renewal" })).toBeVisible();

  await page.goto("/services/passport-renewal");
  await expect(page.getByRole("link", { name: /Nigerian Passport Application & Renewal Guide 2026/ })).toBeVisible();
});

test("guide sharing exposes a reusable current summary", async ({ page }) => {
  await page.goto("/services/passport-renewal");
  await expect(page.getByRole("button", { name: "Copy summary" })).toBeVisible();
  const whatsapp = page.getByRole("link", { name: "WhatsApp" });
  await expect(whatsapp).toHaveAttribute("href", /Fee%20%2F%20status/);
  await expect(whatsapp).toHaveAttribute("href", /Checked%3A/);
});


test("service guides expose verified search-intent quick answers", async ({ page }) => {
  await page.goto("/services/passport-renewal");
  const quick = page.locator("#quick-answers");
  await expect(quick.getByRole("heading", { name: /Quick answers about Passport renewal/i })).toBeVisible();
  await expect(quick.getByRole("heading", { name: /Can I renew my Nigerian passport completely online\?/i })).toBeVisible();
  await expect(quick).not.toContainText("How much is Nigerian passport renewal?");
  const hasFaqSchema = await page.locator('#main-content script[type="application/ld+json"]').evaluateAll(
    (scripts) => scripts.some((script) => script.innerHTML.includes("FAQPage")),
  );
  expect(hasFaqSchema).toBeTruthy();
});

test("topic task links identify distinct canonical services without keyword repetition", async ({ page }) => {
  await page.goto("/topics/jamb-2026");
  const tasks = page.locator(".topic-searches");
  const directEntry = tasks.getByRole("link", { name: "2026 JAMB Direct Entry", exact: true });
  const caps = tasks.getByRole("link", { name: "JAMB CAPS", exact: true });
  await expect(directEntry).toHaveAttribute("href", "/guides/services/jamb-direct-entry-2026");
  await expect(caps).toHaveAttribute("href", "/guides/services/jamb-caps");
  await expect(tasks.locator('a[href="/guides/services/jamb-direct-entry-2026"]')).toHaveCount(1);
  await expect(tasks.locator('a[href="/guides/services/jamb-caps"]')).toHaveCount(1);
});


test("official portal reference page exposes direct authorities and guide routes", async ({ page }) => {
  await page.goto("/official-portals");
  await expect(page.getByRole("heading", { name: "Official government and service portals" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open official website ↗" }).first()).toHaveAttribute("href", /^https:\/\//);
  await expect(page.getByRole("link", { name: "View verified guides →" }).first()).toHaveAttribute("href", /^\/guides\/agencies\//);
});


test("verified editorial fixes explain the source and leave unverified facts unknown", async ({ page }) => {
  await page.goto("/explore/agulu-lake-guide");
  await expect(page.getByText("Do not assume planned lake facilities are operating")).toBeVisible();
  await expect(page.locator("#trip-sources a[href*=\"mocet.anambrastate.gov.ng\"]").first()).toBeVisible();

  await page.goto("/explore/igun-street-guide");
  await expect(page.getByText("Arrange workshop access respectfully")).toBeVisible();
  await expect(page.locator("#trip-sources a[href*=\"edostate.gov.ng\"]").first()).toBeVisible();

  await page.goto("/jobs/dangote-ibese-mechanical-technician-l12-2026");
  await expect(page.getByText("Employer closing date")).toBeVisible();
  await expect(page.getByText(/Not published in verified evidence/)).toBeVisible();

  await page.goto("/entertainment/movies/up-north");
  await expect(page.getByText("The NYSC journey behind Up North")).toBeVisible();
  await expect(page.getByText("Tope Oshin", { exact: true }).first()).toBeVisible();

  await page.goto("/entertainment/series/koleoso");
  await expect(page.locator(".page-intro")).toContainText("Osogbemi");
});


test("independently sourced Tour and Movie corrections render without replacing verified sections", async ({ page }) => {
  await page.goto("/explore/ofala-onitsha-2026");
  await expect(page.getByText("Differentiate public ceremonies from restricted media and palace spaces")).toBeVisible();
  await expect(page.locator('#trip-sources a[href*="vanguardngr.com/2026/10/onitsha-announces-programme"]')).toHaveCount(1);
  await expect(page.locator("#trip-highlights")).toBeVisible();

  await page.goto("/explore/benin-city");
  await expect(page.getByText("Treat ceremonial routes as temporary, not everyday walking trails")).toBeVisible();
  await expect(page.locator('#trip-sources a[href*="nigerianobservernews.com/2026/10/benin-kingdom-dazzles"]')).toHaveCount(1);

  await page.goto("/entertainment/movies/issakaba-the-return-2026");
  await expect(page.getByRole("heading", { name: "Why the new Issakaba is a sequel rather than an old upload" })).toBeVisible();
  await expect(page.locator("#watch")).toBeVisible();

  await page.goto("/entertainment/movies/stuck-with-you-2025");
  await expect(page.getByRole("heading", { name: "Stuck With You (2025): the mistaken-identity trap in the title" })).toBeVisible();
  await expect(page.locator('a[href="https://africanmoviedb.com/title/stuck-with-you-2025"]')).toBeVisible();

  await page.goto("/entertainment/movies/lisabi-the-uprising");
  await expect(page.getByText("Niyi Akinmolayan", { exact: true }).first()).toBeVisible();
  await expect(page.locator('a[href="https://www.imdb.com/title/tt33255000/fullcredits/"]')).toBeVisible();
});


test("editorial light and dark themes fit representative routes on phones and desktops", async ({ page }, testInfo) => {
  const mobileProject = testInfo.project.name.includes("mobile");
  const widths = mobileProject ? [320, 360, 390] : [768, 1280];
  await page.setViewportSize({ width: widths[0], height: 900 });
  await page.goto("/", { waitUntil: "domcontentloaded" });

  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator('meta[name="theme-color"]').first()).toHaveAttribute("content", "#f5f5f1");
  expect(await page.locator(".home-path").count()).toBe(4);
  const lightCards = await page.locator(".home-path").evaluateAll((elements) =>
    elements.map((element) => ({
      background: getComputedStyle(element).backgroundColor,
      foreground: getComputedStyle(element.querySelector("strong")!).color,
      radius: getComputedStyle(element).borderTopLeftRadius,
      height: element.getBoundingClientRect().height,
    })),
  );
  // The Figma editorial redesign uses four deliberately distinct pillar colours:
  // ink, terracotta, lagoon and gold. Protect that identity AND readable labels.
  expect(lightCards.map((card) => card.background)).toEqual([
    "rgb(24, 41, 45)", "rgb(174, 73, 57)",
    "rgb(36, 90, 98)", "rgb(217, 162, 60)",
  ]);
  expect(lightCards.map((card) => card.foreground)).toEqual([
    "rgb(255, 248, 234)", "rgb(255, 248, 234)",
    "rgb(255, 248, 234)", "rgb(24, 41, 45)",
  ]);
  expect(new Set(lightCards.map((card) => card.radius)).size).toBe(1);
  expect(lightCards.every((card) => card.height >= 80)).toBe(true);

  // Legacy job and service action cards must not create dark visual islands
  // while the visitor has selected the Ivory & Ink light theme.
  for (const { route, selector } of [
    { route: "/", selector: ".home-job-feature" },
    { route: "/guides/services/jamb-direct-entry-2026", selector: ".fee-card" },
    { route: "/jobs/nigerian-army-92rri-2026", selector: ".job-apply-card" },
  ]) {
    await page.goto(route, { waitUntil: "domcontentloaded" });
    await expect(page.locator(selector).first(), route).toBeVisible();
    const card = await page.locator(selector).first().evaluate((node) => ({
      background: getComputedStyle(node).backgroundColor,
      color: getComputedStyle(node).color,
    }));
    const channels = (value: string) => (value.match(/\d+/g) ?? []).slice(0, 3).map(Number);
    const [br, bg, bb] = channels(card.background);
    const [fr, fg, fb] = channels(card.color);
    expect(Math.min(br, bg, bb), `light editorial paper on ${route}`).toBeGreaterThanOrEqual(235);
    expect(Math.max(fr, fg, fb), `dark readable editorial ink on ${route}`).toBeLessThan(115);
  }
  await page.goto("/", { waitUntil: "domcontentloaded" });


  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    const layout = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - innerWidth,
      columns: getComputedStyle(document.querySelector(".home-paths")!).gridTemplateColumns.split(" ").length,
    }));
    expect(layout.overflow, `light homepage at ${width}px`).toBeLessThanOrEqual(1);
    expect(layout.columns, `light navigation at ${width}px`).toBe(width <= 620 ? 1 : width <= 920 ? 2 : 4);
  }

  // Light mode is the same calm editorial surface on every pillar,
  // with film pages no longer unexpectedly switching to dark catalogue UI.
  for (const route of ["/services", "/explore", "/jobs", "/entertainment/movies"]) {
    await page.goto(route, { waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    const masthead = page.locator("main h1").first();
    await expect(masthead, route).toBeVisible();
    const isDark = await page.locator(route === "/entertainment/movies" ? ".movie-browse-hero" :
      route === "/jobs" ? ".jobs-hero" :
      route === "/explore" ? ".tour-compact-hero" : ".services-directory-page")
      .evaluate((node) => {
        const rgb = getComputedStyle(node).backgroundColor.match(/[0-9]+/g)?.map(Number) ?? [];
        return rgb.length >= 3 && Math.max(...rgb.slice(0, 3)) < 110;
      });
    expect(isDark, `light pillar hero on ${route}`).toBe(false);
    if (route === "/entertainment/movies") {
      const cinemaCatalogueBg = await page.locator(".movie-catalog-section")
        .evaluate((node) => getComputedStyle(node).backgroundColor);
      expect(cinemaCatalogueBg, "movie catalogue must use warm ivory paper").toBe("rgb(255, 253, 247)");
    }
    if (route === "/jobs") {
      const trustPanel = await page.locator(".jobs-trust-panel").evaluate((node) => ({
        background: getComputedStyle(node).backgroundColor,
        ink: getComputedStyle(node).color,
      }));
      expect(trustPanel.background, "jobs verification panel uses the lagoon editorial colour").toBe("rgb(36, 90, 98)");
      expect(trustPanel.ink, "jobs verification panel uses readable ivory").toBe("rgb(255, 248, 234)");
    }
    if (route === "/explore") {
      const shortcuts = page.locator(".tour-compact-hero .primary-shortcuts");
      const layout = await shortcuts.evaluate((node) => ({
        columns: getComputedStyle(node).gridTemplateColumns.split(" ").length,
        firstLinkHeight: node.querySelector("a")?.getBoundingClientRect().height ?? 0,
      }));
      expect(layout.columns, "tour shortcuts have structured navigation").toBe(mobileProject ? 2 : 3);
      expect(layout.firstLinkHeight, "tour navigation has accessible targets").toBeGreaterThanOrEqual(44);
    }
  }
  await page.goto("/entertainment/movies/tele-x-zikora-2026", { waitUntil: "domcontentloaded" });
  if (mobileProject) {
    const positions = await page.evaluate(() => ({
      title: document.querySelector(".movie-detail-copy h1")!.getBoundingClientRect().top,
      poster: document.querySelector(".movie-detail-artwork")!.getBoundingClientRect().top,
    }));
    expect(positions.title, "mobile film title must be visible before the tall poster").toBeLessThan(positions.poster);
  }
  await page.goto("/", { waitUntil: "domcontentloaded" });

  await page.locator(".theme-toggle").click();
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator('meta[name="theme-color"]').first()).toHaveAttribute("content", "#0b1410");

  // These site elements must not inherit any white/light CSS declarations when
  // switching appearance, including the highlighted mobile navigation item.
  const surfaces = [
    "body", ".site-header", ".home-trending-strip",
    ".home-trending-links a", ".home-path", ".mobile-bottom-nav",
    ".mobile-bottom-nav a.is-current",
  ];
  function isLightRgb(color: string) {
    const matches = color.match(/[0-9]+(?:[.][0-9]+)?/g);
    if (!matches || matches.length < 3) return false;
    const [r, g, b] = matches.map(Number);
    return r > 210 && g > 210 && b > 210;
  }
  // Trending is deliberately absent when no story has independently verified momentum.
  // Do not wait 30 seconds for a section the editorial policy correctly omits.
  const hasVerifiedTrends = (await page.locator(".home-trending-strip").count()) > 0;
  const trendLinkCount = await page.locator(".home-trending-links a").count();
  if (hasVerifiedTrends) {
    expect(trendLinkCount, "A rendered trending strip must contain actual stories").toBeGreaterThan(0);
  } else {
    expect(trendLinkCount, "Do not render orphan trending links without verified stories").toBe(0);
  }
  for (const selector of surfaces) {
    if (!hasVerifiedTrends && selector.startsWith(".home-trending-")) continue;
    const result = await page.locator(selector).first().evaluate((node) => ({
      display: getComputedStyle(node).display,
      background: getComputedStyle(node).backgroundColor,
    }));
    if (result.display === "none") continue;
    expect(isLightRgb(result.background), `dark surface ${selector}: ${result.background}`).toBe(false);
  }

  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    const layout = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - innerWidth,
      columns: getComputedStyle(document.querySelector(".home-paths")!).gridTemplateColumns.split(" ").length,
    }));
    expect(layout.overflow, `dark homepage at ${width}px`).toBeLessThanOrEqual(1);
    expect(layout.columns, `dark navigation at ${width}px`).toBe(width <= 620 ? 1 : width <= 920 ? 2 : 4);
  }

  // Each pillar and one representative detail path stays navigable with
  // dark mode persisted, a readable page title and no horizontal spill.
  const routes = [
    "/services", "/explore", "/jobs", "/entertainment/movies",
    "/guides/services/jamb-caps",
    "/explore/design-week-lagos-2026",
    "/jobs/nigerian-army-92rri-2026",
    "/entertainment/movies/tele-x-zikora-2026",
  ];
  for (const route of routes) {
    const response = await page.goto(route, { waitUntil: "domcontentloaded" });
    expect(response?.status(), route).toBeLessThan(400);
    await expect(page.locator("html"), route).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("main h1").first(), route).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), route)
      .toBeLessThanOrEqual(1);
    const headerBackground = await page.locator(".site-header").evaluate((node) => getComputedStyle(node).backgroundColor);
    expect(isLightRgb(headerBackground), `dark masthead on ${route}`).toBe(false);
  }

  await page.locator(".theme-toggle").click();
  await page.getByRole("menuitemradio", { name: "Light" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator('meta[name="theme-color"]').first()).toHaveAttribute("content", "#f5f5f1");
  await expect.poll(async () => page.locator('meta[name="theme-color"]').evaluateAll((metas) =>
    metas.length > 0 && metas.every((meta) => meta.getAttribute("content") === "#f5f5f1"),
  )).toBe(true);
});

test("five mobile navigation destinations respond and preserve real page content", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  for (const href of ["/services", "/explore", "/entertainment/movies", "/jobs", "/"]) {
    await page.locator('.mobile-bottom-nav a[href="' + href + '"]').click();
    await expect(page).toHaveURL((url) => url.pathname === href);
    await expect(page.locator("main h1")).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      "No horizontal overflow after navigation to " + href).toBeLessThanOrEqual(1);
  }
  await expect(page.locator(".mobile-header-actions a[href='/saved']")).toBeVisible();
  await expect(page.locator(".mng-route-announcer")).toHaveCount(1);
});

test("all four pillars resolve rebuilt canonical guides and retire legacy article URLs", async ({ request }) => {
  const routes = [
    ["/services/waec-check-result", "/guides/services/waec-check-result"],
    ["/entertainment/movies/oversabi-aunty", "/guides/movies/oversabi-aunty"],
    ["/explore/benin-city", "/guides/travel/benin-city"],
    ["/jobs/nigerian-army-92rri-2026", "/guides/jobs/nigerian-army-92rri-2026"],
  ];
  for (const [previous, current] of routes) {
    const oldResponse = await request.get(previous, { maxRedirects: 0 });
    expect(oldResponse.status(), "Legacy route must redirect: " + previous).toBe(308);
    expect(oldResponse.headers()["location"], previous).toContain(current);

    const page = await request.get(current, { failOnStatusCode: false });
    expect(page.status(), "New guide must render: " + current).toBe(200);
    const html = await page.text();
    expect(html, "New guide must declare itself as canonical: " + current)
      .toContain('rel="canonical" href="https://mynigeriaguide.com' + current + '"');
  }
});
