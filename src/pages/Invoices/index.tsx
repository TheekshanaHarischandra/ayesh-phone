import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useShop } from '../../context/ShopContext';
import { dataStore } from '../../lib/dataStore';
import { Invoice } from '../../types/database';
import { 
  FileText, Search, Printer, Share2, 
  Calendar, Filter, ChevronLeft, ChevronRight, Ban, Trash2
} from 'lucide-react';
import { PrintInvoiceModal } from '../../components/common/PrintInvoiceModal';
import { openWhatsAppChat } from '../../lib/whatsapp';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { localDay, todayLocal } from '../../lib/dates';
import { useToast } from '../../components/common/Toast';

const PAGE_SIZE = 25;

// Quick date ranges: number of days ending today (0 = clear)
const RANGES = [
  { label: 'Today', days: 1 },
  { label: 'Last 7 Days', days: 7 },
  { label: 'Last 30 Days', days: 30 },
  { label: 'All Dates', days: 0 },
];

export const InvoicesPage: React.FC = () => {
  const { isOwner } = useAuth();
  const { settings, currency } = useShop();
  const { addToast } = useToast();

  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedInvoiceIndex, setSelectedInvoiceIndex] = useState(0);
  const [typeFilter, setTypeFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [showPrintModal, setShowPrintModal] = useState(false);

  // Void confirm dialog
  const [voidTarget, setVoidTarget] = useState<Invoice | null>(null);
  const [showVoidConfirm, setShowVoidConfirm] = useState(false);

  // Permanent Delete confirm dialog (Admin / Owner only)
  const [deleteTarget, setDeleteTarget] = useState<Invoice | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  useEffect(() => {
    const update = () => {
      setInvoices([...dataStore.invoices].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      ));
    };
    update();
    const unsub = dataStore.subscribe(update);
    return unsub;
  }, []);

  // Reset page when filters change
  useEffect(() => { setCurrentPage(1); }, [searchQuery, typeFilter, paymentFilter, dateFrom, dateTo]);

  const handleReprint = (inv: Invoice) => {
    setSelectedInvoice(inv);
    setShowPrintModal(true);
  };

  const handleWhatsAppSend = (inv: Invoice) => {
    if (!inv.customer_phone) return;
    const msg = `🧾 *${settings.shop_name}* - Invoice Receipt\nInvoice No: ${inv.invoice_number}\nDate: ${new Date(inv.created_at).toLocaleDateString()}\nCustomer: ${inv.customer_name || 'Valued Customer'}\nTotal Amount: ${currency} ${inv.total_amount.toLocaleString()}\nPayment Method: ${inv.payment_method.toUpperCase()}\n\nThank you for choosing ${settings.shop_name}!`;
    openWhatsAppChat(inv.customer_phone, msg);
  };

  const handleVoidClick = (inv: Invoice) => {
    setVoidTarget(inv);
    setShowVoidConfirm(true);
  };

  const handleVoidConfirm = useCallback(() => {
    if (!voidTarget) return;
    dataStore.voidInvoice(voidTarget.id);
    addToast(`Invoice ${voidTarget.invoice_number} voided. Stock restored.`, 'warning');
    setShowVoidConfirm(false);
    setVoidTarget(null);
  }, [voidTarget, addToast]);

  const handleDeleteConfirm = useCallback(() => {
    if (!deleteTarget) return;
    const invNum = deleteTarget.invoice_number;
    dataStore.deleteInvoice(deleteTarget.id);
    addToast(`Invoice ${invNum} permanently deleted. Stock & credit reversed.`, 'error');
    setShowDeleteConfirm(false);
    setDeleteTarget(null);
  }, [deleteTarget, addToast]);

  const applyRange = (days: number) => {
    const from = new Date();
    from.setDate(from.getDate() - (days - 1));
    setDateFrom(days ? todayLocal(from) : '');
    setDateTo(days ? todayLocal() : '');
  };

  // Filtering (newest-first already sorted)
  const filteredInvoices = invoices.filter((inv) => {
    if (inv.voided && typeFilter !== 'voided') return false; // hide voided unless specifically viewing voided

    const matchesSearch =
      inv.invoice_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
      inv.customer_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      inv.customer_phone?.includes(searchQuery) ||
      inv.imei?.includes(searchQuery);

    const matchesType = typeFilter === 'all' || typeFilter === 'voided'
      ? (typeFilter === 'voided' ? !!inv.voided : true)
      : inv.invoice_type === typeFilter;

    const matchesPayment = paymentFilter === 'all' || inv.payment_method === paymentFilter;

    const invDate = localDay(inv.created_at);
    const matchesFrom = !dateFrom || invDate >= dateFrom;
    const matchesTo = !dateTo || invDate <= dateTo;

    return matchesSearch && matchesType && matchesPayment && matchesFrom && matchesTo;
  });

  const filteredTotal = filteredInvoices.reduce((sum, i) => sum + (i.total_amount || 0), 0);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredInvoices.length / PAGE_SIZE));
  const paginated = filteredInvoices.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const getInvoiceTypeBadge = (type: string) => {
    switch (type) {
      case 'used_iphone':
        return (
          <span className="bg-amber-100 text-amber-800 text-[11px] font-bold px-2 py-0.5 rounded border border-amber-300">
            Used iPhone
          </span>
        );
      case 'new_iphone':
        return (
          <span className="bg-emerald-100 text-emerald-800 text-[11px] font-bold px-2 py-0.5 rounded border border-emerald-300">
            Brand New iPhone
          </span>
        );
      case 'repair':
        return (
          <span className="bg-purple-100 text-purple-800 text-[11px] font-bold px-2 py-0.5 rounded border border-purple-300">
            Repair Service
          </span>
        );
      default:
        return (
          <span className="bg-slate-100 text-slate-700 text-[11px] font-bold px-2 py-0.5 rounded">
            Standard Sale
          </span>
        );
    }
  };

  const tabs = [
    { id: 'all', label: 'All' },
    { id: 'standard', label: 'Standard' },
    { id: 'used_iphone', label: 'Used iPhone' },
    { id: 'new_iphone', label: 'New iPhone' },
    { id: 'repair', label: 'Repair' },
    ...(isOwner ? [{ id: 'voided', label: 'Voided' }] : []),
  ];

  return (
    <div className="flex-1 flex flex-col p-6 overflow-hidden bg-slate-100">
      {/* Header */}
      <div className="flex items-center justify-between pb-5 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-black text-slate-800 flex items-center gap-2.5">
            <FileText className="w-6 h-6 text-brand-600" />
            <span>Invoices &amp; Sales History</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            View, reprint, void, and resend invoices. Sorted newest first.
          </p>
        </div>
      </div>

      {/* Filters row */}
      <div className="flex flex-wrap items-center gap-3 my-4">
        {/* Search */}
        <div className="relative flex-1 min-w-48 max-w-xs">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Invoice No, Customer, IMEI... (Use ↑ ↓ & Enter)"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSelectedInvoiceIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedInvoiceIndex((prev) => Math.min(paginated.length - 1, prev + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedInvoiceIndex((prev) => Math.max(0, prev - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                if (paginated.length > 0 && paginated[selectedInvoiceIndex]) {
                  setSelectedInvoice(paginated[selectedInvoiceIndex]);
                  setShowPrintModal(true);
                }
              }
            }}
            className="w-full pl-9 pr-4 py-2 bg-white rounded-xl border border-slate-200 text-xs font-medium focus:ring-2 focus:ring-brand-500 shadow-sm"
          />
        </div>

        {/* Date From */}
        <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-3 py-1.5 shadow-sm">
          <Calendar className="w-3.5 h-3.5 text-slate-400" />
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="text-xs font-medium text-slate-700 bg-transparent outline-none"
            title="From date"
          />
        </div>
        <span className="text-xs text-slate-400 font-medium">to</span>
        <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-3 py-1.5 shadow-sm">
          <Calendar className="w-3.5 h-3.5 text-slate-400" />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="text-xs font-medium text-slate-700 bg-transparent outline-none"
            title="To date"
          />
        </div>

        {/* Payment method filter */}
        <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-3 py-1.5 shadow-sm">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="text-xs font-medium text-slate-700 bg-transparent outline-none cursor-pointer pr-1"
          >
            <option value="all">All Payments</option>
            <option value="cash">Cash</option>
            <option value="card">Card</option>
            <option value="credit">Credit</option>
            <option value="multiple">Multiple</option>
          </select>
        </div>
      </div>

      {/* Quick date ranges and total for what is listed */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        {RANGES.map((r) => (
          <button
            key={r.label}
            onClick={() => applyRange(r.days)}
            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white border border-slate-200 text-slate-600 hover:bg-slate-900 hover:text-white shadow-sm"
          >
            {r.label}
          </button>
        ))}
        {isOwner && (
          <span className="ml-auto text-sm font-black text-slate-800">
            {filteredInvoices.length} bills • Total {currency} {filteredTotal.toLocaleString()}
          </span>
        )}
      </div>

      {/* Type tabs */}
      <div className="flex items-center bg-white p-1 rounded-xl border border-slate-200 shadow-sm w-fit mb-4">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setTypeFilter(tab.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              typeFilter === tab.id
                ? tab.id === 'voided' ? 'bg-red-700 text-white shadow-sm' : 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Count & pagination info */}
      <div className="flex items-center justify-between mb-2 text-xs text-slate-500 font-medium">
        <span>{filteredInvoices.length} invoice{filteredInvoices.length !== 1 ? 's' : ''} found</span>
        {totalPages > 1 && (
          <span>Page {currentPage} of {totalPages}</span>
        )}
      </div>

      {/* Invoices Table */}
      <div className="flex-1 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
        <div className="overflow-y-auto flex-1">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 font-bold z-10">
              <tr>
                <th className="py-3 px-4">Invoice No / Date</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Items / Device</th>
                <th className="py-3 px-4">Payment</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-slate-400 text-sm">
                    No invoices found for the selected filters.
                  </td>
                </tr>
              ) : (
                paginated.map((inv, idx) => {
                  const isSelected = searchQuery.trim().length > 0 && idx === selectedInvoiceIndex;
                  return (
                    <tr
                      key={inv.id}
                      className={`transition-colors ${
                        isSelected 
                          ? 'bg-brand-50 border-l-4 border-l-brand-600 font-medium' 
                          : 'hover:bg-slate-50/80'
                      } ${inv.voided ? 'opacity-50' : ''}`}
                    >
                    {/* Number & Date */}
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        {inv.invoice_number}
                        {inv.voided && (
                          <span className="text-[10px] font-bold text-red-600 bg-red-100 px-1.5 py-0.5 rounded border border-red-300">
                            VOID
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {new Date(inv.created_at).toLocaleString()}
                      </div>
                      {inv.created_by_name && (
                        <div className="text-[10px] text-slate-400">{inv.created_by_name}</div>
                      )}
                    </td>

                    {/* Type */}
                    <td className="py-3 px-4">
                      {getInvoiceTypeBadge(inv.invoice_type)}
                    </td>

                    {/* Customer */}
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-800">
                        {inv.customer_name || 'Walk-in Customer'}
                      </div>
                      {inv.customer_phone && (
                        <div className="text-[11px] text-slate-500">{inv.customer_phone}</div>
                      )}
                    </td>

                    {/* Items Summary & IMEI */}
                    <td className="py-3 px-4 max-w-xs">
                      {inv.phone_model && (
                        <div className="font-bold text-slate-900">{inv.phone_model}</div>
                      )}
                      {inv.imei && (
                        <div className="text-[11px] font-mono text-brand-600 font-semibold">
                          IMEI: {inv.imei}
                        </div>
                      )}
                      <div className="text-[11px] text-slate-600 truncate mt-0.5">
                        {inv.items?.map((it) => it.description).join(', ')}
                      </div>
                    </td>

                    {/* Payment Method */}
                    <td className="py-3 px-4">
                      <span className="uppercase font-bold text-[11px] text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                        {inv.payment_method}
                      </span>
                      {inv.credit_amount > 0 && (
                        <div className="text-[10px] text-amber-700 font-semibold mt-0.5">
                          Credit: {currency} {inv.credit_amount.toLocaleString()}
                        </div>
                      )}
                    </td>

                    {/* Total */}
                    <td className="py-3 px-4 text-right">
                      <div className="font-black text-sm text-slate-900">
                        {currency} {inv.total_amount.toLocaleString()}
                      </div>
                      {inv.discount > 0 && (
                        <div className="text-[11px] text-rose-600 font-medium">
                          Disc: -{currency} {inv.discount.toLocaleString()}
                        </div>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        {!inv.voided && (
                          <button
                            onClick={() => handleReprint(inv)}
                            className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors"
                            title="Reprint Invoice"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Reprint</span>
                          </button>
                        )}

                        {inv.customer_phone && !inv.voided && (
                          <button
                            onClick={() => handleWhatsAppSend(inv)}
                            className="p-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 rounded-lg transition-colors"
                            title="Resend WhatsApp"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {/* Admin / Owner ONLY Controls: Void and Permanent Delete */}
                        {isOwner && (
                          <div className="flex items-center gap-1 border-l border-slate-200 pl-1.5 ml-1">
                            {!inv.voided && (
                              <button
                                onClick={() => handleVoidClick(inv)}
                                className="p-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-lg transition-colors cursor-pointer"
                                title="Void Invoice (Cancel bill & restore inventory)"
                              >
                                <Ban className="w-3.5 h-3.5" />
                              </button>
                            )}

                            <button
                              onClick={() => {
                                setDeleteTarget(inv);
                                setShowDeleteConfirm(true);
                              }}
                              className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg transition-colors cursor-pointer"
                              title="Delete Invoice (Permanently remove - Admin Only)"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
            </tbody>
          </table>
        </div>

        {/* Pagination footer */}
        {totalPages > 1 && (
          <div className="border-t border-slate-100 px-4 py-3 flex items-center justify-between bg-slate-50">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Prev
            </button>
            <div className="flex items-center gap-1">
              {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
                const page = totalPages <= 7 ? i + 1 : (
                  currentPage <= 4 ? i + 1 :
                  currentPage >= totalPages - 3 ? totalPages - 6 + i :
                  currentPage - 3 + i
                );
                return (
                  <button
                    key={page}
                    onClick={() => setCurrentPage(page)}
                    className={`w-7 h-7 rounded-lg text-xs font-bold transition-colors ${
                      currentPage === page
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {page}
                  </button>
                );
              })}
            </div>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Print Modal */}
      <PrintInvoiceModal
        isOpen={showPrintModal}
        invoice={selectedInvoice}
        onClose={() => setShowPrintModal(false)}
      />

      {/* Void Confirm Dialog */}
      <ConfirmDialog
        isOpen={showVoidConfirm}
        onCancel={() => { setShowVoidConfirm(false); setVoidTarget(null); }}
        onConfirm={handleVoidConfirm}
        variant="warning"
        title="Void Invoice? (Admin Only)"
        message={`Are you sure you want to void invoice ${voidTarget?.invoice_number}? This will cancel the bill and restore stock for inventory items.`}
        confirmLabel="Yes, Void Invoice"
      />

      {/* Permanent Delete Confirm Dialog */}
      <ConfirmDialog
        isOpen={showDeleteConfirm}
        onCancel={() => { setShowDeleteConfirm(false); setDeleteTarget(null); }}
        onConfirm={handleDeleteConfirm}
        variant="danger"
        title="Delete Invoice Permanently? (Admin Only)"
        message={`Are you sure you want to PERMANENTLY DELETE invoice ${deleteTarget?.invoice_number}? Any inventory items will be restored to stock, and any credit debt attached to this bill will be reversed. This action CANNOT be undone.`}
        confirmLabel="Delete Invoice Permanently"
      />
    </div>
  );
};
