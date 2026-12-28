/**
 * Local date and month helpers for POS operations in local timezone.
 * Avoids UTC date mismatch bugs caused by new Date().toISOString().split('T')[0].
 */

export function todayLocal(d = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function monthLocal(d = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function formatMonthName(monthStr: string): string {
  // monthStr is YYYY-MM
  const [year, month] = monthStr.split('-').map(Number);
  if (!year || !month) return monthStr;
  const d = new Date(year, month - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

export function formatShortMonth(monthStr: string): string {
  const [year, month] = monthStr.split('-').map(Number);
  if (!year || !month) return monthStr;
  const d = new Date(year, month - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'short' });
}

export function getLastNMonths(n = 6, referenceDate = new Date()): string[] {
  const months: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(referenceDate.getFullYear(), referenceDate.getMonth() - i, 1);
    months.push(monthLocal(d));
  }
  return months;
}

/** Local calendar day (YYYY-MM-DD) of an ISO timestamp. Plain dates are returned unchanged. */
export function localDay(value?: string | null): string {
  if (!value) return '';
  if (value.length <= 10) return value;
  const d = new Date(value);
  return isNaN(d.getTime()) ? value.slice(0, 10) : todayLocal(d);
}
