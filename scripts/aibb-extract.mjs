#!/usr/bin/env node
// AIBB member extractor.
//
// Scrapes the public "Find an AIBB Member" directories at aibb.org.au and writes
// every member out as JSON + CSV. The directory is a radius/map search powered by
// WordPress, so this script does NOT hard-code an endpoint: it drives a real
// browser, records the network requests the page makes, and identifies the one
// that returns member records. It then replays that request across an
// Australia-wide coordinate grid (at a wide radius) and de-duplicates the union,
// so a single run captures the whole country rather than one suburb.
//
// Why a browser and not plain fetch: the WordPress front controller (and any
// nonce/cookie the directory needs) is easiest to satisfy from inside a real page
// context. Requests are replayed with `page.evaluate(fetch)` so they inherit the
// session's cookies and same-origin headers automatically.
//
// Usage:
//   NODE_PATH=/opt/node22/lib/node_modules \
//   node scripts/aibb-extract.mjs [--url <directory-url>] [--headed] [--out <dir>]
//
// Requires Playwright + a Chromium build. On this project's environments:
//   NODE_PATH=/opt/node22/lib/node_modules  (global playwright)
//   PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers  (pre-installed chromium)
//
// NOTE: aibb.org.au must be reachable from wherever you run this. Some managed
// environments block outbound access to it by egress policy; run locally if so.

import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createRequire } from "node:module";

// Resolve Playwright from wherever it lives: a local install, or the global
// modules dir some managed environments use (ESM ignores NODE_PATH, so we can't
// rely on a bare `import "playwright"`). Only needed to run the crawl — the pure
// helpers exported below import fine without it.
function loadChromium() {
  const require = createRequire(import.meta.url);
  const candidates = ["playwright", "playwright-core", "/opt/node22/lib/node_modules/playwright"];
  for (const id of candidates) {
    try {
      return require(id).chromium;
    } catch {
      /* try next */
    }
  }
  throw new Error(
    "Playwright not found. Install it (`npm i -D playwright`) or set NODE_PATH to the global modules dir, then re-run.",
  );
}

// ————— args —————
const args = process.argv.slice(2);
function arg(name, fallback) {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}
const DIRECTORIES = arg("url")
  ? [arg("url")]
  : [
      "https://www.aibb.org.au/about-us/find-an-aibb-member/find-an-aibb-broker/",
      "https://www.aibb.org.au/about-us/find-an-aibb-member/find-an-aibb-valuer/",
      "https://www.aibb.org.au/about-us/find-an-aibb-member/find-an-aibb-cpbb-broker/",
    ];
const HEADED = args.includes("--headed");
const OUT_DIR = resolve(arg("out", "aibb-export"));
const EXEC_PATH = process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined;

// A coarse grid of lat/lng points blanketing mainland Australia + Tasmania.
// Each point is queried at a wide radius so the discs overlap and no member is
// missed; de-duplication collapses the overlaps. ~2.5° spacing ≈ 275km, paired
// with a >=200km search radius, gives full coverage with generous margin.
function auGrid() {
  const pts = [];
  for (let lat = -43.5; lat <= -10.5; lat += 2.5) {
    for (let lng = 113; lng <= 154; lng += 2.5) pts.push({ lat, lng });
  }
  // Guarantee the capital cities are probed even if the grid steps past them.
  const capitals = [
    { lat: -33.8688, lng: 151.2093 }, // Sydney
    { lat: -37.8136, lng: 144.9631 }, // Melbourne
    { lat: -27.4698, lng: 153.0251 }, // Brisbane
    { lat: -31.9523, lng: 115.8613 }, // Perth
    { lat: -34.9285, lng: 138.6007 }, // Adelaide
    { lat: -42.8821, lng: 147.3272 }, // Hobart
    { lat: -35.2809, lng: 149.13 }, // Canberra
    { lat: -12.4634, lng: 130.8456 }, // Darwin
    { lat: -28.0167, lng: 153.4 }, // Gold Coast
    { lat: -19.2589, lng: 146.8169 }, // Townsville
  ];
  return [...pts, ...capitals];
}

