# Dashboard end-to-end walkthrough

Playwright script that signs in, visits every `/dashboard/*` route, and
reports broken pages, console errors, and failed network requests.

## Run locally

```bash
# 1. Make sure the app is running
bun run dev   # serves on http://localhost:8080

# 2. In another shell, install Playwright (once)
bunx playwright install chromium

# 3. Run the walkthrough with a real account
BASE_URL=http://localhost:8080 \
E2E_EMAIL=you@example.com \
E2E_PASSWORD=your-password \
node e2e/dashboard-walkthrough.mjs
```

Use a **Super Admin** account so every route is reachable (Treasury,
User Management, Activity Logs are role-gated).

## Output

- `e2e/report.json` — per-route status, console messages, network errors
- `e2e/screenshots/*.png` — one screenshot per route
- Exit code `1` if any route failed

## In the Lovable sandbox

If `LOVABLE_BROWSER_SUPABASE_SESSION_JSON` is set (managed session),
the script restores it into `localStorage` automatically — no
credentials needed.
