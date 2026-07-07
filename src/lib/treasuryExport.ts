import * as XLSX from 'xlsx';
import { format } from 'date-fns';

type AnyRow = Record<string, string | number | null | undefined>;

const fmtDate = (d?: string | null) => (d ? format(new Date(d), 'yyyy-MM-dd') : '');
const fmtDateTime = (d?: string | null) => (d ? format(new Date(d), 'yyyy-MM-dd HH:mm') : '');
const fmtMethod = (m?: string) => {
  const map: Record<string, string> = {
    cash: 'Cash', mpesa: 'M-Pesa', bank_transfer: 'Bank Transfer', cheque: 'Cheque',
  };
  return m ? map[m] || m : '';
};

export interface TreasuryExportInput {
  payments: any[];
  pledges: any[];
  confirmations: any[];
  profiles: any[];
  categories: any[];
}

function buildRows({ payments, pledges, confirmations, profiles, categories }: TreasuryExportInput) {
  const profileByUserId = new Map(profiles.map((p) => [p.user_id, p]));
  const confByPaymentId = new Map(confirmations.map((c) => [c.payment_id, c]));
  const catById = new Map(categories.map((c) => [c.id, c]));

  const memberName = (userId: string) => {
    const p = profileByUserId.get(userId);
    return p ? `${p.first_name} ${p.last_name}`.trim() : '';
  };

  const paymentRows: AnyRow[] = payments.map((p) => {
    const conf = confByPaymentId.get(p.id);
    const cat = p.payment_categories || catById.get(p.category_id);
    return {
      'Payment Date': fmtDate(p.payment_date),
      'Member': memberName(p.user_id),
      'Category': cat?.name || '',
      'Amount (KES)': Number(p.amount) || 0,
      'Method': fmtMethod(p.payment_method),
      'Reference': p.reference_number || '',
      'Receipt No': conf?.receipt_number || '',
      'Status': conf?.status || 'pending',
      'Treasurer Confirmed': fmtDateTime(conf?.treasurer_confirmed_at),
      'Secretary Confirmed': fmtDateTime(conf?.secretary_confirmed_at),
      'Description': p.description || '',
    };
  });

  const pledgeRows: AnyRow[] = pledges.map((pl) => {
    const cat = pl.payment_categories || catById.get(pl.category_id);
    const amount = Number(pl.amount) || 0;
    const fulfilled = Number(pl.fulfilled_amount) || 0;
    return {
      'Member': memberName(pl.user_id),
      'Category': cat?.name || '',
      'Pledged (KES)': amount,
      'Fulfilled (KES)': fulfilled,
      'Balance (KES)': Math.max(amount - fulfilled, 0),
      'Fulfillment %': amount > 0 ? Math.round((fulfilled / amount) * 100) : 0,
      'Status': pl.status || '',
      'Start Date': fmtDate(pl.start_date),
      'Due Date': fmtDate(pl.due_date),
      'Notes': pl.notes || '',
    };
  });

  // Category summary from payments
  const catTotals = new Map<string, { count: number; total: number }>();
  payments.forEach((p) => {
    const name = p.payment_categories?.name || catById.get(p.category_id)?.name || 'Uncategorized';
    const cur = catTotals.get(name) || { count: 0, total: 0 };
    cur.count += 1;
    cur.total += Number(p.amount) || 0;
    catTotals.set(name, cur);
  });
  const categoryRows: AnyRow[] = Array.from(catTotals.entries())
    .sort((a, b) => b[1].total - a[1].total)
    .map(([name, v]) => ({
      'Category': name,
      'Payment Count': v.count,
      'Total (KES)': v.total,
    }));

  const grandTotal = payments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const totalPledged = pledges.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const totalFulfilled = pledges.reduce((s, p) => s + (Number(p.fulfilled_amount) || 0), 0);

  const summaryRows: AnyRow[] = [
    { Metric: 'Report Generated', Value: fmtDateTime(new Date().toISOString()) },
    { Metric: 'Total Payments', Value: payments.length },
    { Metric: 'Total Collected (KES)', Value: grandTotal },
    { Metric: 'Total Pledges', Value: pledges.length },
    { Metric: 'Total Pledged (KES)', Value: totalPledged },
    { Metric: 'Total Fulfilled (KES)', Value: totalFulfilled },
    { Metric: 'Pledge Balance (KES)', Value: Math.max(totalPledged - totalFulfilled, 0) },
    { Metric: 'Confirmed Receipts', Value: confirmations.filter((c) => c.status === 'confirmed').length },
    { Metric: 'Pending Confirmations', Value: confirmations.filter((c) => c.status !== 'confirmed').length },
  ];

  return { paymentRows, pledgeRows, categoryRows, summaryRows };
}

function toCSV(rows: AnyRow[]): string {
  if (!rows.length) return '';
  const headers = Object.keys(rows[0]);
  const escape = (v: unknown) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [
    headers.join(','),
    ...rows.map((r) => headers.map((h) => escape(r[h])).join(',')),
  ].join('\n');
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const stamp = () => format(new Date(), 'yyyyMMdd-HHmm');

export function exportTreasuryCSV(input: TreasuryExportInput, filenamePrefix = 'treasury') {
  const { paymentRows, pledgeRows, categoryRows, summaryRows } = buildRows(input);
  const sections = [
    { title: 'SUMMARY', rows: summaryRows },
    { title: 'CATEGORY BREAKDOWN', rows: categoryRows },
    { title: 'PAYMENTS', rows: paymentRows },
    { title: 'PLEDGES', rows: pledgeRows },
  ];
  const csv = sections
    .map((s) => `${s.title}\n${toCSV(s.rows)}`)
    .join('\n\n');
  download(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${filenamePrefix}-${stamp()}.csv`);
}

export function exportTreasuryXLSX(input: TreasuryExportInput, filenamePrefix = 'treasury') {
  const { paymentRows, pledgeRows, categoryRows, summaryRows } = buildRows(input);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Summary');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(categoryRows), 'Categories');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(paymentRows), 'Payments');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(pledgeRows), 'Pledges');
  XLSX.writeFile(wb, `${filenamePrefix}-${stamp()}.xlsx`);
}
