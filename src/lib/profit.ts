import type { Invoice, Repair, Expense, CustomerCreditTransaction, SupplierPayment } from '../types/database';
import { todayLocal } from './dates';
import { repairPayments, intakeAdvance } from './repairCash';

export interface MonthlyProfitRow {
  month: string; // YYYY-MM
  monthName: string; // e.g. "January"
  salesRevenue: number;
  costOfGoods: number;
  salesProfit: number;
  repairIncome: number;
  repairPartsAndCommission: number;
  repairProfit: number;
  expenses: number;
  netProfit: number;
  marginPercent: number;
  totalRevenue: number;
  hasData: boolean;
}

export interface DailyProfitRow {
  date: string; // YYYY-MM-DD
  dayNumber: number;
  salesRevenue: number;
  costOfGoods: number;
  salesProfit: number;
  repairIncome: number;
  repairPartsAndCommission: number;
  repairProfit: number;
  expenses: number;
  netProfit: number;
  marginPercent: number;
  totalRevenue: number;
  hasData: boolean;
}

export interface YearProfitSummary {
  year: number;
  totalRevenue: number;
  totalSalesProfit: number;
  totalRepairProfit: number;
  totalExpenses: number;
  netProfit: number;
  marginPercent: number;
  bestMonth: { monthName: string; profit: number } | null;
  months: MonthlyProfitRow[];
}

export interface DayProfitSummary {
  date: string; // YYYY-MM-DD
  salesRevenue: number;
  costOfGoods: number;
  salesProfit: number;
  repairIncome: number;
  repairPartsAndCommission: number;
  repairProfit: number;
  expenses: number;
  netProfit: number;
  marginPercent: number;
  totalRevenue: number;
  pendingRepairValue: number; // completed but not delivered
  cashIn: number; // actual cash & card collected today
  creditGiven: number; // credit extended today
  outstandingCreditTotal: number; // shop total customer credit
}

export interface DayActivityItem {
  id: string;
  type: 'sale' | 'repair_received' | 'repair_completed' | 'repair_delivered' | 'payment_received' | 'payment_made' | 'expense' | 'credit_given';
  time: string;
  title: string;
  description: string;
  amount?: number;
  profit?: number;
  actor?: string;
  badge?: string;
  raw?: any;
}

/**
 * Normalizes any timestamp or date string to local YYYY-MM-DD.
 * If input is already YYYY-MM-DD, returns it directly.
 * For ISO timestamps, parses via Date and formats using local year/month/day.
 */
export function toLocalDate(dateStr?: string | null): string {
  if (!dateStr) return '';
  const clean = dateStr.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    return clean;
  }
  try {
    const d = new Date(clean);
    if (isNaN(d.getTime())) return clean.slice(0, 10);
    return todayLocal(d);
  } catch {
    return clean.slice(0, 10);
  }
}

/**
 * Calculates profit for a single invoice.
 * Profit = sum(unit_price * qty - cost_price * qty) - discount.
 * Manual items have cost_price = 0.
 * Voided invoices yield 0 profit.
 */
export function calculateInvoiceProfit(inv: Invoice): { revenue: number; cost: number; profit: number } {
  if (inv.voided) {
    return { revenue: 0, cost: 0, profit: 0 };
  }

  let totalCost = 0;
  if (inv.items && inv.items.length > 0) {
    for (const item of inv.items) {
      const qty = item.quantity || 1;
      const cost = item.item_type === 'manual' ? 0 : (item.cost_price || 0);
      totalCost += cost * qty;
    }
  }

  // Include trade-in device valuation as part of value received so exchange sales reflect true margin
  const revenue = (inv.total_amount || 0) + (inv.exchange_device_valuation || 0);
  const profit = revenue - totalCost;

  return { revenue, cost: totalCost, profit };
}

/**
 * Calculates repair profit for a single delivered repair.
 * Profit = final price - cost of parts used - technician commission.
 */
