import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("navigation does not consume Worker requests before a click", () => {
  const source = read("components/site-header.tsx");
  assert.doesNotMatch(source, /router\.prefetch\(|warmOnIntent\(/);
  assert.match(source, /prefetch=\{false\}/);
  assert.doesNotMatch(source, /prefetch=\{true\}/);
});

test("every navigation destination retains its normal Link and immediate progress", () => {
  const source = read("components/site-header.tsx");
  assert.match(source, /onClick=\{\(\) => indicateNavigation\(item\.href\)\}/);
  assert.match(source, /setPendingHref\(path\)/);
  assert.match(source, /data-navigation-pending=\{pendingHref/);
  assert.match(source, /data-nav-pending=\{pendingHref === item\.href/);
  assert.match(source, /role="status" aria-live="polite"/);
  assert.match(source, /setTimeout\(\(\) => setPendingHref\(null\), 10_000\)/);
  assert.match(source, /mobileNavigation\.map/);
});

test("public article HTML is no longer hidden by a global route-loading fallback", () => {
  // Root loading.tsx created a Suspense boundary that produced only a 34-character
  // <main> before executing streamed React DOM replacement. The live Worker
  // SEO regression verifies the actual substantive first-response article.
  assert.equal(existsSync(new URL("../app/loading.tsx", import.meta.url)), false);
  const stylesheet = read("app/ux-polish.css");
  // Header retains visible pending-navigation feedback without creating a
  // global server content fallback; keyboard/motion accessibility is preserved.
  assert.match(stylesheet, /\.site-header\[data-navigation-pending="true"\]::after/);
  assert.match(stylesheet, /\.mobile-bottom-nav a\[data-nav-pending="true"\]/);
  assert.match(stylesheet, /prefers-reduced-motion: reduce/);
});

test("canonical guide links avoid speculative Worker requests while preserving click navigation", () => {
  const source = read("components/canonical-link.tsx");
  assert.ok(source.includes("prefetch={props.prefetch ?? false}"));
  assert.ok(source.includes("href={destination}"));
});

test("job search calculates deadline status once per item on one WAT date", () => {
  const source = read("lib/job-query.ts");
  assert.ok(source.includes("const today = todayIsoNigeria()"));
  assert.ok(source.includes("statuses.get(a)"));
  assert.ok(source.includes("statuses.get(b)"));
  assert.ok(source.includes("getSimilarOpenJobs(filtered[0], 4, today)"));
  assert.doesNotMatch(source, /priority\[getEffectiveJobStatus/);
});

test("related generated videos skip unpublishable records before expensive normalization", () => {
  const source = read("lib/youtube-detail.ts");
  const related = source.slice(source.indexOf("export async function getRelatedYouTubeDetailMovies"));
  assert.ok(related.includes("if (!youtubeEditorialDossiers[raw.videoId]) continue;"));
  assert.ok(related.indexOf("if (!youtubeEditorialDossiers[raw.videoId]) continue;") < related.indexOf("normalizeGenerated(raw)"));
  assert.ok(related.includes("isIndexableYouTubeDetailMovie(item)"));
});
