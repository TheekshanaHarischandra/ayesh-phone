import React, { useState, useEffect, useRef } from 'react';
import { useShop } from '../../context/ShopContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from './Toast';
import { dataStore } from '../../lib/dataStore';
import { Modal } from './Modal';
import { Search, X, Plus, Trash2, ArrowDownLeft, AlertCircle } from 'lucide-react';
import { todayLocal } from '../../lib/dates';

export interface StockInModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultSupplierId?: string;
  onSuccess?: () => void;
  onRequestCreateProduct?: (searchName: string) => void;
}

export const StockInModal: React.FC<StockInModalProps> = ({
  isOpen,
  onClose,
  defaultSupplierId = '',
  onSuccess,
  onRequestCreateProduct,
}) => {
  const { currency } = useShop();
  const { isOwner } = useAuth();
  const { addToast } = useToast();
  const qtyInputRef = useRef<HTMLInputElement>(null);

  const [products, setProducts] = useState(dataStore.products);
  const [suppliers, setSuppliers] = useState(dataStore.suppliers);

  useEffect(() => {
    const update = () => {
      setProducts([...dataStore.products]);
      setSuppliers([...dataStore.suppliers]);
    };
    return dataStore.subscribe(update);
  }, []);

  const [purchaseSupplierId, setPurchaseSupplierId] = useState(defaultSupplierId);
  const [purchasePaymentType, setPurchasePaymentType] = useState<'cash' | 'credit'>('cash');
  const [purchaseDueDate, setPurchaseDueDate] = useState(() => todayLocal(new Date(Date.now() + 30 * 86400000)));

  const [stockInItems, setStockInItems] = useState<
    Array<{ productId: string; quantity: number; costPrice: number; sellPrice: number; imei?: string }>
  >([]);
  const [saving, setSaving] = useState(false);

  // Search autocomplete state
  const [stockInSearchText, setStockInSearchText] = useState('');
  const [showStockInDropdown, setShowStockInDropdown] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [selectedStockInProduct, setSelectedStockInProduct] = useState('');
  const [stockInQty, setStockInQty] = useState('1');
  const [stockInCost, setStockInCost] = useState('');
  const [stockInSell, setStockInSell] = useState('');
  const [stockInImei, setStockInImei] = useState('');

  // Reset or initialize on open
  useEffect(() => {
    if (isOpen) {
      if (defaultSupplierId) {
        setPurchaseSupplierId(defaultSupplierId);
      } else if (!purchaseSupplierId && suppliers.length > 0) {
        setPurchaseSupplierId(suppliers[0].id);
      }
      setStockInItems([]);
      setStockInSearchText('');
      setSelectedStockInProduct('');
      setShowStockInDropdown(false);
      setStockInQty('1');
      setStockInCost('');
      setStockInSell('');
      setStockInImei('');
    }
  }, [isOpen, defaultSupplierId]);

  if (!isOpen) return null;

  const handleAddStockInItem = () => {
    const p = products.find((prod) => prod.id === selectedStockInProduct);
    if (!p) return;

    setStockInItems((prev) => [
      ...prev,
      {
        productId: p.id,
        quantity: parseInt(stockInQty) || 1,
        costPrice: parseFloat(stockInCost) || p.cost_price,
        sellPrice: parseFloat(stockInSell) || p.sell_price,
        imei: p.is_phone ? stockInImei : undefined,
      },
    ]);

    setSelectedStockInProduct('');
    setStockInSearchText('');
    setShowStockInDropdown(false);
    setStockInQty('1');
    setStockInCost('');
    setStockInSell('');
    setStockInImei('');
  };

  const handleRemoveStockInItem = (idx: number) => {
    setStockInItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveStockIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!purchaseSupplierId || stockInItems.length === 0) {
      addToast('Please select supplier and add at least one item.', 'error');
      return;
    }

    setSaving(true);
    const op = dataStore.batch(() => {
      dataStore.recordStockIn(
        purchaseSupplierId,
        purchasePaymentType,
        purchasePaymentType === 'credit' ? purchaseDueDate : undefined,
        stockInItems
      );
    });
    const saved = await dataStore.confirmSaved(op);
    setSaving(false);

    if (!saved) {
      addToast(
        dataStore.lastSyncError || 'Failed to save stock-in to Supabase.',
        'error'
      );
      return;
    }

    addToast('Stock-in batch recorded successfully.', 'success');
    if (onSuccess) onSuccess();
    onClose();
  };

  const selectedProdObj = products.find((p) => p.id === selectedStockInProduct);

  const matchingProducts = products
    .filter(
      (p) =>
        p.is_active &&
        (!stockInSearchText.trim() ||
          p.name.toLowerCase().includes(stockInSearchText.toLowerCase()) ||
          p.code.toLowerCase().includes(stockInSearchText.toLowerCase()) ||
          (p.barcode && p.barcode.toLowerCase().includes(stockInSearchText.toLowerCase())) ||
          (p.imei && p.imei.toLowerCase().includes(stockInSearchText.toLowerCase())))
    )
    .slice(0, 15);

  const handleSelectProduct = (p: typeof products[0]) => {
    setSelectedStockInProduct(p.id);
    setStockInSearchText(`${p.name} (${p.code})`);
    setStockInCost(p.cost_price.toString());
    setStockInSell(p.sell_price.toString());
    setShowStockInDropdown(false);
    setTimeout(() => {
      qtyInputRef.current?.focus();
      qtyInputRef.current?.select();
    }, 50);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Supplier Stock In (Purchase Entry)"
      subtitle="Restock inventory from wholesale suppliers; mark cash or 30-day credit"
      maxWidth="max-w-3xl"
    >
      <form onSubmit={handleSaveStockIn} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Supplier *
            </label>
            <select
              required
              value={purchaseSupplierId}
              onChange={(e) => setPurchaseSupplierId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-brand-500"
            >
              <option value="">Select Supplier...</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} {s.credit_balance > 0 ? `(Owed: Rs. ${s.credit_balance.toLocaleString()})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Payment Type *
            </label>
            <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setPurchasePaymentType('cash')}
                className={`py-1 text-center rounded text-xs font-bold transition-all ${
                  purchasePaymentType === 'cash' ? 'bg-white shadow text-slate-900' : 'text-slate-600'
                }`}
              >
                Cash
              </button>
              <button
                type="button"
                onClick={() => setPurchasePaymentType('credit')}
                className={`py-1 text-center rounded text-xs font-bold transition-all ${
                  purchasePaymentType === 'credit'
                    ? 'bg-amber-500 text-slate-950 shadow'
                    : 'text-slate-600'
                }`}
              >
                Credit
              </button>
            </div>
          </div>

          {purchasePaymentType === 'credit' && (
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Credit Due Date
              </label>
              <input
                type="date"
                required
                value={purchaseDueDate}
                onChange={(e) => setPurchaseDueDate(e.target.value)}
                className="w-full px-3 py-2 border border-amber-300 rounded-lg text-xs font-bold text-amber-900 bg-amber-50 focus:ring-2 focus:ring-amber-500"
              />
            </div>
          )}
        </div>

        {/* Add items to stock in */}
        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
          <div className="text-xs font-bold text-slate-700 uppercase flex items-center justify-between">
            <span>Add Products to Stock In Batch</span>
            {selectedStockInProduct && (
              <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                ✓ Product Selected
              </span>
            )}
          </div>

          {/* Searchable Product Autocomplete Field */}
          <div className="relative">
            <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1 flex items-center justify-between">
              <span>Search Item to Add * (Type Name, Code, Barcode or IMEI)</span>
              <span className="text-[10px] text-brand-600 font-semibold normal-case">
                Use ↑ ↓ arrow keys & Enter to select
              </span>
            </label>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="e.g. iPhone 13, Charger, Battery, Display, Case, Tempered... (↑ ↓ Enter)"
                value={stockInSearchText}
                onFocus={() => {
                  setShowStockInDropdown(true);
                  setHighlightedIndex(0);
                }}
                onChange={(e) => {
                  setStockInSearchText(e.target.value);
                  setShowStockInDropdown(true);
                  setHighlightedIndex(0);
                }}
                onKeyDown={(e) => {
                  if (matchingProducts.length === 0) return;
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setShowStockInDropdown(true);
                    setHighlightedIndex((prev) => (prev + 1) % matchingProducts.length);
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setShowStockInDropdown(true);
                    setHighlightedIndex((prev) => (prev - 1 + matchingProducts.length) % matchingProducts.length);
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    if (matchingProducts[highlightedIndex]) {
                      handleSelectProduct(matchingProducts[highlightedIndex]);
                    }
                  } else if (e.key === 'Escape') {
                    setShowStockInDropdown(false);
                  }
                }}
                className="w-full pl-9 pr-8 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500 shadow-xs"
              />
              {stockInSearchText && (
                <button
                  type="button"
                  onClick={() => {
                    setStockInSearchText('');
                    setSelectedStockInProduct('');
                    setShowStockInDropdown(false);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Autocomplete Dropdown */}
            {showStockInDropdown && (
              <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-xl max-h-56 overflow-y-auto z-50 divide-y divide-slate-100">
                {matchingProducts.map((p, idx) => {
                  const isHighlighted = idx === highlightedIndex;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      onClick={() => handleSelectProduct(p)}
                      className={`w-full px-3 py-2 text-left flex items-center justify-between transition-colors group cursor-pointer ${
                        isHighlighted
                          ? 'bg-brand-50 text-brand-900 border-l-4 border-brand-500 font-semibold'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <div>
                        <div className={`text-xs ${isHighlighted ? 'font-black text-brand-800' : 'font-bold text-slate-800'}`}>
                          {p.name}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          Code: {p.code} {p.barcode ? `· Barcode: ${p.barcode}` : ''}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-xs font-bold text-slate-900 block font-mono">
                          Cost: {currency} {p.cost_price.toLocaleString()}
                        </span>
                        <span className="text-[10px] text-slate-400 font-semibold">
                          Current Stock: {p.quantity} {p.unit}
                        </span>
                      </div>
                    </button>
                  );
                })}

                {products.filter(
                  (p) =>
                    p.is_active &&
                    (p.name.toLowerCase().includes(stockInSearchText.toLowerCase()) ||
                      p.code.toLowerCase().includes(stockInSearchText.toLowerCase()))
                ).length === 0 &&
                  stockInSearchText.trim() !== '' && (
                    <div className="p-3 text-center text-xs text-slate-500">
                      <p>No existing product found matching "{stockInSearchText}".</p>
                      {onRequestCreateProduct && (
                        <button
                          type="button"
                          onClick={() => {
                            onRequestCreateProduct(stockInSearchText);
                            onClose();
                          }}
                          className="mt-1.5 px-3 py-1 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer inline-flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Create "{stockInSearchText}" as New Product</span>
                        </button>
                      )}
                    </div>
                  )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <div>
              <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Quantity to Add *</label>
              <input
                ref={qtyInputRef}
                type="number"
                min="1"
                placeholder="Qty"
                value={stockInQty}
                onChange={(e) => setStockInQty(e.target.value)}
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-center font-bold text-slate-900 focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">
                Cost Each ({currency}) *
              </label>
              <input
                type="number"
                min="0"
                placeholder="Cost Each"
                value={stockInCost}
                onChange={(e) => setStockInCost(e.target.value)}
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          {selectedProdObj?.is_phone && (
            <div className="pt-1">
              <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Device IMEI Number</label>
              <input
                type="text"
                placeholder="Enter 15-digit IMEI for this unit"
                value={stockInImei}
                onChange={(e) => setStockInImei(e.target.value)}
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-brand-700 focus:ring-2 focus:ring-brand-500"
              />
            </div>
          )}

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={handleAddStockInItem}
              disabled={!selectedStockInProduct}
              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white rounded-lg text-xs font-bold cursor-pointer"
            >
              + Add Item to Batch
            </button>
          </div>

          {/* List of items in batch */}
          {stockInItems.length > 0 && (
            <div className="pt-2 divide-y divide-slate-200 text-xs">
              {stockInItems.map((item, idx) => {
                const p = products.find((prod) => prod.id === item.productId);
                return (
                  <div key={idx} className="py-1.5 flex justify-between items-center gap-2">
                    <span className="font-semibold text-slate-800">
                      {item.quantity}x {p?.name} {item.imei ? `(IMEI: ${item.imei})` : ''}
                    </span>
                    <span className="font-bold text-slate-900 flex-1 text-right">
                      {currency} {(item.costPrice * item.quantity).toLocaleString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveStockInItem(idx)}
                      className="p-1 text-red-500 hover:bg-red-50 rounded transition-colors"
                      title="Remove line"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
              <div className="pt-1 text-right font-black text-slate-900">
                Total: {currency} {stockInItems.reduce((s, i) => s + i.costPrice * i.quantity, 0).toLocaleString()}
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={stockInItems.length === 0}
            className="px-5 py-2 bg-brand-600 hover:bg-brand-500 disabled:bg-slate-300 text-white rounded-lg text-xs font-bold shadow-md shadow-brand-600/30"
          >
            Confirm Stock In
          </button>
        </div>
      </form>
    </Modal>
  );
};