export function calculateRepairProfit(repair: Repair): {
  income: number;
  partsCost: number;
  commission: number;
  partsAndCommission: number;
  profit: number;
} {
  const income = repair.actual_price || repair.estimated_price || 0;
  let partsCost = 0;
  if (repair.parts_used && repair.parts_used.length > 0) {
    for (const part of repair.parts_used) {
      partsCost += (part.cost_price || 0) * (part.quantity || 1);
    }
  }
  const commission = repair.technician_commission || 0;
  const partsAndCommission = partsCost + commission;
  const profit = income - partsAndCommission;

  return { income, partsCost, commission, partsAndCommission, profit };
}

/**
 * Calculates the monthly summary for a specific year (Jan–Dec).
 */
export function calculateYearProfitSummary(
  year: number,
  data: {
    invoices: Invoice[];
    repairs: Repair[];
    expenses: Expense[];
  }
): YearProfitSummary {
  const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const monthRows: MonthlyProfitRow[] = [];

  for (let m = 1; m <= 12; m++) {
    const monthStr = `${year}-${String(m).padStart(2, '0')}`;
    const monthName = MONTH_NAMES[m - 1];

    let salesRev = 0;
    let cog = 0;
    let salesProf = 0;
    let repInc = 0;
    let repPartsAndComm = 0;
    let repProf = 0;
    let expTotal = 0;
    let activityCount = 0;

    // 1. Invoices
    for (const inv of data.invoices) {
      if (inv.voided) continue;
      if (inv.invoice_type === 'repair') continue; // repair income counted via repairs
      const invDate = toLocalDate(inv.created_at);
      if (invDate.startsWith(monthStr)) {
        const { revenue, cost, profit } = calculateInvoiceProfit(inv);
        salesRev += revenue;
        cog += cost;
        salesProf += profit;
        activityCount++;
      }
    }

    // 2. Delivered Repairs in this month
    for (const rep of data.repairs) {
      if (rep.status === 'delivered') {
        const delDate = toLocalDate(rep.delivered_date || rep.received_date);
        if (delDate.startsWith(monthStr)) {
          const { income, partsAndCommission, profit } = calculateRepairProfit(rep);
          repInc += income;
          repPartsAndComm += partsAndCommission;
          repProf += profit;
          activityCount++;
        }
      }
    }

    // 3. Expenses
    for (const exp of data.expenses) {
      const expDate = toLocalDate(exp.expense_date);
      if (expDate.startsWith(monthStr)) {
        expTotal += exp.amount || 0;
        activityCount++;
      }
    }

    const netProf = salesProf + repProf - expTotal;
    const totalRev = salesRev + repInc;
    const margin = totalRev > 0 ? (netProf / totalRev) * 100 : 0;

    monthRows.push({
      month: monthStr,
      monthName,
      salesRevenue: salesRev,
      costOfGoods: cog,
      salesProfit: salesProf,
      repairIncome: repInc,
      repairPartsAndCommission: repPartsAndComm,
      repairProfit: repProf,
      expenses: expTotal,
      netProfit: netProf,
      marginPercent: margin,
      totalRevenue: totalRev,
      hasData: activityCount > 0,
    });
  }

  // Yearly aggregates
  const totalRevenue = monthRows.reduce((sum, r) => sum + r.totalRevenue, 0);
  const totalSalesProfit = monthRows.reduce((sum, r) => sum + r.salesProfit, 0);
  const totalRepairProfit = monthRows.reduce((sum, r) => sum + r.repairProfit, 0);
  const totalExpenses = monthRows.reduce((sum, r) => sum + r.expenses, 0);
  const netProfit = totalSalesProfit + totalRepairProfit - totalExpenses;
  const marginPercent = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;

  // Best month = highest net profit among months that had data
  const monthsWithData = monthRows.filter((r) => r.hasData);
  let bestMonth: { monthName: string; profit: number } | null = null;
  if (monthsWithData.length > 0) {
    const sorted = [...monthsWithData].sort((a, b) => b.netProfit - a.netProfit);
    bestMonth = {
      monthName: sorted[0].monthName,
      profit: sorted[0].netProfit,
    };
  }

  return {
    year,
    totalRevenue,
    totalSalesProfit,
    totalRepairProfit,
    totalExpenses,
    netProfit,
    marginPercent,
    bestMonth,
    months: monthRows,
  };
}

