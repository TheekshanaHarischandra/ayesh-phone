import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useShop } from '../../context/ShopContext';
import { dataStore } from '../../lib/dataStore';
import { todayLocal } from '../../lib/dates';
import { Customer, CustomerCreditTransaction, DealerReload, CreditReason } from '../../types/database';
import { getCustomerCreditBreakdown, CustomerCreditBreakdown } from '../../lib/customerCredit';
import {
  Users, Search, Plus, AlertCircle, Share2, DollarSign,
  Clock, CheckCircle, Smartphone, ArrowUpRight, ArrowDownLeft,
  History, PhoneCall, RefreshCw, Package, Zap, Wrench, Filter, FileText, Edit2
} from 'lucide-react';
import { Modal } from '../../components/common/Modal';
import { openWhatsAppChat, buildTemplateMessage } from '../../lib/whatsapp';
import { differenceInDays, parseISO } from 'date-fns';

export const CustomersPage: React.FC = () => {
  const { role, isOwner } = useAuth();
  const { settings, currency } = useShop();

  const [activeTab, setActiveTab] = useState<'customers' | 'dealers'>('customers');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [transactions, setTransactions] = useState<CustomerCreditTransaction[]>([]);
  const [dealerReloads, setDealerReloads] = useState<DealerReload[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCustomerIndex, setSelectedCustomerIndex] = useState(0);

  // Filter for Customers tab: all, goods credit, reload credit, both, or due alert
  const [customerFilter, setCustomerFilter] = useState<'all' | 'goods' | 'reload' | 'both' | 'due'>('all');

  // Modals
  const [showAddCustomerModal, setShowAddCustomerModal] = useState(false);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custNotes, setCustNotes] = useState('');

  // Credit Taken modal
  const [showCreditTakenModal, setShowCreditTakenModal] = useState(false);
  const [creditCustomerId, setCreditCustomerId] = useState('');
  const [creditAmount, setCreditAmount] = useState('');
  const [creditReason, setCreditReason] = useState<CreditReason>('reload');
  const [creditDescription, setCreditDescription] = useState('');
  const [creditDueDate, setCreditDueDate] = useState('');
  const [reloadNetwork, setReloadNetwork] = useState<string>('Dialog');
  const [reloadPhone, setReloadPhone] = useState<string>('');

  // Payment Received modal
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentCustomerId, setPaymentCustomerId] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentTarget, setPaymentTarget] = useState<'all' | 'item_purchase' | 'reload' | 'repair'>('all');
  const [paymentNotes, setPaymentNotes] = useState('');

  // Customer Statement (Credit Ledger) Modal
  const [statementCustomer, setStatementCustomer] = useState<Customer | null>(null);
  const [showStatementModal, setShowStatementModal] = useState(false);
  const [statementFilter, setStatementFilter] = useState<'all' | 'goods' | 'reload' | 'payments'>('all');

  // Dealer Reload Update Modal
  const [showDealerModal, setShowDealerModal] = useState(false);
  const [editingDealer, setEditingDealer] = useState<DealerReload | null>(null);
  const [dealerBalance, setDealerBalance] = useState('');
  const [dealerBalanceType, setDealerBalanceType] = useState<'shop_owes_dealer' | 'dealer_owes_shop'>('dealer_owes_shop');
  const [dealerNotes, setDealerNotes] = useState('');

  // Edit Customer & Balance Adjustment Modal
  const [showEditCustomerModal, setShowEditCustomerModal] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editBalance, setEditBalance] = useState('');
  const [editBalanceCategory, setEditBalanceCategory] = useState<'item_purchase' | 'reload' | 'repair'>('item_purchase');
  const [editAdjustmentNote, setEditAdjustmentNote] = useState('');

  useEffect(() => {
    const update = () => {
      setCustomers([...dataStore.customers]);
      setTransactions([...dataStore.creditTransactions]);
      setDealerReloads([...dataStore.dealerReloads]);
    };
    update();
    const unsub = dataStore.subscribe(update);
    return unsub;
  }, []);

  // Comprehensive Goods vs Reload credit breakdowns for every customer
  const customerBreakdowns = useMemo(() => {
    const map = new Map<string, CustomerCreditBreakdown>();
    for (const c of customers) {
      map.set(c.id, getCustomerCreditBreakdown(c.id, transactions, c.credit_balance));
    }
    return map;
  }, [customers, transactions]);

  const totalCustomerCredit = customers.reduce((sum, c) => sum + (c.credit_balance || 0), 0);
  const creditOwingCustomersCount = customers.filter((c) => c.credit_balance > 0).length;

  const totalGoodsCredit = useMemo(() => {
    let sum = 0;
    for (const b of customerBreakdowns.values()) {
      sum += b.goodsCredit;
    }
    return sum;
  }, [customerBreakdowns]);

  const totalReloadCredit = useMemo(() => {
    let sum = 0;
    for (const b of customerBreakdowns.values()) {
      sum += b.reloadCredit;
    }
    return sum;
  }, [customerBreakdowns]);

  // Check 7-day due date
  const isDueWithin7Days = (dueDateStr?: string) => {
    if (!dueDateStr) return false;
    try {
      const dueDate = parseISO(dueDateStr);
      const diff = differenceInDays(dueDate, new Date());
      return diff <= 7 && diff >= -60;
    } catch {
      return false;
    }
  };

  const handleSendReminderWhatsApp = (customer: Customer) => {
    const b = customerBreakdowns.get(customer.id) || getCustomerCreditBreakdown(customer.id, transactions, customer.credit_balance);
    const lastTx = transactions.find((t) => t.customer_id === customer.id && t.due_date);
    const dueDateFormatted = lastTx?.due_date
      ? new Date(lastTx.due_date).toLocaleDateString()
      : 'As agreed';

    const shopTitle = settings.shop_name || 'Ahesh Mobile';
    let detailLines = '';
    if (b.goodsCredit > 0 && b.reloadCredit > 0) {
      detailLines = `\n📦 *Goods Credit:* ${currency} ${b.goodsCredit.toLocaleString()}\n⚡ *Phone Reload Credit:* ${currency} ${b.reloadCredit.toLocaleString()}`;
    } else if (b.goodsCredit > 0) {
      detailLines = `\n📦 *Goods Credit:* ${currency} ${b.goodsCredit.toLocaleString()}`;
    } else if (b.reloadCredit > 0) {
      detailLines = `\n⚡ *Phone Reload Credit:* ${currency} ${b.reloadCredit.toLocaleString()}`;
    }

    const msg = `🍏 *${shopTitle} - Nochchiyagama*\n\n` +
      `Dear ${customer.name},\n` +
      `This is a friendly statement reminder regarding your outstanding credit ledger with our shop:${detailLines}\n\n` +
      `💰 *Total Outstanding Due:* ${currency} ${customer.credit_balance.toLocaleString()}\n` +
      `📅 *Expected Due Date:* ${dueDateFormatted}\n\n` +
      `Kindly arrange settlement at your convenience. If you have already made a payment, please disregard this notice.\n` +
      `📞 Contact: ${settings.phone || '077-5519411'}\n` +
      `*Thank you for your business!*`;

    openWhatsAppChat(customer.phone, msg);
  };

  const handleCreateCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    dataStore.addCustomer({
      name: custName,
      phone: custPhone,
      address: custAddress,
      notes: custNotes,
    });
    setCustName('');
    setCustPhone('');
    setCustAddress('');
    setCustNotes('');
    setShowAddCustomerModal(false);
  };

  const handleOpenEditCustomer = (cust: Customer) => {
    setEditingCustomer(cust);
    setEditName(cust.name);
    setEditPhone(cust.phone === '—' ? '' : cust.phone);
    setEditNotes(cust.notes || '');
    setEditBalance(String(cust.credit_balance || 0));
    setEditBalanceCategory('item_purchase');
    setEditAdjustmentNote('');
    setShowEditCustomerModal(true);
  };

  const handleSaveEditCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCustomer) return;
    if (!editName.trim()) {
      alert('Please enter a valid customer name.');
      return;
    }

    // 1. Update customer profile info
    dataStore.updateCustomer(editingCustomer.id, {
      name: editName.trim(),
      phone: editPhone.trim() || '—',
      notes: editNotes.trim(),
    });

    // 2. If balance was adjusted
    const newBal = parseFloat(editBalance);
    if (!isNaN(newBal) && newBal >= 0 && Math.abs(newBal - (editingCustomer.credit_balance || 0)) > 0.01) {
      dataStore.adjustCustomerBalance(
        editingCustomer.id,
        newBal,
        editBalanceCategory,
        editAdjustmentNote.trim() || 'Manual balance adjustment'
      );
    }

    setShowEditCustomerModal(false);
    setEditingCustomer(null);
  };

  const handleRecordCreditTaken = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(creditAmount);
    if (!creditCustomerId || isNaN(amount) || amount <= 0) return;

    let finalDesc = creditDescription.trim();
    if (creditReason === 'reload') {
      const ph = reloadPhone.trim() || customers.find(c => c.id === creditCustomerId)?.phone || '';
      finalDesc = finalDesc || `⚡ [${reloadNetwork}] Phone Reload to ${ph}`;
    } else if (creditReason === 'item_purchase') {
      finalDesc = finalDesc ? `📦 Goods: ${finalDesc}` : '📦 Goods / Accessories Credit';
    } else if (creditReason === 'repair') {
      finalDesc = finalDesc ? `🔧 Repair: ${finalDesc}` : '🔧 Repair Service Credit';
    }

    dataStore.addCustomerCredit({
      customer_id: creditCustomerId,
      type: 'credit_taken',
      amount,
      reason: creditReason,
      target_category: creditReason === 'reload' ? 'reload' : creditReason === 'repair' ? 'repair' : 'item_purchase',
      description: finalDesc,
      due_date: creditDueDate || undefined,
    });

    // If reload credit was given, deduct from Dealer Reload float
    if (creditReason === 'reload' && reloadNetwork) {
      const dealer = dataStore.dealerReloads.find((d) =>
        d.network_provider.toLowerCase().includes(reloadNetwork.toLowerCase())
      );
      if (dealer) {
        dataStore.updateDealerReload(dealer.id, {
          current_balance: Math.max(0, (dealer.current_balance || 0) - amount),
        });
      }
    }

    setCreditAmount('');
    setCreditDescription('');
    setCreditDueDate('');
    setReloadPhone('');
    setShowCreditTakenModal(false);
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(paymentAmount);
    if (!paymentCustomerId || isNaN(amount) || amount <= 0) return;

    let targetDesc = 'Credit Settlement Received';
    if (paymentTarget === 'reload') targetDesc = '⚡ Payment for Phone Reload Credit';
    else if (paymentTarget === 'item_purchase') targetDesc = '📦 Payment for Goods / Items Credit';
    else if (paymentTarget === 'repair') targetDesc = '🔧 Payment for Repair Service Credit';

    dataStore.addCustomerCredit({
      customer_id: paymentCustomerId,
      type: 'payment_received',
      amount,
      reason: 'payment',
      target_category: paymentTarget,
      description: paymentNotes ? `${targetDesc} (${paymentNotes})` : targetDesc,
    });

    setPaymentAmount('');
    setPaymentNotes('');
    setPaymentTarget('all');
    setShowPaymentModal(false);
  };

  const handleSaveDealerReload = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDealer) return;

    dataStore.updateDealerReload(editingDealer.id, {
      current_balance: parseFloat(dealerBalance) || 0,
      balance_type: dealerBalanceType,
      notes: dealerNotes,
    });

    setShowDealerModal(false);
  };

  // Filtered customer list using both text search and category filter (All, Goods, Reload, Both, Due)
  const filteredCustomers = customers.filter((c) => {
    const matchesSearch =
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.phone.includes(searchQuery);
    if (!matchesSearch) return false;

    const b = customerBreakdowns.get(c.id);
    if (customerFilter === 'goods') {
      return (b?.goodsCredit || 0) > 0;
    }
    if (customerFilter === 'reload') {
      return (b?.reloadCredit || 0) > 0;
    }
    if (customerFilter === 'both') {
      return (b?.goodsCredit || 0) > 0 && (b?.reloadCredit || 0) > 0;
    }
    if (customerFilter === 'due') {
      return transactions.some(
        (t) => t.customer_id === c.id && t.type === 'credit_taken' && isDueWithin7Days(t.due_date)
      );
    }
    return true;
  });

  const [customersVisible, setCustomersVisible] = React.useState(30);
  const paginatedCustomers = filteredCustomers.slice(0, customersVisible);
  // Reset pagination when search query or category filter changes
  React.useEffect(() => { setCustomersVisible(30); }, [searchQuery, customerFilter]);

  return (
    <div className="flex-1 flex flex-col p-6 overflow-hidden bg-slate-100">
      {/* Header */}
      <div className="flex items-center justify-between pb-5 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-black text-slate-800 flex items-center gap-2.5">
            <Users className="w-6 h-6 text-brand-600" />
            <span>Customers & Credit Management</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Track customer reload credit, item purchases, partial settlements & dealer reload accounts
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => {
              setCreditDueDate(todayLocal(new Date(Date.now() + 7 * 86400000)));
              setShowCreditTakenModal(true);
            }}
            className="flex items-center gap-1.5 px-3.5 py-2.5 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-bold shadow-md shadow-amber-600/30 transition-all"
          >
            <ArrowUpRight className="w-4 h-4 stroke-[2.5]" />
            <span>+ Give Credit (Reload / Item)</span>
          </button>

          <button
            onClick={() => setShowPaymentModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/30 transition-all"
          >
            <ArrowDownLeft className="w-4 h-4 stroke-[2.5]" />
            <span>Receive Payment</span>
          </button>

          <button
            onClick={() => setShowAddCustomerModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>New Customer</span>
          </button>
        </div>
      </div>

      {/* Metric Cards Row */}
      <div className="grid grid-cols-3 gap-4 my-4">
        {/* Card 1: Total Customer Credit with Goods vs Reload breakdown */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Total Customer Credit
              </div>
              <div className="text-xl font-black text-slate-900 mt-0.5">
                {currency} {totalCustomerCredit.toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Across {creditOwingCustomersCount} owing customers
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold shrink-0">
              <DollarSign className="w-5 h-5" />
            </div>
          </div>

          {/* Breakdown Pills: Goods vs Reloads */}
          <div className="flex flex-wrap items-center gap-2 mt-2.5 pt-2 border-t border-slate-100 text-[11px] font-bold">
            <span className="flex items-center gap-1 text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200" title="Total goods & accessories credit outstanding">
              <Package className="w-3 h-3 text-blue-600" />
              Goods: {currency} {totalGoodsCredit.toLocaleString()}
            </span>
            <span className="flex items-center gap-1 text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200" title="Total phone reloads credit outstanding">
              <Zap className="w-3 h-3 text-amber-600" />
              Reloads: {currency} {totalReloadCredit.toLocaleString()}
            </span>
          </div>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Due Within 7 Days Alert
            </div>
            <div className="text-xl font-black text-rose-600 mt-0.5">
              {
                transactions.filter(
                  (t) => t.type === 'credit_taken' && isDueWithin7Days(t.due_date)
                ).length
              }{' '}
              Reminders
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              1-Click WhatsApp itemized reminder enabled
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold">
            <AlertCircle className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Reload Dealer Balance
            </div>
            <div className="text-xl font-black text-indigo-700 mt-0.5">
              Dialog, Mobitel, Airtel
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Shop's reload agency float
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
            <Smartphone className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Tabs Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center bg-white p-1 rounded-xl border border-slate-200 shadow-sm">
          <button
            onClick={() => setActiveTab('customers')}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${activeTab === 'customers'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
              }`}
          >
            Customers & Credit Ledgers
          </button>
          <button
            onClick={() => setActiveTab('dealers')}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${activeTab === 'dealers'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
              }`}
          >
            Shop Reload Dealer Balances (Float)
          </button>
        </div>

        {activeTab === 'customers' && (
          <div className="relative max-w-xs w-full">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search customer name or phone... (Use ↑ ↓ & Enter)"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSelectedCustomerIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setSelectedCustomerIndex((prev) => Math.min(paginatedCustomers.length - 1, prev + 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setSelectedCustomerIndex((prev) => Math.max(0, prev - 1));
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  if (paginatedCustomers.length > 0 && paginatedCustomers[selectedCustomerIndex]) {
                    setStatementCustomer(paginatedCustomers[selectedCustomerIndex]);
                    setShowStatementModal(true);
                  }
                }
              }}
              className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-brand-500 shadow-sm"
            />
          </div>
        )}
      </div>

      {/* Tab 1: Customer Credit Table */}
      {activeTab === 'customers' ? (
        <div className="flex-1 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
          {/* Quick Ledger Filter Strip */}
          <div className="flex flex-wrap items-center gap-1.5 px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs shrink-0">
            <span className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1 mr-1">
              <Filter className="w-3.5 h-3.5 text-slate-400" /> Filter Ledger:
            </span>

            <button
              type="button"
              onClick={() => setCustomerFilter('all')}
              className={`px-3 py-1 rounded-lg font-bold text-xs transition-colors ${customerFilter === 'all'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white text-slate-600 hover:bg-slate-200 border border-slate-200'
                }`}
            >
              All Customers ({customers.length})
            </button>

            <button
              type="button"
              onClick={() => setCustomerFilter('goods')}
              className={`px-3 py-1 rounded-lg font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer ${customerFilter === 'goods'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-white text-blue-700 hover:bg-blue-50 border border-blue-200'
                }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>Goods Credit ({customers.filter(c => (customerBreakdowns.get(c.id)?.goodsCredit || 0) > 0).length})</span>
            </button>

            <button
              type="button"
              onClick={() => setCustomerFilter('reload')}
              className={`px-3 py-1 rounded-lg font-bold text-xs flex items-center gap-1.5 transition-colors ${customerFilter === 'reload'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-white text-amber-700 hover:bg-amber-50 border border-amber-200'
                }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Reload Credit ({customers.filter(c => (customerBreakdowns.get(c.id)?.reloadCredit || 0) > 0).length})</span>
            </button>

            <button
              type="button"
              onClick={() => setCustomerFilter('both')}
              className={`px-3 py-1 rounded-lg font-bold text-xs flex items-center gap-1.5 transition-colors ${customerFilter === 'both'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white text-indigo-700 hover:bg-indigo-50 border border-indigo-200'
                }`}
              title="Customers who have both Goods & Reload credit outstanding"
            >
              <span>📦+⚡ Both Goods & Reload ({customers.filter(c => {
                const b = customerBreakdowns.get(c.id);
                return (b?.goodsCredit || 0) > 0 && (b?.reloadCredit || 0) > 0;
              }).length})</span>
            </button>

            <button
              type="button"
              onClick={() => setCustomerFilter('due')}
              className={`px-3 py-1 rounded-lg font-bold text-xs flex items-center gap-1.5 transition-colors ${customerFilter === 'due'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'bg-white text-rose-700 hover:bg-rose-50 border border-rose-200'
                }`}
            >
              <AlertCircle className="w-3.5 h-3.5" />
              <span>Due Alerts (&lt;7d)</span>
            </button>
          </div>

          <div className="overflow-y-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 font-bold z-10">
                <tr>
                  <th className="py-3 px-4">Customer Name</th>
                  <th className="py-3 px-4">Phone / WhatsApp</th>
                  <th className="py-3 px-4 text-right">📦 Goods Credit</th>
                  <th className="py-3 px-4 text-right">⚡ Reload Credit</th>
                  <th className="py-3 px-4 text-right">Total Due Balance</th>
                  <th className="py-3 px-4 text-center">Due Alerts</th>
                  <th className="py-3 px-3 text-center">WhatsApp</th>
                  <th className="py-3 px-3 text-center">Ledger</th>
                  <th className="py-3 px-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {paginatedCustomers.map((cust, idx) => {
                  const isSelected = searchQuery.trim().length > 0 && idx === selectedCustomerIndex;
                  const b = customerBreakdowns.get(cust.id) || getCustomerCreditBreakdown(cust.id, transactions, cust.credit_balance);
                  const hasDueIn7Days = transactions.some(
                    (t) =>
                      t.customer_id === cust.id &&
                      t.type === 'credit_taken' &&
                      isDueWithin7Days(t.due_date)
                  );

                  return (
                    <tr
                      key={cust.id}
                      className={`transition-colors ${isSelected
                          ? 'bg-brand-50 border-l-4 border-l-brand-600 font-medium'
                          : 'hover:bg-slate-50/80'
                        }`}
                    >
                      {/* Name */}
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{cust.name}</div>
                        {cust.notes && <div className="text-[10px] text-slate-400 mt-0.5 truncate max-w-xs">{cust.notes}</div>}
                      </td>

                      {/* Phone */}
                      <td className="py-3 px-4 font-semibold text-slate-700">
                        {cust.phone}
                      </td>

                      {/* Goods Credit */}
                      <td className="py-3 px-4 text-right">
                        {b.goodsCredit > 0 ? (
                          <span className="font-bold text-blue-700 bg-blue-50/90 px-2 py-0.5 rounded border border-blue-200 inline-block font-mono">
                            {currency} {b.goodsCredit.toLocaleString()}
                          </span>
                        ) : (
                          <span className="text-slate-300 font-mono text-[11px]">—</span>
                        )}
                      </td>

                      {/* Reload Credit */}
                      <td className="py-3 px-4 text-right">
                        {b.reloadCredit > 0 ? (
                          <span className="font-bold text-amber-700 bg-amber-50/90 px-2 py-0.5 rounded border border-amber-200 inline-block font-mono">
                            {currency} {b.reloadCredit.toLocaleString()}
                          </span>
                        ) : (
                          <span className="text-slate-300 font-mono text-[11px]">—</span>
                        )}
                      </td>

                      {/* Total Running Balance */}
                      <td className="py-3 px-4 text-right">
                        <span
                          className={`font-black text-sm ${cust.credit_balance > 0 ? 'text-slate-900' : 'text-slate-400 font-medium'
                            }`}
                        >
                          {currency} {cust.credit_balance.toLocaleString()}
                        </span>
                      </td>

                      {/* Due Alert Badge */}
                      <td className="py-3 px-4 text-center">
                        {cust.credit_balance > 0 && hasDueIn7Days ? (
                          <span className="inline-flex items-center gap-1 bg-rose-100 text-rose-800 text-[10px] font-bold px-2 py-0.5 rounded-full border border-rose-300 animate-pulse">
                            <AlertCircle className="w-3 h-3" /> Due Soon (&lt;7d)
                          </span>
                        ) : cust.credit_balance > 0 ? (
                          <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-700 text-[10px] font-semibold px-2 py-0.5 rounded border border-amber-200">
                            Pending
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 text-[10px] font-bold px-2 py-0.5 rounded">
                            Settled
                          </span>
                        )}
                      </td>

                      {/* WhatsApp Reminder Column */}
                      <td className="py-3 px-3 text-center">
                        {cust.credit_balance > 0 ? (
                          <button
                            onClick={() => handleSendReminderWhatsApp(cust)}
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors whitespace-nowrap cursor-pointer"
                            title="Send WhatsApp payment reminder with Goods & Reload breakdown"
                          >
                            <Share2 className="w-3 h-3 shrink-0" />
                            <span>WhatsApp</span>
                          </button>
                        ) : (
                          <span className="text-slate-300 font-mono text-[11px]">—</span>
                        )}
                      </td>

                      {/* Ledger Column */}
                      <td className="py-3 px-3 text-center">
                        <button
                          onClick={() => {
                            setStatementCustomer(cust);
                            setShowStatementModal(true);
                          }}
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold shadow-xs transition-colors whitespace-nowrap cursor-pointer"
                          title="Open Customer Credit Ledger"
                        >
                          <History className="w-3 h-3 text-brand-400 shrink-0" />
                          <span>Ledger</span>
                        </button>
                      </td>

                      {/* Edit / Balance Action Column */}
                      <td className="py-3 px-3 text-center">
                        <button
                          onClick={() => handleOpenEditCustomer(cust)}
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold border border-slate-300 shadow-xs transition-colors whitespace-nowrap cursor-pointer"
                          title="Edit customer details & adjust credit balance"
                        >
                          <Edit2 className="w-3 h-3 text-slate-600 shrink-0" />
                          <span>Edit / Balance</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {/* Load More */}
          {customersVisible < filteredCustomers.length && (
            <div className="border-t border-slate-100 px-4 py-3 flex items-center justify-center bg-slate-50">
              <button
                onClick={() => setCustomersVisible((v) => v + 30)}
                className="px-5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors shadow-sm"
              >
                Load More ({filteredCustomers.length - customersVisible} remaining)
              </button>
            </div>
          )}
        </div>
      ) : (
        /* Tab 2: Dealer Reload Balances */
        <div className="grid grid-cols-3 gap-4">
          {dealerReloads.map((dealer) => {
            const isOwedToDealer = dealer.balance_type === 'shop_owes_dealer';
            return (
              <div
                key={dealer.id}
                className="p-5 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 bg-slate-100 rounded text-slate-600">
                        {dealer.network_provider}
                      </span>
                      <h4 className="font-bold text-slate-900 text-base mt-2">
                        {dealer.dealer_name}
                      </h4>
                      {dealer.phone && (
                        <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                          <PhoneCall className="w-3 h-3" /> {dealer.phone}
                        </p>
                      )}
                    </div>

                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded ${isOwedToDealer
                          ? 'bg-rose-100 text-rose-800 border border-rose-300'
                          : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        }`}
                    >
                      {isOwedToDealer ? 'Shop Owes Dealer' : 'Dealer Float Available'}
                    </span>
                  </div>

                  <div className="my-5 p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                    <div className="text-[10px] font-bold uppercase text-slate-400">
                      Current Float / Balance
                    </div>
                    <div className="text-2xl font-black text-slate-900 mt-0.5">
                      {currency} {dealer.current_balance.toLocaleString()}
                    </div>
                    {dealer.notes && (
                      <p className="text-xs text-slate-500 mt-1 italic">{dealer.notes}</p>
                    )}
                  </div>
                </div>

                <button
                  onClick={() => {
                    setEditingDealer(dealer);
                    setDealerBalance(dealer.current_balance.toString());
                    setDealerBalanceType(dealer.balance_type);
                    setDealerNotes(dealer.notes || '');
                    setShowDealerModal(true);
                  }}
                  className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Update Reload Balance</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* NEW CUSTOMER MODAL */}
      <Modal
        isOpen={showAddCustomerModal}
        onClose={() => setShowAddCustomerModal(false)}
        title="Add New Customer"
        subtitle="Save customer contact details for records and credit management"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateCustomer} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Customer Full Name *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Sunil Shantha"
              value={custName}
              onChange={(e) => setCustName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Contact / WhatsApp Phone Number *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. 0772345678"
              value={custPhone}
              onChange={(e) => setCustPhone(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Address (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. 45 Temple Road, Dehiwala"
              value={custAddress}
              onChange={(e) => setCustAddress(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Notes (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Takes regular reload, always pays on 1st"
              value={custNotes}
              onChange={(e) => setCustNotes(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowAddCustomerModal(false)}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-xs font-bold shadow-md shadow-brand-600/30"
            >
              Save Customer
            </button>
          </div>
        </form>
      </Modal>

      {/* EDIT CUSTOMER & ADJUST BALANCE MODAL */}
      <Modal
        isOpen={showEditCustomerModal}
        onClose={() => {
          setShowEditCustomerModal(false);
          setEditingCustomer(null);
        }}
        title="Edit Customer & Adjust Balance"
        subtitle="Update contact details or adjust outstanding credit balance directly"
        maxWidth="max-w-md"
      >
        {editingCustomer && (
          <form onSubmit={handleSaveEditCustomer} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Customer Name *
              </label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Phone Number
              </label>
              <input
                type="text"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                placeholder="07XXXXXXXX"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-brand-500 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Notes / Remark
              </label>
              <input
                type="text"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="Optional customer notes"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500"
              />
            </div>

            {/* Direct Balance Adjustment Section */}
            <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-900 uppercase tracking-wider flex items-center gap-1.5">
                  <DollarSign className="w-3.5 h-3.5 text-amber-600" />
                  Credit Balance Adjustment
                </span>
                <span className="text-[11px] font-bold text-slate-500">
                  Current: {currency} {(editingCustomer.credit_balance || 0).toLocaleString()}
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  New Total Due Balance ({currency})
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={editBalance}
                  onChange={(e) => setEditBalance(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg text-sm font-black text-slate-900 focus:ring-2 focus:ring-amber-500 font-mono"
                  placeholder="0.00"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Target Credit Category
                </label>
                <select
                  value={editBalanceCategory}
                  onChange={(e) => setEditBalanceCategory(e.target.value as any)}
                  className="w-full px-3 py-1.5 bg-white border border-amber-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-amber-500"
                >
                  <option value="item_purchase">📦 Goods / Items Credit</option>
                  <option value="reload">⚡ Phone Reload Credit</option>
                  <option value="repair">🔧 Repair Service Credit</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Reason for Adjustment
                </label>
                <input
                  type="text"
                  value={editAdjustmentNote}
                  onChange={(e) => setEditAdjustmentNote(e.target.value)}
                  placeholder="e.g. Corrected mistaken test entry / Settled"
                  className="w-full px-3 py-1.5 bg-white border border-amber-300 rounded-lg text-xs focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setShowEditCustomerModal(false);
                  setEditingCustomer(null);
                }}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold shadow-md shadow-slate-900/20"
              >
                Save Changes
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* RECORD CREDIT TAKEN MODAL */}
      <Modal
        isOpen={showCreditTakenModal}
        onClose={() => setShowCreditTakenModal(false)}
        title="Record Credit Given (Reload or Goods / Items)"
        subtitle="Add to customer's outstanding balance with a settlement due date"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleRecordCreditTaken} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Select Customer *
            </label>
            <select
              required
              value={creditCustomerId}
              onChange={(e) => {
                setCreditCustomerId(e.target.value);
                const c = customers.find((cust) => cust.id === e.target.value);
                if (c && !reloadPhone) {
                  setReloadPhone(c.phone);
                }
              }}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-brand-500"
            >
              <option value="">Choose Customer...</option>
              {customers.map((c) => {
                const b = customerBreakdowns.get(c.id);
                return (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone}) — Owes: {currency} {c.credit_balance.toLocaleString()} {b && (b.goodsCredit > 0 || b.reloadCredit > 0) ? `[Goods: ${b.goodsCredit} | Reload: ${b.reloadCredit}]` : ''}
                  </option>
                );
              })}
            </select>
            {creditCustomerId && (() => {
              const b = customerBreakdowns.get(creditCustomerId);
              if (!b) return null;
              return (
                <div className="flex items-center gap-2 mt-1.5 p-2 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-bold">
                  <span className="text-slate-500">Current Balance:</span>
                  <span className="text-blue-700">📦 Goods: {currency} {b.goodsCredit.toLocaleString()}</span>
                  <span>·</span>
                  <span className="text-amber-700">⚡ Reload: {currency} {b.reloadCredit.toLocaleString()}</span>
                  <span>·</span>
                  <span className="text-slate-900">Total: {currency} {b.totalBalance.toLocaleString()}</span>
                </div>
              );
            })()}
          </div>

          {/* Credit Reason Selector: Reload vs Goods vs Repair */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
              Credit Type *
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setCreditReason('reload')}
                className={`py-2 px-2 rounded-xl text-xs font-bold border-2 flex items-center justify-center gap-1.5 transition-all ${creditReason === 'reload'
                    ? 'bg-amber-500 border-amber-500 text-white shadow-sm'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-amber-300'
                  }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Phone Reload</span>
              </button>

              <button
                type="button"
                onClick={() => setCreditReason('item_purchase')}
                className={`py-2 px-2 rounded-xl text-xs font-bold border-2 flex items-center justify-center gap-1.5 transition-all ${creditReason === 'item_purchase'
                    ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-blue-300'
                  }`}
              >
                <Package className="w-3.5 h-3.5" />
                <span>Goods / Items</span>
              </button>

              <button
                type="button"
                onClick={() => setCreditReason('repair')}
                className={`py-2 px-2 rounded-xl text-xs font-bold border-2 flex items-center justify-center gap-1.5 transition-all ${creditReason === 'repair'
                    ? 'bg-purple-600 border-purple-600 text-white shadow-sm'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-purple-300'
                  }`}
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>Repair Service</span>
              </button>
            </div>
          </div>

          {/* Dynamic Fields for Reload Credit */}
          {creditReason === 'reload' && (
            <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl space-y-3">
              <div className="text-xs font-black text-amber-900 flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-amber-600" />
                <span>Phone Reload Credit Details</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Network Provider
                  </label>
                  <select
                    value={reloadNetwork}
                    onChange={(e) => setReloadNetwork(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-800"
                  >
                    <option value="Dialog">Dialog Axiata</option>
                    <option value="Mobitel">SLT-Mobitel</option>
                    <option value="Airtel">Airtel Lanka</option>
                    <option value="Hutch">Hutch Sri Lanka</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Reload Phone Number
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 0772345678"
                    value={reloadPhone}
                    onChange={(e) => setReloadPhone(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold font-mono text-slate-800"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Amount ({currency}) *
              </label>
              <input
                type="number"
                required
                min="1"
                placeholder="0.00"
                value={creditAmount}
                onChange={(e) => setCreditAmount(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-black text-slate-900 focus:ring-2 focus:ring-brand-500 h-10"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1 flex items-center justify-between">
                <span>Expected Due Date</span>
                <span className="text-[10px] text-amber-700 font-semibold lowercase tracking-normal">(whatsapp alert)</span>
              </label>
              <input
                type="date"
                value={creditDueDate}
                onChange={(e) => setCreditDueDate(e.target.value)}
                className="w-full px-3 py-2 border border-amber-300 bg-amber-50 rounded-lg text-xs font-bold text-amber-900 focus:ring-2 focus:ring-amber-500 h-10"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Description / Notes {creditReason === 'item_purchase' ? '(Items bought e.g. 20W Charger, Cable)' : '(Optional)'}
            </label>
            <input
              type="text"
              placeholder={creditReason === 'item_purchase' ? 'e.g. 20W Anker Charger + Matte Tempered Glass' : 'e.g. Reload or note'}
              value={creditDescription}
              onChange={(e) => setCreditDescription(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowCreditTakenModal(false)}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-bold shadow-md shadow-amber-600/30"
            >
              Confirm Credit Given
            </button>
          </div>
        </form>
      </Modal>

      {/* RECORD PAYMENT RECEIVED MODAL */}
      <Modal
        isOpen={showPaymentModal}
        onClose={() => setShowPaymentModal(false)}
        title="Record Payment Settlement"
        subtitle="Reduce customer's running credit balance upon payment"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Select Customer *
            </label>
            <select
              required
              value={paymentCustomerId}
              onChange={(e) => {
                setPaymentCustomerId(e.target.value);
                const c = customers.find((cust) => cust.id === e.target.value);
                if (c && c.credit_balance > 0) {
                  setPaymentAmount(c.credit_balance.toString());
                }
              }}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-brand-500"
            >
              <option value="">Choose Customer...</option>
              {customers
                .filter((c) => c.credit_balance > 0)
                .map((c) => {
                  const b = customerBreakdowns.get(c.id);
                  return (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone}) — Owes: {currency} {c.credit_balance.toLocaleString()} {b && (b.goodsCredit > 0 || b.reloadCredit > 0) ? `[Goods: ${b.goodsCredit} | Reload: ${b.reloadCredit}]` : ''}
                    </option>
                  );
                })}
            </select>

            {/* Quick Settle Category Buttons */}
            {paymentCustomerId && (() => {
              const b = customerBreakdowns.get(paymentCustomerId);
              if (!b) return null;
              return (
                <div className="mt-2.5 p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="text-[11px] font-bold text-slate-500 uppercase flex items-center justify-between">
                    <span>Outstanding Breakdown</span>
                    <span className="text-slate-900 font-extrabold font-mono">Total: {currency} {b.totalBalance.toLocaleString()}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentTarget('all');
                        setPaymentAmount(b.totalBalance.toString());
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors ${paymentTarget === 'all'
                          ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                    >
                      Full Balance ({currency} {b.totalBalance.toLocaleString()})
                    </button>

                    {b.goodsCredit > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentTarget('item_purchase');
                          setPaymentAmount(b.goodsCredit.toString());
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1 transition-colors ${paymentTarget === 'item_purchase'
                            ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                            : 'bg-white text-blue-700 border-blue-200 hover:bg-blue-50'
                          }`}
                      >
                        <Package className="w-3 h-3" />
                        <span>Settle Goods ({currency} {b.goodsCredit.toLocaleString()})</span>
                      </button>
                    )}

                    {b.reloadCredit > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentTarget('reload');
                          setPaymentAmount(b.reloadCredit.toString());
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1 transition-colors ${paymentTarget === 'reload'
                            ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                            : 'bg-white text-amber-700 border-amber-200 hover:bg-amber-50'
                          }`}
                      >
                        <Zap className="w-3 h-3" />
                        <span>Settle Reload ({currency} {b.reloadCredit.toLocaleString()})</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Payment Amount ({currency}) *
            </label>
            <input
              type="number"
              required
              min="1"
              value={paymentAmount}
              onChange={(e) => setPaymentAmount(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-extrabold text-emerald-800 focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Payment Notes (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Paid in Cash / Bank transfer / Partial settlement"
              value={paymentNotes}
              onChange={(e) => setPaymentNotes(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowPaymentModal(false)}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold shadow-md shadow-emerald-600/30"
            >
              Record Payment
            </button>
          </div>
        </form>
      </Modal>

      {/* CUSTOMER STATEMENT / CREDIT LEDGER MODAL */}
      <Modal
        isOpen={showStatementModal}
        onClose={() => setShowStatementModal(false)}
        title={`Customer Credit Ledger: ${statementCustomer?.name}`}
        subtitle={`Contact: ${statementCustomer?.phone} | Itemized Goods & Reload History`}
        maxWidth="max-w-2xl"
      >
        {statementCustomer && (() => {
          const b = customerBreakdowns.get(statementCustomer.id) || getCustomerCreditBreakdown(statementCustomer.id, transactions, statementCustomer.credit_balance);
          const custAllTx = transactions.filter((t) => t.customer_id === statementCustomer.id);
          const custGoodsTx = custAllTx.filter(t => t.type === 'credit_taken' && t.reason !== 'reload' && t.reason !== 'repair');
          const custReloadTx = custAllTx.filter(t => t.type === 'credit_taken' && t.reason === 'reload');
          const custPaymentTx = custAllTx.filter(t => t.type === 'payment_received');

          const displayedTx = custAllTx.filter(t => {
            if (statementFilter === 'goods') return t.type === 'credit_taken' && t.reason !== 'reload' && t.reason !== 'repair';
            if (statementFilter === 'reload') return t.type === 'credit_taken' && t.reason === 'reload';
            if (statementFilter === 'payments') return t.type === 'payment_received';
            return true;
          });

          return (
            <div className="space-y-4">
              {/* Top Breakdown Cards */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl">
                  <div className="text-[10px] font-bold uppercase text-blue-700 flex items-center gap-1">
                    <Package className="w-3.5 h-3.5 text-blue-600" />
                    <span>Goods Credit</span>
                  </div>
                  <div className="text-lg font-black text-blue-900 mt-0.5">
                    {currency} {b.goodsCredit.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-blue-600 mt-0.5">
                    Total Taken: {currency} {b.totalGoodsTaken.toLocaleString()}
                  </div>
                </div>

                <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl">
                  <div className="text-[10px] font-bold uppercase text-amber-700 flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5 text-amber-600" />
                    <span>Phone Reload Credit</span>
                  </div>
                  <div className="text-lg font-black text-amber-900 mt-0.5">
                    {currency} {b.reloadCredit.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-amber-600 mt-0.5">
                    Total Taken: {currency} {b.totalReloadTaken.toLocaleString()}
                  </div>
                </div>

                <div className="p-3 bg-slate-900 text-white rounded-xl">
                  <div className="text-[10px] font-bold uppercase text-slate-400">
                    Total Outstanding Due
                  </div>
                  <div className="text-lg font-black text-amber-400 mt-0.5">
                    {currency} {b.totalBalance.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-slate-300 mt-0.5">
                    Total Paid: {currency} {b.totalPaid.toLocaleString()}
                  </div>
                </div>
              </div>

              {/* Ledger Tab Switcher */}
              <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl text-xs">
                <button
                  type="button"
                  onClick={() => setStatementFilter('all')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${statementFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  All Transactions ({custAllTx.length})
                </button>
                <button
                  type="button"
                  onClick={() => setStatementFilter('goods')}
                  className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 transition-colors ${statementFilter === 'goods' ? 'bg-blue-600 text-white shadow-xs' : 'text-blue-700 hover:text-blue-900'
                    }`}
                >
                  <Package className="w-3 h-3" />
                  <span>Goods Only ({custGoodsTx.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStatementFilter('reload')}
                  className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 transition-colors ${statementFilter === 'reload' ? 'bg-amber-600 text-white shadow-xs' : 'text-amber-700 hover:text-amber-900'
                    }`}
                >
                  <Zap className="w-3 h-3" />
                  <span>Reloads Only ({custReloadTx.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStatementFilter('payments')}
                  className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 transition-colors ${statementFilter === 'payments' ? 'bg-emerald-600 text-white shadow-xs' : 'text-emerald-700 hover:text-emerald-900'
                    }`}
                >
                  <CheckCircle className="w-3 h-3" />
                  <span>Payments ({custPaymentTx.length})</span>
                </button>
              </div>

              {/* Ledger Entries List */}
              <div className="overflow-y-auto max-h-80 divide-y divide-slate-100 text-xs border border-slate-200 rounded-xl p-2 bg-white">
                {displayedTx.length === 0 ? (
                  <div className="py-8 text-center text-slate-400">No transactions found for this filter</div>
                ) : (
                  displayedTx.map((tx) => {
                    const isCreditTaken = tx.type === 'credit_taken';
                    const isReload = tx.reason === 'reload';
                    const isRepair = tx.reason === 'repair';

                    return (
                      <div key={tx.id} className="py-2.5 px-2 flex items-center justify-between hover:bg-slate-50/80 transition-colors">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            {isCreditTaken ? (
                              isReload ? (
                                <span className="text-[10px] font-black uppercase bg-amber-100 text-amber-800 border border-amber-300 px-1.5 py-0.5 rounded flex items-center gap-1">
                                  <Zap className="w-2.5 h-2.5 text-amber-600" /> Phone Reload
                                </span>
                              ) : isRepair ? (
                                <span className="text-[10px] font-black uppercase bg-purple-100 text-purple-800 border border-purple-300 px-1.5 py-0.5 rounded flex items-center gap-1">
                                  <Wrench className="w-2.5 h-2.5 text-purple-600" /> Repair Service
                                </span>
                              ) : (
                                <span className="text-[10px] font-black uppercase bg-blue-100 text-blue-800 border border-blue-300 px-1.5 py-0.5 rounded flex items-center gap-1">
                                  <Package className="w-2.5 h-2.5 text-blue-600" /> Goods / Item
                                </span>
                              )
                            ) : (
                              <span className="text-[10px] font-black uppercase bg-emerald-100 text-emerald-800 border border-emerald-300 px-1.5 py-0.5 rounded flex items-center gap-1">
                                <CheckCircle className="w-2.5 h-2.5 text-emerald-600" /> Payment Received
                              </span>
                            )}

                            <span className="font-bold text-slate-900">{tx.description}</span>
                          </div>

                          <div className="text-[11px] text-slate-500 flex items-center gap-2">
                            <span>{new Date(tx.created_at || '').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                            {tx.due_date && (
                              <span className="text-amber-700 font-semibold">
                                • Expected Due: {new Date(tx.due_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                              </span>
                            )}
                          </div>
                        </div>

                        <span
                          className={`font-black text-sm font-mono ${isCreditTaken ? 'text-amber-700' : 'text-emerald-700'
                            }`}
                        >
                          {isCreditTaken ? '+' : '-'} {currency} {tx.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Modal Footer */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => handleSendReminderWhatsApp(statementCustomer)}
                  className="flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-sm transition-colors cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Send WhatsApp Ledger Statement</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowStatementModal(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* DEALER RELOAD UPDATE MODAL */}
      <Modal
        isOpen={showDealerModal}
        onClose={() => setShowDealerModal(false)}
        title={`Update Reload Float: ${editingDealer?.dealer_name}`}
        subtitle={`Network: ${editingDealer?.network_provider}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveDealerReload} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Current Float / Balance ({currency})
            </label>
            <input
              type="number"
              required
              min="0"
              value={dealerBalance}
              onChange={(e) => setDealerBalance(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Balance Status
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDealerBalanceType('dealer_owes_shop')}
                className={`py-2 px-1 text-center rounded-lg text-xs font-bold ${dealerBalanceType === 'dealer_owes_shop'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'bg-slate-100 text-slate-700'
                  }`}
              >
                Float Available
              </button>
              <button
                type="button"
                onClick={() => setDealerBalanceType('shop_owes_dealer')}
                className={`py-2 px-1 text-center rounded-lg text-xs font-bold ${dealerBalanceType === 'shop_owes_dealer'
                    ? 'bg-rose-600 text-white shadow'
                    : 'bg-slate-100 text-slate-700'
                  }`}
              >
                Shop Owes Dealer
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Notes
            </label>
            <input
              type="text"
              value={dealerNotes}
              onChange={(e) => setDealerNotes(e.target.value)}
              placeholder="e.g. Next settlement Friday"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowDealerModal(false)}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-xs font-bold shadow-md shadow-brand-600/30"
            >
              Save Balance
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

