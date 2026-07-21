# E2E test suite

Two Playwright scripts. Both are standalone Node scripts — no runner,
no config. They exit non-zero on failure so CI can gate on them.

## 1. Single-account walkthrough

`e2e/dashboard-walkthrough.mjs` — signs in once (Super Admin
recommended) and visits every `/dashboard/*` route.

See earlier section for env vars and output.

## 2. Role-based access matrix

`e2e/roles-walkthrough.mjs` — signs in as each role in turn and
asserts each route matches the app's access matrix (mirrored from
`src/components/layout/Sidebar.tsx`).

### Enforcement types

| Type       | Meaning                                                               |
| ---------- | --------------------------------------------------------------------- |
| `allowed`  | Role is in the route's whitelist — page must load without errors.     |
| `hardDeny` | Route calls `<Navigate to="/dashboard" />` for unauthorised roles.    |
|            | Currently applies only to `/dashboard/treasury`.                      |
| `softDeny` | Route renders for everyone but hides gated controls. Must not crash.  |

### Credentials

Provide any subset. Roles without credentials are skipped.

```bash
export E2E_SUPER_ADMIN_EMAIL=... E2E_SUPER_ADMIN_PASSWORD=...
export E2E_TREASURER_EMAIL=...   E2E_TREASURER_PASSWORD=...
export E2E_SECRETARY_EMAIL=...   E2E_SECRETARY_PASSWORD=...
export E2E_PASTOR_EMAIL=...      E2E_PASTOR_PASSWORD=...
export E2E_ELDER_EMAIL=...       E2E_ELDER_PASSWORD=...
export E2E_MEMBER_EMAIL=...      E2E_MEMBER_PASSWORD=...

BASE_URL=http://localhost:8080 node e2e/roles-walkthrough.mjs
```

### Output

- `e2e/roles-output/report.json` — one entry per role×route
- `e2e/roles-output/{role}_dashboard_*.png` — screenshot per check
- Exit code `1` if any check failed

### Updating the matrix

When a route's role list changes in `Sidebar.tsx`, update the `ROUTES`
constant at the top of `roles-walkthrough.mjs` to match. The
`hardDeny` flag must also be set for any route that returns
`<Navigate to="/dashboard" />` for unauthorised roles.
