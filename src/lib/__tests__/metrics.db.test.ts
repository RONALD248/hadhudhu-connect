/**
 * DB cross-check regression suite.
 *
 * Recomputes every dashboard KPI and Reports metric two ways for the same
 * date range and asserts they match:
 *
 *   1. Directly in Postgres via SQL aggregates (`pg` client, PG* env vars).
 *   2. In JS via the pure helpers in `src/lib/metrics.ts`, fed the same
 *      row-level data the UI hooks receive.
 *
 * Skips gracefully when PG* env vars are not present (e.g. CI without the
 * managed DB), so this file is safe to keep in the default test run.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Client } from 'pg';
import {
  filterPaymentsInRange,
  sumAmount,
  sumTithe,
  uniqueContributors,
  averageMonthlyYTD,
  categoryTotals,
  totalMembers,
  activeMembers,
  baptizedMembers,
  baptizedPct,
  activeDepartments,
  attendanceStats,
  type MetricPayment,
  type MetricProfile,
  type MetricDepartment,
  type MetricService,
  type MetricAttendance,
} from '@/lib/metrics';

const hasDb = !!process.env.PGHOST;
const d = hasDb ? describe : describe.skip;

// Match Reports.tsx: "YTD" = payment_date starts with current year.
const YEAR = new Date().getFullYear();
const YEAR_START = `${YEAR}-01-01`;
const YEAR_END = `${YEAR}-12-31`;

// A narrower window inside the year, for range-based checks.
const RANGE_START = `${YEAR}-01-01`;
const RANGE_END = `${YEAR}-07-31`;

let client: Client;

d('metrics: dashboard KPIs match SQL aggregates', () => {
  beforeAll(async () => {
    // Managed PG* env vars use TLS with a self-signed chain; skip verify.
    client = new Client({ ssl: { rejectUnauthorized: false } });
    await client.connect();
  });
  afterAll(async () => {
    await client?.end();
  });

  // ---------------- Payments ----------------

  async function loadPayments(): Promise<MetricPayment[]> {
    const { rows } = await client.query(
      `SELECT p.id, p.user_id, p.amount::text AS amount,
              to_char(p.payment_date, 'YYYY-MM-DD') AS payment_date,
              c.code AS cat_code, c.name AS cat_name
         FROM payments p
    LEFT JOIN payment_categories c ON c.id = p.category_id
        WHERE COALESCE(p.is_deleted, false) = false`,
    );
    return rows.map((r) => ({
      id: r.id,
      user_id: r.user_id,
      amount: r.amount,
      payment_date: r.payment_date,
      payment_categories: { code: r.cat_code, name: r.cat_name },
    }));
  }

  it('total sum in a date range matches SUM(amount)', async () => {
    const payments = await loadPayments();
    const inRange = filterPaymentsInRange(payments, RANGE_START, RANGE_END);
    const helper = sumAmount(inRange);
    const { rows } = await client.query(
      `SELECT COALESCE(SUM(amount), 0)::float8 AS total
         FROM payments
        WHERE COALESCE(is_deleted, false) = false
          AND payment_date BETWEEN $1 AND $2`,
      [RANGE_START, RANGE_END],
    );
    expect(helper).toBeCloseTo(Number(rows[0].total), 2);
  });

  it('tithe-only sum matches SQL filter on category code/name', async () => {
    const payments = await loadPayments();
    const inRange = filterPaymentsInRange(payments, RANGE_START, RANGE_END);
    const helper = sumTithe(inRange);
    const { rows } = await client.query(
      `SELECT COALESCE(SUM(p.amount), 0)::float8 AS total
         FROM payments p
    LEFT JOIN payment_categories c ON c.id = p.category_id
        WHERE COALESCE(p.is_deleted, false) = false
          AND p.payment_date BETWEEN $1 AND $2
          AND (UPPER(COALESCE(c.code,'')) = 'TITHE'
               OR UPPER(COALESCE(c.name,'')) LIKE '%TITHE%')`,
      [RANGE_START, RANGE_END],
    );
    expect(helper).toBeCloseTo(Number(rows[0].total), 2);
  });

  it('unique contributors matches COUNT(DISTINCT user_id)', async () => {
    const payments = await loadPayments();
    const inRange = filterPaymentsInRange(payments, YEAR_START, YEAR_END);
    const helper = uniqueContributors(inRange);
    const { rows } = await client.query(
      `SELECT COUNT(DISTINCT user_id)::int AS n
         FROM payments
        WHERE COALESCE(is_deleted, false) = false
          AND payment_date BETWEEN $1 AND $2`,
      [YEAR_START, YEAR_END],
    );
    expect(helper).toBe(rows[0].n);
  });

  it('averageMonthlyYTD matches SQL YTD SUM ÷ months elapsed', async () => {
    const payments = await loadPayments();
    const now = new Date();
    const helper = averageMonthlyYTD(payments, YEAR, now);
    const { rows } = await client.query(
      `SELECT COALESCE(SUM(amount), 0)::float8 AS total
         FROM payments
        WHERE COALESCE(is_deleted, false) = false
          AND payment_date BETWEEN $1 AND $2`,
      [YEAR_START, YEAR_END],
    );
    const monthsElapsed = now.getMonth() + 1;
    const expected =
      monthsElapsed > 0 ? Number(rows[0].total) / monthsElapsed : 0;
    expect(helper).toBeCloseTo(expected, 2);
  });

  it('categoryTotals matches SUM(amount) GROUP BY category name', async () => {
    const payments = await loadPayments();
    const inRange = filterPaymentsInRange(payments, YEAR_START, YEAR_END);
    const helper = categoryTotals(inRange);
    const { rows } = await client.query(
      `SELECT COALESCE(c.name, 'Other') AS name,
              COALESCE(SUM(p.amount), 0)::float8 AS total
         FROM payments p
    LEFT JOIN payment_categories c ON c.id = p.category_id
        WHERE COALESCE(p.is_deleted, false) = false
          AND p.payment_date BETWEEN $1 AND $2
        GROUP BY COALESCE(c.name, 'Other')`,
      [YEAR_START, YEAR_END],
    );
    const expected: Record<string, number> = {};
    for (const r of rows) expected[r.name] = Number(r.total);
    // Same keyset and per-key totals.
    expect(Object.keys(helper).sort()).toEqual(Object.keys(expected).sort());
    for (const k of Object.keys(expected)) {
      expect(helper[k]).toBeCloseTo(expected[k], 2);
    }
  });

  // ---------------- Profiles / Departments ----------------

  it('member counts match SQL counts', async () => {
    const { rows: pr } = await client.query(
      `SELECT id, is_active,
              to_char(baptism_date, 'YYYY-MM-DD') AS baptism_date
         FROM profiles`,
    );
    const profiles: MetricProfile[] = pr.map((r) => ({
      id: r.id,
      is_active: r.is_active,
      baptism_date: r.baptism_date,
    }));
    const { rows: agg } = await client.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE is_active)::int AS active,
              COUNT(*) FILTER (WHERE baptism_date IS NOT NULL)::int AS baptized
         FROM profiles`,
    );
    expect(totalMembers(profiles)).toBe(agg[0].total);
    expect(activeMembers(profiles)).toBe(agg[0].active);
    expect(baptizedMembers(profiles)).toBe(agg[0].baptized);
    const expectedPct =
      agg[0].total > 0
        ? Math.round((agg[0].baptized / agg[0].total) * 100)
        : 0;
    expect(baptizedPct(profiles)).toBe(expectedPct);
  });

  it('activeDepartments matches SQL count', async () => {
    const { rows } = await client.query(
      `SELECT id, is_active FROM departments
        WHERE COALESCE(is_deleted, false) = false`,
    );
    const depts: MetricDepartment[] = rows.map((r) => ({
      id: r.id,
      is_active: r.is_active,
    }));
    const { rows: agg } = await client.query(
      `SELECT COUNT(*) FILTER (WHERE is_active)::int AS n
         FROM departments
        WHERE COALESCE(is_deleted, false) = false`,
    );
    expect(activeDepartments(depts)).toBe(agg[0].n);
  });

  // ---------------- Attendance ----------------

  it('attendanceStats matches SQL aggregates for a date range', async () => {
    const { rows: sRows } = await client.query(
      `SELECT id, service_type,
              to_char(service_date, 'YYYY-MM-DD') AS service_date
         FROM church_services
        WHERE COALESCE(is_deleted, false) = false
          AND service_date BETWEEN $1 AND $2`,
      [RANGE_START, RANGE_END],
    );
    const services: MetricService[] = sRows;

    let attendance: MetricAttendance[] = [];
    if (services.length > 0) {
      const ids = services.map((s) => s.id);
      const { rows: aRows } = await client.query(
        `SELECT service_id FROM attendance_records
          WHERE COALESCE(is_deleted, false) = false
            AND service_id = ANY($1::uuid[])`,
        [ids],
      );
      attendance = aRows;
    }

    const helper = attendanceStats(services, attendance);

    const { rows: agg } = await client.query(
      `WITH s AS (
         SELECT id, service_type FROM church_services
          WHERE COALESCE(is_deleted, false) = false
            AND service_date BETWEEN $1 AND $2
       ),
       a AS (
         SELECT ar.service_id
           FROM attendance_records ar
           JOIN s ON s.id = ar.service_id
          WHERE COALESCE(ar.is_deleted, false) = false
       )
       SELECT (SELECT COUNT(*) FROM s)::int AS total_services,
              (SELECT COUNT(*) FROM a)::int AS total_attendance`,
      [RANGE_START, RANGE_END],
    );
    expect(helper.totalServices).toBe(agg[0].total_services);
    expect(helper.totalAttendance).toBe(agg[0].total_attendance);
    const expectedAvg =
      agg[0].total_services > 0
        ? Math.round(agg[0].total_attendance / agg[0].total_services)
        : 0;
    expect(helper.averageAttendance).toBe(expectedAvg);

    // Per service-type breakdown.
    const { rows: btRows } = await client.query(
      `SELECT s.service_type,
              COUNT(*)::int AS count,
              COALESCE(SUM(a.n), 0)::int AS total_attendance
         FROM church_services s
    LEFT JOIN (
           SELECT service_id, COUNT(*)::int AS n
             FROM attendance_records
            WHERE COALESCE(is_deleted, false) = false
            GROUP BY service_id
         ) a ON a.service_id = s.id
        WHERE COALESCE(s.is_deleted, false) = false
          AND s.service_date BETWEEN $1 AND $2
        GROUP BY s.service_type`,
      [RANGE_START, RANGE_END],
    );
    for (const r of btRows) {
      const bucket = helper.byServiceType[r.service_type];
      expect(bucket, `bucket ${r.service_type}`).toBeDefined();
      expect(bucket.count).toBe(r.count);
      expect(bucket.totalAttendance).toBe(r.total_attendance);
    }
    // No extra buckets in helper.
    expect(Object.keys(helper.byServiceType).sort()).toEqual(
      btRows.map((r) => r.service_type).sort(),
    );
  });
});

// Fallback so the file always has at least one test even when the DB
// is unavailable (keeps Vitest from flagging "no test found").
if (!hasDb) {
  describe('metrics: dashboard KPIs match SQL aggregates', () => {
    it.skip('skipped: PG* env vars not present', () => {});
  });
}