/**
 * Calculates day-by-day rows for an expanded month view.
 */
export function calculateMonthDaysProfit(
  monthStr: string, // YYYY-MM
  data: {
    invoices: Invoice[];
    repairs: Repair[];
    expenses: Expense[];
  }
): DailyProfitRow[] {
  const [yearStr, mStr] = monthStr.split('-');
  const year = parseInt(yearStr);
  const month = parseInt(mStr);
  if (!year || !month) return [];

  // Number of days in this month
  const daysInMonth = new Date(year, month, 0).getDate();
  const rows: DailyProfitRow[] = [];

  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${monthStr}-${String(day).padStart(2, '0')}`;
    let salesRev = 0;
    let cog = 0;
    let salesProf = 0;
    let repInc = 0;
    let repPartsAndComm = 0;
    let repProf = 0;
    let expTotal = 0;
    let activityCount = 0;

    for (const inv of data.invoices) {
      if (inv.voided || inv.invoice_type === 'repair') continue;
      if (toLocalDate(inv.created_at) === dateStr) {
        const { revenue, cost, profit } = calculateInvoiceProfit(inv);
        salesRev += revenue;
        cog += cost;
        salesProf += profit;
        activityCount++;
      }
    }

    for (const rep of data.repairs) {
      if (rep.status === 'delivered') {
        const delDate = toLocalDate(rep.delivered_date || rep.received_date);
        if (delDate === dateStr) {
          const { income, partsAndCommission, profit } = calculateRepairProfit(rep);
          repInc += income;
          repPartsAndComm += partsAndCommission;
          repProf += profit;
          activityCount++;
        }
      }
    }

    for (const exp of data.expenses) {
      if (toLocalDate(exp.expense_date) === dateStr) {
        expTotal += exp.amount || 0;
        activityCount++;
      }
    }

    const netProf = salesProf + repProf - expTotal;
    const totalRev = salesRev + repInc;
    const margin = totalRev > 0 ? (netProf / totalRev) * 100 : 0;

    rows.push({
      date: dateStr,
      dayNumber: day,
      salesRevenue: salesRev,
      costOfGoods: cog,
      salesProfit: salesProf,
      repairIncome: repInc,
      repairPartsAndCommission: repPartsAndComm,
      repairProfit: repProf,
      expenses: expTotal,
      netProfit: netProf,
      marginPercent: margin,
      totalRevenue: totalRev,
      hasData: activityCount > 0,
    });
  }

  return rows;
}

/**
 * Calculates summary metrics for Part B (single day).
 */
export function calculateDayProfitSummary(
  dateStr: string, // YYYY-MM-DD
  data: {
    invoices: Invoice[];
    repairs: Repair[];
    expenses: Expense[];
    creditTransactions?: CustomerCreditTransaction[];
    totalShopCustomerCredit?: number;
  }
): DayProfitSummary {
  let salesRev = 0;
  let cog = 0;
  let salesProf = 0;
  let repInc = 0;
  let repPartsAndComm = 0;
  let repProf = 0;
  let expTotal = 0;
  let cashIn = 0;
  let creditGiven = 0;

  // 1. Invoices for dateStr
  for (const inv of data.invoices) {
    if (inv.voided || inv.invoice_type === 'repair') continue;
    if (toLocalDate(inv.created_at) === dateStr) {
      const { revenue, cost, profit } = calculateInvoiceProfit(inv);
      salesRev += revenue;
      cog += cost;
      salesProf += profit;

      // Cash/Card collected on this invoice
      if (inv.payment_method === 'credit') {
        creditGiven += inv.total_amount;
        if (inv.amount_paid > 0) {
          cashIn += inv.amount_paid;
        }
      } else {
        // cash, card, multiple
        cashIn += inv.amount_paid > 0 ? Math.min(inv.amount_paid, inv.total_amount) : inv.total_amount;
        if (inv.credit_amount > 0) {
          creditGiven += inv.credit_amount;
        }
      }
    }
  }

  // 2. Repairs delivered on dateStr
  for (const rep of data.repairs) {
    if (rep.status === 'delivered') {
      const delDate = toLocalDate(rep.delivered_date || rep.received_date);
      if (delDate === dateStr) {
        const { income, partsAndCommission, profit } = calculateRepairProfit(rep);
        repInc += income;
        repPartsAndComm += partsAndCommission;
        repProf += profit;
      }
    }
    for (const p of repairPayments(rep)) {
      if (toLocalDate(p.date) === dateStr) cashIn += p.amount;
    }
  }

  // 3. Customer credit transactions
  if (data.creditTransactions) {
    for (const tx of data.creditTransactions) {
      const txDate = toLocalDate(tx.created_at);
      if (txDate === dateStr) {
        if (tx.type === 'payment_received') {
          cashIn += tx.amount || 0;
        } else if (tx.type === 'credit_taken' && tx.reason === 'reload') {
          // reload credit given
          creditGiven += tx.amount || 0;
        }
      }
    }
  }

  // 4. Expenses for dateStr
  for (const exp of data.expenses) {
    if (toLocalDate(exp.expense_date) === dateStr) {
      expTotal += exp.amount || 0;
    }
  }

  // 5. Pending repair value: Completed repairs that are NOT yet delivered
  let pendingRepairValue = 0;
  for (const rep of data.repairs) {
    if (rep.status === 'completed') {
      pendingRepairValue += rep.actual_price || rep.estimated_price || 0;
    }
  }

  const netProf = salesProf + repProf - expTotal;
  const totalRev = salesRev + repInc;
  const margin = totalRev > 0 ? (netProf / totalRev) * 100 : 0;

  return {
    date: dateStr,
    salesRevenue: salesRev,
    costOfGoods: cog,
    salesProfit: salesProf,
    repairIncome: repInc,
    repairPartsAndCommission: repPartsAndComm,
    repairProfit: repProf,
    expenses: expTotal,
    netProfit: netProf,
    marginPercent: margin,
    totalRevenue: totalRev,
    pendingRepairValue,
    cashIn,
    creditGiven,
    outstandingCreditTotal: data.totalShopCustomerCredit || 0,
  };
}

/**
 * Gathers and categorizes all day activities for Part B.
 */
export function getDayActivities(
  dateStr: string,
  data: {
    invoices: Invoice[];
    repairs: Repair[];
    expenses: Expense[];
    creditTransactions: CustomerCreditTransaction[];
    supplierPayments: SupplierPayment[];
  }
): {
  sales: DayActivityItem[];
  repairsReceived: DayActivityItem[];
  repairsCompleted: DayActivityItem[];
  repairsDelivered: DayActivityItem[];
  paymentsReceived: DayActivityItem[];
  paymentsMade: DayActivityItem[];
  expenses: DayActivityItem[];
  creditGiven: DayActivityItem[];
  timeline: DayActivityItem[];
} {
  const sales: DayActivityItem[] = [];
  const repairsReceived: DayActivityItem[] = [];
  const repairsCompleted: DayActivityItem[] = [];
  const repairsDelivered: DayActivityItem[] = [];
  const paymentsReceived: DayActivityItem[] = [];
  const paymentsMade: DayActivityItem[] = [];
  const expenses: DayActivityItem[] = [];
  const creditGiven: DayActivityItem[] = [];

  // Helper to extract HH:MM string in local time
  const formatTime = (iso?: string | null) => {
    if (!iso) return '12:00';
    try {
      const d = new Date(iso);
      if (isNaN(d.getTime())) return '12:00';
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '12:00';
    }
  };

  // 1. Sales
  for (const inv of data.invoices) {
    if (inv.voided) continue;
    if (toLocalDate(inv.created_at) === dateStr) {
      const { profit } = calculateInvoiceProfit(inv);
      const itemsSummary = inv.items?.map((it) => `${it.quantity}x ${it.description}`).join(', ') || 'Sale';
      const item: DayActivityItem = {
        id: inv.id,
        type: 'sale',
        time: formatTime(inv.created_at),
        title: `Invoice ${inv.invoice_number}`,
        description: `${inv.customer_name || 'Walk-in'} • ${itemsSummary}`,
        amount: inv.total_amount,
        profit,
        actor: inv.created_by_name || 'Staff',
        badge: inv.payment_method.toUpperCase(),
        raw: inv,
      };
      sales.push(item);

      // Payments received from sale
      if (inv.payment_method !== 'credit' && inv.total_amount > 0) {
        paymentsReceived.push({
          id: `pay-sale-${inv.id}`,
          type: 'payment_received',
          time: formatTime(inv.created_at),
          title: `Sale Payment: ${inv.invoice_number}`,
          description: `${inv.customer_name || 'Walk-in'} • ${inv.payment_method.toUpperCase()}`,
          amount: inv.amount_paid > 0 ? Math.min(inv.amount_paid, inv.total_amount) : inv.total_amount,
          actor: inv.created_by_name,
        });
      }

      // Credit given on invoice
      if (inv.payment_method === 'credit' || (inv.credit_amount && inv.credit_amount > 0)) {
        creditGiven.push({
          id: `cred-inv-${inv.id}`,
          type: 'credit_given',
          time: formatTime(inv.created_at),
          title: `Invoice Credit: ${inv.invoice_number}`,
          description: `${inv.customer_name || 'Customer'} • Due in 7 days`,
          amount: inv.credit_amount || inv.total_amount,
          actor: inv.created_by_name,
        });
      }
    }
  }

  // 2. Repairs
  for (const rep of data.repairs) {
    // 2a. Received today
    if (toLocalDate(rep.received_date) === dateStr) {
      repairsReceived.push({
        id: `rep-rec-${rep.id}`,
        type: 'repair_received',
        time: formatTime(rep.received_date),
        title: `Repair Intake: ${rep.job_number}`,
        description: `${rep.phone_model} (IMEI: ${rep.imei}) • Customer: ${rep.customer_name}`,
        amount: intakeAdvance(rep),
        badge: rep.status.toUpperCase(),
        actor: rep.technician_name,
        raw: rep,
      });

    }

    // Every payment received for this repair on the day
    repairPayments(rep).forEach((p, i) => {
      if (toLocalDate(p.date) !== dateStr || p.amount === 0) return;
      paymentsReceived.push({
        id: `pay-rep-${rep.id}-${i}`,
        type: 'payment_received',
        time: formatTime(p.date),
        title: `${p.kind === 'advance' ? 'Repair Advance' : 'Repair Balance Payment'}: ${rep.job_number}`,
        description: `${rep.phone_model} • Customer: ${rep.customer_name}`,
        amount: p.amount,
        actor: rep.technician_name,
      });
    });

    // 2b. Completed today
    if (rep.status === 'completed' || rep.status === 'delivered') {
      const compDate = toLocalDate(rep.completed_date || (rep.status === 'completed' ? rep.received_date : null));
      if (compDate === dateStr) {
        repairsCompleted.push({
          id: `rep-comp-${rep.id}`,
          type: 'repair_completed',
          time: formatTime(rep.completed_date),
          title: `Repair Completed: ${rep.job_number}`,
          description: `${rep.phone_model} (IMEI: ${rep.imei}) • Work: ${rep.work_done || 'Completed'}`,
          amount: rep.actual_price || rep.estimated_price,
          actor: rep.technician_name,
          badge: 'COMPLETED',
          raw: rep,
        });
      }
    }

    // 2c. Delivered today
    if (rep.status === 'delivered') {
      const delDate = toLocalDate(rep.delivered_date || rep.received_date);
      if (delDate === dateStr) {
        const { income, partsCost, commission, profit } = calculateRepairProfit(rep);

        repairsDelivered.push({
          id: `rep-del-${rep.id}`,
          type: 'repair_delivered',
          time: formatTime(rep.delivered_date),
          title: `Repair Delivered: ${rep.job_number}`,
          description: `${rep.phone_model} • Parts: Rs. ${partsCost.toLocaleString()} • Comm: Rs. ${commission.toLocaleString()}`,
          amount: income,
          profit,
          actor: rep.technician_name,
          badge: 'DELIVERED',
          raw: rep,
        });

      }
    }
  }

  // 3. Customer credit transactions
  for (const tx of data.creditTransactions) {
    if (toLocalDate(tx.created_at) === dateStr) {
      if (tx.type === 'payment_received') {
        paymentsReceived.push({
          id: `cct-rec-${tx.id}`,
          type: 'payment_received',
          time: formatTime(tx.created_at),
          title: `Credit Repayment Received`,
          description: `${tx.description || 'Customer credit settlement'}`,
          amount: tx.amount,
          actor: tx.created_by,
        });
      } else if (tx.type === 'credit_taken' && tx.reason === 'reload') {
        creditGiven.push({
          id: `cct-cred-${tx.id}`,
          type: 'credit_given',
          time: formatTime(tx.created_at),
          title: `Reload Credit Given`,
          description: `${tx.description || 'Mobile Reload Credit'} • Due: ${tx.due_date || '7 days'}`,
          amount: tx.amount,
          actor: tx.created_by,
        });
      }
    }
  }

  // 4. Supplier payments made
  for (const sp of data.supplierPayments) {
    if (toLocalDate(sp.payment_date) === dateStr) {
      paymentsMade.push({
        id: `sp-${sp.id}`,
        type: 'payment_made',
        time: formatTime(sp.payment_date),
        title: `Supplier Payment Made`,
        description: `${sp.notes || 'Wholesale supplier settlement'} • ${sp.payment_method.toUpperCase()}`,
        amount: sp.amount,
      });
    }
  }

  // 5. Expenses
  for (const exp of data.expenses) {
    if (toLocalDate(exp.expense_date) === dateStr) {
      expenses.push({
        id: `exp-${exp.id}`,
        type: 'expense',
        time: formatTime(exp.created_at || exp.expense_date),
        title: exp.title,
        description: `Category: ${exp.category.toUpperCase().replace('_', ' ')}${exp.notes ? ` • ${exp.notes}` : ''}`,
        amount: exp.amount,
        actor: exp.created_by,
        badge: exp.is_fixed ? 'FIXED OVERHEAD' : 'EXPENSE',
      });

      if (exp.category === 'salary') {
        paymentsMade.push({
          id: `sal-exp-${exp.id}`,
          type: 'payment_made',
          time: formatTime(exp.created_at || exp.expense_date),
          title: `Salary Payout`,
          description: exp.title,
          amount: exp.amount,
        });
      }
    }
  }

  // Merge into single chronological timeline
  const timeline = [
    ...sales,
    ...repairsReceived,
    ...repairsCompleted,
    ...repairsDelivered,
    ...paymentsReceived,
    ...paymentsMade,
    ...expenses,
    ...creditGiven,
  ].sort((a, b) => a.time.localeCompare(b.time));

  return {
    sales,
    repairsReceived,
    repairsCompleted,
    repairsDelivered,
    paymentsReceived,
    paymentsMade,
    expenses,
    creditGiven,
    timeline,
  };
}
