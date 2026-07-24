/**
 * Pure aggregation helpers used by dashboards and the Reports page.
 *
 * All functions are pure and side-effect free so they can be cross-checked
 * against SQL aggregates in `src/lib/__tests__/metrics.db.test.ts`.
 *
 * The shapes below intentionally match the react-query payloads used by the
 * UI (see `usePayments`, `useProfiles`, `useAttendance`, `useDepartments`).
 */

export interface MetricPayment {
  id: string;
  user_id: string;
  amount: number | string;
  payment_date: string; // ISO date (YYYY-MM-DD or full ISO)
  payment_categories?: { code?: string | null; name?: string | null } | null;
}

export interface MetricProfile {
  id: string;
  is_active?: boolean | null;
  baptism_date?: string | null;
}

export interface MetricDepartment {
  id: string;
  is_active?: boolean | null;
}

export interface MetricService {
  id: string;
  service_type: string;
  service_date: string;
}

export interface MetricAttendance {
  service_id: string;
}

// ---------- Payments ----------

/** Inclusive `[startISO, endISO]` filter on payment_date. */
export function filterPaymentsInRange<T extends MetricPayment>(
  payments: T[],
  startISO: string,
  endISO: string,
): T[] {
  return payments.filter(
    (p) => p.payment_date >= startISO && p.payment_date <= endISO,
  );
}

export function sumAmount(payments: MetricPayment[]): number {
  return payments.reduce((s, p) => s + Number(p.amount), 0);
}

export function isTithe(p: MetricPayment): boolean {
  const code = (p.payment_categories?.code || '').toUpperCase();
  const name = (p.payment_categories?.name || '').toUpperCase();
  return code === 'TITHE' || name.includes('TITHE');
}

export function sumTithe(payments: MetricPayment[]): number {
  return sumAmount(payments.filter(isTithe));
}

export function uniqueContributors(payments: MetricPayment[]): number {
  return new Set(payments.map((p) => p.user_id)).size;
}

/** YTD total ÷ months elapsed so far this year (matches Reports.tsx). */
export function averageMonthlyYTD(
  payments: MetricPayment[],
  year: number,
  now: Date = new Date(),
): number {
  const ytd = payments.filter((p) => p.payment_date.startsWith(String(year)));
  const total = sumAmount(ytd);
  const monthsElapsed =
    now.getFullYear() === year ? now.getMonth() + 1 : 12;
  return monthsElapsed > 0 ? total / monthsElapsed : 0;
}

/** Category name → total (fallback bucket "Other"). */
export function categoryTotals(
  payments: MetricPayment[],
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of payments) {
    const name = p.payment_categories?.name || 'Other';
    out[name] = (out[name] || 0) + Number(p.amount);
  }
  return out;
}

// ---------- Profiles / Departments ----------

export function totalMembers(profiles: MetricProfile[]): number {
  return profiles.length;
}
export function activeMembers(profiles: MetricProfile[]): number {
  return profiles.filter((p) => p.is_active).length;
}
export function baptizedMembers(profiles: MetricProfile[]): number {
  return profiles.filter((p) => p.baptism_date).length;
}
export function baptizedPct(profiles: MetricProfile[]): number {
  const t = totalMembers(profiles);
  return t > 0 ? Math.round((baptizedMembers(profiles) / t) * 100) : 0;
}
export function activeDepartments(departments: MetricDepartment[]): number {
  return departments.filter((d) => d.is_active).length;
}

// ---------- Attendance ----------

export interface AttendanceStats {
  totalServices: number;
  totalAttendance: number;
  averageAttendance: number;
  byServiceType: Record<string, { count: number; totalAttendance: number }>;
}

/** Mirrors `useAttendanceStats` in `useAttendance.ts`. */
export function attendanceStats(
  services: MetricService[],
  attendance: MetricAttendance[],
): AttendanceStats {
  if (services.length === 0) {
    return {
      totalServices: 0,
      totalAttendance: 0,
      averageAttendance: 0,
      byServiceType: {},
    };
  }
  const serviceIds = new Set(services.map((s) => s.id));
  const attendanceForServices = attendance.filter((a) =>
    serviceIds.has(a.service_id),
  );
  const perService: Record<string, number> = {};
  for (const a of attendanceForServices) {
    perService[a.service_id] = (perService[a.service_id] || 0) + 1;
  }
  const byServiceType: AttendanceStats['byServiceType'] = {};
  for (const s of services) {
    if (!byServiceType[s.service_type]) {
      byServiceType[s.service_type] = { count: 0, totalAttendance: 0 };
    }
    byServiceType[s.service_type].count++;
    byServiceType[s.service_type].totalAttendance += perService[s.id] || 0;
  }
  const totalServices = services.length;
  const totalAttendance = attendanceForServices.length;
  return {
    totalServices,
    totalAttendance,
    averageAttendance:
      totalServices > 0 ? Math.round(totalAttendance / totalServices) : 0,
    byServiceType,
  };
}
