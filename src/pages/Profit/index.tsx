import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useShop } from '../../context/ShopContext';
import { dataStore } from '../../lib/dataStore';
import { todayLocal } from '../../lib/dates';
import { Invoice } from '../../types/database';
import {
  calculateYearProfitSummary,
  calculateMonthDaysProfit,
  calculateDayProfitSummary,
  getDayActivities,
  DayActivityItem,
} from '../../lib/profit';
import {
  TrendingUp,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Download,
  Printer,
  DollarSign,
  Award,
  Info,
  Clock,
  ShoppingCart,
  Wrench,
  Truck,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  CreditCard,
  Banknote,
  ArrowDownLeft,
  ArrowUpRight,
  HelpCircle,
  Eye,
  FileSpreadsheet,
  Coffee,
  X,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
  ReferenceLine
} from 'recharts';
import { PrintInvoiceModal } from '../../components/common/PrintInvoiceModal';

export const ProfitPage: React.FC = () => {
  const { currency, settings } = useShop();

  // Data store state
  const [invoices, setInvoices] = useState(dataStore.invoices);
  const [repairs, setRepairs] = useState(dataStore.repairs);
  const [expenses, setExpenses] = useState(dataStore.expenses);
  const [creditTransactions, setCreditTransactions] = useState(dataStore.creditTransactions);
  const [supplierPayments, setSupplierPayments] = useState(dataStore.supplierPayments);
  const [customers, setCustomers] = useState(dataStore.customers);

  // Helper to format Date to YYYY-MM-DD
  const formatIsoDate = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  // Active top-level subtab: 'monthly' | 'daily' | 'range'
  const [viewMode, setViewMode] = useState<'monthly' | 'daily' | 'range'>('monthly');

  // Year state for Monthly view
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [expandedMonth, setExpandedMonth] = useState<string | null>(null);

  // Date state for Day Lookup
  const [selectedDate, setSelectedDate] = useState<string>(todayLocal());

  // Date state for Date Range View
  const [rangeFrom, setRangeFrom] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return formatIsoDate(d);
  });
  const [rangeTo, setRangeTo] = useState<string>(todayLocal());

  // Day activity display mode: 'grouped' | 'timeline'
  const [dayActivityMode, setDayActivityMode] = useState<'grouped' | 'timeline'>('grouped');

  // Collapsed states for activity groups & selected dropdown category
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [selectedActivityGroup, setSelectedActivityGroup] = useState<
    'sales' | 'repairs_received' | 'repairs_completed' | 'repairs_delivered' | 'payments_received' | 'payments_made' | 'expenses' | 'credit_given'
  >('sales');

  // Info banner collapsible state
  const [showHowCalculated, setShowHowCalculated] = useState<boolean>(false);

  // Print states
  const [printType, setPrintType] = useState<'month_table' | 'day_report' | 'range_report' | null>(null);

  // Selected invoice for reprint from sales list
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [showInvoiceModal, setShowInvoiceModal] = useState<boolean>(false);

  // Subscribe to dataStore changes
  useEffect(() => {
    const update = () => {
      setInvoices([...dataStore.invoices]);
      setRepairs([...dataStore.repairs]);
      setExpenses([...dataStore.expenses]);
      setCreditTransactions([...dataStore.creditTransactions]);
      setSupplierPayments([...dataStore.supplierPayments]);
      setCustomers([...dataStore.customers]);
    };
    const unsub = dataStore.subscribe(update);
    return unsub;
  }, []);

  // Format currency
  const formatRs = (val: number, showSign = false): string => {
    const formatted = Math.abs(val).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    if (showSign) {
      if (val < 0) return `- ${currency} ${formatted}`;
      if (val > 0) return `+ ${currency} ${formatted}`;
      return `${currency} 0.00`;
    }
    return val < 0 ? `- ${currency} ${formatted}` : `${currency} ${formatted}`;
  };

  // Total shop customer credit
  const totalShopCustomerCredit = useMemo(() => {
    return customers.reduce((sum, c) => sum + (c.credit_balance || 0), 0);
  }, [customers]);

  // Memoized calculations for selected year
  const yearSummary = useMemo(() => {
    return calculateYearProfitSummary(selectedYear, { invoices, repairs, expenses });
  }, [selectedYear, invoices, repairs, expenses]);

  // Memoized calculations for expanded month daily breakdown
  const expandedMonthDays = useMemo(() => {
    if (!expandedMonth) return [];
    return calculateMonthDaysProfit(expandedMonth, { invoices, repairs, expenses });
  }, [expandedMonth, invoices, repairs, expenses]);

  // Memoized calculations for selected day
  const daySummary = useMemo(() => {
    return calculateDayProfitSummary(selectedDate, {
      invoices,
      repairs,
      expenses,
      creditTransactions,
      totalShopCustomerCredit,
    });
  }, [selectedDate, invoices, repairs, expenses, creditTransactions, totalShopCustomerCredit]);

  // Memoized activities for selected day
  const dayActivities = useMemo(() => {
    return getDayActivities(selectedDate, {
      invoices,
      repairs,
      expenses,
      creditTransactions,
      supplierPayments,
    });
  }, [selectedDate, invoices, repairs, expenses, creditTransactions, supplierPayments]);

  // Memoized calculations for selected date range (Multi-day analysis)
  const rangeDays = useMemo(() => {
    if (!rangeFrom || !rangeTo || rangeFrom > rangeTo) return [];
    const from = new Date(rangeFrom + 'T00:00:00');
    const to = new Date(rangeTo + 'T00:00:00');
    const days: Array<ReturnType<typeof calculateDayProfitSummary>> = [];

    const cur = new Date(from);
    while (cur <= to) {
      const dateStr = formatIsoDate(cur);
      const summary = calculateDayProfitSummary(dateStr, {
        invoices,
        repairs,
        expenses,
        creditTransactions,
        totalShopCustomerCredit,
      });
      days.push(summary);
      cur.setDate(cur.getDate() + 1);
    }
    return days;
  }, [rangeFrom, rangeTo, invoices, repairs, expenses, creditTransactions, totalShopCustomerCredit]);

  const rangeTotals = useMemo(() => {
    let posSales = 0;
    let costOfGoods = 0;
    let posProfit = 0;
    let repairIncome = 0;
    let repairPartsAndCommission = 0;
    let repairProfit = 0;
    let expensesTotal = 0;
    let netProfit = 0;
    let activeDaysCount = 0;

    for (const d of rangeDays) {
      posSales += d.salesRevenue;
      costOfGoods += d.costOfGoods;
      posProfit += d.salesProfit;
      repairIncome += d.repairIncome;
      repairPartsAndCommission += d.repairPartsAndCommission;
      repairProfit += d.repairProfit;
      expensesTotal += d.expenses;
      netProfit += d.netProfit;
      if (d.totalRevenue > 0 || d.expenses > 0) activeDaysCount++;
    }

    const combinedInflow = posSales + repairIncome;
    const marginPercent = combinedInflow > 0 ? (netProfit / combinedInflow) * 100 : 0;
    const avgDailyProfit = rangeDays.length > 0 ? netProfit / rangeDays.length : 0;

    return {
      posSales,
      costOfGoods,
      posProfit,
      repairIncome,
      repairPartsAndCommission,
      repairProfit,
      expensesTotal,
      netProfit,
      combinedInflow,
      marginPercent,
      avgDailyProfit,
      activeDaysCount,
      totalDays: rangeDays.length,
    };
  }, [rangeDays]);

  // Quick Presets for Date Range
  const handleRangePreset = (daysCount: number) => {
    const to = new Date();
    const from = new Date();
    from.setDate(to.getDate() - (daysCount - 1));
    setRangeFrom(formatIsoDate(from));
    setRangeTo(formatIsoDate(to));
  };

  const handleThisMonthPreset = () => {
    const to = new Date();
    const from = new Date(to.getFullYear(), to.getMonth(), 1);
    setRangeFrom(formatIsoDate(from));
    setRangeTo(formatIsoDate(to));
  };

  // Toggle group collapse
  const toggleGroup = (key: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // CSV Export for monthly table
  const handleExportCSV = () => {
    const headers = [
      'Month',
      'Sales Revenue',
      'Cost of Goods',
      'Sales Profit',
      'Repair Income',
      'Repair Parts & Commission',
      'Repair Profit',
      'Expenses',
      'Net Profit',
      'Margin %',
    ];

    const rows = yearSummary.months.map((m) => [
      m.monthName,
      m.hasData ? m.salesRevenue.toFixed(2) : '0.00',
      m.hasData ? m.costOfGoods.toFixed(2) : '0.00',
      m.hasData ? m.salesProfit.toFixed(2) : '0.00',
      m.hasData ? m.repairIncome.toFixed(2) : '0.00',
      m.hasData ? m.repairPartsAndCommission.toFixed(2) : '0.00',
      m.hasData ? m.repairProfit.toFixed(2) : '0.00',
      m.hasData ? m.expenses.toFixed(2) : '0.00',
      m.hasData ? m.netProfit.toFixed(2) : '0.00',
      m.hasData ? `${m.marginPercent.toFixed(1)}%` : '0.0%',
    ]);

    // Totals row
    rows.push([
      'TOTAL',
      yearSummary.totalRevenue.toFixed(2),
      (yearSummary.totalRevenue - yearSummary.totalSalesProfit).toFixed(2),
      yearSummary.totalSalesProfit.toFixed(2),
      yearSummary.months.reduce((s, r) => s + r.repairIncome, 0).toFixed(2),
      yearSummary.months.reduce((s, r) => s + r.repairPartsAndCommission, 0).toFixed(2),
      yearSummary.totalRepairProfit.toFixed(2),
      yearSummary.totalExpenses.toFixed(2),
      yearSummary.netProfit.toFixed(2),
      `${yearSummary.marginPercent.toFixed(1)}%`,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Ahesh_Phones_Profit_${selectedYear}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // CSV Export for Date Range table
  const handleExportRangeCSV = () => {
    const headers = [
      'Date',
      'Day',
      'POS Sales Revenue',
      'Cost of Goods',
      'POS Gross Profit',
      'Repair Income',
      'Repair Parts & Tech Comm',
      'Repair Profit',
      'Shop Expenses',
      'Net Profit',
      'Margin %',
    ];

    const rows = rangeDays.map((d) => [
      d.date,
      new Date(d.date + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short' }),
      d.salesRevenue.toFixed(2),
      d.costOfGoods.toFixed(2),
      d.salesProfit.toFixed(2),
      d.repairIncome.toFixed(2),
      d.repairPartsAndCommission.toFixed(2),
      d.repairProfit.toFixed(2),
      d.expenses.toFixed(2),
      d.netProfit.toFixed(2),
      `${d.marginPercent.toFixed(1)}%`,
    ]);

    rows.push([
      'TOTAL',
      `${rangeDays.length} Days`,
      rangeTotals.posSales.toFixed(2),
      rangeTotals.costOfGoods.toFixed(2),
      rangeTotals.posProfit.toFixed(2),
      rangeTotals.repairIncome.toFixed(2),
      rangeTotals.repairPartsAndCommission.toFixed(2),
      rangeTotals.repairProfit.toFixed(2),
      rangeTotals.expensesTotal.toFixed(2),
      rangeTotals.netProfit.toFixed(2),
      `${rangeTotals.marginPercent.toFixed(1)}%`,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Ahesh_Phones_Profit_Range_${rangeFrom}_to_${rangeTo}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Print handlers
  const handlePrint = (type: 'month_table' | 'day_report' | 'range_report') => {
    setPrintType(type);
    document.documentElement.classList.add('print-a4');
    setTimeout(async () => {
      const printRoot = document.getElementById('print-root');
      if (window.electronAPI?.printHtml && printRoot?.innerHTML) {
        const fullHtml = `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8"/>
            <title>Profit Report - ${type}</title>
            <style>
              @page { size: A4 portrait; margin: 12mm; }
              * { box-sizing: border-box; }
              body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #000; background: #fff; margin: 0; padding: 16px; }
              table { width: 100%; border-collapse: collapse; font-size: 11px; }
              th, td { border: 1px solid #cbd5e1; padding: 6px 8px; }
              th { background: #f8fafc; font-weight: bold; }
              .text-right { text-align: right; }
              .font-bold { font-weight: 700; }
              .font-mono { font-family: monospace; }
            </style>
          </head>
          <body>
            ${printRoot.innerHTML}
          </body>
          </html>
        `;
        await window.electronAPI.printHtml({
          html: fullHtml,
          openInBrowser: true,
          defaultName: `Profit_${type}_${Date.now()}`,
        });
      } else {
        window.print();
      }
      document.documentElement.classList.remove('print-a4');
      setPrintType(null);
    }, 200);
  };

  // Current month string YYYY-MM
  const currentMonthStr = todayLocal().slice(0, 7);

  // Jump to specific day from monthly day-by-day table
  const handleJumpToDay = (dateStr: string) => {
    setSelectedDate(dateStr);
    setViewMode('daily');
  };

  // Prev / Next day helpers
  const handleShiftDay = (deltaDays: number) => {
    const parts = selectedDate.split('-').map(Number);
    const d = new Date(parts[0], parts[1] - 1, parts[2] + deltaDays);
    setSelectedDate(todayLocal(d));
  };

  return (
    <div className="flex-1 flex flex-col p-6 overflow-hidden bg-slate-100 text-slate-800 select-none">
      {/* Top Header */}
      <div className="flex items-center justify-between pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-black text-slate-800 flex items-center gap-2.5">
            <TrendingUp className="w-6 h-6 text-brand-600" />
            <span>Shop Profit &amp; Loss Analysis</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Monthly P&amp;L table, daily transaction timeline, and cost of goods tracking (Owner Only)
          </p>
        </div>

        {/* View Mode Switcher */}
        <div className="flex items-center gap-3">
          <div className="flex bg-white p-1 rounded-xl border border-slate-200 shadow-sm">
            <button
              onClick={() => setViewMode('monthly')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'monthly'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Calendar className="w-4 h-4" />
              <span>Monthly Report (Year View)</span>
            </button>
            <button
              onClick={() => setViewMode('daily')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'daily'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>Day Lookup &amp; Timeline</span>
            </button>
            <button
              onClick={() => setViewMode('range')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'range'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Calendar className="w-4 h-4 text-emerald-500" />
              <span>Date Range</span>
            </button>
          </div>

          <button
            onClick={() => setShowHowCalculated(!showHowCalculated)}
            className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 text-slate-600 border border-slate-200 rounded-xl text-xs font-bold shadow-sm transition-all"
            title="How profit is calculated"
          >
            <HelpCircle className="w-4 h-4 text-brand-600" />
            <span>How it Works</span>
          </button>
        </div>
      </div>

      {/* "How Profit is Calculated" Popup Modal */}
      {showHowCalculated && createPortal(
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowHowCalculated(false);
          }}
        >
          <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-brand-600 rounded-xl text-white">
                  <HelpCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <span>How Shop Profit is Calculated</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Ahesh Mobile POS Real-Time Financial Margin & Cost Engine
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowHowCalculated(false)}
                className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-700">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-blue-900 text-sm">
                    <ShoppingCart className="w-4 h-4 text-blue-600" />
                    <span>1. Sales Profit</span>
                  </div>
                  <p className="text-[11.5px] text-slate-600 leading-relaxed">
                    Profit from each item sold:
                  </p>
                  <div className="p-1.5 bg-white rounded border border-blue-100 font-mono text-[10.5px] text-blue-900 font-semibold">
                    (Unit Price − Cost Price) × Qty − Discount
                  </div>
                  <p className="text-[10.5px] text-slate-500">
                    * Manual custom items are counted with Cost Price = 0.
                  </p>
                </div>

                <div className="p-3.5 bg-purple-50/70 border border-purple-200 rounded-xl space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-purple-900 text-sm">
                    <Wrench className="w-4 h-4 text-purple-600" />
                    <span>2. Repair Profit</span>
                  </div>
                  <p className="text-[11.5px] text-slate-600 leading-relaxed">
                    After a repair is completed and delivered:
                  </p>
                  <div className="p-1.5 bg-white rounded border border-purple-100 font-mono text-[10.5px] text-purple-900 font-semibold">
                    Final Charge − Parts Cost − Tech Commission
                  </div>
                  <p className="text-[10.5px] text-slate-500">
                    * Technician commission and spare part cost are deducted; the rest is shop profit.
                  </p>
                </div>

                <div className="p-3.5 bg-rose-50/70 border border-rose-200 rounded-xl space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-rose-900 text-sm">
                    <Coffee className="w-4 h-4 text-rose-600" />
                    <span>3. Operating Expenses</span>
                  </div>
                  <p className="text-[11.5px] text-slate-600 leading-relaxed">
                    All daily and monthly expenses:
                  </p>
                  <div className="p-1.5 bg-white rounded border border-rose-100 font-mono text-[10.5px] text-rose-900 font-semibold">
                    Shop Rent + Current/Water + Tea/Meals + Staff Salaries
                  </div>
                  <p className="text-[10.5px] text-slate-500">
                    * All expenses are deducted, including the daily fixed reserve (Rs. 3,650/day).
                  </p>
                </div>

                <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-emerald-900 text-sm">
                    <TrendingUp className="w-4 h-4 text-emerald-600" />
                    <span>4. Net Take-Home Profit</span>
                  </div>
                  <p className="text-[11.5px] text-slate-600 leading-relaxed">
                    What remains for the Owner after all costs and expenses:
                  </p>
                  <div className="p-1.5 bg-white rounded border border-emerald-100 font-mono text-[10.5px] text-emerald-900 font-semibold">
                    (Sales Profit + Repair Profit) − Expenses
                  </div>
                  <p className="text-[10.5px] text-slate-500">
                    * Profit Margin % = Net Profit ÷ Total Shop Gross Revenue.
                  </p>
                </div>
              </div>

              {/* Informative Tip */}
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs flex items-center gap-2">
                <span className="text-base">💡</span>
                <span>
                  <strong>Owner Tip:</strong> Set aside the daily share of rent and electricity from the cash drawer so month-end bills are covered.
                </span>
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setShowHowCalculated(false)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto mt-4 pr-1">
        {viewMode === 'monthly' ? (
          /* ============================================================== */
          /* PART A: MONTHLY TABLE VIEW                                     */
          /* ============================================================== */
          <div className="space-y-4">
            {/* Year Selector & Actions */}
            <div className="flex items-center justify-between bg-white p-3 rounded-2xl border border-slate-200 shadow-sm">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSelectedYear((y) => y - 1)}
                  className="p-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-600 transition-colors"
                  title="Previous Year"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-base font-black text-slate-900 px-3 tracking-tight">
                  {selectedYear} Performance
                </span>
                <button
                  onClick={() => setSelectedYear((y) => y + 1)}
                  className="p-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-600 transition-colors"
                  title="Next Year"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                {selectedYear !== currentYear && (
                  <button
                    onClick={() => setSelectedYear(currentYear)}
                    className="ml-2 px-2.5 py-1 text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors"
                  >
                    Current Year
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleExportCSV}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold shadow-sm transition-all"
                >
                  <Download className="w-3.5 h-3.5 text-slate-500" />
                  <span>Export CSV</span>
                </button>
                <button
                  onClick={() => handlePrint('month_table')}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow transition-all"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Table</span>
                </button>
              </div>
            </div>

            {/* 4 Summary Cards */}
            <div className="grid grid-cols-4 gap-4">
              <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  Total Annual Revenue
                </div>
                <div className="text-2xl font-black text-slate-900 mt-1">
                  {formatRs(yearSummary.totalRevenue)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
                  <span>Sales + Delivered Repairs</span>
                </div>
              </div>

              <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  Total Operating Expenses
                </div>
                <div className="text-2xl font-black text-rose-600 mt-1">
                  {formatRs(yearSummary.totalExpenses)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Overheads &amp; Salaries Paid
                </div>
              </div>

              <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  Annual Net Profit
                </div>
                <div
                  className={`text-2xl font-black mt-1 ${
                    yearSummary.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                  }`}
                >
                  {formatRs(yearSummary.netProfit, true)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Margin: {yearSummary.marginPercent.toFixed(1)}% of Revenue
                </div>
              </div>

              <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  Best Month
                </div>
                <div className="text-xl font-black text-indigo-700 mt-1 truncate">
                  {yearSummary.bestMonth ? yearSummary.bestMonth.monthName : '—'}
                </div>
                <div className="text-[11px] text-emerald-700 font-bold mt-1">
                  {yearSummary.bestMonth ? formatRs(yearSummary.bestMonth.profit, true) : 'No recorded activity'}
                </div>
              </div>
            </div>

            {/* Monthly Net Profit Bar Chart */}
            <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Net Profit by Month ({selectedYear})
                </span>
                <span className="text-[11px] text-slate-400 font-medium">
                  Green: Profitable · Red: Deficit
                </span>
              </div>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={yearSummary.months} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis
                      dataKey="monthName"
                      tickFormatter={(val) => val.slice(0, 3)}
                      tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }}
                      axisLine={{ stroke: '#cbd5e1' }}
                    />
                    <YAxis
                      tickFormatter={(val) => `${val / 1000}k`}
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      axisLine={{ stroke: '#cbd5e1' }}
                    />
                    <Tooltip
                      formatter={(val: any) => [formatRs(Number(val)), 'Net Profit']}
                      labelFormatter={(label) => `${label} ${selectedYear}`}
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: 'none',
                        borderRadius: '0.75rem',
                        color: '#fff',
                        fontSize: '11px',
                        fontWeight: 'bold',
                      }}
                    />
                    <ReferenceLine y={0} stroke="#94a3b8" />
                    <Bar dataKey="netProfit" radius={[4, 4, 0, 0]}>
                      {yearSummary.months.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={!entry.hasData ? '#cbd5e1' : entry.netProfit >= 0 ? '#10b981' : '#f43f5e'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Monthly Profit Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="font-extrabold text-sm text-slate-800">
                    Jan – Dec Profit Breakdown
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Click any row to expand a day-by-day table for that month.
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 font-bold sticky top-0">
                    <tr>
                      <th className="py-3 px-3">Month</th>
                      <th className="py-3 px-3 text-right">Sales Rev</th>
                      <th className="py-3 px-3 text-right">Cost of Goods</th>
                      <th className="py-3 px-3 text-right">Sales Profit</th>
                      <th className="py-3 px-3 text-right">Repair Income</th>
                      <th className="py-3 px-3 text-right">Repair Parts+Comm</th>
                      <th className="py-3 px-3 text-right">Repair Profit</th>
                      <th className="py-3 px-3 text-right">Expenses</th>
                      <th className="py-3 px-3 text-right font-black">Net Profit</th>
                      <th className="py-3 px-3 text-right">Margin %</th>
                      <th className="py-3 px-2 text-center w-8"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {yearSummary.months.map((row) => {
                      const isCurrent = row.month === currentMonthStr;
                      const isBest = yearSummary.bestMonth && row.monthName === yearSummary.bestMonth.monthName;
                      const isExpanded = expandedMonth === row.month;

                      return (
                        <React.Fragment key={row.month}>
                          <tr
                            onClick={() => setExpandedMonth(isExpanded ? null : row.month)}
                            className={`cursor-pointer transition-colors ${
                              isExpanded
                                ? 'bg-brand-50/60 font-semibold'
                                : isCurrent
                                ? 'bg-amber-50/40 hover:bg-slate-50'
                                : 'hover:bg-slate-50'
                            }`}
                          >
                            {/* Month Name */}
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-slate-900">{row.monthName}</span>
                                {isCurrent && (
                                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                                    Current
                                  </span>
                                )}
                                {isBest && row.hasData && (
                                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-0.5">
                                    <Award className="w-2.5 h-2.5" /> Best
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* Sales Rev */}
                            <td className="py-3 px-3 text-right text-slate-700">
                              {row.hasData ? formatRs(row.salesRevenue) : '—'}
                            </td>

                            {/* Cost of Goods */}
                            <td className="py-3 px-3 text-right text-slate-500">
                              {row.hasData ? formatRs(row.costOfGoods) : '—'}
                            </td>

                            {/* Sales Profit */}
                            <td className="py-3 px-3 text-right font-semibold text-emerald-800">
                              {row.hasData ? formatRs(row.salesProfit) : '—'}
                            </td>

                            {/* Repair Income */}
                            <td className="py-3 px-3 text-right text-slate-700">
                              {row.hasData ? formatRs(row.repairIncome) : '—'}
                            </td>

                            {/* Repair Parts + Comm */}
                            <td className="py-3 px-3 text-right text-slate-500">
                              {row.hasData ? formatRs(row.repairPartsAndCommission) : '—'}
                            </td>

                            {/* Repair Profit */}
                            <td className="py-3 px-3 text-right font-semibold text-emerald-800">
                              {row.hasData ? formatRs(row.repairProfit) : '—'}
                            </td>

                            {/* Expenses */}
                            <td className="py-3 px-3 text-right font-semibold text-rose-600">
                              {row.hasData ? formatRs(row.expenses) : '—'}
                            </td>

                            {/* Net Profit */}
                            <td
                              className={`py-3 px-3 text-right font-black ${
                                !row.hasData
                                  ? 'text-slate-400'
                                  : row.netProfit >= 0
                                  ? 'text-emerald-700 font-extrabold'
                                  : 'text-rose-600 font-extrabold'
                              }`}
                            >
                              {row.hasData ? formatRs(row.netProfit, true) : '—'}
                            </td>

                            {/* Margin % */}
                            <td className="py-3 px-3 text-right font-bold text-slate-600">
                              {row.hasData ? `${row.marginPercent.toFixed(1)}%` : '—'}
                            </td>

                            {/* Expand Indicator */}
                            <td className="py-3 px-2 text-center text-slate-400">
                              {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                            </td>
                          </tr>

                          {/* Expanded Day-by-Day Table */}
                          {isExpanded && (
                            <tr>
                              <td colSpan={11} className="p-0 bg-slate-50/90 border-y border-brand-200">
                                <div className="p-4 space-y-2">
                                  <div className="flex items-center justify-between pb-1">
                                    <span className="text-xs font-black text-brand-900 uppercase tracking-wide">
                                      {row.monthName} {selectedYear} — Day-by-Day Performance
                                    </span>
                                    <span className="text-[11px] text-slate-500">
                                      Click any day to jump to full Day Lookup
                                    </span>
                                  </div>
                                  <div className="overflow-x-auto bg-white rounded-xl border border-slate-200 shadow-inner">
                                    <table className="w-full text-left text-[11px] border-collapse">
                                      <thead className="bg-slate-100/90 text-slate-600 uppercase font-bold text-[10px] border-b border-slate-200">
                                        <tr>
                                          <th className="py-2 px-3">Date</th>
                                          <th className="py-2 px-3 text-right">Sales Rev</th>
                                          <th className="py-2 px-3 text-right">COGS</th>
                                          <th className="py-2 px-3 text-right">Sales Profit</th>
                                          <th className="py-2 px-3 text-right">Repair Income</th>
                                          <th className="py-2 px-3 text-right">Repair Parts+Comm</th>
                                          <th className="py-2 px-3 text-right">Repair Profit</th>
                                          <th className="py-2 px-3 text-right">Expenses</th>
                                          <th className="py-2 px-3 text-right font-black">Net Profit</th>
                                          <th className="py-2 px-3 text-right">Margin %</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100">
                                        {expandedMonthDays.map((dRow) => (
                                          <tr
                                            key={dRow.date}
                                            onClick={() => handleJumpToDay(dRow.date)}
                                            className="hover:bg-brand-50/80 cursor-pointer transition-colors"
                                            title="Click to view full day timeline"
                                          >
                                            <td className="py-1.5 px-3 font-bold text-slate-800 flex items-center gap-1.5">
                                              <span>{dRow.date}</span>
                                              {dRow.hasData && (
                                                <span className="w-1.5 h-1.5 rounded-full bg-brand-500" />
                                              )}
                                            </td>
                                            <td className="py-1.5 px-3 text-right">
                                              {dRow.hasData ? formatRs(dRow.salesRevenue) : '—'}
                                            </td>
                                            <td className="py-1.5 px-3 text-right text-slate-500">
                                              {dRow.hasData ? formatRs(dRow.costOfGoods) : '—'}
                                            </td>
                                            <td className="py-1.5 px-3 text-right text-emerald-800 font-semibold">
                                              {dRow.hasData ? formatRs(dRow.salesProfit) : '—'}
                                            </td>
                                            <td className="py-1.5 px-3 text-right">
                                              {dRow.hasData ? formatRs(dRow.repairIncome) : '—'}
                                            </td>
                                            <td className="py-1.5 px-3 text-right text-slate-500">
                                              {dRow.hasData ? formatRs(dRow.repairPartsAndCommission) : '—'}
                                            </td>
                                            <td className="py-1.5 px-3 text-right text-emerald-800 font-semibold">
                                              {dRow.hasData ? formatRs(dRow.repairProfit) : '—'}
                                            </td>
                                            <td className="py-1.5 px-3 text-right text-rose-600 font-semibold">
                                              {dRow.hasData ? formatRs(dRow.expenses) : '—'}
                                            </td>
                                            <td
                                              className={`py-1.5 px-3 text-right font-black ${
                                                !dRow.hasData
                                                  ? 'text-slate-400'
                                                  : dRow.netProfit >= 0
                                                  ? 'text-emerald-700'
                                                  : 'text-rose-600'
                                              }`}
                                            >
                                              {dRow.hasData ? formatRs(dRow.netProfit, true) : '—'}
                                            </td>
                                            <td className="py-1.5 px-3 text-right text-slate-600 font-bold">
                                              {dRow.hasData ? `${dRow.marginPercent.toFixed(1)}%` : '—'}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>

                  {/* Totals Row */}
                  <tfoot className="bg-slate-100/90 border-t-2 border-slate-300 font-black text-xs text-slate-900">
                    <tr>
                      <td className="py-3.5 px-3 uppercase tracking-wider font-extrabold">
                        Full Year Total
                      </td>
                      <td className="py-3.5 px-3 text-right font-bold">
                        {formatRs(yearSummary.totalRevenue)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-bold text-slate-600">
                        {formatRs(yearSummary.totalRevenue - yearSummary.totalSalesProfit)}
                      </td>
                      <td className="py-3.5 px-3 text-right text-emerald-800 font-bold">
                        {formatRs(yearSummary.totalSalesProfit)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-bold">
                        {formatRs(yearSummary.months.reduce((s, r) => s + r.repairIncome, 0))}
                      </td>
                      <td className="py-3.5 px-3 text-right font-bold text-slate-600">
                        {formatRs(yearSummary.months.reduce((s, r) => s + r.repairPartsAndCommission, 0))}
                      </td>
                      <td className="py-3.5 px-3 text-right text-emerald-800 font-bold">
                        {formatRs(yearSummary.totalRepairProfit)}
                      </td>
                      <td className="py-3.5 px-3 text-right text-rose-600 font-bold">
                        {formatRs(yearSummary.totalExpenses)}
                      </td>
                      <td
                        className={`py-3.5 px-3 text-right font-black text-sm ${
                          yearSummary.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {formatRs(yearSummary.netProfit, true)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-black">
                        {yearSummary.marginPercent.toFixed(1)}%
                      </td>
                      <td className="py-3.5 px-2"></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        ) : viewMode === 'daily' ? (
          /* ============================================================== */
          /* PART B: DAY LOOKUP & TIMELINE                                  */
          /* ============================================================== */
          <div className="space-y-4">
            {/* Date Bar & Controls */}
            <div className="flex items-center justify-between bg-white p-3 rounded-2xl border border-slate-200 shadow-sm">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleShiftDay(-1)}
                  className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-slate-700 transition-colors"
                  title="Previous Day"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl">
                  <Calendar className="w-4 h-4 text-brand-600" />
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="bg-transparent font-black text-slate-900 text-xs focus:outline-none cursor-pointer"
                  />
                </div>

                <button
                  onClick={() => handleShiftDay(1)}
                  className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-slate-700 transition-colors"
                  title="Next Day"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>

                {selectedDate !== todayLocal() && (
                  <button
                    onClick={() => setSelectedDate(todayLocal())}
                    className="px-3 py-1.5 bg-brand-50 hover:bg-brand-100 text-brand-700 rounded-xl text-xs font-bold transition-colors border border-brand-200"
                  >
                    Today
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3">
                {/* Timeline vs Grouped toggle */}
                <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-bold">
                  <button
                    onClick={() => setDayActivityMode('grouped')}
                    className={`px-3 py-1.5 rounded-lg transition-all ${
                      dayActivityMode === 'grouped' ? 'bg-white shadow text-slate-900' : 'text-slate-500'
                    }`}
                  >
                    Grouped by Category
                  </button>
                  <button
                    onClick={() => setDayActivityMode('timeline')}
                    className={`px-3 py-1.5 rounded-lg transition-all ${
                      dayActivityMode === 'timeline' ? 'bg-white shadow text-slate-900' : 'text-slate-500'
                    }`}
                  >
                    Show All (Timeline)
                  </button>
                </div>

                <button
                  onClick={() => handlePrint('day_report')}
                  className="flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow transition-all"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Day Report</span>
                </button>
              </div>
            </div>

            {/* Day Combined Revenue Banner */}
            <div className="bg-gradient-to-r from-emerald-950/70 via-slate-900 to-purple-950/70 text-white p-3.5 rounded-2xl border border-slate-700/80 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center font-black">
                  Σ
                </div>
                <div>
                  <div className="text-xs font-black uppercase text-amber-300 tracking-wider">
                    Day-End Combined Inflow: Sales + Repairs
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    POS Sales: <strong className="text-emerald-300">{formatRs(daySummary.salesRevenue)}</strong> + Repairs Collected: <strong className="text-purple-300">{formatRs(daySummary.repairIncome)}</strong>
                  </div>
                </div>
              </div>
              <div className="sm:text-right bg-slate-800/80 px-3.5 py-1.5 rounded-xl border border-slate-700 shrink-0">
                <span className="text-[10px] text-slate-400 font-bold uppercase block">Grand Combined Total</span>
                <span className="text-xl font-black text-amber-300 font-mono">
                  {formatRs(daySummary.salesRevenue + daySummary.repairIncome)}
                </span>
              </div>
            </div>

            {/* Day Summary Cards (7 key metrics + pending/credit indicators) */}
            <div className="grid grid-cols-7 gap-3">
              {/* 1. Sales Total */}
              <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Sales Revenue
                </div>
                <div className="text-base font-black text-slate-900 mt-1">
                  {formatRs(daySummary.salesRevenue)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  Cost: {formatRs(daySummary.costOfGoods)}
                </div>
              </div>

              {/* 2. Sales Profit */}
              <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Sales Profit
                </div>
                <div className="text-base font-black text-emerald-700 mt-1">
                  {formatRs(daySummary.salesProfit, true)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  Net margin on items
                </div>
              </div>

              {/* 3. Repair Profit */}
              <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Repair Profit
                </div>
                <div className="text-base font-black text-emerald-700 mt-1">
                  {formatRs(daySummary.repairProfit, true)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  Delivered jobs
                </div>
              </div>

              {/* 4. Expenses */}
              <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Expenses
                </div>
                <div className="text-base font-black text-rose-600 mt-1">
                  {formatRs(daySummary.expenses)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  Overheads &amp; Salaries
                </div>
              </div>

              {/* 5. Net Profit */}
              <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Day Net Profit
                </div>
                <div
                  className={`text-base font-black mt-1 ${
                    daySummary.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                  }`}
                >
                  {formatRs(daySummary.netProfit, true)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  Margin: {daySummary.marginPercent.toFixed(1)}%
                </div>
              </div>

              {/* 6. Cash In */}
              <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Cash In (Actual)
                </div>
                <div className="text-base font-black text-indigo-700 mt-1">
                  {formatRs(daySummary.cashIn)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  Cash + Card collected
                </div>
              </div>

              {/* 7. Credit Given */}
              <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Credit Given
                </div>
                <div className="text-base font-black text-amber-700 mt-1">
                  {formatRs(daySummary.creditGiven)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  Unpaid credit sales
                </div>
              </div>
            </div>

            {/* Secondary Indicators: Pending Repair Value & Outstanding Credit */}
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl flex items-center justify-between text-xs">
                <span className="font-semibold text-amber-900">
                  Pending Repair Value (Completed but not yet Delivered):
                </span>
                <span className="font-black text-amber-900 text-sm">
                  {formatRs(daySummary.pendingRepairValue)}
                </span>
              </div>
              <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl flex items-center justify-between text-xs">
                <span className="font-semibold text-indigo-900">
                  Total Outstanding Customer Credit Balance (Shop-wide):
                </span>
                <span className="font-black text-indigo-900 text-sm">
                  {formatRs(daySummary.outstandingCreditTotal)}
                </span>
              </div>
            </div>

            {/* Day Activity Section */}
            {dayActivities.timeline.length === 0 ? (
              <div className="p-12 bg-white rounded-2xl border border-slate-200 text-center text-slate-400">
                <Clock className="w-12 h-12 mx-auto text-slate-300 stroke-[1.5] mb-2" />
                <h4 className="font-bold text-slate-700 text-sm">No activity recorded for {selectedDate}</h4>
                <p className="text-xs text-slate-400 mt-1">
                  No sales, repair jobs, expenses, or credit repayments occurred on this day.
                </p>
              </div>
            ) : dayActivityMode === 'timeline' ? (
              /* Chronological Timeline Mode */
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
                <h3 className="font-extrabold text-xs uppercase tracking-wider text-slate-700 mb-4 pb-2 border-b border-slate-100 flex items-center justify-between">
                  <span>Complete Chronological Timeline ({dayActivities.timeline.length} events)</span>
                  <span className="text-slate-400 font-normal">{selectedDate}</span>
                </h3>
                <div className="space-y-2.5">
                  {dayActivities.timeline.map((item, idx) => (
                    <div
                      key={item.id || idx}
                      className="flex items-center justify-between p-3 rounded-xl border border-slate-100 hover:bg-slate-50 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-[11px] font-bold text-slate-500 bg-slate-100 px-2 py-1 rounded-md">
                          {item.time}
                        </span>
                        <div>
                          <div className="font-bold text-xs text-slate-900 flex items-center gap-2">
                            <span>{item.title}</span>
                            {item.badge && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                                {item.badge}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{item.description}</div>
                        </div>
                      </div>

                      <div className="text-right">
                        {item.amount !== undefined && (
                          <div className="font-black text-xs text-slate-900">
                            {formatRs(item.amount)}
                          </div>
                        )}
                        {item.profit !== undefined && (
                          <div className="text-[11px] font-bold text-emerald-700">
                            Profit: {formatRs(item.profit, true)}
                          </div>
                        )}
                        {item.actor && (
                          <div className="text-[10px] text-slate-400">{item.actor}</div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              /* Grouped by Category Mode: Clean Dropdown Selector + Selected Category Details */
              <div className="space-y-4">
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs font-black text-slate-700 uppercase tracking-wider shrink-0">
                    Select Activity Category:
                  </div>
                  <select
                    value={selectedActivityGroup}
                    onChange={(e) => setSelectedActivityGroup(e.target.value as typeof selectedActivityGroup)}
                    className="flex-1 max-w-2xl px-3.5 py-2.5 bg-slate-50 border-2 border-brand-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500 cursor-pointer"
                  >
                    <option value="sales">
                      1. Sales &amp; Invoices ({dayActivities.sales.length}) — Total: {formatRs(dayActivities.sales.reduce((s, i) => s + (i.amount || 0), 0))} | Profit: {formatRs(dayActivities.sales.reduce((s, i) => s + (i.profit || 0), 0), true)}
                    </option>
                    <option value="repairs_received">
                      2. Repairs Received (Intake) ({dayActivities.repairsReceived.length}) — Advances Paid: {formatRs(dayActivities.repairsReceived.reduce((s, i) => s + (i.amount || 0), 0))}
                    </option>
                    <option value="repairs_completed">
                      3. Repairs Completed (Ready for Delivery) ({dayActivities.repairsCompleted.length}) — Job Value: {formatRs(dayActivities.repairsCompleted.reduce((s, i) => s + (i.amount || 0), 0))}
                    </option>
                    <option value="repairs_delivered">
                      4. Repairs Delivered (Profit Recognised) ({dayActivities.repairsDelivered.length}) — Total: {formatRs(dayActivities.repairsDelivered.reduce((s, i) => s + (i.amount || 0), 0))} | Profit: {formatRs(dayActivities.repairsDelivered.reduce((s, i) => s + (i.profit || 0), 0), true)}
                    </option>
                    <option value="payments_received">
                      5. Payments Received (Cash &amp; Card Inflow) ({dayActivities.paymentsReceived.length}) — Total: {formatRs(dayActivities.paymentsReceived.reduce((s, i) => s + (i.amount || 0), 0))}
                    </option>
                    <option value="payments_made">
                      6. Payments Made (Supplier &amp; Salary Outflow) ({dayActivities.paymentsMade.length}) — Total: {formatRs(dayActivities.paymentsMade.reduce((s, i) => s + (i.amount || 0), 0))}
                    </option>
                    <option value="expenses">
                      7. Shop Operating Expenses ({dayActivities.expenses.length}) — Total: {formatRs(dayActivities.expenses.reduce((s, i) => s + (i.amount || 0), 0))}
                    </option>
                    <option value="credit_given">
                      8. Customer Credit Extended Today ({dayActivities.creditGiven.length}) — Total: {formatRs(dayActivities.creditGiven.reduce((s, i) => s + (i.amount || 0), 0))}
                    </option>
                  </select>
                </div>

                {/* 1. Sales */}
                {selectedActivityGroup === 'sales' && (
                  <CollapsibleGroup
                    title="1. Sales & Invoices"
                    count={dayActivities.sales.length}
                    subtotal={dayActivities.sales.reduce((s, i) => s + (i.amount || 0), 0)}
                    profitSubtotal={dayActivities.sales.reduce((s, i) => s + (i.profit || 0), 0)}
                    isCollapsed={false}
                    onToggle={() => {}}
                    currency={currency}
                  >
                    {dayActivities.sales.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4 text-center">No sales recorded for this day.</p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {dayActivities.sales.map((item) => (
                          <div
                            key={item.id}
                            onClick={() => {
                              if (item.raw) {
                                setSelectedInvoice(item.raw);
                                setShowInvoiceModal(true);
                              }
                            }}
                            className="py-2.5 flex items-center justify-between hover:bg-slate-50 cursor-pointer px-2 rounded-lg transition-colors"
                            title="Click to view/reprint invoice"
                          >
                            <div>
                              <div className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                                <span>{item.title}</span>
                                <span className="text-[10px] font-mono text-slate-400">({item.time})</span>
                                {item.badge && (
                                  <span className="text-[10px] font-bold bg-slate-100 text-slate-700 px-1 rounded">
                                    {item.badge}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">{item.description}</div>
                            </div>
                            <div className="text-right">
                              <div className="font-black text-xs text-slate-900">
                                {formatRs(item.amount || 0)}
                              </div>
                              <div className="text-[11px] font-bold text-emerald-700">
                                Profit: {formatRs(item.profit || 0, true)}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CollapsibleGroup>
                )}

                {/* 2. Repairs Received */}
                {selectedActivityGroup === 'repairs_received' && (
                  <CollapsibleGroup
                    title="2. Repairs Received (Intake)"
                    count={dayActivities.repairsReceived.length}
                    subtotal={dayActivities.repairsReceived.reduce((s, i) => s + (i.amount || 0), 0)}
                    subtotalLabel="Advances Paid"
                    isCollapsed={false}
                    onToggle={() => {}}
                    currency={currency}
                  >
                    {dayActivities.repairsReceived.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4 text-center">No repairs received for this day.</p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {dayActivities.repairsReceived.map((item) => (
                          <div key={item.id} className="py-2.5 flex items-center justify-between">
                            <div>
                              <div className="font-bold text-xs text-slate-900">
                                {item.title}{' '}
                                <span className="text-[10px] font-mono text-slate-400">({item.time})</span>
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">{item.description}</div>
                            </div>
                            <div className="text-right">
                              <div className="font-bold text-xs text-slate-800">
                                Advance: {formatRs(item.amount || 0)}
                              </div>
                              {item.actor && <div className="text-[10px] text-slate-400">Tech: {item.actor}</div>}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CollapsibleGroup>
                )}

                {/* 3. Repairs Completed */}
                {selectedActivityGroup === 'repairs_completed' && (
                  <CollapsibleGroup
                    title="3. Repairs Completed (Ready for Delivery)"
                    count={dayActivities.repairsCompleted.length}
                    subtotal={dayActivities.repairsCompleted.reduce((s, i) => s + (i.amount || 0), 0)}
                    subtotalLabel="Job Value"
                    isCollapsed={false}
                    onToggle={() => {}}
                    currency={currency}
                  >
                    {dayActivities.repairsCompleted.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4 text-center">No repairs completed for this day.</p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {dayActivities.repairsCompleted.map((item) => (
                          <div key={item.id} className="py-2.5 flex items-center justify-between">
                            <div>
                              <div className="font-bold text-xs text-slate-900">
                                {item.title}{' '}
                                <span className="text-[10px] font-mono text-slate-400">({item.time})</span>
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">{item.description}</div>
                            </div>
                            <div className="text-right">
                              <div className="font-bold text-xs text-slate-800">
                                {formatRs(item.amount || 0)}
                              </div>
                              {item.actor && <div className="text-[10px] text-slate-400">Tech: {item.actor}</div>}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CollapsibleGroup>
                )}

                {/* 4. Repairs Delivered */}
                {selectedActivityGroup === 'repairs_delivered' && (
                  <CollapsibleGroup
                    title="4. Repairs Delivered (Profit Recognised)"
                    count={dayActivities.repairsDelivered.length}
                    subtotal={dayActivities.repairsDelivered.reduce((s, i) => s + (i.amount || 0), 0)}
                    profitSubtotal={dayActivities.repairsDelivered.reduce((s, i) => s + (i.profit || 0), 0)}
                    isCollapsed={false}
                    onToggle={() => {}}
                    currency={currency}
                  >
                    {dayActivities.repairsDelivered.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4 text-center">No repairs delivered for this day.</p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {dayActivities.repairsDelivered.map((item) => (
                          <div key={item.id} className="py-2.5 flex items-center justify-between">
                            <div>
                              <div className="font-bold text-xs text-slate-900">
                                {item.title}{' '}
                                <span className="text-[10px] font-mono text-slate-400">({item.time})</span>
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">{item.description}</div>
                            </div>
                            <div className="text-right">
                              <div className="font-black text-xs text-slate-900">
                                {formatRs(item.amount || 0)}
                              </div>
                              <div className="text-[11px] font-bold text-emerald-700">
                                Profit: {formatRs(item.profit || 0, true)}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CollapsibleGroup>
                )}

                {/* 5. Payments Received */}
                {selectedActivityGroup === 'payments_received' && (
                  <CollapsibleGroup
                    title="5. Payments Received (Cash & Card Inflow)"
                    count={dayActivities.paymentsReceived.length}
                    subtotal={dayActivities.paymentsReceived.reduce((s, i) => s + (i.amount || 0), 0)}
                    isCollapsed={false}
                    onToggle={() => {}}
                    currency={currency}
                  >
                    {dayActivities.paymentsReceived.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4 text-center">No payments received for this day.</p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {dayActivities.paymentsReceived.map((item) => (
                          <div key={item.id} className="py-2.5 flex items-center justify-between">
                            <div>
                              <div className="font-bold text-xs text-slate-900">
                                {item.title}{' '}
                                <span className="text-[10px] font-mono text-slate-400">({item.time})</span>
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">{item.description}</div>
                            </div>
                            <div className="text-right font-black text-xs text-emerald-700">
                              +{formatRs(item.amount || 0)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CollapsibleGroup>
                )}

                {/* 6. Payments Made */}
                {selectedActivityGroup === 'payments_made' && (
                  <CollapsibleGroup
                    title="6. Payments Made (Supplier & Salary Outflow)"
                    count={dayActivities.paymentsMade.length}
                    subtotal={dayActivities.paymentsMade.reduce((s, i) => s + (i.amount || 0), 0)}
                    isCollapsed={false}
                    onToggle={() => {}}
                    currency={currency}
                  >
                    {dayActivities.paymentsMade.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4 text-center">No payments made for this day.</p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {dayActivities.paymentsMade.map((item) => (
                          <div key={item.id} className="py-2.5 flex items-center justify-between">
                            <div>
                              <div className="font-bold text-xs text-slate-900">
                                {item.title}{' '}
                                <span className="text-[10px] font-mono text-slate-400">({item.time})</span>
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">{item.description}</div>
                            </div>
                            <div className="text-right font-black text-xs text-rose-600">
                              -{formatRs(item.amount || 0)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CollapsibleGroup>
                )}

                {/* 7. Expenses */}
                {selectedActivityGroup === 'expenses' && (
                  <CollapsibleGroup
                    title="7. Shop Operating Expenses"
                    count={dayActivities.expenses.length}
                    subtotal={dayActivities.expenses.reduce((s, i) => s + (i.amount || 0), 0)}
                    isCollapsed={false}
                    onToggle={() => {}}
                    currency={currency}
                  >
                    {dayActivities.expenses.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4 text-center">No expenses recorded for this day.</p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {dayActivities.expenses.map((item) => (
                          <div key={item.id} className="py-2.5 flex items-center justify-between">
                            <div>
                              <div className="font-bold text-xs text-slate-900">
                                {item.title}{' '}
                                <span className="text-[10px] font-mono text-slate-400">({item.time})</span>
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">{item.description}</div>
                            </div>
                            <div className="text-right font-black text-xs text-rose-600">
                              {formatRs(item.amount || 0)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CollapsibleGroup>
                )}

                {/* 8. Credit Given */}
                {selectedActivityGroup === 'credit_given' && (
                  <CollapsibleGroup
                    title="8. Customer Credit Extended Today"
                    count={dayActivities.creditGiven.length}
                    subtotal={dayActivities.creditGiven.reduce((s, i) => s + (i.amount || 0), 0)}
                    isCollapsed={false}
                    onToggle={() => {}}
                    currency={currency}
                  >
                    {dayActivities.creditGiven.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4 text-center">No credit extended for this day.</p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {dayActivities.creditGiven.map((item) => (
                          <div key={item.id} className="py-2.5 flex items-center justify-between">
                            <div>
                              <div className="font-bold text-xs text-slate-900">
                                {item.title}{' '}
                                <span className="text-[10px] font-mono text-slate-400">({item.time})</span>
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">{item.description}</div>
                            </div>
                            <div className="text-right font-bold text-xs text-amber-800">
                              {formatRs(item.amount || 0)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CollapsibleGroup>
                )}
              </div>
            )}
          </div>
        ) : (
          /* ============================================================== */
          /* PART C: DATE RANGE MULTI-DAY ANALYSIS                          */
          /* ============================================================== */
          <div className="space-y-4">
            {/* Range Date Bar & Quick Presets */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Date Range:</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    value={rangeFrom}
                    onChange={(e) => setRangeFrom(e.target.value)}
                    className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:ring-2 focus:ring-brand-500"
                  />
                  <span className="text-slate-400 font-bold text-xs">to</span>
                  <input
                    type="date"
                    value={rangeTo}
                    onChange={(e) => setRangeTo(e.target.value)}
                    className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:ring-2 focus:ring-brand-500"
                  />
                </div>

                {/* Preset Chips */}
                <div className="flex flex-wrap items-center gap-1 ml-2">
                  <button
                    type="button"
                    onClick={() => handleRangePreset(3)}
                    className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Last 3 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRangePreset(7)}
                    className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Last 7 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRangePreset(14)}
                    className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Last 14 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRangePreset(30)}
                    className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Last 30 Days
                  </button>
                  <button
                    type="button"
                    onClick={handleThisMonthPreset}
                    className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                  >
                    This Month
                  </button>
                </div>
              </div>

              {/* Action Buttons: Export & Print */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportRangeCSV}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer"
                  title="Export range data as CSV"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePrint('range_report')}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-sm transition-all cursor-pointer"
                  title="Print range profit report"
                >
                  <Printer className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Print Report</span>
                </button>
              </div>
            </div>

            {/* Top 4 KPI Metric Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Card 1: Combined Inflow */}
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <div className="flex items-center justify-between text-slate-500 mb-1">
                  <span className="text-xs font-bold uppercase tracking-wider">Combined Inflow</span>
                  <div className="p-1.5 bg-blue-50 text-blue-600 rounded-lg"><DollarSign className="w-4 h-4" /></div>
                </div>
                <div className="text-xl font-black text-slate-900">
                  {formatRs(rangeTotals.combinedInflow)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1 flex justify-between">
                  <span>POS: {formatRs(rangeTotals.posSales)}</span>
                  <span>Repairs: {formatRs(rangeTotals.repairIncome)}</span>
                </div>
              </div>

              {/* Card 2: Cost of Goods & Parts */}
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <div className="flex items-center justify-between text-slate-500 mb-1">
                  <span className="text-xs font-bold uppercase tracking-wider">COGS & Parts</span>
                  <div className="p-1.5 bg-amber-50 text-amber-600 rounded-lg"><ShoppingCart className="w-4 h-4" /></div>
                </div>
                <div className="text-xl font-black text-slate-900">
                  {formatRs(rangeTotals.costOfGoods + rangeTotals.repairPartsAndCommission)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1 flex justify-between">
                  <span>Item Cost: {formatRs(rangeTotals.costOfGoods)}</span>
                  <span>Parts+Comm: {formatRs(rangeTotals.repairPartsAndCommission)}</span>
                </div>
              </div>

              {/* Card 3: Total Expenses */}
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <div className="flex items-center justify-between text-slate-500 mb-1">
                  <span className="text-xs font-bold uppercase tracking-wider">Shop Expenses</span>
                  <div className="p-1.5 bg-rose-50 text-rose-600 rounded-lg"><Truck className="w-4 h-4" /></div>
                </div>
                <div className="text-xl font-black text-rose-700">
                  {formatRs(rangeTotals.expensesTotal)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1 flex justify-between">
                  <span>Daily Ops &amp; Staff Meals</span>
                  <span className="font-semibold text-slate-700">{rangeTotals.totalDays} Days</span>
                </div>
              </div>

              {/* Card 4: Net Profit */}
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <div className="flex items-center justify-between text-slate-500 mb-1">
                  <span className="text-xs font-bold uppercase tracking-wider">Net Profit</span>
                  <div className={`p-1.5 rounded-lg ${rangeTotals.netProfit >= 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}`}>
                    <TrendingUp className="w-4 h-4" />
                  </div>
                </div>
                <div className={`text-xl font-black ${rangeTotals.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {formatRs(rangeTotals.netProfit, true)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1 flex justify-between">
                  <span>Margin: <strong className="text-slate-800">{rangeTotals.marginPercent.toFixed(1)}%</strong></span>
                  <span>Avg: <strong className="text-slate-800">{formatRs(rangeTotals.avgDailyProfit)}/day</strong></span>
                </div>
              </div>
            </div>

            {/* Day-by-Day Table for the Date Range */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
              <div className="p-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/60">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-emerald-600" />
                  <span className="text-xs font-bold text-slate-800">
                    Day-by-Day Breakdown ({rangeDays.length} Days: {rangeFrom} to {rangeTo})
                  </span>
                  <span className="text-[11px] text-slate-500">
                    · {rangeTotals.activeDaysCount} days with commercial activity
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3 text-right">POS Sales</th>
                      <th className="py-2.5 px-3 text-right">COGS</th>
                      <th className="py-2.5 px-3 text-right font-bold text-slate-700">POS Profit</th>
                      <th className="py-2.5 px-3 text-right">Repairs</th>
                      <th className="py-2.5 px-3 text-right">Parts+Comm</th>
                      <th className="py-2.5 px-3 text-right font-bold text-slate-700">Repair Profit</th>
                      <th className="py-2.5 px-3 text-right text-rose-700 font-semibold">Expenses</th>
                      <th className="py-2.5 px-3 text-right font-black">Net Profit</th>
                      <th className="py-2.5 px-3 text-right">Margin</th>
                      <th className="py-2.5 px-3 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rangeDays.map((d) => {
                      const dayOfWeek = new Date(d.date + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short' });
                      const isToday = d.date === todayLocal();
                      return (
                        <tr
                          key={d.date}
                          className={`hover:bg-slate-50 transition-colors ${isToday ? 'bg-emerald-50/40 font-medium' : ''}`}
                        >
                          <td className="py-2 px-3 whitespace-nowrap">
                            <span className="font-mono font-bold text-slate-800">{d.date}</span>{' '}
                            <span className="text-slate-400 text-[11px]">({dayOfWeek})</span>
                            {isToday && (
                              <span className="ml-1.5 px-1.5 py-0.5 bg-emerald-100 text-emerald-800 text-[9px] font-bold rounded">
                                Today
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-700">
                            {d.salesRevenue > 0 ? formatRs(d.salesRevenue) : '—'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-500">
                            {d.costOfGoods > 0 ? formatRs(d.costOfGoods) : '—'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-semibold text-slate-800">
                            {d.salesProfit !== 0 ? formatRs(d.salesProfit) : '—'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-700">
                            {d.repairIncome > 0 ? formatRs(d.repairIncome) : '—'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-500">
                            {d.repairPartsAndCommission > 0
                              ? formatRs(d.repairPartsAndCommission)
                              : '—'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-semibold text-slate-800">
                            {d.repairProfit !== 0 ? formatRs(d.repairProfit) : '—'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-rose-600">
                            {d.expenses > 0 ? `-${formatRs(d.expenses)}` : '—'}
                          </td>
                          <td
                            className={`py-2 px-3 text-right font-mono font-black ${
                              d.netProfit > 0
                                ? 'text-emerald-700'
                                : d.netProfit < 0
                                ? 'text-rose-600'
                                : 'text-slate-400'
                            }`}
                          >
                            {formatRs(d.netProfit, true)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-medium text-slate-600">
                            {(d.totalRevenue > 0 || d.expenses > 0) ? `${d.marginPercent.toFixed(1)}%` : '—'}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleJumpToDay(d.date)}
                              className="px-2 py-0.5 bg-slate-100 hover:bg-brand-50 text-slate-600 hover:text-brand-700 rounded text-[11px] font-bold transition-colors cursor-pointer"
                              title="View all activities for this day"
                            >
                              View Day
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-slate-100/80 border-t-2 border-slate-300 font-bold text-slate-900">
                    <tr>
                      <td className="py-3 px-3 uppercase tracking-wider">
                        Period Total ({rangeDays.length} Days)
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold">
                        {formatRs(rangeTotals.posSales)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-600">
                        {formatRs(rangeTotals.costOfGoods)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-black text-slate-900">
                        {formatRs(rangeTotals.posProfit)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold">
                        {formatRs(rangeTotals.repairIncome)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-600">
                        {formatRs(rangeTotals.repairPartsAndCommission)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-black text-slate-900">
                        {formatRs(rangeTotals.repairProfit)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-rose-700">
                        -{formatRs(rangeTotals.expensesTotal)}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono font-black text-sm ${
                          rangeTotals.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {formatRs(rangeTotals.netProfit, true)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold">
                        {rangeTotals.marginPercent.toFixed(1)}%
                      </td>
                      <td className="py-3 px-3"></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Invoice modal when clicking sale item */}
      <PrintInvoiceModal
        isOpen={showInvoiceModal}
        invoice={selectedInvoice}
        onClose={() => {
          setShowInvoiceModal(false);
          setSelectedInvoice(null);
        }}
      />

      {/* ============================================================== */}
      {/* PRINT PORTAL: Dedicated A4 Print Container                     */}
      {/* ============================================================== */}
      {typeof document !== 'undefined' &&
        document.getElementById('print-root') &&
        printType &&
        createPortal(
          <div className="p-8 text-black bg-white font-sans text-xs">
            {/* Print Header */}
            <div className="border-b-2 border-black pb-4 mb-4 flex justify-between items-start">
              <div>
                <h1 className="text-xl font-black uppercase tracking-tight">{settings.shop_name || 'Ahesh Mobile'}</h1>
                <p className="text-xs">{settings.shop_address}</p>
                <p className="text-xs">Tel: {settings.phone}</p>
              </div>
              <div className="text-right">
                <h2 className="text-base font-black uppercase tracking-wider">
                  {printType === 'month_table'
                    ? `Annual Profit Report (${selectedYear})`
                    : printType === 'day_report'
                    ? `Daily Audit Report (${selectedDate})`
                    : `Profit Report (${rangeFrom} to ${rangeTo})`}
                </h2>
                <p className="text-[11px] text-gray-600">Printed on: {new Date().toLocaleString()}</p>
              </div>
            </div>

            {printType === 'month_table' ? (
              /* Printable Monthly Table */
              <div>
                <table className="w-full text-left border-collapse text-xs mb-6">
                  <thead>
                    <tr className="border-b-2 border-black text-[11px] font-bold uppercase">
                      <th className="py-2">Month</th>
                      <th className="py-2 text-right">Sales Rev</th>
                      <th className="py-2 text-right">COGS</th>
                      <th className="py-2 text-right">Sales Profit</th>
                      <th className="py-2 text-right">Repair Inc</th>
                      <th className="py-2 text-right">Repair Cost</th>
                      <th className="py-2 text-right">Repair Profit</th>
                      <th className="py-2 text-right">Expenses</th>
                      <th className="py-2 text-right">Net Profit</th>
                      <th className="py-2 text-right">Margin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {yearSummary.months.map((m) => (
                      <tr key={m.month}>
                        <td className="py-1.5 font-bold">{m.monthName}</td>
                        <td className="py-1.5 text-right">{formatRs(m.salesRevenue)}</td>
                        <td className="py-1.5 text-right">{formatRs(m.costOfGoods)}</td>
                        <td className="py-1.5 text-right font-bold">{formatRs(m.salesProfit)}</td>
                        <td className="py-1.5 text-right">{formatRs(m.repairIncome)}</td>
                        <td className="py-1.5 text-right">{formatRs(m.repairPartsAndCommission)}</td>
                        <td className="py-1.5 text-right font-bold">{formatRs(m.repairProfit)}</td>
                        <td className="py-1.5 text-right">{formatRs(m.expenses)}</td>
                        <td className="py-1.5 text-right font-black">{formatRs(m.netProfit, true)}</td>
                        <td className="py-1.5 text-right">{m.marginPercent.toFixed(1)}%</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-black font-black">
                      <td className="py-2 font-black uppercase">Annual Total</td>
                      <td className="py-2 text-right">{formatRs(yearSummary.totalRevenue)}</td>
                      <td className="py-2 text-right">{formatRs(yearSummary.totalRevenue - yearSummary.totalSalesProfit)}</td>
                      <td className="py-2 text-right">{formatRs(yearSummary.totalSalesProfit)}</td>
                      <td className="py-2 text-right">{formatRs(yearSummary.months.reduce((s, r) => s + r.repairIncome, 0))}</td>
                      <td className="py-2 text-right">{formatRs(yearSummary.months.reduce((s, r) => s + r.repairPartsAndCommission, 0))}</td>
                      <td className="py-2 text-right">{formatRs(yearSummary.totalRepairProfit)}</td>
                      <td className="py-2 text-right">{formatRs(yearSummary.totalExpenses)}</td>
                      <td className="py-2 text-right text-sm">{formatRs(yearSummary.netProfit, true)}</td>
                      <td className="py-2 text-right">{yearSummary.marginPercent.toFixed(1)}%</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            ) : printType === 'day_report' ? (
              /* Printable Day Report */
              <div className="space-y-4">
                <div className="grid grid-cols-4 gap-3 p-3 bg-gray-100 rounded-lg border border-gray-300">
                  <div>
                    <span className="text-[10px] font-bold text-gray-500 uppercase block">Sales Revenue</span>
                    <span className="font-bold text-sm">{formatRs(daySummary.salesRevenue)}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-gray-500 uppercase block">Sales Profit</span>
                    <span className="font-bold text-sm">{formatRs(daySummary.salesProfit)}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-gray-500 uppercase block">Repair Profit</span>
                    <span className="font-bold text-sm">{formatRs(daySummary.repairProfit)}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-gray-500 uppercase block">Expenses</span>
                    <span className="font-bold text-sm">{formatRs(daySummary.expenses)}</span>
                  </div>
                  <div className="col-span-2 pt-2 border-t border-gray-300">
                    <span className="text-[10px] font-bold text-gray-500 uppercase block">Net Profit</span>
                    <span className="font-black text-base">{formatRs(daySummary.netProfit, true)} ({daySummary.marginPercent.toFixed(1)}%)</span>
                  </div>
                  <div className="pt-2 border-t border-gray-300">
                    <span className="text-[10px] font-bold text-gray-500 uppercase block">Cash Collected</span>
                    <span className="font-bold text-sm">{formatRs(daySummary.cashIn)}</span>
                  </div>
                  <div className="pt-2 border-t border-gray-300">
                    <span className="text-[10px] font-bold text-gray-500 uppercase block">Credit Given</span>
                    <span className="font-bold text-sm">{formatRs(daySummary.creditGiven)}</span>
                  </div>
                </div>

                <div className="mt-4">
                  <h3 className="font-black text-xs uppercase border-b border-black pb-1 mb-2">
                    Daily Transactions ({dayActivities.timeline.length} entries)
                  </h3>
                  <table className="w-full text-left text-[11px] border-collapse">
                    <thead>
                      <tr className="border-b border-gray-300 font-bold">
                        <th className="py-1">Time</th>
                        <th className="py-1">Event / Description</th>
                        <th className="py-1 text-right">Amount</th>
                        <th className="py-1 text-right">Profit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {dayActivities.timeline.map((it) => (
                        <tr key={it.id}>
                          <td className="py-1 font-mono text-[10px]">{it.time}</td>
                          <td className="py-1">
                            <span className="font-bold">{it.title}</span> — {it.description}
                          </td>
                          <td className="py-1 text-right font-mono">
                            {it.amount !== undefined ? formatRs(it.amount) : '—'}
                          </td>
                          <td className="py-1 text-right font-mono font-bold">
                            {it.profit !== undefined ? formatRs(it.profit, true) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              /* Printable Date Range Report */
              <div className="space-y-4">
                <div className="grid grid-cols-4 gap-3 p-3 bg-gray-100 rounded-lg border border-gray-300 text-xs">
                  <div>
                    <span className="text-[10px] font-bold text-gray-500 uppercase block">Combined Inflow</span>
                    <span className="font-bold text-sm">{formatRs(rangeTotals.combinedInflow)}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-gray-500 uppercase block">COGS & Parts Cost</span>
                    <span className="font-bold text-sm">{formatRs(rangeTotals.costOfGoods + rangeTotals.repairPartsAndCommission)}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-gray-500 uppercase block">Shop Expenses</span>
                    <span className="font-bold text-sm text-rose-700">-{formatRs(rangeTotals.expensesTotal)}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-gray-500 uppercase block">Period Net Profit</span>
                    <span className="font-black text-base">{formatRs(rangeTotals.netProfit, true)} ({rangeTotals.marginPercent.toFixed(1)}%)</span>
                  </div>
                </div>

                <table className="w-full text-left border-collapse text-xs mb-6">
                  <thead>
                    <tr className="border-b-2 border-black text-[11px] font-bold uppercase">
                      <th className="py-2">Date</th>
                      <th className="py-2 text-right">POS Sales</th>
                      <th className="py-2 text-right">COGS</th>
                      <th className="py-2 text-right">POS Profit</th>
                      <th className="py-2 text-right">Repairs</th>
                      <th className="py-2 text-right">Parts+Comm</th>
                      <th className="py-2 text-right">Repair Profit</th>
                      <th className="py-2 text-right">Expenses</th>
                      <th className="py-2 text-right">Net Profit</th>
                      <th className="py-2 text-right">Margin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {rangeDays.map((d) => (
                      <tr key={d.date}>
                        <td className="py-1.5 font-bold">{d.date}</td>
                        <td className="py-1.5 text-right">{formatRs(d.salesRevenue)}</td>
                        <td className="py-1.5 text-right">{formatRs(d.costOfGoods)}</td>
                        <td className="py-1.5 text-right font-bold">{formatRs(d.salesProfit)}</td>
                        <td className="py-1.5 text-right">{formatRs(d.repairIncome)}</td>
                        <td className="py-1.5 text-right">{formatRs(d.repairPartsAndCommission)}</td>
                        <td className="py-1.5 text-right font-bold">{formatRs(d.repairProfit)}</td>
                        <td className="py-1.5 text-right text-rose-700">{formatRs(d.expenses)}</td>
                        <td className="py-1.5 text-right font-black">{formatRs(d.netProfit, true)}</td>
                        <td className="py-1.5 text-right">{d.marginPercent.toFixed(1)}%</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-black font-black">
                      <td className="py-2 font-black uppercase">Period Total</td>
                      <td className="py-2 text-right">{formatRs(rangeTotals.posSales)}</td>
                      <td className="py-2 text-right">{formatRs(rangeTotals.costOfGoods)}</td>
                      <td className="py-2 text-right">{formatRs(rangeTotals.posProfit)}</td>
                      <td className="py-2 text-right">{formatRs(rangeTotals.repairIncome)}</td>
                      <td className="py-2 text-right">{formatRs(rangeTotals.repairPartsAndCommission)}</td>
                      <td className="py-2 text-right">{formatRs(rangeTotals.repairProfit)}</td>
                      <td className="py-2 text-right">{formatRs(rangeTotals.expensesTotal)}</td>
                      <td className="py-2 text-right text-sm">{formatRs(rangeTotals.netProfit, true)}</td>
                      <td className="py-2 text-right">{rangeTotals.marginPercent.toFixed(1)}%</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>,
          document.getElementById('print-root')!
        )}
    </div>
  );
};

// Subcomponent: Collapsible Activity Group
interface CollapsibleGroupProps {
  title: string;
  count: number;
  subtotal: number;
  profitSubtotal?: number;
  subtotalLabel?: string;
  isCollapsed: boolean;
  onToggle: () => void;
  currency: string;
  children: React.ReactNode;
}

const CollapsibleGroup: React.FC<CollapsibleGroupProps> = ({
  title,
  count,
  subtotal,
  profitSubtotal,
  subtotalLabel = 'Total',
  isCollapsed,
  onToggle,
  currency,
  children,
}) => {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div
        onClick={onToggle}
        className="p-3.5 flex items-center justify-between cursor-pointer hover:bg-slate-50 select-none transition-colors"
      >
        <div className="flex items-center gap-2">
          <span className="font-extrabold text-xs text-slate-900">{title}</span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-100 text-slate-700">
            {count}
          </span>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right text-xs">
            <span className="text-[10px] text-slate-400 font-bold uppercase mr-1">{subtotalLabel}:</span>
            <span className="font-black text-slate-900">{currency} {subtotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            {profitSubtotal !== undefined && (
              <span className="ml-2 font-bold text-emerald-700 text-[11px]">
                (Profit: {currency} {profitSubtotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
              </span>
            )}
          </div>
          <button className="text-slate-400">
            {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {!isCollapsed && <div className="px-4 pb-3 pt-1 border-t border-slate-100">{children}</div>}
    </div>
  );
};