// ————— response classification —————
// Decide whether a captured HTTP response looks like member data, and pull the
// array of member objects out of whatever envelope it arrived in.
const MEMBER_KEY_HINTS =
  /(first_?name|last_?name|full_?name|company|business|broker|agent|phone|mobile|email|suburb|postcode|state|address|profile|listing|member)/i;

function extractRecordArrays(json) {
  // Return every array-of-objects found in the payload that smells like members.
  const found = [];
  const seen = new Set();
  const visit = (node) => {
    if (!node || typeof node !== "object" || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) {
      const objs = node.filter((x) => x && typeof x === "object" && !Array.isArray(x));
      if (objs.length >= 1) {
        const keys = new Set();
        for (const o of objs.slice(0, 20)) for (const k of Object.keys(o)) keys.add(k.toLowerCase());
        if ([...keys].some((k) => MEMBER_KEY_HINTS.test(k))) found.push(objs);
      }
      for (const x of node) visit(x);
    } else {
      for (const v of Object.values(node)) visit(v);
    }
  };
  visit(json);
  return found;
}

// Stable identity for de-duplication across overlapping grid queries.
function recordKey(rec) {
  const g = (...names) => {
    for (const n of names) {
      const hit = Object.entries(rec).find(([k]) => k.toLowerCase().replace(/[^a-z]/g, "").includes(n));
      if (hit && hit[1] != null && String(hit[1]).trim()) return String(hit[1]).trim().toLowerCase();
    }
    return "";
  };
  const id = g("id", "memberid", "postid", "userid");
  if (id) return `id:${id}`;
  const email = g("email");
  if (email) return `email:${email}`;
  return `nc:${g("fullname", "name", "displayname")}|${g("company", "business", "office")}|${g("phone", "mobile", "telephone")}`;
}

// ————— main —————
async function run() {
  await mkdir(OUT_DIR, { recursive: true });
  const chromium = loadChromium();
  const browser = await chromium.launch({ headless: !HEADED, executablePath: EXEC_PATH });
  const context = await browser.newContext({
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  });
  const page = await context.newPage();

  const allRecords = new Map(); // recordKey -> record (+ __source)
  const dataRequests = []; // discovered member-data requests, for replay

  // Record any response that parses as member data during page load.
  page.on("response", async (resp) => {
    try {
      const ct = (resp.headers()["content-type"] || "").toLowerCase();
      if (!ct.includes("json") && !ct.includes("javascript") && !ct.includes("text")) return;
      const body = await resp.text();
      let json;
      try {
        json = JSON.parse(body);
      } catch {
        return;
      }
      const arrays = extractRecordArrays(json);
      if (!arrays.length) return;
      const req = resp.request();
      dataRequests.push({
        url: resp.url(),
        method: req.method(),
        postData: req.postData() || null,
        headers: req.headers(),
      });
      for (const arr of arrays) for (const rec of arr) allRecords.set(recordKey(rec), { ...rec, __source: resp.url() });
    } catch {
      /* body already consumed or gone — ignore */
    }
  });

  for (const dirUrl of DIRECTORIES) {
    console.log(`\n▶ ${dirUrl}`);
    try {
      await page.goto(dirUrl, { waitUntil: "networkidle", timeout: 60_000 });
    } catch (e) {
      console.warn(`  ! could not load (${e.message}) — skipping`);
      continue;
    }

    // Nudge the directory to run a search in case data is lazy-loaded. Best-effort:
    // fill the first plausible location field and submit, ignoring any failure.
    await autoSearch(page).catch(() => {});
    await page.waitForTimeout(2500);

    // If we discovered a data request, replay it across the AU grid to sweep the
    // whole country. We rewrite lat/lng/radius fields wherever they appear.
    const template = pickBestTemplate(dataRequests);
    if (template) {
      console.log(`  discovered data request: ${template.method} ${new URL(template.url).pathname}`);
      const before = allRecords.size;
      await sweepGrid(page, template, allRecords);
      console.log(`  grid sweep added ${allRecords.size - before} new members`);
    } else {
      console.log("  no JSON data request captured — check the raw dump / try --headed");
    }
  }

  await browser.close();

  const records = [...allRecords.values()];
  console.log(`\n✔ ${records.length} unique members`);

  await writeFile(resolve(OUT_DIR, "members.json"), JSON.stringify(records, null, 2));
  await writeFile(resolve(OUT_DIR, "members.csv"), toCsv(records));
  await writeFile(
    resolve(OUT_DIR, "discovered-requests.json"),
    JSON.stringify(dedupeRequests(dataRequests), null, 2),
  );
  console.log(`  wrote ${OUT_DIR}/members.json, members.csv, discovered-requests.json`);
}

