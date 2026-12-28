import React, { useState, useEffect } from 'react';
import { useShop } from '../../context/ShopContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from './Toast';
import { dataStore } from '../../lib/dataStore';
import { BankDeposit } from '../../types/database';
import { todayLocal } from '../../lib/dates';
import { Modal } from './Modal';
import { 
  Building2, Plus, Trash2, Calendar, DollarSign, 
  CreditCard, TrendingUp, CheckCircle, ArrowDownToLine 
} from 'lucide-react';

interface BankDepositModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const COMMON_BANKS = [
  'Bank of Ceylon (BOC)',
  'Commercial Bank',
  'Sampath Bank',
  'Hatton National Bank (HNB)',
  'People\'s Bank',
  'Nations Trust Bank (NTB)',
  'Seylan Bank',
  'DFCC Bank',
  'NDB Bank',
];

export const BankDepositModal: React.FC<BankDepositModalProps> = ({ isOpen, onClose }) => {
  const { currency } = useShop();
  const { user } = useAuth();
  const { addToast } = useToast();

  const [deposits, setDeposits] = useState<BankDeposit[]>(dataStore.bankDeposits);
  const [depositDate, setDepositDate] = useState<string>(todayLocal());
  const [bankName, setBankName] = useState<string>(COMMON_BANKS[0]);
  const [customBankName, setCustomBankName] = useState<string>('');
  const [accountNumber, setAccountNumber] = useState<string>('');
  const [amount, setAmount] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  useEffect(() => {
    const update = () => {
      setDeposits([...dataStore.bankDeposits]);
    };
    return dataStore.subscribe(update);
  }, []);

  if (!isOpen) return null;

  const resolvedBankName = bankName === 'other' ? customBankName.trim() : bankName;

  const handleAddDeposit = (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = parseFloat(amount);
    if (!numAmount || numAmount <= 0) {
      addToast('Please enter a valid deposit amount.', 'error');
      return;
    }
    if (!resolvedBankName) {
      addToast('Please select or specify a bank name.', 'error');
      return;
    }

    dataStore.addBankDeposit({
      deposit_date: depositDate,
      bank_name: resolvedBankName,
      account_number: accountNumber.trim() || undefined,
      amount: numAmount,
      source: 'daily_profit',
      notes: notes.trim() || undefined,
      created_by: user?.full_name || 'Owner',
    });

    addToast(`Recorded bank deposit of ${currency} ${numAmount.toLocaleString()} to ${resolvedBankName}.`, 'success');
    setAmount('');
    setNotes('');
    setAccountNumber('');
  };

  const handleDelete = (id: string) => {
    dataStore.deleteBankDeposit(id);
    addToast('Deposit record removed.', 'info');
  };

  const currentMonthPrefix = depositDate.substring(0, 7);
  const thisMonthTotal = deposits
    .filter((d) => d.deposit_date.startsWith(currentMonthPrefix))
    .reduce((sum, d) => sum + d.amount, 0);

  const totalAllTime = deposits.reduce((sum, d) => sum + d.amount, 0);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Daily Bank Savings from Profit"
      subtitle="Record and monitor daily business profit deposited into shop owner bank accounts"
      maxWidth="max-w-3xl"
    >
      <div className="space-y-5">
        {/* Metric Cards */}
        <div className="grid grid-cols-2 gap-3">
          <div className="p-3.5 bg-emerald-50 rounded-xl border border-emerald-200">
            <div className="text-[10px] font-bold text-emerald-700 uppercase flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>This Month's Banked Profit ({currentMonthPrefix})</span>
            </div>
            <div className="text-xl font-black text-emerald-950 font-mono mt-0.5">
              {currency} {thisMonthTotal.toLocaleString()}
            </div>
            <div className="text-[11px] text-emerald-700 mt-0.5">
              Cumulative profit saved in bank accounts this month
            </div>
          </div>

          <div className="p-3.5 bg-blue-50 rounded-xl border border-blue-200">
            <div className="text-[10px] font-bold text-blue-700 uppercase flex items-center gap-1">
              <Building2 className="w-3.5 h-3.5" />
              <span>Total Profit Banked (All Time)</span>
            </div>
            <div className="text-xl font-black text-blue-950 font-mono mt-0.5">
              {currency} {totalAllTime.toLocaleString()}
            </div>
            <div className="text-[11px] text-blue-700 mt-0.5">
              Across {deposits.length} recorded deposit(s)
            </div>
          </div>
        </div>

        {/* Deposit Entry Form */}
        <form onSubmit={handleAddDeposit} className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
          <div className="text-xs font-bold text-slate-800 uppercase flex items-center gap-1.5">
            <ArrowDownToLine className="w-4 h-4 text-emerald-600" />
            <span>Add New Daily Profit Deposit</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                Deposit Date *
              </label>
              <input
                type="date"
                required
                value={depositDate}
                onChange={(e) => setDepositDate(e.target.value)}
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                Bank *
              </label>
              <select
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-emerald-500 cursor-pointer"
              >
                {COMMON_BANKS.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
                <option value="other">Other Bank / Custom...</option>
              </select>
            </div>

            {bankName === 'other' ? (
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Custom Bank Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Union Bank"
                  value={customBankName}
                  onChange={(e) => setCustomBankName(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Account No (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. 1029384756"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono text-slate-900 focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                Deposit Amount ({currency}) *
              </label>
              <input
                type="number"
                min="1"
                required
                placeholder="e.g. 15000"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-1.5 bg-white border border-emerald-300 rounded-lg text-xs font-mono font-bold text-emerald-950 focus:ring-2 focus:ring-emerald-500 shadow-2xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                Notes / Reference (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Deposited from today's cash profit by Ahesh"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/30 transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Record Bank Deposit</span>
            </button>
          </div>
        </form>

        {/* Deposits History List */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-700 uppercase">
            <span>Bank Deposits History ({deposits.length})</span>
            <span className="text-emerald-700 font-mono font-black">
              Total: {currency} {totalAllTime.toLocaleString()}
            </span>
          </div>

          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 text-xs">
            {deposits.length === 0 ? (
              <div className="p-8 text-center text-slate-400">
                <Building2 className="w-8 h-8 mx-auto mb-1.5 opacity-40 text-slate-500" />
                <div className="font-semibold text-slate-600">No bank deposits recorded yet</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Record daily savings from profit using the form above.
                </div>
              </div>
            ) : (
              deposits.map((d) => (
                <div key={d.id} className="p-3 flex items-center justify-between hover:bg-slate-50/80 transition-colors">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold shrink-0">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 flex items-center gap-2">
                        <span>{d.bank_name}</span>
                        {d.account_number && (
                          <span className="text-[10px] text-slate-500 font-mono bg-slate-100 px-1.5 py-0.2 rounded">
                            Acc: {d.account_number}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2">
                        <span>Date: {d.deposit_date}</span>
                        {d.notes && <span>• {d.notes}</span>}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="font-mono font-black text-emerald-700 text-sm">
                        +{currency} {d.amount.toLocaleString()}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {d.created_by || 'Owner'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(d.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                      title="Remove record"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
};
