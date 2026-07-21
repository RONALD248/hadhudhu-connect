#!/usr/bin/env node
/**
 * End-to-end walkthrough of every /dashboard/* route.
 *
 * Signs in (via injected Supabase session in the Lovable sandbox, or
 * E2E_EMAIL/E2E_PASSWORD credentials elsewhere), visits every dashboard
 * route, and reports:
 *   - Pages that failed to render (redirect to /auth/login, hard error)
 *   - Console errors/warnings per route
 *   - Failed network requests (status >= 400 or aborted)
 *
 * Screenshots are written to e2e/screenshots/ and a JSON report to
 * e2e/report.json. Exit code is non-zero if any route reported errors.
 *
 * Usage:
 *   BASE_URL=http://localhost:8080 \
 *   E2E_EMAIL=you@example.com E2E_PASSWORD=... \
 *   node e2e/dashboard-walkthrough.mjs
 *
 * In the Lovable sandbox, credentials are optional — if
 * LOVABLE_BROWSER_SUPABASE_SESSION_JSON is set, the session is restored
 * directly into localStorage.
 */
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const BASE_URL = process.env.BASE_URL || "http://localhost:8080";
const SCREENSHOT_DIR = join(__dirname, "screenshots");
const REPORT_PATH = join(__dirname, "report.json");

const ROUTES = [
  "/dashboard",
  "/dashboard/treasury",
  "/dashboard/members",
  "/dashboard/contributions",
  "/dashboard/reports",
  "/dashboard/settings",
  "/dashboard/categories",
  "/dashboard/departments",
  "/dashboard/secretariat",
  "/dashboard/events",
  "/dashboard/attendance",
  "/dashboard/pledges",
  "/dashboard/users",
  "/dashboard/activity-logs",
  "/dashboard/profile",
];

async function restoreSupabaseSession(context, page) {
  const storageKey = process.env.LOVABLE_BROWSER_SUPABASE_STORAGE_KEY;
  const sessionJson = process.env.LOVABLE_BROWSER_SUPABASE_SESSION_JSON;
  const cookiesJson = process.env.LOVABLE_BROWSER_SUPABASE_COOKIES_JSON;
  if (!storageKey || !sessionJson) return false;

  if (cookiesJson) {
    const cookies = JSON.parse(cookiesJson).map((c) => ({
      ...c,
      url: BASE_URL,
    }));
    await context.addCookies(cookies);
  }
  await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
  await page.evaluate(
    ([k, v]) => window.localStorage.setItem(k, v),
    [storageKey, sessionJson]
  );
  return true;
}

async function loginWithCredentials(page) {
  const email = process.env.E2E_EMAIL;
  const password = process.env.E2E_PASSWORD;
  if (!email || !password) {
    throw new Error(
      "No auth available: set E2E_EMAIL/E2E_PASSWORD or provide a Supabase session."
    );
  }
  await page.goto(`${BASE_URL}/auth/login`, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
}

async function walkRoute(page, route) {
  const consoleMessages = [];
  const networkErrors = [];
  const onConsole = (msg) => {
    const type = msg.type();
    if (type === "error" || type === "warning") {
      consoleMessages.push({ type, text: msg.text() });
    }
  };
  const onRequestFailed = (req) => {
    networkErrors.push({
      url: req.url(),
      method: req.method(),
      failure: req.failure()?.errorText || "failed",
    });
  };
  const onResponse = (resp) => {
    const status = resp.status();
    if (status >= 400) {
      networkErrors.push({ url: resp.url(), method: resp.request().method(), status });
    }
  };
  page.on("console", onConsole);
  page.on("requestfailed", onRequestFailed);
  page.on("response", onResponse);

  const result = { route, ok: true, finalUrl: "", errors: [], consoleMessages, networkErrors };
  try {
    await page.goto(`${BASE_URL}${route}`, { waitUntil: "networkidle", timeout: 20000 });
    await page.waitForTimeout(500);
    result.finalUrl = page.url();

    if (/\/auth\/login/.test(result.finalUrl)) {
      result.ok = false;
      result.errors.push("Redirected to /auth/login — session lost or unauthorised.");
    }

    const slug = route.replace(/\W+/g, "_").replace(/^_|_$/g, "") || "root";
    await page.screenshot({ path: join(SCREENSHOT_DIR, `${slug}.png`) });
  } catch (err) {
    result.ok = false;
    result.errors.push(String(err?.message || err));
  } finally {
    page.off("console", onConsole);
    page.off("requestfailed", onRequestFailed);
    page.off("response", onResponse);
  }

  if (consoleMessages.some((m) => m.type === "error")) result.ok = false;
  if (networkErrors.length > 0) result.ok = false;
  return result;
}

async function main() {
  await mkdir(SCREENSHOT_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 1800 } });
  const page = await context.newPage();

  const restored = await restoreSupabaseSession(context, page);
  if (!restored) await loginWithCredentials(page);

  await page.goto(`${BASE_URL}/dashboard`, { waitUntil: "domcontentloaded" });
  if (/\/auth\/login/.test(page.url())) {
    await browser.close();
    throw new Error("Authentication failed — could not reach /dashboard after sign-in.");
  }

  const results = [];
  for (const route of ROUTES) {
    process.stdout.write(`→ ${route} ... `);
    const r = await walkRoute(page, route);
    console.log(r.ok ? "ok" : `FAIL (${r.errors[0] || "errors present"})`);
    results.push(r);
  }

  await browser.close();

  const summary = {
    baseUrl: BASE_URL,
    totalRoutes: results.length,
    failed: results.filter((r) => !r.ok).length,
    results,
  };
  await writeFile(REPORT_PATH, JSON.stringify(summary, null, 2));

  console.log(`\nReport: ${REPORT_PATH}`);
  console.log(`Screenshots: ${SCREENSHOT_DIR}`);
  console.log(`${summary.failed}/${summary.totalRoutes} routes reported errors.`);
  if (summary.failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
