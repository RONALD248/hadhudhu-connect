#!/usr/bin/env node
/**
 * Role-based E2E walkthrough.
 *
 * Signs in as each configured role and visits every /dashboard/* route,
 * asserting that access matches the app's role matrix (mirrored from
 * src/components/layout/Sidebar.tsx).
 *
 * Enforcement types in this app:
 *   - hardDeny  → route calls <Navigate to="/dashboard" replace/> for
 *                  unauthorised roles (currently only /dashboard/treasury).
 *   - softDeny  → route renders for everyone but hides gated controls.
 *                  We assert the page loads without console/network errors.
 *
 * Credentials (any subset — roles without creds are skipped):
 *   E2E_SUPER_ADMIN_EMAIL / _PASSWORD
 *   E2E_TREASURER_EMAIL   / _PASSWORD
 *   E2E_SECRETARY_EMAIL   / _PASSWORD
 *   E2E_PASTOR_EMAIL      / _PASSWORD
 *   E2E_ELDER_EMAIL       / _PASSWORD
 *   E2E_MEMBER_EMAIL      / _PASSWORD
 *
 * Usage:
 *   BASE_URL=http://localhost:8080 node e2e/roles-walkthrough.mjs
 */
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const BASE_URL = process.env.BASE_URL || "http://localhost:8080";
const OUT_DIR = join(__dirname, "roles-output");
const REPORT_PATH = join(OUT_DIR, "report.json");

// Access matrix — mirrors src/components/layout/Sidebar.tsx navItems.
const ALL_ROLES = ["super_admin", "treasurer", "secretary", "pastor", "elder", "member"];
const ROUTES = [
  { path: "/dashboard",                  allowed: ALL_ROLES },
  { path: "/dashboard/treasury",         allowed: ["super_admin", "treasurer"], hardDeny: true },
  { path: "/dashboard/members",          allowed: ["super_admin", "secretary", "pastor", "elder"] },
  { path: "/dashboard/contributions",    allowed: ["super_admin", "treasurer", "pastor", "elder", "member"] },
  { path: "/dashboard/categories",       allowed: ["super_admin", "treasurer"] },
  { path: "/dashboard/pledges",          allowed: ["super_admin", "treasurer"] },
  { path: "/dashboard/reports",          allowed: ["super_admin", "treasurer", "secretary", "pastor", "elder"] },
  { path: "/dashboard/departments",      allowed: ["super_admin", "secretary"] },
  { path: "/dashboard/secretariat",      allowed: ["super_admin", "secretary"] },
  { path: "/dashboard/events",           allowed: ["super_admin", "secretary", "pastor"] },
  { path: "/dashboard/attendance",       allowed: ["super_admin", "secretary", "pastor", "elder"] },
  { path: "/dashboard/users",            allowed: ["super_admin"] },
  { path: "/dashboard/activity-logs",    allowed: ["super_admin"] },
  { path: "/dashboard/settings",         allowed: ALL_ROLES },
  { path: "/dashboard/profile",          allowed: ALL_ROLES },
];

function credsFor(role) {
  const key = role.toUpperCase();
  const email = process.env[`E2E_${key}_EMAIL`];
  const password = process.env[`E2E_${key}_PASSWORD`];
  return email && password ? { email, password } : null;
}

async function signIn(page, { email, password }) {
  await page.goto(`${BASE_URL}/auth/login`, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 20000 });
}

async function signOut(page) {
  // Clear all app storage so the next login is clean.
  await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
}

async function visit(page, path) {
  const consoleErrors = [];
  const netErrors = [];
  const onConsole = (m) => { if (m.type() === "error") consoleErrors.push(m.text()); };
  const onFail = (r) => netErrors.push({ url: r.url(), reason: r.failure()?.errorText || "failed" });
  const onResp = (r) => { if (r.status() >= 400) netErrors.push({ url: r.url(), status: r.status() }); };
  page.on("console", onConsole);
  page.on("requestfailed", onFail);
  page.on("response", onResp);
  try {
    await page.goto(`${BASE_URL}${path}`, { waitUntil: "networkidle", timeout: 20000 });
    await page.waitForTimeout(400);
  } finally {
    page.off("console", onConsole);
    page.off("requestfailed", onFail);
    page.off("response", onResp);
  }
  return { finalUrl: page.url(), consoleErrors, netErrors };
}

function evaluate({ path, allowed, hardDeny }, role, observation) {
  const isAllowed = allowed.includes(role);
  const redirectedAway =
    !observation.finalUrl.endsWith(path) &&
    /\/dashboard(\/|$)/.test(observation.finalUrl) &&
    !observation.finalUrl.includes(path);
  const kickedToLogin = /\/auth\/login/.test(observation.finalUrl);

  const problems = [];
  if (kickedToLogin) problems.push("session lost — kicked to /auth/login");

  if (isAllowed) {
    if (redirectedAway) problems.push(`allowed role redirected away → ${observation.finalUrl}`);
    if (observation.consoleErrors.length) problems.push(`${observation.consoleErrors.length} console error(s)`);
    if (observation.netErrors.length) problems.push(`${observation.netErrors.length} network error(s)`);
  } else if (hardDeny) {
    if (!redirectedAway) problems.push("hardDeny expected: role should have been redirected to /dashboard");
  } else {
    // soft deny — page renders but gated UI is hidden. Still assert no crash.
    if (observation.consoleErrors.length) problems.push(`softDeny page had ${observation.consoleErrors.length} console error(s)`);
  }

  return {
    role,
    path,
    expected: isAllowed ? "allowed" : hardDeny ? "hardDeny" : "softDeny",
    finalUrl: observation.finalUrl,
    consoleErrors: observation.consoleErrors,
    netErrors: observation.netErrors,
    problems,
    ok: problems.length === 0,
  };
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: true });

  const results = [];
  const skipped = [];

  for (const role of ALL_ROLES) {
    const creds = credsFor(role);
    if (!creds) { skipped.push(role); console.log(`- skip ${role} (no credentials)`); continue; }

    console.log(`\n== ${role} ==`);
    const context = await browser.newContext({ viewport: { width: 1280, height: 1800 } });
    const page = await context.newPage();

    try {
      await signIn(page, creds);
    } catch (e) {
      console.log(`  sign-in FAILED: ${e.message}`);
      results.push({ role, path: "(sign-in)", ok: false, problems: [`sign-in failed: ${e.message}`] });
      await context.close();
      continue;
    }

    for (const route of ROUTES) {
      const obs = await visit(page, route.path);
      const r = evaluate(route, role, obs);
      const slug = `${role}${route.path.replace(/\//g, "_")}`;
      await page.screenshot({ path: join(OUT_DIR, `${slug}.png`) });
      console.log(`  ${r.ok ? "ok  " : "FAIL"} [${r.expected.padEnd(8)}] ${route.path}${r.ok ? "" : "  → " + r.problems.join("; ")}`);
      results.push(r);
    }

    await signOut(page);
    await context.close();
  }

  await browser.close();

  const summary = {
    baseUrl: BASE_URL,
    rolesSkipped: skipped,
    total: results.length,
    failed: results.filter((r) => !r.ok).length,
    results,
  };
  await writeFile(REPORT_PATH, JSON.stringify(summary, null, 2));
  console.log(`\nReport: ${REPORT_PATH}`);
  console.log(`${summary.failed}/${summary.total} checks failed. Skipped roles: ${skipped.join(", ") || "none"}.`);
  if (summary.failed > 0) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
