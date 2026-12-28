import React, { useState, useEffect } from 'react';
import { useShop } from '../../context/ShopContext';
import { useAuth } from '../../context/AuthContext';
import { dataStore } from '../../lib/dataStore';
import { todayLocal } from '../../lib/dates';
import { CashDrawerClosing } from '../../types/database';
import { openWhatsAppChat } from '../../lib/whatsapp';
import { 
  X, Banknote, ArrowDownRight, ArrowUpRight, CheckCircle2, 
  AlertTriangle, Printer, Share2, Calendar, FileText, Clock, Building2, Lock, Shield
} from 'lucide-react';

interface CashDrawerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function generateZReportHtml(
  calcs: any,
  selectedDate: string,
  user: any,
  settings: any,
  currency: string,
  difference: number,
  numActual: number,
  notes: string,
  numFloatVal: number
): string {
  const shopName = settings.shop_name || 'Ahesh Mobile';
  const shopAddress = settings.shop_address || 'Puththalam Road, Nochchiyagama';
  const shopPhone = settings.phone || '077-5519411';
  const closedByName = user?.full_name || 'Owner / Cashier';
  const diffStatus = difference === 0 
    ? '✅ 100% Balanced (Rs. 0)' 
    : difference > 0 
      ? `Surplus: +${currency} ${difference.toLocaleString()}` 
      : `Shortage: -${currency} ${Math.abs(difference).toLocaleString()}`;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Z-Report - ${selectedDate}</title>
  <style>
    @page { size: 80mm auto; margin: 4mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, monospace; font-size: 11px; color: #000; margin: 0; padding: 6px; }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .font-bold { font-weight: bold; }
    .border-b { border-bottom: 1px dashed #000; padding-bottom: 5px; margin-bottom: 5px; }
    .row { display: flex; justify-content: space-between; margin: 2.5px 0; }
    .title { font-size: 15px; font-weight: 900; }
    .badge { display: inline-block; padding: 2px 8px; border: 1px solid #000; font-weight: bold; margin-top: 3px; font-size: 11px; }
  </style>
</head>
<body>
  <div class="text-center border-b">
    <div class="title">${shopName}</div>
    <div style="font-size: 10px;">${shopAddress}</div>
    <div style="font-size: 10px;">Tel: ${shopPhone}</div>
    <div class="badge">END-OF-DAY Z-REPORT</div>
    <div style="font-size: 10px; margin-top: 3px;">Date: ${selectedDate} | Closed By: ${closedByName}</div>
  </div>

  <div class="border-b">
    <div class="row"><span>Opening Cash Float:</span><span class="font-bold">${currency} ${(calcs.openingCash || 0).toLocaleString()}</span></div>
    <div class="row"><span>(+) Cash Sales:</span><span class="font-bold">${currency} ${(calcs.cashSales || 0).toLocaleString()}</span></div>
    <div class="row"><span>(+) Cash Repairs:</span><span class="font-bold">${currency} ${(calcs.cashRepairs || 0).toLocaleString()}</span></div>
    <div class="row"><span>(+) Credit Recoveries:</span><span class="font-bold">${currency} ${(calcs.cashCreditPayments || 0).toLocaleString()}</span></div>
    <div class="row font-bold" style="border-top: 1px solid #000; padding-top: 3px;"><span>TOTAL CASH INFLOW:</span><span>${currency} ${(calcs.totalCashIn || 0).toLocaleString()}</span></div>
  </div>

  <div class="border-b">
    <div class="row"><span>(-) Cash Expenses:</span><span class="font-bold">${currency} ${(calcs.cashExpenses || 0).toLocaleString()}</span></div>
    <div class="row"><span>(-) Tech Commissions:</span><span class="font-bold">${currency} ${(calcs.cashCommissionPayouts || 0).toLocaleString()}</span></div>
    <div class="row"><span>(-) Supplier Payouts:</span><span class="font-bold">${currency} ${(calcs.cashSupplierPayouts || 0).toLocaleString()}</span></div>
    <div class="row font-bold" style="border-top: 1px solid #000; padding-top: 3px;"><span>TOTAL CASH OUTFLOW:</span><span>${currency} ${(calcs.totalCashOut || 0).toLocaleString()}</span></div>
  </div>

  <div class="border-b" style="padding: 4px 0;">
    <div class="row font-bold" style="font-size: 12px;"><span>EXPECTED IN DRAWER:</span><span>${currency} ${(calcs.expectedInDrawer || 0).toLocaleString()}</span></div>
    <div class="row font-bold" style="font-size: 12px;"><span>ACTUAL COUNTED:</span><span>${currency} ${(numActual || 0).toLocaleString()}</span></div>
    <div class="row font-bold" style="margin-top: 3px;"><span>STATUS:</span><span>${diffStatus}</span></div>
  </div>

  <div class="border-b">
    <div class="row"><span>Next Day Float (Reset):</span><span class="font-bold">${currency} ${(numFloatVal || 0).toLocaleString()}</span></div>
    ${notes ? `<div style="font-size: 9.5px; margin-top: 3px;">Notes: ${notes}</div>` : ''}
  </div>

  <div class="text-center" style="font-size: 9.5px; margin-top: 8px;">
    Printed on: ${new Date().toLocaleString()}<br>
    --- End of Z-Report ---
  </div>
</body>
</html>`;
}

export const CashDrawerModal: React.FC<CashDrawerModalProps> = ({ isOpen, onClose }) => {
  const { settings, currency } = useShop();
  const { user, isOwner } = useAuth();
  const [selectedDate, setSelectedDate] = useState<string>(todayLocal());
  const [openingCash, setOpeningCash] = useState<string>('0');
  const [actualCounted, setActualCounted] = useState<string>('');
  const [nextDayFloat, setNextDayFloat] = useState<string>('0');
  const [isAlreadyClosed, setIsAlreadyClosed] = useState<boolean>(false);
  const [notes, setNotes] = useState<string>('');
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);
  const [showClosingSuccessPopup, setShowClosingSuccessPopup] = useState<boolean>(false);

  // Denominations Note Counter State
  const [showDenominations, setShowDenominations] = useState<boolean>(false);
  const [n5000, setN5000] = useState<string>('');
  const [n1000, setN1000] = useState<string>('');
  const [n500, setN500] = useState<string>('');
  const [n100, setN100] = useState<string>('');
  const [n50, setN50] = useState<string>('');
  const [n20, setN20] = useState<string>('');
  const [coins, setCoins] = useState<string>('');

  const updateDenomTotal = (v5000: string, v1000: string, v500: string, v100: string, v50: string, v20: string, vCoins: string) => {
    const total = 
      (parseInt(v5000) || 0) * 5000 +
      (parseInt(v1000) || 0) * 1000 +
      (parseInt(v500) || 0) * 500 +
      (parseInt(v100) || 0) * 100 +
      (parseInt(v50) || 0) * 50 +
      (parseInt(v20) || 0) * 20 +
      (parseFloat(vCoins) || 0);
    setActualCounted(total > 0 ? total.toString() : '');
  };

  // Calculations
  const numOpening = parseFloat(openingCash) || 0;
  const calcs = dataStore.getDrawerCalculations(selectedDate, numOpening);
  const numActual = parseFloat(actualCounted);
  const isActualEntered = !isNaN(numActual) && actualCounted.trim() !== '';
  const difference = isActualEntered ? numActual - calcs.expectedInDrawer : 0;
  const numFloatVal = parseFloat(nextDayFloat) || 0;

  // Monthly fixed overheads & daily reserve calculation
  const monthlyFixedTotal = dataStore.expenses
    .filter((e) => e.is_fixed || ['rent', 'electricity', 'water', 'internet'].includes(e.category))
    .reduce((sum, e) => sum + e.amount, 0);
  const dailyFixedReserve = Math.round(monthlyFixedTotal / 30);

  // Reset or load existing closing on open or date change
  useEffect(() => {
    if (isOpen) {
      setSaveSuccess(false);
      setShowClosingSuccessPopup(false);
      const existing = dataStore.drawerClosings.find((c) => c.closing_date === selectedDate);
      if (existing) {
        setOpeningCash(existing.opening_cash.toString());
        setActualCounted(existing.actual_counted.toString());
        setNotes(existing.notes || '');
        setNextDayFloat(existing.next_day_float !== undefined ? existing.next_day_float.toString() : '0');
        setIsAlreadyClosed(existing.is_closed || false);
      } else {
        const prevClosing = dataStore.drawerClosings[0];
        if (prevClosing && prevClosing.next_day_float !== undefined) {
          setOpeningCash(prevClosing.next_day_float.toString());
        } else {
          setOpeningCash('0');
        }
        setActualCounted('');
        setNotes('');
        setNextDayFloat('0');
        setIsAlreadyClosed(false);
      }
    }
  }, [isOpen, selectedDate]);

  if (!isOpen) return null;

  const handleSave = () => {
    if (!isOwner) {
      alert('🔒 Access Denied: Only the Shop Owner / Admin can balance and close the Cash Drawer.');
      return;
    }
    if (!isActualEntered) return;
    const numFloat = parseFloat(nextDayFloat) || 0;

    dataStore.saveDrawerClosing({
      closing_date: selectedDate,
      closed_by: user?.id,
      closed_by_name: user?.full_name || 'Staff',
      opening_cash: calcs.openingCash,
      cash_sales: calcs.cashSales,
      cash_repairs: calcs.cashRepairs,
      cash_credit_payments: calcs.cashCreditPayments,
      total_cash_in: calcs.totalCashIn,
      cash_expenses: calcs.cashExpenses,
      cash_supplier_payouts: calcs.cashSupplierPayouts,
      cash_commission_payouts: calcs.cashCommissionPayouts,
      total_cash_out: calcs.totalCashOut,
      expected_in_drawer: calcs.expectedInDrawer,
      actual_counted: numActual,
      difference: difference,
      bank_deposit: 0,
      next_day_float: numFloat,
      is_closed: true,
      notes: notes.trim(),
    });

    setIsAlreadyClosed(true);
    setSaveSuccess(true);
    setShowClosingSuccessPopup(true);
    setTimeout(() => {
      setSaveSuccess(false);
    }, 4000);
  };

  const handleSendWhatsAppToOwner = () => {
    const diffText = difference === 0 
      ? '✅ Perfectly Balanced (Rs. 0)' 
      : difference > 0 
        ? `ℹ️ Over by ${currency} ${difference.toLocaleString()}` 
        : `⚠️ SHORT by ${currency} ${Math.abs(difference).toLocaleString()}`;

    const text = `📊 *DAY-END CASH DRAWER REPORT (Z-REPORT)*\n` +
      `🏪 Shop: ${settings.shop_name}\n` +
      `📅 Date: ${selectedDate}\n` +
      `👤 Closed By: ${user?.full_name || 'Staff'}\n` +
      `--------------------------------\n` +
      `💵 Opening Cash: ${currency} ${calcs.openingCash.toLocaleString()}\n` +
      `📥 Total Cash Inflow: ${currency} ${calcs.totalCashIn.toLocaleString()}\n` +
      `   • POS Sales: ${currency} ${calcs.cashSales.toLocaleString()}\n` +
      `   • Repairs Collected: ${currency} ${calcs.cashRepairs.toLocaleString()}\n` +
      `   • Credit Recoveries: ${currency} ${calcs.cashCreditPayments.toLocaleString()}\n` +
      `⭐ *COMBINED CASH INFLOW: ${currency} ${(calcs.cashSales + calcs.cashRepairs + calcs.cashCreditPayments).toLocaleString()}*\n` +
      ((calcs.creditGoodsGiven + calcs.creditReloadsGiven) > 0 ? `📋 *Credit Issued Today: Goods ${currency} ${calcs.creditGoodsGiven.toLocaleString()} | Reloads ${currency} ${calcs.creditReloadsGiven.toLocaleString()}*\n` : '') +
      `📤 Total Cash Outflow: ${currency} ${calcs.totalCashOut.toLocaleString()}\n` +
      `   • Expenses: ${currency} ${calcs.cashExpenses.toLocaleString()}\n` +
      `   • Tech Commissions: ${currency} ${calcs.cashCommissionPayouts.toLocaleString()}\n` +
      `   • Supplier Payouts: ${currency} ${calcs.cashSupplierPayouts.toLocaleString()}\n` +
      `--------------------------------\n` +
      `🎯 *EXPECTED IN DRAWER: ${currency} ${calcs.expectedInDrawer.toLocaleString()}*\n` +
      `💰 *ACTUAL COUNTED: ${currency} ${(numActual || 0).toLocaleString()}*\n` +
      `⚖️ *STATUS: ${diffText}*\n` +
      (dailyFixedReserve > 0 ? `🏢 *DAILY FIXED OVERHEAD RESERVE: ${currency} ${dailyFixedReserve.toLocaleString()} / day* (Rent & Bills)\n` : '') +
      (notes ? `📝 Notes: ${notes}\n` : '') +
      `--------------------------------\n` +
      `Generated by Ahesh POS System.`;

    openWhatsAppChat(settings.whatsapp_number, text);
  };

  const advanceToNextDayTerminal = () => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    const nextDate = new Date(y, (m || 1) - 1, (d || 1) + 1);
    const nextDateStr = todayLocal(nextDate);
    setSelectedDate(nextDateStr);
    setOpeningCash(nextDayFloat || '0');
    setActualCounted('');
    setNotes('');
    setIsAlreadyClosed(false);
    setShowClosingSuccessPopup(false);
  };

  const handlePrint = async () => {
    const html = generateZReportHtml(
      calcs,
      selectedDate,
      user,
      settings,
      currency,
      difference,
      numActual,
      notes,
      numFloatVal
    );

    if (window.electronAPI?.printHtml) {
      await window.electronAPI.printHtml({
        html,
        openInBrowser: true,
        defaultName: `ZReport_${selectedDate}`,
      });
    } else {
      window.print();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl border border-slate-200 flex flex-col max-h-[92vh] overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-brand-600 rounded-xl text-white">
              <Banknote className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold flex items-center gap-2">
                <span>End-of-Day Cash Drawer Closing (Z-Report)</span>
                <span className="text-[11px] bg-brand-500/30 text-brand-300 font-mono px-2 py-0.5 rounded-full border border-brand-400/30">
                  Daily Reconciliation
                </span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Verify cash drawer balance, track shortages or surplus, and archive day closing.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {/* Admin Lock Notice for Staff */}
          {!isOwner && (
            <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-amber-900 text-xs font-bold flex items-center gap-2.5 shadow-xs">
              <Shield className="w-5 h-5 text-amber-600 shrink-0" />
              <div>
                <div>🔒 <strong>Admin / Owner Only Access:</strong></div>
                <div className="font-medium text-[11px] text-amber-800 mt-0.5">
                  Only the shop Admin can count, balance and reset the drawer. Staff can view the figures and send them to the Admin by WhatsApp or printed slip.
                </div>
              </div>
            </div>
          )}
          {/* Quick Selector: Active Day vs Past Closed Days History */}
          {dataStore.drawerClosings.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-slate-100 rounded-xl border border-slate-200 text-xs">
              <span className="font-bold text-slate-700 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-brand-600" />
                <span>Past Closed Day Archives:</span>
              </span>
              <select
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500 cursor-pointer"
              >
                <option value={todayLocal()}>🟢 Today's Active Terminal ({todayLocal()})</option>
                {dataStore.drawerClosings.map((c) => (
                  <option key={c.id} value={c.closing_date}>
                    📋 {c.closing_date} — Counted: {currency} {c.actual_counted.toLocaleString()} ({c.difference === 0 ? 'Balanced' : c.difference > 0 ? '+Surplus' : '-Short'})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Controls: Date & Opening Cash */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
            <div>
              <label className="text-[11px] font-bold text-slate-600 uppercase flex items-center gap-1.5 mb-1">
                <Calendar className="w-3.5 h-3.5 text-brand-600" />
                <span>Closing Date</span>
              </label>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 uppercase flex items-center gap-1.5 mb-1">
                <Clock className="w-3.5 h-3.5 text-brand-600" />
                <span>Opening Cash Float ({currency})</span>
              </label>
              <input
                type="number"
                value={openingCash}
                onChange={(e) => setOpeningCash(e.target.value)}
                placeholder="5000"
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          {/* Day's Double-Check Verification Summary before Drawer Reset */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-1.5">
            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between border-b border-slate-200/80 pb-1">
              <span>Day-End Cash Flow Summary</span>
              <span className="text-[10.5px] text-slate-400 font-medium">Double-check before reset</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5 text-slate-700">
              <div className="bg-white p-2 rounded-lg border border-slate-200">
                <span className="text-[10px] text-slate-400 block font-medium">1. Opening Float</span>
                <span className="font-bold font-mono text-slate-800">{currency} {(parseFloat(openingCash) || 0).toLocaleString()}</span>
              </div>
              <div className="bg-white p-2 rounded-lg border border-slate-200">
                <span className="text-[10px] text-emerald-600 block font-medium">2. Cash Sales In</span>
                <span className="font-bold font-mono text-emerald-700">+{currency} {calcs.cashSales.toLocaleString()}</span>
                {calcs.cardSales > 0 && (
                  <span className="text-[9px] text-slate-400 block font-mono">Card: {currency} {calcs.cardSales.toLocaleString()}</span>
                )}
              </div>
              <div className="bg-white p-2 rounded-lg border border-slate-200">
                <span className="text-[10px] text-purple-600 block font-medium">3. Repair Cash In</span>
                <span className="font-bold font-mono text-purple-700">+{currency} {calcs.cashRepairs.toLocaleString()}</span>
                {calcs.cashCreditPayments > 0 && (
                  <span className="text-[9px] text-emerald-600 block font-mono font-semibold">+Cred. Rec: {currency} {calcs.cashCreditPayments.toLocaleString()}</span>
                )}
              </div>
              <div className="bg-white p-2 rounded-lg border border-slate-200">
                <span className="text-[10px] text-rose-600 block font-medium">4. Cash Out / Expenses</span>
                <span className="font-bold font-mono text-rose-700">-{currency} {calcs.totalCashOut.toLocaleString()}</span>
              </div>
            </div>
            {((calcs.creditGoodsGiven || 0) + (calcs.creditReloadsGiven || 0)) > 0 && (
              <div className="mt-1.5 px-2.5 py-1 bg-amber-50 rounded-lg border border-amber-200 text-[10.5px] text-amber-900 flex items-center justify-between font-medium">
                <span>📋 <strong>Credit Issued Today:</strong></span>
                <span className="font-mono font-bold text-amber-800">
                  Goods: {currency} {(calcs.creditGoodsGiven || 0).toLocaleString()} &nbsp;|&nbsp; Reloads: {currency} {(calcs.creditReloadsGiven || 0).toLocaleString()}
                </span>
              </div>
            )}
          </div>

          {/* Core Reconciliation Section */}
          <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-2xl shadow-md space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
              <div>
                <div className="text-[11px] uppercase tracking-wider font-bold text-slate-400">
                  Target Balance
                </div>
                <div className="text-sm text-slate-300 font-medium">
                  Expected Cash in Drawer:
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black font-mono text-brand-400">
                {currency} {calcs.expectedInDrawer.toLocaleString()}
              </div>
            </div>

            {/* Counted Cash Input */}
            <div>
              <label className="text-xs font-bold text-slate-300 uppercase block mb-1.5 flex items-center justify-between">
                <span>Count & Enter Actual Cash In Drawer ({currency}) *</span>
                {!isOwner && <span className="text-amber-400 text-[10px] lowercase font-normal">(admin only)</span>}
              </label>
              <div className="relative">
                <input
                  type="number"
                  disabled={!isOwner}
                  value={actualCounted}
                  onChange={(e) => setActualCounted(e.target.value)}
                  placeholder={!isOwner ? 'Locked for Staff (Admin Only)' : 'e.g. 52500'}
                  className={`w-full pl-4 pr-12 py-3 bg-slate-800 border-2 rounded-xl text-lg font-mono font-black text-white focus:outline-none shadow-inner ${
                    !isOwner ? 'opacity-60 cursor-not-allowed border-slate-700' : 'border-brand-500 focus:border-brand-400'
                  }`}
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                  {currency}
                </span>
              </div>
            </div>

            {/* Note Counter Helper Toggle */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowDenominations(!showDenominations)}
                className="text-xs text-brand-400 hover:text-brand-300 font-bold flex items-center gap-1.5 cursor-pointer underline decoration-dotted"
              >
                <Banknote className="w-3.5 h-3.5" />
                <span>{showDenominations ? 'Hide Note Counter Helper' : 'Open Note Denomination Counter'}</span>
              </button>

              {showDenominations && (
                <div className="mt-3 p-3 bg-slate-950/80 rounded-xl border border-slate-700 space-y-2 animate-in fade-in text-xs">
                  <div className="text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-2">
                    Enter Note Quantities:
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 block mb-0.5">Rs. 5,000 Notes</label>
                      <input
                        type="number"
                        min="0"
                        placeholder="0"
                        value={n5000}
                        onChange={(e) => {
                          setN5000(e.target.value);
                          updateDenomTotal(e.target.value, n1000, n500, n100, n50, n20, coins);
                        }}
                        className="w-full px-2 py-1 bg-slate-800 border border-slate-700 rounded text-center text-xs font-bold text-white focus:outline-none focus:border-brand-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 block mb-0.5">Rs. 1,000 Notes</label>
                      <input
                        type="number"
                        min="0"
                        placeholder="0"
                        value={n1000}
                        onChange={(e) => {
                          setN1000(e.target.value);
                          updateDenomTotal(n5000, e.target.value, n500, n100, n50, n20, coins);
                        }}
                        className="w-full px-2 py-1 bg-slate-800 border border-slate-700 rounded text-center text-xs font-bold text-white focus:outline-none focus:border-brand-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 block mb-0.5">Rs. 500 Notes</label>
                      <input
                        type="number"
                        min="0"
                        placeholder="0"
                        value={n500}
                        onChange={(e) => {
                          setN500(e.target.value);
                          updateDenomTotal(n5000, n1000, e.target.value, n100, n50, n20, coins);
                        }}
                        className="w-full px-2 py-1 bg-slate-800 border border-slate-700 rounded text-center text-xs font-bold text-white focus:outline-none focus:border-brand-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 block mb-0.5">Rs. 100 Notes</label>
                      <input
                        type="number"
                        min="0"
                        placeholder="0"
                        value={n100}
                        onChange={(e) => {
                          setN100(e.target.value);
                          updateDenomTotal(n5000, n1000, n500, e.target.value, n50, n20, coins);
                        }}
                        className="w-full px-2 py-1 bg-slate-800 border border-slate-700 rounded text-center text-xs font-bold text-white focus:outline-none focus:border-brand-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 block mb-0.5">Rs. 50 Notes</label>
                      <input
                        type="number"
                        min="0"
                        placeholder="0"
                        value={n50}
                        onChange={(e) => {
                          setN50(e.target.value);
                          updateDenomTotal(n5000, n1000, n500, n100, e.target.value, n20, coins);
                        }}
                        className="w-full px-2 py-1 bg-slate-800 border border-slate-700 rounded text-center text-xs font-bold text-white focus:outline-none focus:border-brand-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 block mb-0.5">Rs. 20 Notes</label>
                      <input
                        type="number"
                        min="0"
                        placeholder="0"
                        value={n20}
                        onChange={(e) => {
                          setN20(e.target.value);
                          updateDenomTotal(n5000, n1000, n500, n100, n50, e.target.value, coins);
                        }}
                        className="w-full px-2 py-1 bg-slate-800 border border-slate-700 rounded text-center text-xs font-bold text-white focus:outline-none focus:border-brand-500"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="text-[10px] font-bold text-slate-400 block mb-0.5">Loose Coins Total</label>
                      <input
                        type="number"
                        min="0"
                        placeholder="0.00"
                        value={coins}
                        onChange={(e) => {
                          setCoins(e.target.value);
                          updateDenomTotal(n5000, n1000, n500, n100, n50, n20, e.target.value);
                        }}
                        className="w-full px-2 py-1 bg-slate-800 border border-slate-700 rounded text-center text-xs font-bold text-white focus:outline-none focus:border-brand-500"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Difference / Discrepancy Indicator */}
            {isActualEntered && (
              <div className={`p-3 rounded-xl border flex items-center justify-between ${
                difference === 0
                  ? 'bg-emerald-950/80 border-emerald-500/60 text-emerald-200'
                  : difference < 0
                    ? 'bg-rose-950/80 border-rose-500/60 text-rose-200'
                    : 'bg-blue-950/80 border-blue-500/60 text-blue-200'
              }`}>
                <div className="flex items-center gap-2">
                  {difference === 0 ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
                  )}
                  <div>
                    <div className="text-xs font-bold uppercase">
                      {difference === 0 ? 'Drawer 100% Balanced' : difference < 0 ? 'Cash Shortage Detected' : 'Cash Surplus Detected'}
                    </div>
                    <div className="text-[11px] opacity-80">
                      {difference === 0 
                        ? 'Counted cash exactly matches system calculations.' 
                        : difference < 0 
                          ? 'Physical cash in drawer is less than system expected amount.' 
                          : 'Physical cash in drawer is more than system expected amount.'}
                    </div>
                  </div>
                </div>
                <div className="text-right font-mono font-black text-base">
                  {difference === 0 ? 'LKR 0' : `${difference > 0 ? '+' : ''}${currency} ${difference.toLocaleString()}`}
                </div>
              </div>
            )}

            {/* Next Day Drawer Float Reset */}
            <div className="p-3.5 bg-slate-900 text-white rounded-xl border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Banknote className="w-4 h-4 text-brand-400" />
                  <span className="text-xs font-bold uppercase tracking-wider text-brand-300">
                    Next Day Drawer Float
                  </span>
                </div>
                {isAlreadyClosed && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                    <CheckCircle2 className="w-3 h-3" /> Closed & Reset
                  </span>
                )}
              </div>

              <div className="max-w-xs">
                <label className="text-[10px] font-bold text-slate-300 block mb-1 uppercase">
                  Next Day Float ({currency})
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder="0"
                  value={nextDayFloat}
                  onChange={(e) => setNextDayFloat(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-xs font-mono font-bold text-brand-300 focus:outline-none focus:border-brand-500"
                />
                <span className="text-[9.5px] text-slate-400 mt-1 block">
                  Starting cash left in drawer for tomorrow morning (Rs. 0 to reset)
                </span>
              </div>

              <div className="text-[10px] text-slate-400 border-t border-slate-800/80 pt-1.5 flex items-center justify-between">
                <span>
                  💡 Closing the day resets drawer cash for tomorrow to {currency} {parseFloat(nextDayFloat) || 0}. Past financial data remains 100% permanently archived.
                </span>
              </div>
            </div>
          </div>

          {/* Notes field */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Closing Notes (Optional)
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. LKR 500 short due to tea change error, settled with morning float..."
              rows={2}
              className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          {/* Success Banner */}
          {saveSuccess && (
            <div className="p-3 bg-emerald-100 border border-emerald-300 rounded-xl text-emerald-800 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Day-End Cash Drawer Closing successfully saved and archived!</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl text-xs font-bold text-slate-700 transition-colors cursor-pointer"
              title="Print Z-Report Slip"
            >
              <Printer className="w-4 h-4 text-slate-600" />
              <span>Print Z-Report</span>
            </button>
            <button
              onClick={handleSendWhatsAppToOwner}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs"
              title="Send to Owner WhatsApp"
            >
              <Share2 className="w-4 h-4" />
              <span>WhatsApp to Owner</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              Close
            </button>
            {isAlreadyClosed && (
              <button
                type="button"
                onClick={advanceToNextDayTerminal}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
                title="Reset to 0 and switch to next day terminal"
              >
                <Calendar className="w-4 h-4" />
                <span>Reset to 0 for New Day &rarr;</span>
              </button>
            )}
            <button
              onClick={handleSave}
              disabled={!isOwner || !isActualEntered}
              title={!isOwner ? 'Only Shop Admin / Owner can balance and close drawer' : undefined}
              className={`px-5 py-2 rounded-xl text-xs font-black shadow-md transition-all flex items-center gap-1.5 ${
                !isOwner
                  ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                  : isActualEntered
                    ? 'bg-brand-600 hover:bg-brand-500 text-white cursor-pointer active:scale-98'
                    : 'bg-slate-300 text-slate-500 cursor-not-allowed'
              }`}
            >
              <Lock className="w-4 h-4" />
              <span>{!isOwner ? 'Admin Only (Locked)' : isAlreadyClosed ? 'Update & Re-Close Day Drawer' : '🔒 Close Day & Reset Drawer for Tomorrow'}</span>
            </button>
          </div>
        </div>

      </div>

      {/* Post-closing thank-you popup */}
      {showClosingSuccessPopup && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-950/85 animate-in fade-in backdrop-blur-sm">
          <div className="bg-slate-900 border border-emerald-500/50 rounded-2xl shadow-2xl max-w-lg w-full p-6 text-slate-100 modal-animate text-center flex flex-col items-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center text-emerald-300">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <div className="space-y-1">
              <h3 className="text-xl font-black text-white flex items-center justify-center gap-2">
                <span>🎉 Today's accounts are balanced!</span>
              </h3>
              <p className="text-sm font-bold text-emerald-400">
                Thank You, See You Tomorrow!
              </p>
              <p className="text-xs text-slate-400 pt-1">
                All of today's cash transactions were matched with the drawer and archived.
              </p>
            </div>

            {/* Quick Summary Card */}
            <div className="w-full bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 text-xs text-left space-y-2">
              <div className="flex justify-between items-center text-slate-400 border-b border-slate-800/80 pb-1.5">
                <span>Closing Date:</span>
                <span className="font-bold text-white font-mono">{selectedDate}</span>
              </div>
              <div className="flex justify-between items-center text-slate-400 border-b border-slate-800/80 pb-1.5">
                <span>Actual Counted Cash:</span>
                <span className="font-bold text-emerald-400 font-mono text-sm">
                  {currency} {numActual.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between items-center text-slate-400 border-b border-slate-800/80 pb-1.5">
                <span>Drawer Balance Status:</span>
                <span className={`font-bold font-mono ${difference === 0 ? 'text-emerald-300' : difference < 0 ? 'text-rose-400' : 'text-amber-400'}`}>
                  {difference === 0 
                    ? '✅ 100% Perfectly Balanced (Rs. 0)' 
                    : difference < 0 
                      ? `⚠️ Shortage: -${currency} ${Math.abs(difference).toLocaleString()}` 
                      : `ℹ️ Surplus: +${currency} ${difference.toLocaleString()}`}
                </span>
              </div>
              <div className="flex justify-between items-center text-slate-400">
                <span>Next Day Opening Float:</span>
                <span className="font-bold text-cyan-300 font-mono">
                  {currency} {numFloatVal.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="w-full flex flex-col sm:flex-row items-center gap-2 pt-2">
              <button
                type="button"
                onClick={handleSendWhatsAppToOwner}
                className="w-full sm:w-auto flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 bg-emerald-700/30 hover:bg-emerald-700/50 text-emerald-300 border border-emerald-500/40 rounded-xl text-xs font-bold transition-all cursor-pointer"
                title="Send WhatsApp Z-Report"
              >
                <Share2 className="w-4 h-4" />
                <span>WhatsApp Report</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  advanceToNextDayTerminal();
                  onClose();
                }}
                className="w-full sm:w-auto flex-1 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black shadow-lg shadow-emerald-600/30 transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span>Thank you! Save and reset to 0 &rarr;</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
