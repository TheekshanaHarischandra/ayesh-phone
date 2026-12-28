import React, { useState, useEffect, useCallback } from 'react';
import { useShop } from '../../context/ShopContext';
import { useAuth } from '../../context/AuthContext';
import { dataStore } from '../../lib/dataStore';
import { todayLocal, monthLocal } from '../../lib/dates';
import { Expense, Salary, ExpenseCategory, Profile } from '../../types/database';
import { 
  DollarSign, Plus, Calendar, Home, Zap, Droplet, 
  UserCheck, Coffee, Car, HelpCircle, Trash2, CheckCircle2, ShieldCheck,
  Utensils, Banknote, User, Users, Smartphone, RefreshCw, Share2, Building2
} from 'lucide-react';
import { Modal } from '../../components/common/Modal';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { useToast } from '../../components/common/Toast';
import { BankDepositModal } from '../../components/common/BankDepositModal';

export const ExpensesPage: React.FC = () => {
  const { currency } = useShop();
  const { isOwner } = useAuth();
  const { addToast } = useToast();

  const [activeTab, setActiveTab] = useState<'expenses' | 'salaries'>('expenses');
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [salaries, setSalaries] = useState<Salary[]>([]);
  const [employees, setEmployees] = useState<Profile[]>([]);

  // Add Expense Modal
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [showBankDepositModal, setShowBankDepositModal] = useState(false);
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('rent');
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(todayLocal());
  const [expIsFixed, setExpIsFixed] = useState(false);
  const [expNotes, setExpNotes] = useState('');

  // Salary Settlement Modal
  const [showSalaryModal, setShowSalaryModal] = useState(false);
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [salaryMonth, setSalaryMonth] = useState(monthLocal());
  const [basicSalary, setBasicSalary] = useState('');
  const [commissionAmount, setCommissionAmount] = useState('0');
  const [deductions, setDeductions] = useState('0');
  const [salaryNotes, setSalaryNotes] = useState('');

  // Daily Staff Expense Modal
  const [showStaffExpenseModal, setShowStaffExpenseModal] = useState(false);
  const [staffExpEmpId, setStaffExpEmpId] = useState('');
  const [staffExpCategory, setStaffExpCategory] = useState<ExpenseCategory>('staff_meals');
  const [staffExpTitle, setStaffExpTitle] = useState('');
  const [staffExpAmount, setStaffExpAmount] = useState('');
  const [staffExpDate, setStaffExpDate] = useState(todayLocal());
  const [staffExpNotes, setStaffExpNotes] = useState('');

  // Expense sub-filtering
  const [expenseSubFilter, setExpenseSubFilter] = useState<'all' | 'staff' | 'mobile' | 'fixed'>('all');

  // Mobile Sync state
  const [isSyncingMobile, setIsSyncingMobile] = useState(false);
  const [showManualSyncModal, setShowManualSyncModal] = useState(false);
  const [manualSyncCode, setManualSyncCode] = useState('');

  // Delete expense confirm
  const [deleteExpenseTarget, setDeleteExpenseTarget] = useState<Expense | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const handleSyncMobileExpenses = async () => {
    setIsSyncingMobile(true);
    try {
      const res = await dataStore.syncMobileExpenses();
      if (res.syncedCount > 0) {
        addToast(`✅ Synced ${res.syncedCount} new mobile expenses! (Total: ${res.totalMobileCount})`, 'success');
      } else {
        addToast(`ℹ️ Mobile portal expenses are up to date (${res.totalMobileCount} total).`, 'info');
      }
      setExpenses([...dataStore.expenses]);
    } catch (err: any) {
      addToast('Sync error: ' + (err.message || 'Failed to connect to local server'), 'error');
    } finally {
      setIsSyncingMobile(false);
    }
  };

  const handleImportSyncCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualSyncCode.trim()) return;
    const res = dataStore.importMobileExpensesFromCode(manualSyncCode.trim());
    if (res.success) {
      addToast(`✅ Successfully imported ${res.count} mobile expenses from sync code!`, 'success');
      setExpenses([...dataStore.expenses]);
      setManualSyncCode('');
      setShowManualSyncModal(false);
    } else {
      addToast(`❌ Import error: ${res.error}`, 'error');
    }
  };

  useEffect(() => {
    const update = () => {
      setExpenses([...dataStore.expenses]);
      setSalaries([...dataStore.salaries]);
      setEmployees([...dataStore.profiles]);
    };
    update();
    const unsub = dataStore.subscribe(update);
    return unsub;
  }, []);

  const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);

  const fixedExpensesTotal = expenses
    .filter((e) => e.is_fixed || ['rent', 'electricity', 'water', 'internet'].includes(e.category))
    .reduce((sum, e) => sum + e.amount, 0);
  const dailyFixedTarget = Math.round(fixedExpensesTotal / 30);

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(expAmount);
    if (!expTitle || isNaN(amount) || amount <= 0) return;

    dataStore.addExpense({
      category: expCategory,
      title: expTitle,
      amount,
      expense_date: expDate,
      is_fixed: expIsFixed,
      notes: expNotes || undefined,
    });

    setExpTitle('');
    setExpAmount('');
    setExpNotes('');
    setShowExpenseModal(false);
  };

  const handleDeleteExpense = useCallback(() => {
    if (!deleteExpenseTarget) return;
    dataStore.deleteExpense(deleteExpenseTarget.id);
    addToast('Expense deleted.', 'success');
    setShowDeleteConfirm(false);
    setDeleteExpenseTarget(null);
  }, [deleteExpenseTarget, addToast]);

  const handleEmpChange = (empId: string) => {
    setSelectedEmpId(empId);
    const emp = employees.find((p) => p.id === empId);
    if (!emp) return;

    setBasicSalary(emp.base_salary ? String(emp.base_salary) : '');

    // Calculate this technician's commissions from completed repairs
    if (emp.role === 'technician') {
      const techCommissionTotal = dataStore.repairs
        .filter((r) => r.technician_id === emp.id && (r.status === 'completed' || r.status === 'delivered'))
        .reduce((sum, r) => sum + (r.technician_commission || 0), 0);

      setCommissionAmount(techCommissionTotal.toString());
    } else {
      setCommissionAmount('0');
    }
  };

  const handleRecordSalary = (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find((p) => p.id === selectedEmpId);
    if (!emp) return;

    const base = parseFloat(basicSalary) || 0;
    const comm = parseFloat(commissionAmount) || 0;
    const ded = parseFloat(deductions) || 0;
    const net = base + comm - ded;

    dataStore.recordSalaryPayment({
      employee_id: emp.id,
      employee_name: emp.full_name,
      month_year: salaryMonth,
      basic_salary: base,
      commission_amount: comm,
      deductions: ded,
      net_paid: net,
      payment_date: todayLocal(),
      notes: salaryNotes || `${emp.role.toUpperCase()} monthly payout`,
    });

    // Also add to expenses
    dataStore.addExpense({
      category: 'salary',
      title: `Salary & Commission Payout: ${emp.full_name} (${salaryMonth})`,
      amount: net,
      expense_date: todayLocal(),
      is_fixed: true,
      notes: salaryNotes,
    });

    setShowSalaryModal(false);
  };

  const handleRecordStaffExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(staffExpAmount);
    if (isNaN(amount) || amount <= 0) return;

    const emp = employees.find((p) => p.id === staffExpEmpId);
    const empName = emp ? emp.full_name : 'All Staff';
    
    let defaultTitle = 'Staff Daily Expense';
    if (staffExpCategory === 'staff_meals') defaultTitle = `Daily Meals & Lunch: ${empName}`;
    else if (staffExpCategory === 'tea_refreshment') defaultTitle = `Staff Tea & Snacks: ${empName}`;
    else if (staffExpCategory === 'transport') defaultTitle = `Staff Transport / Fuel: ${empName}`;
    else if (staffExpCategory === 'staff_allowance') defaultTitle = `Daily Allowance / Advance: ${empName}`;

    dataStore.addExpense({
      category: staffExpCategory,
      title: staffExpTitle.trim() || defaultTitle,
      amount,
      expense_date: staffExpDate || todayLocal(),
      is_fixed: false,
      employee_id: staffExpEmpId || undefined,
      employee_name: empName,
      notes: staffExpNotes || undefined,
    });

    addToast('Daily staff expense recorded.', 'success');
    setStaffExpAmount('');
    setStaffExpTitle('');
    setStaffExpNotes('');
    setShowStaffExpenseModal(false);
  };

  const getCategoryIcon = (cat: ExpenseCategory) => {
    switch (cat) {
      case 'rent':
        return <Home className="w-4 h-4 text-indigo-600" />;
      case 'electricity':
        return <Zap className="w-4 h-4 text-amber-500" />;
      case 'water':
        return <Droplet className="w-4 h-4 text-sky-500" />;
      case 'salary':
        return <UserCheck className="w-4 h-4 text-emerald-600" />;
      case 'tea_refreshment':
        return <Coffee className="w-4 h-4 text-orange-600" />;
      case 'staff_meals':
        return <Utensils className="w-4 h-4 text-rose-500" />;
      case 'staff_allowance':
        return <Banknote className="w-4 h-4 text-purple-600" />;
      case 'transport':
        return <Car className="w-4 h-4 text-blue-600" />;
      default:
        return <HelpCircle className="w-4 h-4 text-slate-500" />;
    }
  };

  return (
    <div className="flex-1 flex flex-col p-6 overflow-hidden bg-slate-100">
      {/* Header */}
      <div className="flex items-center justify-between pb-5 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-black text-slate-800 flex items-center gap-2.5">
            <DollarSign className="w-6 h-6 text-brand-600" />
            <span>Shop Expenses & Salaries (Owner Only)</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Fixed overheads (Rent, Electricity, Water), ad-hoc expenses & staff monthly salary settlements
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => {
              setStaffExpEmpId(employees[0]?.id || '');
              setStaffExpCategory('staff_meals');
              setStaffExpTitle('');
              setStaffExpAmount('');
              setStaffExpDate(todayLocal());
              setStaffExpNotes('');
              setShowStaffExpenseModal(true);
            }}
            className="flex items-center gap-1.5 px-3.5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold shadow-md shadow-rose-600/30 transition-all cursor-pointer"
            title="Record Staff Meals, Tea, Transport or Daily Allowances"
          >
            <Coffee className="w-4 h-4 stroke-[2.5]" />
            <span>+ Daily Staff Expense</span>
          </button>

          {isOwner && (
            <button
              onClick={() => setShowSalaryModal(true)}
              className="flex items-center gap-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/30 transition-all cursor-pointer"
            >
              <UserCheck className="w-4 h-4 stroke-[2.5]" />
              <span>+ Settle Staff Salary & Commission</span>
            </button>
          )}

          {isOwner && (
            <button
              onClick={() => setShowBankDepositModal(true)}
              className="flex items-center gap-1.5 px-3.5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold shadow-md shadow-indigo-600/30 transition-all cursor-pointer"
              title="Record & View Daily Bank Savings from Profit"
            >
              <Building2 className="w-4 h-4 stroke-[2.5]" />
              <span>Bank Deposits</span>
            </button>
          )}

          <button
            onClick={() => setShowExpenseModal(true)}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-brand-600 hover:bg-brand-500 text-white rounded-xl text-xs font-bold shadow-md shadow-brand-600/30 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>+ Add Expense</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 my-4">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab('expenses')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'expenses'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:bg-slate-50 border border-slate-200'
            }`}
          >
            Operating Expenses ({currency} {totalExpenses.toLocaleString()})
          </button>
          {isOwner && (
            <button
              onClick={() => setActiveTab('salaries')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === 'salaries'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'bg-white text-slate-600 hover:bg-slate-50 border border-slate-200'
              }`}
            >
              Staff Salary & Commission Records ({salaries.length})
            </button>
          )}
        </div>

        {dailyFixedTarget > 0 && (
          <div className="flex items-center gap-2.5 bg-amber-50 border border-amber-200 px-3.5 py-1.5 rounded-xl text-xs">
            <div className="flex items-center gap-1.5 font-bold text-amber-900">
              <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Daily fixed expense target:</span>
            </div>
            <span className="font-black text-amber-800 font-mono text-sm">
              {currency} {dailyFixedTarget.toLocaleString()} <span className="text-[10px] font-normal text-slate-500">/ day</span>
            </span>
            <span className="text-[11px] text-slate-500 hidden md:inline">

            </span>
          </div>
        )}
      </div>

      {/* Content Table */}
      {activeTab === 'expenses' ? (
        <div className="flex-1 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
          {/* Sub-Filter Controls for Operating Expenses */}
          <div className="flex items-center gap-1.5 px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs shrink-0">
            <span className="font-bold text-slate-500 uppercase text-[10px] mr-1">Filter:</span>
            <button
              onClick={() => setExpenseSubFilter('all')}
              className={`px-3 py-1 rounded-lg font-bold text-xs transition-colors ${
                expenseSubFilter === 'all' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-200'
              }`}
            >
              All ({expenses.length})
            </button>
            <button
              onClick={() => setExpenseSubFilter('staff')}
              className={`px-3 py-1 rounded-lg font-bold text-xs transition-colors flex items-center gap-1.5 ${
                expenseSubFilter === 'staff' ? 'bg-rose-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Coffee className="w-3.5 h-3.5" />
              <span>Staff Daily Expenses ({expenses.filter(e => ['tea_refreshment', 'staff_meals', 'staff_allowance'].includes(e.category) || !!e.employee_name).length})</span>
            </button>
            <button
              onClick={() => setExpenseSubFilter('mobile')}
              className={`px-3 py-1 rounded-lg font-bold text-xs transition-colors flex items-center gap-1.5 ${
                expenseSubFilter === 'mobile' ? 'bg-violet-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>📱 Mobile Portal ({expenses.filter(e => e.is_mobile_portal || e.source === 'mobile_portal').length})</span>
            </button>
            <button
              onClick={() => setExpenseSubFilter('fixed')}
              className={`px-3 py-1 rounded-lg font-bold text-xs transition-colors flex items-center gap-1.5 ${
                expenseSubFilter === 'fixed' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Home className="w-3.5 h-3.5" />
              <span>Fixed Overheads ({expenses.filter(e => e.is_fixed).length})</span>
            </button>

            <div className="ml-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleSyncMobileExpenses}
                disabled={isSyncingMobile}
                className="px-3 py-1 rounded-lg font-bold text-xs bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
                title="Refresh & sync all expenses submitted from Mobile Web Portal"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingMobile ? 'animate-spin' : ''}`} />
                <span>🔄 Sync Mobile Portal ({expenses.filter(e => e.is_mobile_portal || e.source === 'mobile_portal').length})</span>
              </button>
              <button
                type="button"
                onClick={() => setShowManualSyncModal(true)}
                className="px-2.5 py-1 rounded-lg font-bold text-xs bg-slate-200 hover:bg-slate-300 text-slate-700 shadow-xs flex items-center gap-1 transition-all cursor-pointer"
                title="Paste sync code from phone"
              >
                <span>Paste Code</span>
              </button>
            </div>
          </div>

          <div className="overflow-y-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 font-bold z-10">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Title / Description</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {expenses
                  .filter((e) => {
                    if (expenseSubFilter === 'mobile') {
                      return e.is_mobile_portal || e.source === 'mobile_portal';
                    }
                    if (expenseSubFilter === 'staff') {
                      return ['tea_refreshment', 'staff_meals', 'staff_allowance'].includes(e.category) || !!e.employee_name;
                    }
                    if (expenseSubFilter === 'fixed') {
                      return e.is_fixed || ['rent', 'electricity', 'water', 'internet'].includes(e.category);
                    }
                    return true;
                  })
                  .map((exp) => (
                    <tr key={exp.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 text-slate-500 font-medium whitespace-nowrap">
                        {new Date(exp.expense_date).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="inline-flex items-center gap-1.5 font-bold uppercase text-[10px] text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                            {getCategoryIcon(exp.category)}
                            <span>{exp.category.replace('_', ' ')}</span>
                          </span>
                          {(exp.is_mobile_portal || exp.source === 'mobile_portal') && (
                            <span className="inline-flex items-center gap-1 bg-violet-100 text-violet-700 border border-violet-200 px-1.5 py-0.5 rounded text-[10px] font-black">
                              <Smartphone className="w-3 h-3 text-violet-600" />
                              <span>Mobile Portal</span>
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-800">{exp.title}</div>
                        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                          {exp.employee_name && (
                            <span className="inline-flex items-center gap-1 bg-purple-50 text-purple-700 border border-purple-200 px-1.5 py-0.2 rounded text-[10px] font-bold">
                              <User className="w-3 h-3 text-purple-600" />
                              <span>{exp.employee_name}</span>
                            </span>
                          )}
                          {exp.notes && (
                            <span className="text-[11px] text-slate-400">{exp.notes}</span>
                          )}
                        </div>
                      </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                          exp.is_fixed
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {exp.is_fixed ? 'Fixed Overhead' : 'Ad-hoc'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-black text-slate-900 text-sm">
                      {currency} {exp.amount.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-center">
                      {isOwner && (
                        <button
                          onClick={() => { setDeleteExpenseTarget(exp); setShowDeleteConfirm(true); }}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded hover:bg-slate-100 transition-colors"
                          title="Delete expense"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Salaries Tab */
        <div className="flex-1 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
          <div className="overflow-y-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 font-bold z-10">
                <tr>
                  <th className="py-3 px-4">Payment Date / Month</th>
                  <th className="py-3 px-4">Employee Name</th>
                  <th className="py-3 px-4 text-right">Basic Salary</th>
                  <th className="py-3 px-4 text-right">Commission Earned</th>
                  <th className="py-3 px-4 text-right">Deductions</th>
                  <th className="py-3 px-4 text-right">Net Paid</th>
                  <th className="py-3 px-4">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {salaries.map((sal) => (
                  <tr key={sal.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-800">{sal.month_year}</div>
                      <div className="text-[10px] text-slate-400">
                        Paid on {new Date(sal.payment_date).toLocaleDateString()}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900">
                      {sal.employee_name || 'Staff Member'}
                    </td>
                    <td className="py-3 px-4 text-right text-slate-600 font-medium">
                      {currency} {sal.basic_salary.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right text-purple-700 font-bold">
                      +{currency} {sal.commission_amount.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right text-rose-600 font-medium">
                      -{currency} {sal.deductions.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-black text-emerald-800 text-sm">
                      {currency} {sal.net_paid.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-slate-500 text-[11px]">{sal.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ADD EXPENSE MODAL */}
      <Modal
        isOpen={showExpenseModal}
        onClose={() => setShowExpenseModal(false)}
        title="Add Shop Operating Expense"
        subtitle="Record fixed monthly overheads or ad-hoc shop costs"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleAddExpense} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Category *
              </label>
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-brand-500"
              >
                <option value="rent">Shop Rent</option>
                <option value="electricity">CEB Electricity</option>
                <option value="water">Water Board</option>
                <option value="tea_refreshment">Staff Tea / Snacks</option>
                <option value="staff_meals">Staff Meals / Food</option>
                <option value="staff_allowance">Staff Daily Allowance</option>
                <option value="transport">Transport / Delivery</option>
                <option value="misc">Miscellaneous</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Amount ({currency}) *
              </label>
              <input
                type="number"
                required
                min="1"
                placeholder="0.00"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Title / Payee *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Monthly Shop Rent / CEB Bill / Tea delivery"
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Expense Date
              </label>
              <input
                type="date"
                required
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div className="flex items-center pt-5">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700 select-none">
                <input
                  type="checkbox"
                  checked={expIsFixed}
                  onChange={(e) => setExpIsFixed(e.target.checked)}
                  className="w-4 h-4 text-brand-600 rounded"
                />
                <span>Fixed Monthly Expense</span>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Notes (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Paid online via Commercial Bank"
              value={expNotes}
              onChange={(e) => setExpNotes(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowExpenseModal(false)}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-xs font-bold shadow-md shadow-brand-600/30"
            >
              Save Expense
            </button>
          </div>
        </form>
      </Modal>

      {/* DAILY STAFF EXPENSE MODAL (Meals, Tea, Transport, Daily Allowances) */}
      <Modal
        isOpen={showStaffExpenseModal}
        onClose={() => setShowStaffExpenseModal(false)}
        title="Add Daily Staff Expense"
        subtitle="Record staff food, tea, daily travel or allowance from shop drawer"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleRecordStaffExpense} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Staff Member *
              </label>
              <select
                value={staffExpEmpId}
                onChange={(e) => setStaffExpEmpId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-brand-500"
              >
                <option value="">All Staff / General</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.full_name} ({emp.role})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Expense Type *
              </label>
              <select
                value={staffExpCategory}
                onChange={(e) => setStaffExpCategory(e.target.value as ExpenseCategory)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold text-slate-800 focus:ring-2 focus:ring-brand-500"
              >
                <option value="staff_meals">🍛 Staff Meals / Food</option>
                <option value="tea_refreshment">☕ Tea & Refreshments</option>
                <option value="transport">🚗 Staff Transport / Fuel</option>
                <option value="staff_allowance">💵 Daily Allowance / Advance</option>
                <option value="misc">📦 Other Staff Expense</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Amount ({currency}) *
              </label>
              <input
                type="number"
                required
                min="1"
                placeholder="0.00"
                value={staffExpAmount}
                onChange={(e) => setStaffExpAmount(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-black text-rose-700 font-mono focus:ring-2 focus:ring-brand-500 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Date
              </label>
              <input
                type="date"
                required
                value={staffExpDate}
                onChange={(e) => setStaffExpDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Title / Description (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Lunch from hotel, tea break snacks, fuel for parts pickup"
              value={staffExpTitle}
              onChange={(e) => setStaffExpTitle(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Notes (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Taken from Cash Drawer"
              value={staffExpNotes}
              onChange={(e) => setStaffExpNotes(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowStaffExpenseModal(false)}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold shadow-md shadow-rose-600/30"
            >
              Record Staff Expense
            </button>
          </div>
        </form>
      </Modal>

      {/* SALARY SETTLEMENT MODAL */}
      <Modal
        isOpen={showSalaryModal}
        onClose={() => setShowSalaryModal(false)}
        title="Settle Employee Salary & Commission"
        subtitle="Calculate technician commissions and basic monthly salary"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleRecordSalary} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Select Staff Member / Technician *
            </label>
            <select
              required
              value={selectedEmpId}
              onChange={(e) => handleEmpChange(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-brand-500"
            >
              <option value="">Select Employee...</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.full_name} ({emp.role.toUpperCase()})
                </option>
              ))}
            </select>

            {/* Employee Salary & Commission Details Banner */}
            {selectedEmpId && (
              <div className="mt-2.5 p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs animate-in fade-in">
                {(() => {
                  const emp = employees.find(p => p.id === selectedEmpId);
                  if (!emp) return null;
                  const earnedComm = dataStore.repairs
                    .filter((r) => r.technician_id === emp.id && (r.status === 'completed' || r.status === 'delivered'))
                    .reduce((sum, r) => sum + (r.technician_commission || 0), 0);
                  const staffAdvances = dataStore.expenses
                    .filter((e) => (e.employee_id === emp.id || e.employee_name === emp.full_name) && (['staff_meals', 'tea_refreshment', 'staff_allowance'].includes(e.category) || e.notes?.includes('[Paid from Cashier Drawer]')))
                    .reduce((sum, e) => sum + (e.amount || 0), 0);

                  return (
                    <>
                      <div className="flex items-center justify-between pb-1.5 border-b border-slate-200">
                        <div className="flex items-center gap-1.5">
                          <UserCheck className="w-4 h-4 text-emerald-600" />
                          <span className="font-bold text-slate-800">{emp.full_name}</span>
                          <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                            {emp.role}
                          </span>
                        </div>
                        <div className="text-[11px] font-bold text-slate-600">
                          Configured Base: <strong className="font-mono text-slate-900">{currency} {(emp.base_salary || 0).toLocaleString()}</strong>
                        </div>
                      </div>

                      {/* Commission quick-add badge */}
                      <div className="flex items-center justify-between pt-0.5">
                        <span className="text-slate-600">
                          Earned Commissions ({earnedComm > 0 ? 'Completed Jobs' : 'None'}):
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold font-mono text-purple-700">{currency} {earnedComm.toLocaleString()}</span>
                          <button
                            type="button"
                            onClick={() => setCommissionAmount(String(earnedComm))}
                            className="px-2 py-0.5 bg-purple-100 hover:bg-purple-200 text-purple-800 rounded text-[10px] font-bold cursor-pointer transition-colors"
                            title="Auto-fill earned commission into field"
                          >
                            + Use This
                          </button>
                        </div>
                      </div>

                      {/* Deductions quick-add badge */}
                      {staffAdvances > 0 && (
                        <div className="flex items-center justify-between pt-0.5">
                          <span className="text-slate-600">
                            Daily Meals / Advances Taken:
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold font-mono text-rose-700">{currency} {staffAdvances.toLocaleString()}</span>
                            <button
                              type="button"
                              onClick={() => setDeductions(String(staffAdvances))}
                              className="px-2 py-0.5 bg-rose-100 hover:bg-rose-200 text-rose-800 rounded text-[10px] font-bold cursor-pointer transition-colors"
                              title="Auto-fill deductions"
                            >
                              - Deduct
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Month / Period
              </label>
              <input
                type="month"
                required
                value={salaryMonth}
                onChange={(e) => setSalaryMonth(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Basic Salary ({currency}) *
              </label>
              <input
                type="number"
                required
                min="0"
                value={basicSalary}
                onChange={(e) => setBasicSalary(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Commissions ({currency})
              </label>
              <input
                type="number"
                min="0"
                value={commissionAmount}
                onChange={(e) => setCommissionAmount(e.target.value)}
                className="w-full px-3 py-2 border border-purple-300 bg-purple-50 text-purple-900 rounded-lg text-xs font-bold focus:ring-2 focus:ring-purple-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Deductions ({currency})
              </label>
              <input
                type="number"
                min="0"
                value={deductions}
                onChange={(e) => setDeductions(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          {/* Net payout preview */}
          <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 flex justify-between items-center text-xs">
            <span className="font-bold text-emerald-900">Net Payable Amount:</span>
            <span className="text-base font-black text-emerald-800">
              {currency}{' '}
              {(
                (parseFloat(basicSalary) || 0) +
                (parseFloat(commissionAmount) || 0) -
                (parseFloat(deductions) || 0)
              ).toLocaleString()}
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowSalaryModal(false)}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold shadow-md shadow-emerald-600/30"
            >
              Confirm Payout
            </button>
          </div>
        </form>
      </Modal>

      {/* Manual Mobile Portal Sync Modal */}
      <Modal
        isOpen={showManualSyncModal}
        onClose={() => setShowManualSyncModal(false)}
        title="Sync Outside Mobile Portal Expenses"
        subtitle="Auto-refresh from mobile phone or paste sync code when outside on 4G"
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-xs text-slate-700">
          <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl space-y-1.5">
            <div className="font-bold text-slate-900 flex items-center justify-between">
              <span>Method 1: Direct Network / Wi-Fi Sync</span>
              <button
                type="button"
                onClick={handleSyncMobileExpenses}
                disabled={isSyncingMobile}
                className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingMobile ? 'animate-spin' : ''}`} />
                <span>Scan & Sync Now</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-600">
              Scans local sync ports (5182, 5173) and pulls any expenses entered on the mobile phone.
            </p>
          </div>

          <form onSubmit={handleImportSyncCode} className="space-y-3 pt-1">
            <div>
              <label className="font-bold text-slate-800 block mb-1">
                Method 2: Paste Sync Code (If Phone Was Far Away on 4G)
              </label>
              <p className="text-[11px] text-slate-500 mb-2">
                On the phone, tap <strong>"Sync Code"</strong> at the top of the Admin Portal, and paste it here:
              </p>
              <textarea
                rows={3}
                required
                value={manualSyncCode}
                onChange={(e) => setManualSyncCode(e.target.value)}
                placeholder="Paste code here (e.g. AHESH-EXP:...)"
                className="w-full p-2.5 font-mono text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowManualSyncModal(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold"
              >
                Close
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-lg font-bold shadow-md shadow-brand-600/30"
              >
                Import Mobile Expenses
              </button>
            </div>
          </form>
        </div>
      </Modal>

      {/* Delete expense confirm */}
      <ConfirmDialog
        isOpen={showDeleteConfirm}
        onCancel={() => { setShowDeleteConfirm(false); setDeleteExpenseTarget(null); }}
        onConfirm={handleDeleteExpense}
        variant="danger"
        title="Delete Expense?"
        message={`Delete "${deleteExpenseTarget?.title}"? This cannot be undone.`}
        confirmLabel="Delete"
      />

      {/* Daily Bank Savings from Profit Modal (Admin / Owner Only) */}
      <BankDepositModal
        isOpen={showBankDepositModal}
        onClose={() => setShowBankDepositModal(false)}
      />
    </div>
  );
};