// Try to trigger a search without knowing the exact markup.
async function autoSearch(page) {
  const loc = page
    .locator(
      'input[type="text"], input[type="search"], input[name*="address" i], input[name*="location" i], input[placeholder*="postcode" i], input[placeholder*="suburb" i]',
    )
    .first();
  if (await loc.count()) {
    await loc.fill("Australia", { timeout: 5_000 });
    await loc.press("Enter", { timeout: 5_000 });
  }
  const btn = page.locator('button[type="submit"], input[type="submit"], button:has-text("Search")').first();
  if (await btn.count()) await btn.click({ timeout: 5_000 });
}

// Prefer the request that returned the most member-like data.
function pickBestTemplate(reqs) {
  if (!reqs.length) return null;
  // Favour POSTs to admin-ajax / search endpoints; otherwise the last seen.
  const scored = reqs
    .map((r) => ({
      r,
      score:
        (r.method === "POST" ? 2 : 0) +
        (/admin-ajax|search|locator|store|member|broker|rest|api/i.test(r.url) ? 2 : 0),
    }))
    .sort((a, b) => b.score - a.score);
  return scored[0].r;
}

function dedupeRequests(reqs) {
  const m = new Map();
  for (const r of reqs) m.set(`${r.method} ${r.url} ${r.postData}`, r);
  return [...m.values()];
}

// Replay the discovered request for each grid point, injecting lat/lng/radius.
async function sweepGrid(page, template, out) {
  const grid = auGrid();
  for (const { lat, lng } of grid) {
    const rewritten = injectCoords(template, lat, lng);
    let json;
    try {
      json = await page.evaluate(async ({ url, method, postData, headers }) => {
        const init = { method, headers, credentials: "include" };
        if (method !== "GET" && postData != null) init.body = postData;
        const res = await fetch(url, init);
        const txt = await res.text();
        try {
          return JSON.parse(txt);
        } catch {
          return null;
        }
      }, rewritten);
    } catch {
      continue;
    }
    if (!json) continue;
    for (const arr of extractRecordArrays(json)) {
      for (const rec of arr) {
        const k = recordKey(rec);
        if (!out.has(k)) out.set(k, { ...rec, __source: `grid:${lat},${lng}` });
      }
    }
  }
}

// Rewrite latitude/longitude/radius values in a URL query string or POST body.
function injectCoords(template, lat, lng) {
  const RADIUS = "500"; // km — wide, to overlap grid discs
  const patch = (s) =>
    s
      .replace(/((?:^|[?&#])(?:lat|latitude)=)[-0-9.]+/gi, `$1${lat}`)
      .replace(/((?:^|[?&#])(?:lng|lon|long|longitude)=)[-0-9.]+/gi, `$1${lng}`)
      .replace(/((?:^|[?&#])(?:radius|distance|dist|range)=)[0-9.]+/gi, `$1${RADIUS}`);
  return {
    url: patch(template.url),
    method: template.method,
    postData: template.postData ? patch(template.postData) : null,
    headers: template.headers,
  };
}

// ————— CSV —————
function toCsv(records) {
  if (!records.length) return "";
  const cols = [...new Set(records.flatMap((r) => Object.keys(r)))].filter((c) => c !== "__source");
  cols.push("__source");
  const esc = (v) => {
    if (v == null) return "";
    const s = typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(","), ...records.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
}

export { extractRecordArrays, recordKey, injectCoords, toCsv, auGrid };

// Only crawl when run as a script, so the helpers can be unit-tested on import.
if (import.meta.url === `file://${process.argv[1]}`) {
  run().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
