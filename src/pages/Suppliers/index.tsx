import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useShop } from '../../context/ShopContext';
import { dataStore } from '../../lib/dataStore';
import { Supplier, Purchase } from '../../types/database';
import { 
  Truck, Plus, Search, AlertCircle, DollarSign, 
  Clock, PhoneCall, CheckCircle, Smartphone, ArrowDownLeft 
} from 'lucide-react';
import { Modal } from '../../components/common/Modal';
import { StockInModal } from '../../components/common/StockInModal';

export const SuppliersPage: React.FC = () => {
  const { role, isOwner } = useAuth();
  const { settings, currency } = useShop();

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSupplierIndex, setSelectedSupplierIndex] = useState(0);

  // Add Supplier Modal
  const [showAddSupplierModal, setShowAddSupplierModal] = useState(false);
  const [supName, setSupName] = useState('');
  const [supContactPerson, setSupContactPerson] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supAddress, setSupAddress] = useState('');

  // Pay Supplier Modal
  const [showPayModal, setShowPayModal] = useState(false);
  const [paySupplierId, setPaySupplierId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payNotes, setPayNotes] = useState('');

  // Stock In / Purchase Modal
  const [showStockInModal, setShowStockInModal] = useState(false);
  const [stockInSupplierId, setStockInSupplierId] = useState('');

  useEffect(() => {
    const update = () => {
      setSuppliers([...dataStore.suppliers]);
    };
    update();
    const unsub = dataStore.subscribe(update);
    return unsub;
  }, []);

  const totalSupplierCredit = suppliers.reduce((sum, s) => sum + (s.credit_balance || 0), 0);

  const handleAddSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    dataStore.addSupplier({
      name: supName,
      contact_person: supContactPerson,
      phone: supPhone,
      email: supEmail,
      address: supAddress,
    });
    setSupName('');
    setSupContactPerson('');
    setSupPhone('');
    setSupEmail('');
    setSupAddress('');
    setShowAddSupplierModal(false);
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(payAmount);
    if (!paySupplierId || isNaN(amount) || amount <= 0) return;

    dataStore.recordSupplierPayment(paySupplierId, amount, payNotes);
    setPayAmount('');
    setPayNotes('');
    setShowPayModal(false);
  };

  const filteredSuppliers = suppliers.filter(
    (s) =>
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.contact_person?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.phone?.includes(searchQuery)
  );

  return (
    <div className="flex-1 flex flex-col p-6 overflow-hidden bg-slate-100">
      {/* Top Header */}
      <div className="flex items-center justify-between pb-5 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-black text-slate-800 flex items-center gap-2.5">
            <Truck className="w-6 h-6 text-brand-600" />
            <span>Suppliers & Credit Purchases</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage wholesale suppliers (Pettah & Colombo), credit purchases with 10-day alerts, and settlements
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => {
              setStockInSupplierId('');
              setShowStockInModal(true);
            }}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-md transition-all cursor-pointer"
          >
            <ArrowDownLeft className="w-4 h-4 text-emerald-400 stroke-[2.5]" />
            <span>+ Stock In / Purchase</span>
          </button>

          {isOwner && (
            <button
              onClick={() => setShowPayModal(true)}
              className="flex items-center gap-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/30 transition-all cursor-pointer"
            >
              <DollarSign className="w-4 h-4 stroke-[2.5]" />
              <span>Settle Balance</span>
            </button>
          )}

          <button
            onClick={() => setShowAddSupplierModal(true)}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-brand-600 hover:bg-brand-500 text-white rounded-xl text-xs font-bold shadow-md shadow-brand-600/30 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>+ Add Supplier</span>
          </button>
        </div>
      </div>

      {/* Top 10-Day Alert Banner for Owner */}
      {isOwner && totalSupplierCredit > 0 && (
        <div className="my-4 p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500 text-white rounded-xl shadow-sm">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-amber-950 text-sm">
                10-Day Due Date Alert: Outstanding Supplier Payables
              </h4>
              <p className="text-xs text-amber-800 mt-0.5">
                Total outstanding credit to suppliers: <span className="font-extrabold">{currency} {totalSupplierCredit.toLocaleString()}</span>. Please verify cash flows and 30-day payment schedules.
              </p>
            </div>
          </div>

          <div className="text-right">
            <span className="text-xs font-bold text-amber-900 bg-amber-200/80 px-3 py-1 rounded-full border border-amber-300">
              {suppliers.filter((s) => s.credit_balance > 0).length} Active Credit Accounts
            </span>
          </div>
        </div>
      )}

      {/* Search Bar */}
      <div className="flex items-center justify-between gap-4 mb-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search suppliers by Name, Contact Person, Phone... (Use ↑ ↓ & Enter)"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSelectedSupplierIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedSupplierIndex((prev) => Math.min(filteredSuppliers.length - 1, prev + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedSupplierIndex((prev) => Math.max(0, prev - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                if (filteredSuppliers.length > 0 && filteredSuppliers[selectedSupplierIndex]) {
                  const sup = filteredSuppliers[selectedSupplierIndex];
                  if (sup.credit_balance > 0) {
                    setPaySupplierId(sup.id);
                    setPayAmount(sup.credit_balance.toString());
                    setShowPayModal(true);
                  }
                }
              }
            }}
            className="w-full pl-9 pr-4 py-2 bg-white rounded-xl border border-slate-200 text-xs font-medium focus:ring-2 focus:ring-brand-500 shadow-sm"
          />
        </div>
      </div>

      {/* Suppliers Table */}
      <div className="flex-1 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
        <div className="overflow-y-auto flex-1">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 font-bold z-10">
              <tr>
                <th className="py-3 px-4">Supplier Name</th>
                <th className="py-3 px-4">Contact Person</th>
                <th className="py-3 px-4">Phone / Email</th>
                <th className="py-3 px-4">Address / Location</th>
                {isOwner && <th className="py-3 px-4 text-right">Credit Balance Owed</th>}
                <th className="py-3 px-4 text-center">Status</th>
                {isOwner && <th className="py-3 px-4 text-center">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredSuppliers.map((sup, idx) => {
                const isSelected = searchQuery.trim().length > 0 && idx === selectedSupplierIndex;
                return (
                <tr 
                  key={sup.id} 
                  className={`transition-colors ${
                    isSelected 
                      ? 'bg-brand-50 border-l-4 border-l-brand-600 font-medium' 
                      : 'hover:bg-slate-50/80'
                  }`}
                >
                  <td className="py-3 px-4 font-bold text-slate-900">{sup.name}</td>
                  <td className="py-3 px-4 font-medium text-slate-700">
                    {sup.contact_person || '—'}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-800">{sup.phone || '—'}</div>
                    {sup.email && <div className="text-[10px] text-slate-400">{sup.email}</div>}
                  </td>
                  <td className="py-3 px-4 text-slate-500">{sup.address || '—'}</td>

                  {/* Credit Balance (Owner Only) */}
                  {isOwner && (
                    <td className="py-3 px-4 text-right">
                      <span
                        className={`font-black text-sm ${
                          sup.credit_balance > 0 ? 'text-rose-600' : 'text-emerald-600'
                        }`}
                      >
                        {currency} {sup.credit_balance.toLocaleString()}
                      </span>
                    </td>
                  )}

                  <td className="py-3 px-4 text-center">
                    {sup.credit_balance > 0 ? (
                      <span className="bg-rose-50 text-rose-700 font-bold text-[10px] px-2 py-0.5 rounded border border-rose-200">
                        Credit Active
                      </span>
                    ) : (
                      <span className="bg-emerald-50 text-emerald-700 font-bold text-[10px] px-2 py-0.5 rounded">
                        Settled
                      </span>
                    )}
                  </td>

                  <td className="py-3 px-4 text-center">
                    <div className="flex items-center justify-center gap-1.5">
                      <button
                        onClick={() => {
                          setStockInSupplierId(sup.id);
                          setShowStockInModal(true);
                        }}
                        className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                        title="Record stock-in from this supplier"
                      >
                        <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Stock In</span>
                      </button>

                      {isOwner && sup.credit_balance > 0 && (
                        <button
                          onClick={() => {
                            setPaySupplierId(sup.id);
                            setPayAmount(sup.credit_balance.toString());
                            setShowPayModal(true);
                          }}
                          className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                        >
                          Settle
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ADD SUPPLIER MODAL */}
      <Modal
        isOpen={showAddSupplierModal}
        onClose={() => setShowAddSupplierModal(false)}
        title="Add New Supplier"
        subtitle="Record accessories, screen protector, or spare parts wholesaler"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleAddSupplier} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Supplier Business Name *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Lanka Mobile Wholesale (Pettah)"
              value={supName}
              onChange={(e) => setSupName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Contact Person
            </label>
            <input
              type="text"
              placeholder="e.g. Mr. Kamal Perera"
              value={supContactPerson}
              onChange={(e) => setSupContactPerson(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Phone Number
              </label>
              <input
                type="text"
                placeholder="e.g. 0718881234"
                value={supPhone}
                onChange={(e) => setSupPhone(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Email
              </label>
              <input
                type="email"
                placeholder="e.g. sales@wholesaler.lk"
                value={supEmail}
                onChange={(e) => setSupEmail(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Address / Store Location
            </label>
            <input
              type="text"
              placeholder="e.g. 1st Cross Street, Pettah, Colombo"
              value={supAddress}
              onChange={(e) => setSupAddress(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowAddSupplierModal(false)}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-xs font-bold shadow-md shadow-brand-600/30"
            >
              Save Supplier
            </button>
          </div>
        </form>
      </Modal>

      {/* SETTLE SUPPLIER PAYMENT MODAL */}
      <Modal
        isOpen={showPayModal}
        onClose={() => setShowPayModal(false)}
        title="Settle Supplier Payment"
        subtitle="Record settlement to supplier; reduces outstanding credit payable"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Select Supplier *
            </label>
            <select
              required
              value={paySupplierId}
              onChange={(e) => {
                setPaySupplierId(e.target.value);
                const s = suppliers.find((sup) => sup.id === e.target.value);
                if (s && s.credit_balance > 0) {
                  setPayAmount(s.credit_balance.toString());
                }
              }}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-brand-500"
            >
              <option value="">Choose Supplier...</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} - Owes: {currency} {s.credit_balance}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Payment Amount ({currency}) *
            </label>
            <input
              type="number"
              required
              min="1"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold text-emerald-800 focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Payment Notes
            </label>
            <input
              type="text"
              placeholder="e.g. Pettah market cash payment / Commercial Bank slip"
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowPayModal(false)}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold shadow-md shadow-emerald-600/30"
            >
              Confirm Payment
            </button>
          </div>
        </form>
      </Modal>

      {/* STOCK IN / PURCHASE MODAL */}
      <StockInModal
        isOpen={showStockInModal}
        onClose={() => setShowStockInModal(false)}
        defaultSupplierId={stockInSupplierId}
      />
    </div>
  );
};

