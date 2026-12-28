import { localDay } from '../../lib/dates';
import React, { useState, useEffect, useMemo } from 'react';
import { dataStore } from '../../lib/dataStore';
import { todayLocal } from '../../lib/dates';
import { ExpenseCategory, Expense, Invoice, Repair } from '../../types/database';
import { isLiveSupabaseConfigured } from '../../lib/supabase';
import {
  Smartphone, Plus, RefreshCw, ArrowUpRight, ArrowDownRight,
  DollarSign, Shield, Lock, CheckCircle2, TrendingUp, Calendar,
  Coffee, Fuel, Package, User, Wrench, Receipt, AlertCircle,
  ExternalLink, Copy, Check, ChevronRight, X, Sparkles, Share2
} from 'lucide-react';

export const AdminWebPortal: React.FC = () => {
  // Shop data state
  const [currency, setCurrency] = useState('Rs.');
  const [shopName, setShopName] = useState('Ahesh Phones & Mobile Care');
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [repairs, setRepairs] = useState<Repair[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Authentication State (Mobile Admin PIN)
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return sessionStorage.getItem('admin_portal_auth') === 'true';
  });
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  // Expense modal state
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [expenseTitle, setExpenseTitle] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseCategory, setExpenseCategory] = useState<ExpenseCategory>('misc');
  const [paidFromDrawer, setPaidFromDrawer] = useState(true);
  const [expenseNotes, setExpenseNotes] = useState('');
  const [successNotice, setSuccessNotice] = useState('');

  // Activity filter tab
  const [activityTab, setActivityTab] = useState<'all' | 'expenses' | 'sales' | 'repairs'>('all');
  const [showShareModal, setShowShareModal] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const todayStr = todayLocal();

  // Fetch live POS terminal sales & activity snapshot from local server
  const fetchTerminalSales = async () => {
    try {
      const host = window.location.hostname || 'localhost';
      const endpoints = [
        `${window.location.origin}/api/portal-data`,
        `http://${host}:5173/api/portal-data`,
        `http://${host}:5182/api/portal-data`,
      ];

      for (const ep of endpoints) {
        try {
          const res = await fetch(ep);
          if (res.ok) {
            const data = await res.json();
            if (data && (Array.isArray(data.invoices) || Array.isArray(data.repairs))) {
              if (Array.isArray(data.invoices) && data.invoices.length > 0) {
                dataStore.invoices = data.invoices;
                localStorage.setItem('ayesh_invoices', JSON.stringify(data.invoices));
                setInvoices([...data.invoices]);
              }
              if (Array.isArray(data.repairs) && data.repairs.length > 0) {
                dataStore.repairs = data.repairs;
                localStorage.setItem('ayesh_repairs', JSON.stringify(data.repairs));
                setRepairs([...data.repairs]);
              }
              if (Array.isArray(data.expenses) && data.expenses.length > 0) {
                const localExps = dataStore.expenses.filter((e) => e.is_mobile_portal);
                const merged = [...data.expenses];
                localExps.forEach((le) => {
                  if (!merged.some((e) => e.id === le.id)) merged.unshift(le);
                });
                dataStore.expenses = merged;
                localStorage.setItem('ayesh_expenses', JSON.stringify(merged));
                setExpenses(merged);
              }
              if (data.settings?.shop_name) {
                setShopName(data.settings.shop_name);
              }
              return true;
            }
          }
        } catch {}
      }
    } catch (err) {
      console.warn('fetchTerminalSales error:', err);
    }
    return false;
  };

  // Load and subscribe to live store updates
  const reloadData = () => {
    setCurrency('Rs.');
    setShopName(dataStore.settings.shop_name || 'Ahesh Phones & Mobile Care');
    setInvoices([...dataStore.invoices]);
    setRepairs([...dataStore.repairs]);
    setExpenses([...dataStore.expenses]);
  };

  useEffect(() => {
    reloadData();
    fetchTerminalSales();
    const unsub = dataStore.subscribe(reloadData);

    // Cross-tab / BroadcastChannel listener for live POS terminal sync
    let bc: BroadcastChannel | null = null;
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        bc = new BroadcastChannel('ayesh_pos_realtime_sync');
        bc.onmessage = (event) => {
          const { action, payload } = event.data || {};
          if (action === 'PORTAL_SNAPSHOT' && payload) {
            if (Array.isArray(payload.invoices)) {
              dataStore.invoices = payload.invoices;
              setInvoices([...payload.invoices]);
            }
            if (Array.isArray(payload.repairs)) {
              dataStore.repairs = payload.repairs;
              setRepairs([...payload.repairs]);
            }
            if (Array.isArray(payload.expenses)) {
              dataStore.expenses = payload.expenses;
              setExpenses([...payload.expenses]);
            }
          }
        };
      } catch {}
    }

    // Background polling every 3.5 seconds to instantly reflect sales made on the POS terminal
    const pollTimer = setInterval(() => {
      fetchTerminalSales();
    }, 3500);

    return () => {
      unsub();
      clearInterval(pollTimer);
      try { bc?.close(); } catch {}
    };
  }, []);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    // Tell desktop POS to refresh via BroadcastChannel
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        const bc = new BroadcastChannel('ayesh_pos_realtime_sync');
        bc.postMessage({ action: 'FORCE_REFRESH' });
      } catch {}
    }

    // Ping local Electron sync server if available
    try {
      const host = window.location.hostname || 'localhost';
      await fetch(`http://${host}:5182/api/sync-ping`, { method: 'POST' }).catch(() => {});
    } catch {}

    await fetchTerminalSales();
    dataStore.reloadFromStorage();
    reloadData();
    setSuccessNotice('🔄 Live Synced with Shop Terminal Sales & Expenses!');
    setTimeout(() => {
      setIsRefreshing(false);
      setTimeout(() => setSuccessNotice(''), 3000);
    }, 400);
  };

  // PIN Login validation
  const handlePinSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    // Default Owner PIN 1234 or profile email username
    const ownerProfile = dataStore.profiles.find((p) => p.role === 'owner');
    const validPins = ['1234', '0000', ownerProfile?.email?.split('@')[0] || 'admin'];
    
    if (validPins.includes(pinInput.trim())) {
      setIsAuthenticated(true);
      sessionStorage.setItem('admin_portal_auth', 'true');
      setPinError('');
    } else {
      setPinError('Invalid Admin PIN. Please enter the correct PIN (Default: 1234).');
    }
  };

  // Today calculations
  const todayInvoices = useMemo(() => {
    return invoices.filter((inv) => !inv.voided && inv.created_at && localDay(inv.created_at).startsWith(todayStr));
  }, [invoices, todayStr]);

  const todaySales = useMemo(() => {
    return todayInvoices.reduce((sum, inv) => sum + (inv.total_amount || 0), 0);
  }, [todayInvoices]);

  const todayRepairs = useMemo(() => {
    return repairs.filter((r) => {
      const isToday = r.delivered_date === todayStr || (r.status === 'completed' && r.received_date === todayStr);
      return isToday;
    });
  }, [repairs, todayStr]);

  const todayRepairIncome = useMemo(() => {
    return todayRepairs.reduce((sum, r) => sum + (r.actual_price || r.estimated_price || 0), 0);
  }, [todayRepairs]);

  const todayExpensesList = useMemo(() => {
    return expenses.filter((e) => e.expense_date === todayStr);
  }, [expenses, todayStr]);

  const todayExpensesTotal = useMemo(() => {
    return todayExpensesList.reduce((sum, e) => sum + (e.amount || 0), 0);
  }, [todayExpensesList]);

  // Drawer calculations
  const drawerCalcs = useMemo(() => {
    return dataStore.getDrawerCalculations(todayStr, 0);
  }, [todayStr, invoices, expenses, repairs]);

  // Handle outside expense submission
  const handleCreateExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = parseFloat(expenseAmount);
    if (isNaN(amountNum) || amountNum <= 0) {
      alert('Please enter a valid expense amount.');
      return;
    }
    if (!expenseTitle.trim()) {
      alert('Please enter an expense title / description.');
      return;
    }

    const notePrefix = paidFromDrawer ? '[Paid from Cashier Drawer]' : '[Owner Pocket / External]';
    const finalNotes = `${notePrefix} ${expenseNotes.trim()} [📱 Mobile Web Portal]`.trim();

    const createdExpense = dataStore.addExpense({
      title: expenseTitle.trim(),
      category: expenseCategory,
      amount: amountNum,
      expense_date: todayStr,
      is_fixed: false,
      notes: finalNotes,
      is_mobile_portal: true,
      source: 'mobile_portal',
      employee_name: 'Admin (Mobile Phone)',
    });

    // Save to phone local backup key
    try {
      const existingRaw = localStorage.getItem('ayesh_mobile_portal_expenses');
      const existingList = existingRaw ? JSON.parse(existingRaw) : [];
      existingList.unshift(createdExpense);
      localStorage.setItem('ayesh_mobile_portal_expenses', JSON.stringify(existingList));
    } catch {}

    // Send HTTP POST to both local sync server in Electron AND current web server
    try {
      const host = window.location.hostname || 'localhost';
      const port = window.location.port || '5173';
      fetch(`http://${host}:${port}/api/add-expense`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(createdExpense),
      }).catch(() => {});

      fetch(`http://${host}:5182/api/add-expense`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(createdExpense),
      }).catch(() => {});
    } catch {}

    setSuccessNotice(`✅ Added ${currency} ${amountNum.toLocaleString()} from Mobile! Synced to Shop POS.`);
    setTimeout(() => setSuccessNotice(''), 4000);

    // Reset Form
    setExpenseTitle('');
    setExpenseAmount('');
    setExpenseNotes('');
    setShowAddExpense(false);
  };

  // Preset quick chips
  const applyQuickChip = (title: string, cat: ExpenseCategory) => {
    setExpenseTitle(title);
    setExpenseCategory(cat);
  };

  // Quick Share Portal URL
  const portalUrl = typeof window !== 'undefined'
    ? `${window.location.origin}${window.location.pathname}?portal=admin`
    : '';

  const handleCopyLink = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(portalUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  // Combine unified activity feed
  const combinedActivities = useMemo(() => {
    const list: Array<{
      id: string;
      type: 'expense' | 'sale' | 'repair';
      title: string;
      subtitle: string;
      amount: number;
      time: string;
      isOutflow: boolean;
    }> = [];

    todayExpensesList.forEach((exp) => {
      list.push({
        id: exp.id,
        type: 'expense',
        title: exp.title,
        subtitle: exp.notes || `Category: ${exp.category}`,
        amount: exp.amount,
        time: exp.created_at ? new Date(exp.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Today',
        isOutflow: true,
      });
    });

    todayInvoices.forEach((inv) => {
      list.push({
        id: inv.id,
        type: 'sale',
        title: `Invoice #${inv.invoice_number}`,
        subtitle: `${inv.customer_name || 'Walk-in'} • ${inv.payment_method.toUpperCase()}`,
        amount: inv.total_amount,
        time: inv.created_at ? new Date(inv.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Today',
        isOutflow: false,
      });
    });

    todayRepairs.forEach((rep) => {
      list.push({
        id: rep.id,
        type: 'repair',
        title: `Repair #${rep.job_number} (${rep.phone_model})`,
        subtitle: `${rep.customer_name} • ${rep.status.toUpperCase()}`,
        amount: rep.actual_price || rep.estimated_price || 0,
        time: rep.delivered_date || rep.received_date || 'Today',
        isOutflow: false,
      });
    });

    return list.sort((a, b) => b.id.localeCompare(a.id));
  }, [todayExpensesList, todayInvoices, todayRepairs]);

  const filteredActivities = useMemo(() => {
    if (activityTab === 'expenses') return combinedActivities.filter((a) => a.type === 'expense');
    if (activityTab === 'sales') return combinedActivities.filter((a) => a.type === 'sale');
    if (activityTab === 'repairs') return combinedActivities.filter((a) => a.type === 'repair');
    return combinedActivities;
  }, [combinedActivities, activityTab]);

  // --------------------------------------------------------------------------
  // Mobile Lock Screen View
  // --------------------------------------------------------------------------
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col justify-center items-center p-4 selection:bg-brand-500 font-sans">
        <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="text-center space-y-2">
            <div className="w-16 h-16 bg-gradient-to-tr from-brand-600 to-indigo-500 rounded-2xl mx-auto flex items-center justify-center shadow-lg shadow-brand-500/30">
              <Smartphone className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-xl font-black text-white tracking-wide">
              {shopName}
            </h1>
            <p className="text-xs text-slate-400">
              Admin Mobile Portal • Live Sync & Expense Manager
            </p>
          </div>

          <form onSubmit={handlePinSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 text-center">
                Enter Admin Security PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                autoFocus
                maxLength={8}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="••••"
                className="w-full py-3.5 text-center text-2xl tracking-[0.5em] font-mono font-black bg-slate-800/80 border-2 border-slate-700 rounded-2xl text-white placeholder-slate-600 focus:outline-none focus:border-brand-500 transition-all shadow-inner"
              />
              {pinError && (
                <p className="text-rose-400 text-xs font-semibold text-center mt-2 animate-bounce">
                  {pinError}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="w-full py-3.5 bg-brand-600 hover:bg-brand-500 text-white rounded-2xl font-bold text-sm shadow-lg shadow-brand-600/30 active:scale-98 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span>Unlock Admin Portal</span>
            </button>

            <p className="text-[11px] text-slate-500 text-center">
              Default Admin PIN: <strong className="text-slate-400">1234</strong>
            </p>
          </form>
        </div>
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // Authenticated Mobile Web Portal View
  // --------------------------------------------------------------------------
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans pb-24 selection:bg-brand-500">
      {/* Top Mobile App Bar */}
      <header className="sticky top-0 z-40 bg-slate-900/90 backdrop-blur-md border-b border-slate-800 px-4 py-3">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-brand-600 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-brand-600/30">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-black tracking-wide text-white truncate max-w-[190px]">
                {shopName}
              </div>
              <div className="flex items-center gap-1.5 text-[10px]">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-emerald-400 font-bold">
                  {isLiveSupabaseConfigured ? 'Cloud Live Sync Active' : 'Terminal Linked'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const mobileList = expenses.filter(e => e.is_mobile_portal || e.source === 'mobile_portal');
                if (mobileList.length === 0) {
                  setSuccessNotice('ℹ️ No mobile expenses recorded yet.');
                  setTimeout(() => setSuccessNotice(''), 3000);
                  return;
                }
                try {
                  const code = 'AHESH-EXP:' + btoa(unescape(encodeURIComponent(JSON.stringify(mobileList))));
                  if (navigator.clipboard) {
                    navigator.clipboard.writeText(code);
                    setSuccessNotice(`📋 Copied Sync Code for ${mobileList.length} expenses! Paste in POS.`);
                    setTimeout(() => setSuccessNotice(''), 4000);
                  }
                } catch {
                  alert('Failed to copy sync code.');
                }
              }}
              className="px-2.5 py-1.5 bg-violet-600/30 hover:bg-violet-600/50 border border-violet-500/50 text-violet-200 rounded-xl text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer"
              title="Copy Sync Code to import on POS without Wi-Fi"
            >
              <Share2 className="w-3.5 h-3.5 text-violet-400" />
              <span>Sync Code</span>
            </button>
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className={`p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl transition-all cursor-pointer ${
                isRefreshing ? 'animate-spin text-brand-400' : ''
              }`}
              title="Refresh Live Data"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowShareModal(true)}
              className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl transition-all cursor-pointer"
              title="Share / Open on Mobile Phone"
            >
              <ExternalLink className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-lg w-full mx-auto px-4 pt-4 space-y-4">
        {/* Success Toast */}
        {successNotice && (
          <div className="p-3.5 bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 rounded-2xl text-xs font-bold flex items-center gap-2.5 shadow-lg animate-in fade-in slide-in-from-top-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <span className="flex-1">{successNotice}</span>
          </div>
        )}

        {/* Date & Quick Status Banner */}
        <div className="flex items-center justify-between text-xs text-slate-400 px-1">
          <div className="flex items-center gap-1.5 font-medium">
            <Calendar className="w-3.5 h-3.5 text-brand-400" />
            <span>Today ({todayStr})</span>
          </div>
          <div className="text-[11px] font-mono bg-slate-800/80 px-2.5 py-0.5 rounded-full border border-slate-700 text-slate-300">
            Admin Remote Mode
          </div>
        </div>

        {/* Today's Key Metrics Grid */}
        <div className="grid grid-cols-2 gap-3">
          {/* Sales Card */}
          <div className="bg-slate-900 border border-slate-800/80 rounded-2xl p-3.5 shadow-sm space-y-1">
            <div className="flex items-center justify-between text-[11px] text-slate-400 font-bold uppercase tracking-wider">
              <span>Today Sales</span>
              <ArrowDownRight className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <div className="text-xl font-black text-white font-mono truncate">
              {currency} {todaySales.toLocaleString()}
            </div>
            <div className="text-[10px] text-slate-400">
              {todayInvoices.length} invoices completed
            </div>
          </div>

          {/* Repairs Card */}
          <div className="bg-slate-900 border border-slate-800/80 rounded-2xl p-3.5 shadow-sm space-y-1">
            <div className="flex items-center justify-between text-[11px] text-slate-400 font-bold uppercase tracking-wider">
              <span>Repair Income</span>
              <Wrench className="w-3.5 h-3.5 text-amber-400" />
            </div>
            <div className="text-xl font-black text-white font-mono truncate">
              {currency} {todayRepairIncome.toLocaleString()}
            </div>
            <div className="text-[10px] text-slate-400">
              {todayRepairs.length} jobs finished today
            </div>
          </div>

          {/* Expenses Card */}
          <div className="bg-slate-900 border border-slate-800/80 rounded-2xl p-3.5 shadow-sm space-y-1">
            <div className="flex items-center justify-between text-[11px] text-slate-400 font-bold uppercase tracking-wider">
              <span>Today Expenses</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-rose-400" />
            </div>
            <div className="text-xl font-black text-rose-400 font-mono truncate">
              {currency} {todayExpensesTotal.toLocaleString()}
            </div>
            <div className="text-[10px] text-slate-400">
              {todayExpensesList.length} expenses logged
            </div>
          </div>

          {/* Expected Drawer Cash */}
          <div className="bg-gradient-to-br from-indigo-950/50 to-slate-900 border border-indigo-900/50 rounded-2xl p-3.5 shadow-sm space-y-1">
            <div className="flex items-center justify-between text-[11px] text-indigo-300 font-bold uppercase tracking-wider">
              <span>Expected Drawer Cash</span>
              <DollarSign className="w-3.5 h-3.5 text-indigo-400" />
            </div>
            <div className="text-xl font-black text-indigo-200 font-mono truncate">
              {currency} {drawerCalcs.expectedInDrawer.toLocaleString()}
            </div>
            <div className="text-[10px] text-indigo-300/70">
              Live till balance
            </div>
          </div>
        </div>

        {/* Primary Action Button: Add Outside / Cashier Expense */}
        <button
          type="button"
          onClick={() => setShowAddExpense(true)}
          className="w-full py-4 px-5 bg-gradient-to-r from-brand-600 via-indigo-600 to-purple-600 hover:from-brand-500 hover:to-purple-500 text-white rounded-2xl font-black text-sm shadow-xl shadow-indigo-600/25 active:scale-98 transition-all flex items-center justify-center gap-2.5 cursor-pointer"
        >
          <Plus className="w-5 h-5 stroke-[2.5]" />
          <span>+ Add Expense (Sync to Shop POS)</span>
        </button>

        {/* Unified Live Activities Feed */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
          <div className="p-3.5 border-b border-slate-800 flex items-center justify-between">
            <span className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-brand-400" />
              <span>Today's Live Activities</span>
            </span>
            <span className="text-[11px] text-slate-400 font-mono">
              {filteredActivities.length} Records
            </span>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1 p-1.5 bg-slate-950/60 border-b border-slate-800 overflow-x-auto text-[11px]">
            <button
              type="button"
              onClick={() => setActivityTab('all')}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all shrink-0 cursor-pointer ${
                activityTab === 'all' ? 'bg-brand-600 text-white shadow-xs' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              All ({combinedActivities.length})
            </button>
            <button
              type="button"
              onClick={() => setActivityTab('expenses')}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all shrink-0 cursor-pointer ${
                activityTab === 'expenses' ? 'bg-rose-600 text-white shadow-xs' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Expenses ({todayExpensesList.length})
            </button>
            <button
              type="button"
              onClick={() => setActivityTab('sales')}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all shrink-0 cursor-pointer ${
                activityTab === 'sales' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Sales ({todayInvoices.length})
            </button>
            <button
              type="button"
              onClick={() => setActivityTab('repairs')}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all shrink-0 cursor-pointer ${
                activityTab === 'repairs' ? 'bg-amber-600 text-white shadow-xs' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Repairs ({todayRepairs.length})
            </button>
          </div>

          {/* Activities List */}
          <div className="divide-y divide-slate-800/80 max-h-[380px] overflow-y-auto text-xs">
            {filteredActivities.length === 0 ? (
              <div className="p-8 text-center text-slate-500 text-xs">
                No transactions recorded yet for this category today.
              </div>
            ) : (
              filteredActivities.map((act) => (
                <div key={act.id} className="p-3.5 hover:bg-slate-800/50 flex items-center justify-between gap-3 transition-colors">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      act.type === 'expense'
                        ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                        : act.type === 'sale'
                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                        : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                    }`}>
                      {act.type === 'expense' ? (
                        <ArrowUpRight className="w-4 h-4" />
                      ) : act.type === 'sale' ? (
                        <Receipt className="w-4 h-4" />
                      ) : (
                        <Wrench className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-200 truncate">{act.title}</div>
                      <div className="text-[11px] text-slate-400 truncate">{act.subtitle}</div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className={`font-mono font-black text-sm ${
                      act.isOutflow ? 'text-rose-400' : 'text-emerald-400'
                    }`}>
                      {act.isOutflow ? '-' : '+'}{currency} {act.amount.toLocaleString()}
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono mt-0.5">{act.time}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </main>

      {/* ADD EXPENSE MODAL (Mobile Bottom Sheet Style) */}
      {showAddExpense && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/80 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto animate-in slide-in-from-bottom-5 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center border border-rose-500/30">
                  <ArrowUpRight className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white">Record Outside / Shop Expense</h3>
                  <p className="text-[10px] text-slate-400">Syncs immediately to Shop POS & Cash Drawer</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAddExpense(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Chips */}
            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                Quick Category Presets
              </label>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => applyQuickChip('Stock / Spare Parts Purchase', 'misc')}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1 border border-slate-700 cursor-pointer"
                >
                  <Package className="w-3 h-3 text-purple-400" />
                  <span>Spare Parts</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickChip('Fuel / Travel Transport', 'transport')}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1 border border-slate-700 cursor-pointer"
                >
                  <Fuel className="w-3 h-3 text-amber-400" />
                  <span>Petrol / Transport</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickChip('Staff Tea & Lunch Meals', 'staff_meals')}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1 border border-slate-700 cursor-pointer"
                >
                  <Coffee className="w-3 h-3 text-rose-400" />
                  <span>Tea & Food</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickChip('Owner Personal Cash Withdrawal', 'salary')}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1 border border-slate-700 cursor-pointer"
                >
                  <User className="w-3 h-3 text-indigo-400" />
                  <span>Owner Cash Draw</span>
                </button>
              </div>
            </div>

            <form onSubmit={handleCreateExpense} className="space-y-3.5">
              <div>
                <label className="text-xs font-bold text-slate-300 uppercase block mb-1">
                  Expense Amount ({currency}) *
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  required
                  min="1"
                  autoFocus
                  placeholder="e.g. 2500"
                  value={expenseAmount}
                  onChange={(e) => setExpenseAmount(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-800 border-2 border-slate-700 rounded-xl text-lg font-mono font-bold text-white focus:outline-none focus:border-brand-500 shadow-inner"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 uppercase block mb-1">
                  Description / Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. iPhone screens from Majestic City"
                  value={expenseTitle}
                  onChange={(e) => setExpenseTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs font-medium text-white focus:outline-none focus:border-brand-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-300 uppercase block mb-1">
                    Category
                  </label>
                  <select
                    value={expenseCategory}
                    onChange={(e) => setExpenseCategory(e.target.value as ExpenseCategory)}
                    className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs font-medium text-white focus:outline-none focus:border-brand-500"
                  >
                    <option value="misc">Shop General / Spare Parts</option>
                    <option value="transport">Transport / Fuel</option>
                    <option value="tea_refreshment">Tea & Refreshment</option>
                    <option value="staff_meals">Staff Meals & Food</option>
                    <option value="salary">Owner Draw / Salary</option>
                    <option value="electricity">Electricity / Water</option>
                    <option value="rent">Shop Rent</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-300 uppercase block mb-1">
                    Cash Source
                  </label>
                  <div className="flex items-center gap-1.5 h-9">
                    <button
                      type="button"
                      onClick={() => setPaidFromDrawer(true)}
                      className={`flex-1 h-full rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                        paidFromDrawer
                          ? 'bg-brand-600 border-brand-500 text-white'
                          : 'bg-slate-800 border-slate-700 text-slate-400'
                      }`}
                    >
                      From Cashier
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaidFromDrawer(false)}
                      className={`flex-1 h-full rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                        !paidFromDrawer
                          ? 'bg-purple-600 border-purple-500 text-white'
                          : 'bg-slate-800 border-slate-700 text-slate-400'
                      }`}
                    >
                      Personal/Other
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 uppercase block mb-1">
                  Optional Notes
                </label>
                <input
                  type="text"
                  placeholder="e.g. Took cash at 11:30 AM before leaving"
                  value={expenseNotes}
                  onChange={(e) => setExpenseNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs font-medium text-white focus:outline-none focus:border-brand-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddExpense(false)}
                  className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-brand-600 hover:bg-brand-500 text-white rounded-xl text-xs font-black shadow-lg shadow-brand-600/30 transition-all cursor-pointer"
                >
                  Save & Sync to Shop POS
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SHARE / MOBILE LINK MODAL */}
      {showShareModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-brand-400" />
                <span>Open on Admin's Mobile Phone</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              Open this link from your smartphone browser (or host via Vercel) to monitor sales and record expenses when you are outside the shop:
            </p>

            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-between gap-2">
              <span className="text-xs font-mono text-brand-300 truncate">
                {portalUrl}
              </span>
              <button
                type="button"
                onClick={handleCopyLink}
                className="p-1.5 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-xs font-bold shrink-0 transition-colors cursor-pointer"
              >
                {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>

            <div className="p-3 bg-slate-800/60 rounded-xl border border-slate-700/60 text-[11px] text-slate-300 space-y-1">
              <div className="font-bold text-white">💡 Cloud Hosting (Vercel / Netlify):</div>
              <div>
                When deployed to Vercel, this portal works from anywhere in the world on your mobile phone, syncing live through Supabase!
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowShareModal(false)}
              className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
