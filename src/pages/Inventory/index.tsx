import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useShop } from '../../context/ShopContext';
import { dataStore } from '../../lib/dataStore';
import { todayLocal } from '../../lib/dates';
import { Product, Category, Supplier } from '../../types/database';
import { 
  Package, Search, Plus, Barcode, AlertTriangle, 
  ArrowDownLeft, Smartphone, Edit2, Trash2,
  ChevronDown, ChevronUp, Sliders, Tag, EyeOff, Eye, X
} from 'lucide-react';
import { Modal } from '../../components/common/Modal';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { useToast } from '../../components/common/Toast';

const PAGE_SIZE = 50;

const PREDEFINED_IPHONE_MODELS = [
  'iPhone 16 Pro Max',
  'iPhone 16 Pro',
  'iPhone 16 Plus',
  'iPhone 16',
  'iPhone 15 Pro Max',
  'iPhone 15 Pro',
  'iPhone 15 Plus',
  'iPhone 15',
  'iPhone 14 Pro Max',
  'iPhone 14 Pro',
  'iPhone 14 Plus',
  'iPhone 14',
  'iPhone 13 Pro Max',
  'iPhone 13 Pro',
  'iPhone 13',
  'iPhone 13 mini',
  'iPhone 12 Pro Max',
  'iPhone 12 Pro',
  'iPhone 12',
  'iPhone 12 mini',
  'iPhone 11 Pro Max',
  'iPhone 11 Pro',
  'iPhone 11',
  'iPhone XS Max',
  'iPhone XS',
  'iPhone XR',
  'iPhone X',
  'iPhone SE (3rd Gen)',
  'iPhone SE (2nd Gen)',
];

// Normalize long legacy names like "iPhone 16 Pro 256GB Desert Titanium (Brand New)" -> "iPhone 16 Pro"
function getCleanPhoneModelName(rawName: string): string {
  const trimmed = rawName.trim();
  const lower = trimmed.toLowerCase();
  // PREDEFINED_IPHONE_MODELS is ordered longest/most-specific first (e.g. 16 Pro Max -> 16 Pro -> 16)
  for (const model of PREDEFINED_IPHONE_MODELS) {
    const mLower = model.toLowerCase();
    if (lower === mLower || lower.startsWith(mLower + ' ') || lower.startsWith(mLower + '(')) {
      return model;
    }
  }
  return trimmed
    .replace(/\s*\((brand\s*new|used|trade-in)[^)]*\)/gi, '')
    .trim();
}

// ─── Code128 barcode SVG inline generator (no npm) ─────────────────────────
const CODE128_CHARSETS: Record<string, number[]> = {};
const CODE128_PATTERNS = [
  '11011001100','11001101100','11001100110','10010011000','10010001100',
  '10001001100','10011001000','10011000100','10001100100','11001001000',
  '11001000100','11000100100','10110011100','10011011100','10011001110',
  '10111001100','10011101100','10011100110','11001110010','11001011100',
  '11001001110','11011100100','11001110100','11101101110','11101001100',
  '11100101100','11100100110','11101100100','11100110100','11100110010',
  '11011011000','11011000110','11000110110','10100011000','10001011000',
  '10001000110','10110001000','10001101000','10001100010','11010001000',
  '11000101000','11000100010','10110111000','10110001110','10001101110',
  '10111011000','10111000110','10001110110','11101110110','11010001110',
  '11000101110','11011101000','11011100010','11011101110','11101011000',
  '11101000110','11100010110','11101101000','11101100010','11100011010',
  '11101111010','11001000010','11110001010','10100110000','10100001100',
  '10010110000','10010000110','10000101100','10000100110','10110010000',
  '10110000100','10011010000','10011000010','10000110100','10000110010',
  '11000010010','11001010000','11110111010','11000010100','10001111010',
  '10100111100','10010111100','10010011110','10111100100','10011110100',
  '10011110010','11110100100','11110010100','11110010010','11011011110',
  '11011110110','11110110110','10101111000','10100011110','10001011110',
  '10111101000','10111100010','11110101000','11110100010','10111011110',
  '10111101110','11101011110','11110101110','11010000100','11010010000',
  '11010011100','1100011101011',
];

function encodeCode128B(text: string): string {
  // Start Code B = 104, Stop = 106
  let bars = CODE128_PATTERNS[104]; // start
  let checksum = 104;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i) - 32;
    if (code < 0 || code > 94) continue;
    bars += CODE128_PATTERNS[code];
    checksum += (i + 1) * code;
  }
  bars += CODE128_PATTERNS[checksum % 103];
  bars += '1100011101011'; // stop pattern
  return bars;
}

function BarcodeLabel({ product, currency }: { product: Product; currency: string }) {
  const bars = encodeCode128B(product.code);
  const barWidth = 1.5;
  const height = 32;
  const totalWidth = bars.length * barWidth;
  return (
    <div className="p-4 bg-white border border-slate-200 rounded-xl text-center w-64 print:w-auto print:border-0 print:shadow-none" id="barcode-label-print">
      <div className="text-sm font-black text-slate-900 leading-tight mb-1 truncate">{product.name}</div>
      <div className="text-xs font-mono text-slate-600 mb-2">{product.code}</div>
      <svg viewBox={`0 0 ${totalWidth} ${height}`} width={totalWidth} height={height} className="mx-auto">
        {bars.split('').map((bit, i) =>
          bit === '1' ? (
            <rect key={i} x={i * barWidth} y={0} width={barWidth} height={height} fill="#000" />
          ) : null
        )}
      </svg>
      <div className="text-xs font-mono text-slate-500 mt-1">{product.code}</div>
      <div className="text-sm font-black text-emerald-700 mt-0.5">{currency} {product.sell_price.toLocaleString()}</div>
    </div>
  );
}

export const InventoryPage: React.FC = () => {
  const { role, isOwner, user } = useAuth();
  const { settings, currency } = useShop();
  const { addToast } = useToast();

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProdIndex, setSelectedProdIndex] = useState(0);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [inventoryTab, setInventoryTab] = useState<'phones' | 'accessories'>('phones');
  const [selectedPhoneGroupKey, setSelectedPhoneGroupKey] = useState<string | null>(null);

  // Dedicated Mobile Phone Intake Modal
  const [showPhoneModal, setShowPhoneModal] = useState(false);
  const [editingPhoneId, setEditingPhoneId] = useState<string | null>(null);
  const [phoneCondition, setPhoneCondition] = useState<'used' | 'brand_new'>('used');
  const [phoneModel, setPhoneModel] = useState('');
  const [phoneImei, setPhoneImei] = useState('');
  const [phoneStorage, setPhoneStorage] = useState('128GB');
  const [phoneColor, setPhoneColor] = useState('');
  const [phoneBatteryHealth, setPhoneBatteryHealth] = useState('');
  const [phoneCostPrice, setPhoneCostPrice] = useState('');
  const [phoneSellPrice, setPhoneSellPrice] = useState('');
  const [phoneWarrantyDays, setPhoneWarrantyDays] = useState('30');
  const [phoneNotes, setPhoneNotes] = useState('');
  const [phoneSupplierId, setPhoneSupplierId] = useState('');
  const [phoneError, setPhoneError] = useState('');

  // Add / Edit Product Modal
  const [showProductModal, setShowProductModal] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [barcode, setBarcode] = useState('');
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [unit, setUnit] = useState('pcs');
  const [quantity, setQuantity] = useState('0');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');
  const [costPrice, setCostPrice] = useState('0');
  const [sellPrice, setSellPrice] = useState('0');
  const [supplierId, setSupplierId] = useState('');
  const [isPhone, setIsPhone] = useState(false);
  const [imei, setImei] = useState('');
  const [warrantyDays, setWarrantyDays] = useState('0');
  const [notes, setNotes] = useState('');
  const [codeError, setCodeError] = useState('');

  // Stock In / Purchase Entry Modal
  const [showStockInModal, setShowStockInModal] = useState(false);
  const [purchaseSupplierId, setPurchaseSupplierId] = useState('');
  const [purchasePaymentType, setPurchasePaymentType] = useState<'cash' | 'credit'>('cash');
  const [purchaseDueDate, setPurchaseDueDate] = useState('');
  const [stockInItems, setStockInItems] = useState<
    Array<{ productId: string; quantity: number; costPrice: number; sellPrice: number; imei?: string }>
  >([]);
  const [selectedStockInProduct, setSelectedStockInProduct] = useState('');
  const [stockInSearchText, setStockInSearchText] = useState('');
  const [showStockInDropdown, setShowStockInDropdown] = useState(false);
  const [stockInQty, setStockInQty] = useState('1');
  const [stockInCost, setStockInCost] = useState('');
  const [stockInSell, setStockInSell] = useState('');
  const [stockInImei, setStockInImei] = useState('');

  // Stock Adjust Modal
  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [adjustProductId, setAdjustProductId] = useState('');
  const [adjustSearchQuery, setAdjustSearchQuery] = useState('');
  const [adjustQty, setAdjustQty] = useState('0');
  const [adjustReason, setAdjustReason] = useState<'damage' | 'recount' | 'return' | 'loss'>('recount');
  const [adjustNotes, setAdjustNotes] = useState('');
  const [showAdjustLog, setShowAdjustLog] = useState(false);

  // Soft delete confirm
  const [deactivateTarget, setDeactivateTarget] = useState<Product | null>(null);
  const [showDeactivateConfirm, setShowDeactivateConfirm] = useState(false);

  // Barcode label print modal
  const [labelProduct, setLabelProduct] = useState<Product | null>(null);
  const [showLabelModal, setShowLabelModal] = useState(false);

  // Sequence counter for collision-safe codes
  const seqRef = useRef(Math.floor(Math.random() * 99));

  useEffect(() => {
    const update = () => {
      setProducts(dataStore.getProducts(role));
      setCategories(dataStore.categories);
      setSuppliers(dataStore.suppliers);
    };
    update();
    const unsub = dataStore.subscribe(update);
    return unsub;
  }, [role]);

  useEffect(() => { setCurrentPage(1); }, [searchQuery, categoryFilter, onlyLowStock, showInactive]);

  const generateCode = useCallback(() => {
    seqRef.current = (seqRef.current + 1) % 100;
    return `PRD-${Date.now().toString().slice(-6)}-${String(seqRef.current).padStart(2, '0')}`;
  }, []);

  const openAddModal = () => {
    setEditingProductId(null);
    setCode(generateCode());
    setBarcode('');
    setName('');
    setCategoryId(categories[0]?.id || '');
    setUnit('pcs');
    setQuantity('10');
    setLowStockThreshold('5');
    setCostPrice('0');
    setSellPrice('0');
    setSupplierId('');
    setIsPhone(false);
    setImei('');
    setWarrantyDays('0');
    setNotes('');
    setCodeError('');
    setShowProductModal(true);
  };

  // Dedicated Phone Intake (Used & Brand New)
  const openAddPhoneModal = (condition: 'used' | 'brand_new' = 'used', prefillModel = '') => {
    setEditingPhoneId(null);
    setPhoneCondition(condition);
    setPhoneModel(prefillModel);
    setPhoneImei('');
    setPhoneStorage('128GB');
    setPhoneColor('');
    setPhoneBatteryHealth(condition === 'brand_new' ? '100%' : '');
    setPhoneCostPrice('');
    setPhoneSellPrice('');
    setPhoneWarrantyDays(condition === 'used' ? '30' : '365');
    setPhoneNotes('');
    setPhoneSupplierId('');
    setPhoneError('');
    setShowPhoneModal(true);
  };

  const openEditPhoneModal = (p: Product) => {
    setEditingPhoneId(p.id);
    setPhoneCondition(p.phone_condition || 'used');
    setPhoneModel(p.name);
    setPhoneImei(p.imei || '');
    setPhoneStorage(p.storage_capacity || '128GB');
    setPhoneColor(p.phone_color || '');
    setPhoneBatteryHealth(p.battery_health || (p.phone_condition === 'brand_new' ? '100%' : ''));
    setPhoneCostPrice(p.cost_price.toString());
    setPhoneSellPrice(p.sell_price.toString());
    setPhoneWarrantyDays(p.warranty_days.toString());
    setPhoneNotes(p.notes || '');
    setPhoneSupplierId(p.supplier_id || '');
    setPhoneError('');
    setShowPhoneModal(true);
  };

  const savePhoneUnit = (keepOpenForNext: boolean) => {
    setPhoneError('');

    if (!phoneModel.trim()) {
      setPhoneError('Phone model / name is required.');
      return;
    }
    const cleanImei = phoneImei.trim();
    if (!cleanImei) {
      setPhoneError('IMEI number is required for phones.');
      return;
    }
    if (cleanImei.length < 8) {
      setPhoneError('Please enter a valid IMEI number (typically 15 digits).');
      return;
    }

    // Check duplicate IMEI
    const duplicateImei = dataStore.products.find((p) => {
      if (editingPhoneId && p.id === editingPhoneId) return false;
      return p.imei && p.imei.toLowerCase() === cleanImei.toLowerCase();
    });
    if (duplicateImei) {
      setPhoneError(`IMEI "${cleanImei}" is already assigned to "${duplicateImei.name}". Each phone must have a unique IMEI.`);
      return;
    }

    const sup = suppliers.find((s) => s.id === phoneSupplierId);
    const existingCode = editingPhoneId ? products.find((p) => p.id === editingPhoneId)?.code : undefined;
    seqRef.current = (seqRef.current + 1) % 100;
    const phoneCode = existingCode || `PH-${phoneCondition === 'used' ? 'USD' : 'NEW'}-${Date.now().toString().slice(-5)}-${String(seqRef.current).padStart(2, '0')}`;

    const rawBh = phoneBatteryHealth.trim();
    const formattedBh = rawBh
      ? (rawBh.endsWith('%') ? rawBh : `${rawBh}%`)
      : (phoneCondition === 'brand_new' ? '100%' : undefined);

    const phonePayload = {
      code: phoneCode,
      name: phoneModel.trim(),
      category_name: phoneCondition === 'used' ? 'Used Phones' : 'Brand New Phones',
      unit: 'pcs',
      quantity: 1,
      low_stock_threshold: 1,
      cost_price: parseFloat(phoneCostPrice) || 0,
      sell_price: parseFloat(phoneSellPrice) || 0,
      supplier_id: phoneSupplierId || undefined,
      supplier_name: sup?.name,
      is_phone: true,
      phone_condition: phoneCondition,
      imei: cleanImei,
      phone_color: phoneColor.trim() || undefined,
      storage_capacity: phoneStorage || undefined,
      battery_health: formattedBh,
      warranty_days: parseInt(phoneWarrantyDays) || (phoneCondition === 'used' ? 30 : 365),
      notes: phoneNotes.trim() || undefined,
      is_active: true,
    };

    if (editingPhoneId) {
      dataStore.updateProduct(editingPhoneId, phonePayload);
      addToast(`${phoneCondition === 'used' ? 'Used' : 'Brand New'} phone updated successfully.`, 'success');
      setShowPhoneModal(false);
    } else {
      dataStore.addProduct(phonePayload);
      addToast(`${phoneCondition === 'used' ? 'Used' : 'Brand New'} phone (${phoneModel.trim()}) added to inventory.`, 'success');
      if (keepOpenForNext) {
        setPhoneImei('');
        setPhoneBatteryHealth(phoneCondition === 'brand_new' ? '100%' : '');
        setPhoneNotes('');
      } else {
        setShowPhoneModal(false);
      }
    }
  };

  const handleSavePhone = (e: React.FormEvent) => {
    e.preventDefault();
    savePhoneUnit(false);
  };

  const openEditModal = (p: Product) => {
    setEditingProductId(p.id);
    setCode(p.code);
    setBarcode(p.barcode || '');
    setName(p.name);
    setCategoryId(p.category_id || '');
    setUnit(p.unit);
    setQuantity(p.quantity.toString());
    setLowStockThreshold(p.low_stock_threshold.toString());
    setCostPrice(p.cost_price.toString());
    setSellPrice(p.sell_price.toString());
    setSupplierId(p.supplier_id || '');
    setIsPhone(p.is_phone);
    setImei(p.imei || '');
    setWarrantyDays(p.warranty_days.toString());
    setNotes(p.notes || '');
    setCodeError('');
    setShowProductModal(true);
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    setCodeError('');

    // Duplicate code/barcode check
    const duplicate = dataStore.products.find((p) => {
      if (editingProductId && p.id === editingProductId) return false;
      if (code && p.code.toLowerCase() === code.toLowerCase()) return true;
      if (barcode && p.barcode && p.barcode.toLowerCase() === barcode.toLowerCase()) return true;
      return false;
    });
    if (duplicate) {
      setCodeError(`Code or barcode already used by: ${duplicate.name}`);
      return;
    }

    if (!name.trim()) { addToast('Item name is required.', 'error'); return; }
    if (!code.trim()) { addToast('Item code is required.', 'error'); return; }

    const cat = categories.find((c) => c.id === categoryId);
    const sup = suppliers.find((s) => s.id === supplierId);

    const productPayload = {
      code: code.trim(),
      barcode: barcode.trim() || undefined,
      name: name.trim(),
      category_id: categoryId || undefined,
      category_name: cat?.name,
      unit,
      quantity: parseInt(quantity) || 0,
      low_stock_threshold: parseInt(lowStockThreshold) || 5,
      cost_price: parseFloat(costPrice) || 0,
      sell_price: parseFloat(sellPrice) || 0,
      supplier_id: supplierId || undefined,
      supplier_name: sup?.name,
      is_phone: isPhone,
      imei: isPhone ? imei : undefined,
      warranty_days: parseInt(warrantyDays) || 0,
      notes: notes || undefined,
      is_active: true,
    };

    if (editingProductId) {
      dataStore.updateProduct(editingProductId, productPayload);
      addToast('Product updated successfully.', 'success');
    } else {
      dataStore.addProduct(productPayload);
      addToast('Product added to inventory.', 'success');
    }
    setShowProductModal(false);
  };

  const handleDeactivateConfirm = useCallback(() => {
    if (!deactivateTarget) return;
    dataStore.deactivateProduct(deactivateTarget.id);
    addToast(`"${deactivateTarget.name}" marked as inactive.`, 'warning');
    setShowDeactivateConfirm(false);
    setDeactivateTarget(null);
  }, [deactivateTarget, addToast]);

  // Stock In item addition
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

  const handleSaveStockIn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!purchaseSupplierId || stockInItems.length === 0) {
      addToast('Please select supplier and add at least one item.', 'error');
      return;
    }

    dataStore.recordStockIn(
      purchaseSupplierId,
      purchasePaymentType,
      purchasePaymentType === 'credit' ? purchaseDueDate : undefined,
      stockInItems
    );

    addToast('Stock-in batch recorded successfully.', 'success');
    setShowStockInModal(false);
    setStockInItems([]);
    setPurchaseSupplierId('');
  };

  // Stock Adjust
  const handleSaveAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = parseInt(adjustQty);
    if (!adjustProductId || isNaN(qty) || qty === 0) {
      addToast('Select a product and enter a non-zero adjustment.', 'error');
      return;
    }
    dataStore.addStockAdjustment(adjustProductId, qty, adjustReason, adjustNotes || undefined, user?.full_name);
    addToast(`Stock adjusted by ${qty > 0 ? '+' : ''}${qty}.`, 'success');
    setShowAdjustModal(false);
    setAdjustQty('0');
    setAdjustNotes('');
    setAdjustProductId('');
  };

  // Barcode label print
  const handlePrintLabel = async () => {
    if (!labelProduct) return;
    const labelEl = document.getElementById('barcode-label-print-target');
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8"/>
        <title>Barcode Label - ${labelProduct.name}</title>
        <style>
          @page { size: auto; margin: 4mm; }
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; text-align: center; margin: 0; padding: 12px; background: #fff; }
          .label-container { display: inline-block; border: 1px dashed #94a3b8; border-radius: 8px; padding: 12px; }
        </style>
      </head>
      <body>
        <div class="label-container">
          ${labelEl ? labelEl.innerHTML : `<strong>${labelProduct.name}</strong><br/>${labelProduct.code}`}
        </div>
      </body>
      </html>
    `;

    if (window.electronAPI?.printHtml) {
      await window.electronAPI.printHtml({
        html,
        openInBrowser: true,
        defaultName: `Label_${labelProduct.code}`,
      });
    } else {
      window.print();
    }
  };

  // Filter products by tab, search, category, low stock
  const phoneCount = products
    .filter((p) => p.is_phone && (showInactive || p.is_active))
    .reduce((sum, p) => sum + (p.quantity > 0 ? p.quantity : 0), 0);
  const accessoryCount = products.filter((p) => !p.is_phone && (showInactive || p.is_active)).length;

  const filteredProducts = products.filter((p) => {
    if (!showInactive && !p.is_active) return false;

    // Inventory Tab isolation: Phones vs Accessories
    if (inventoryTab === 'phones' && !p.is_phone) return false;
    if (inventoryTab === 'accessories' && p.is_phone) return false;

    const matchesSearch =
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.barcode?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.imei?.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesCat = categoryFilter === 'all' || p.category_id === categoryFilter;
    const matchesLow = !onlyLowStock || p.quantity <= p.low_stock_threshold;
    return matchesSearch && matchesCat && matchesLow;
  });

  // Group Mobile Phones by Model Name + Condition (Used vs Brand New separate rows)
  interface PhoneGroup {
    key: string;
    modelName: string;
    condition: 'used' | 'brand_new';
    units: Product[];
    totalQty: number;
    usedCount: number;
    newCount: number;
    minSell: number;
    maxSell: number;
    minCost: number;
    maxCost: number;
    batteryHealths: string[];
    storages: string[];
  }

  interface PhoneModelEntry {
    modelKey: string;
    modelName: string;
    subRows: PhoneGroup[];
  }

  const phoneModelEntries: PhoneModelEntry[] = React.useMemo(() => {
    if (inventoryTab !== 'phones') return [];
    const modelMap = new Map<string, { modelName: string; brand_new: Product[]; used: Product[] }>();

    for (const p of filteredProducts) {
      const cleanModel = getCleanPhoneModelName(p.name);
      const modelKey = cleanModel.toLowerCase();
      const cond: 'used' | 'brand_new' = p.phone_condition === 'brand_new' ? 'brand_new' : 'used';
      let entry = modelMap.get(modelKey);
      if (!entry) {
        entry = { modelName: cleanModel, brand_new: [], used: [] };
        modelMap.set(modelKey, entry);
      }
      entry[cond].push(p);
    }

    const buildGroup = (modelKey: string, modelName: string, cond: 'used' | 'brand_new', units: Product[]): PhoneGroup => {
      const totalQty = units.reduce((s, u) => s + (u.quantity > 0 ? u.quantity : 0), 0);
      const sellPrices = units.map((u) => u.sell_price);
      const costPrices = units.map((u) => u.cost_price);
      return {
        key: `${modelKey}__${cond}`,
        modelName,
        condition: cond,
        units,
        totalQty,
        usedCount: cond === 'used' ? totalQty : 0,
        newCount: cond === 'brand_new' ? totalQty : 0,
        minSell: sellPrices.length > 0 ? Math.min(...sellPrices) : 0,
        maxSell: sellPrices.length > 0 ? Math.max(...sellPrices) : 0,
        minCost: costPrices.length > 0 ? Math.min(...costPrices) : 0,
        maxCost: costPrices.length > 0 ? Math.max(...costPrices) : 0,
        batteryHealths: Array.from(new Set(units.map((u) => u.battery_health).filter(Boolean) as string[])),
        storages: Array.from(new Set(units.map((u) => u.storage_capacity).filter(Boolean) as string[])),
      };
    };

    const entries: PhoneModelEntry[] = [];
    const isSearching = searchQuery.trim().length > 0;
    for (const [modelKey, entry] of modelMap.entries()) {
      const subRows: PhoneGroup[] = [];
      if (!isSearching || entry.brand_new.length > 0) {
        subRows.push(buildGroup(modelKey, entry.modelName, 'brand_new', entry.brand_new));
      }
      if (!isSearching || entry.used.length > 0) {
        subRows.push(buildGroup(modelKey, entry.modelName, 'used', entry.used));
      }
      if (subRows.length > 0) {
        entries.push({ modelKey, modelName: entry.modelName, subRows });
      }
    }
    return entries;
  }, [filteredProducts, inventoryTab, searchQuery]);

  const groupedPhoneModels: PhoneGroup[] = React.useMemo(
    () => phoneModelEntries.flatMap((e) => e.subRows),
    [phoneModelEntries]
  );

  const selectedGroupUnits = React.useMemo(() => {
    if (!selectedPhoneGroupKey) return [];
    const [modelKey, condKey] = selectedPhoneGroupKey.split('__');
    return products.filter((p) => {
      if (!p.is_phone || (!showInactive && !p.is_active)) return false;
      const pCond = p.phone_condition === 'brand_new' ? 'brand_new' : 'used';
      return getCleanPhoneModelName(p.name).toLowerCase() === modelKey && pCond === condKey;
    });
  }, [products, selectedPhoneGroupKey, showInactive]);

  // Pagination (paginate by Phone Model so Brand New + Used rows stay together)
  const activeListCount = inventoryTab === 'phones' ? phoneModelEntries.length : filteredProducts.length;
  const totalPages = Math.max(1, Math.ceil(activeListCount / PAGE_SIZE));
  const paginated = filteredProducts.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const paginatedPhoneModels = phoneModelEntries.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const paginatedPhoneGroups = paginatedPhoneModels.flatMap((e) => e.subRows);

  const adjustLog = [...dataStore.stockAdjustments].slice(0, 50);

  return (
    <div className="flex-1 flex flex-col p-6 overflow-hidden bg-slate-100">
      {/* Header */}
      <div className="flex items-center justify-between pb-5 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-black text-slate-800 flex items-center gap-2.5">
            <Package className="w-6 h-6 text-brand-600" />
            <span>Stock &amp; Inventory Management</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Accessories, Repair Parts &amp; Phones — barcode lookup
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {products.filter(p => p.quantity <= p.low_stock_threshold && p.is_active).length > 0 && (
            <button
              type="button"
              onClick={() => setOnlyLowStock(!onlyLowStock)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-all border cursor-pointer ${
                onlyLowStock
                  ? 'bg-rose-600 border-rose-600 text-white shadow-sm'
                  : 'bg-rose-50 border-rose-300 text-rose-800 hover:bg-rose-100'
              }`}
              title="Click to filter low stock items"
            >
              <AlertTriangle className={`w-3.5 h-3.5 shrink-0 ${onlyLowStock ? 'text-white' : 'text-rose-600'}`} />
              <span>
                Low Stock: {products.filter(p => p.quantity <= p.low_stock_threshold && p.is_active).length}
              </span>
            </button>
          )}

          {inventoryTab === 'phones' ? (
            <button
              onClick={() => openAddPhoneModal('used')}
              className="flex items-center gap-1.5 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold shadow-md shadow-indigo-600/30 transition-all cursor-pointer"
            >
              <Smartphone className="w-4 h-4 stroke-[2.5]" />
              <span>+ Add Phone (New / Used)</span>
            </button>
          ) : (
            <>
              {isOwner && (
                <button
                  onClick={() => {
                    setAdjustProductId('');
                    setAdjustSearchQuery('');
                    setAdjustQty('0');
                    setAdjustReason('recount');
                    setAdjustNotes('');
                    setShowAdjustModal(true);
                  }}
                  className="flex items-center gap-1.5 px-4 py-2.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold shadow transition-all cursor-pointer"
                >
                  <Sliders className="w-4 h-4 stroke-[2.5]" />
                  <span>Adjust Stock</span>
                </button>
              )}

              <button
                onClick={openAddModal}
                className="flex items-center gap-1.5 px-4 py-2.5 bg-brand-600 hover:bg-brand-500 text-white rounded-xl text-xs font-bold shadow-md shadow-brand-600/30 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>+ Add Accessory</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Inventory Navigation Tabs */}
      <div className="flex items-center gap-2 mt-4 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => { setInventoryTab('phones'); setCurrentPage(1); }}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
            inventoryTab === 'phones'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
              : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200'
          }`}
        >
          <Smartphone className="w-4 h-4" />
          <span>Mobile Phones (Used &amp; Brand New)</span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
            inventoryTab === 'phones' ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-700'
          }`}>
            {phoneCount} Units
          </span>
        </button>

        <button
          type="button"
          onClick={() => { setInventoryTab('accessories'); setCurrentPage(1); }}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
            inventoryTab === 'accessories'
              ? 'bg-brand-600 text-white shadow-md shadow-brand-600/30'
              : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>Accessories &amp; General Goods</span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
            inventoryTab === 'accessories' ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-700'
          }`}>
            {accessoryCount}
          </span>
        </button>
      </div>

      {/* Search & Filters Bar */}
      <div className="flex items-center justify-between gap-4 my-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search by Barcode, Item Code, Name, IMEI... (Use ↑ ↓ & Enter)"
            value={searchQuery}
            onChange={(e) => { 
              setSearchQuery(e.target.value); 
              setCurrentPage(1); 
              setSelectedProdIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                const maxIdx = inventoryTab === 'phones' ? paginatedPhoneGroups.length - 1 : paginated.length - 1;
                setSelectedProdIndex((prev) => Math.min(Math.max(0, maxIdx), prev + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedProdIndex((prev) => Math.max(0, prev - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                if (inventoryTab === 'phones') {
                  const targetGroup = paginatedPhoneGroups[selectedProdIndex];
                  if (targetGroup) {
                    setSelectedPhoneGroupKey(targetGroup.key);
                  }
                } else if (paginated.length > 0 && paginated[selectedProdIndex]) {
                  openEditModal(paginated[selectedProdIndex]);
                }
              }
            }}
            className="w-full pl-9 pr-4 py-2 bg-white rounded-xl border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-500 shadow-sm"
          />
        </div>

        <div className="flex items-center gap-3">
          {/* Show Inactive toggle */}
          <button
            onClick={() => setShowInactive(!showInactive)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
              showInactive
                ? 'bg-slate-200 border-slate-400 text-slate-700'
                : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
            }`}
          >
            {showInactive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{showInactive ? 'Hide Inactive' : 'Show Inactive'}</span>
          </button>

          {/* Category Filter (for Accessories) */}
          {inventoryTab === 'accessories' && (
            <select
              value={categoryFilter}
              onChange={(e) => { setCategoryFilter(e.target.value); setCurrentPage(1); }}
              className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500 shadow-sm cursor-pointer"
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Count */}
      <div className="flex items-center justify-between mb-2 text-xs text-slate-500 font-medium">
        <span>
          {inventoryTab === 'phones'
            ? `${phoneModelEntries.length} phone model${phoneModelEntries.length !== 1 ? 's' : ''} • ${groupedPhoneModels.reduce((s, g) => s + g.totalQty, 0)} unit(s) in stock (Click any row to view unit-by-unit IMEI, Battery Health & Prices)`
            : `${filteredProducts.length} accessory item${filteredProducts.length !== 1 ? 's' : ''}`}
        </span>
        {totalPages > 1 && <span>Page {currentPage} of {totalPages}</span>}
      </div>

      {/* Inventory Table */}
      <div className="flex-1 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
        <div className="overflow-y-auto flex-1">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 font-bold z-10">
              <tr>
                {inventoryTab === 'phones' ? (
                  <>
                    <th className="py-3 px-4">Phone Model (Click to View Units)</th>
                    <th className="py-3 px-4 text-center">Condition</th>
                    <th className="py-3 px-4 text-center">Total Units</th>
                    {isOwner && <th className="py-3 px-4 text-right">Cost Range</th>}
                    <th className="py-3 px-4 text-right">Selling Price</th>
                    <th className="py-3 px-4 text-center">View Units</th>
                  </>
                ) : (
                  <>
                    <th className="py-3 px-4">Code / Barcode</th>
                    <th className="py-3 px-4">Product Name</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-center">In Stock</th>
                    {isOwner && <th className="py-3 px-4 text-right">Cost Price</th>}
                    <th className="py-3 px-4 text-right">Sell Price</th>
                    {isOwner && <th className="py-3 px-4 text-right">Est. Margin</th>}
                    <th className="py-3 px-4 text-center">Actions</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {inventoryTab === 'phones' ? (
                paginatedPhoneModels.length === 0 ? (
                  <tr>
                    <td colSpan={isOwner ? 6 : 5} className="py-16 text-center text-slate-400 text-sm">
                      No mobile phones found in inventory. Click &quot;+ Add Phone (New / Used)&quot; above to add one.
                    </td>
                  </tr>
                ) : (
                  paginatedPhoneModels.flatMap((entry) =>
                    entry.subRows.map((group, subIdx) => {
                      const isLastSubRow = subIdx === entry.subRows.length - 1;
                      const priceText =
                        group.units.length === 0
                          ? '—'
                          : group.minSell === group.maxSell
                          ? `${currency} ${group.minSell.toLocaleString()}`
                          : `${currency} ${group.minSell.toLocaleString()} – ${currency} ${group.maxSell.toLocaleString()}`;
                      const costText =
                        group.units.length === 0
                          ? '—'
                          : group.minCost === group.maxCost
                          ? `${currency} ${group.minCost.toLocaleString()}`
                          : `${currency} ${group.minCost.toLocaleString()} – ${currency} ${group.maxCost.toLocaleString()}`;

                      return (
                        <tr
                          key={group.key}
                          onClick={() => setSelectedPhoneGroupKey(group.key)}
                          className={`transition-colors cursor-pointer hover:bg-indigo-50/50 ${
                            isLastSubRow ? 'border-b-2 border-b-slate-200' : ''
                          }`}
                        >
                          {/* Merged Phone Model Cell across Brand New & Used sub-rows */}
                          {subIdx === 0 && (
                            <td
                              rowSpan={entry.subRows.length}
                              onClick={(e) => {
                                e.stopPropagation();
                                const preferred = entry.subRows.find((r) => r.totalQty > 0) || entry.subRows[0];
                                if (preferred) setSelectedPhoneGroupKey(preferred.key);
                              }}
                              className="py-3.5 px-4 align-middle bg-white border-r border-slate-100 border-b-2 border-b-slate-200"
                            >
                              <div className="font-black text-slate-900 text-sm flex items-center gap-2">
                                <Smartphone className="w-4 h-4 text-indigo-600 shrink-0" />
                                <span>{entry.modelName}</span>
                              </div>
                            </td>
                          )}

                          {/* Condition Column (Brand New or Used) */}
                          <td className="py-3 px-4 text-center">
                            {group.condition === 'brand_new' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200">
                                ✨ Brand New
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-amber-100 text-amber-800 border border-amber-200">
                                📱 Used
                              </span>
                            )}
                          </td>

                          {/* Total Units */}
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`inline-flex items-center gap-1 font-black px-3 py-1 rounded-full text-xs ${
                                group.totalQty === 0
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-indigo-100 text-indigo-900 border border-indigo-200'
                              }`}
                            >
                              {group.totalQty} {group.totalQty === 1 ? 'Unit' : 'Units'}
                            </span>
                          </td>

                          {/* Cost Range (Owner Only) */}
                          {isOwner && (
                            <td className="py-3 px-4 text-right font-medium text-slate-500">
                              {costText}
                            </td>
                          )}

                          {/* Selling Price Range */}
                          <td className="py-3 px-4 text-right font-black text-slate-900 text-xs sm:text-sm">
                            {priceText}
                          </td>

                          {/* View Units Button */}
                          <td className="py-3 px-4 text-center">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedPhoneGroupKey(group.key);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-[11px] font-bold shadow-xs transition-all cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>View Units</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )
                )
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={isOwner ? 8 : 6} className="py-16 text-center text-slate-400 text-sm">
                    No accessory items found in inventory.
                  </td>
                </tr>
              ) : (
                paginated.map((p, idx) => {
                  const isLow = p.quantity <= p.low_stock_threshold;
                  const margin = p.sell_price - p.cost_price;
                  const marginPct = p.sell_price > 0 ? Math.round((margin / p.sell_price) * 100) : 0;
                  const isSelected = searchQuery.trim().length > 0 && idx === selectedProdIndex;
                  return (
                    <tr
                      key={p.id}
                      className={`transition-colors ${
                        isSelected
                          ? 'bg-brand-50 border-l-4 border-l-brand-600 font-medium'
                          : 'hover:bg-slate-50/80'
                      } ${!p.is_active ? 'opacity-50' : ''}`}
                    >
                      {/* Code & Barcode */}
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{p.code}</div>
                        {p.barcode && (
                          <div className="flex items-center gap-1 font-mono text-[11px] text-slate-500 mt-0.5">
                            <Barcode className="w-3 h-3 text-slate-400" />
                            <span>{p.barcode}</span>
                          </div>
                        )}
                        {!p.is_active && (
                          <span className="text-[11px] text-rose-600 font-bold bg-rose-50 px-1 rounded">INACTIVE</span>
                        )}
                      </td>

                      {/* Name */}
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-800">{p.name}</div>
                        {p.is_phone && p.imei && (
                          <div className="text-[11px] text-indigo-700 font-mono font-medium">
                            IMEI: {p.imei}
                          </div>
                        )}
                      </td>

                      {/* Category */}
                      <td className="py-3 px-4">
                        <span className="text-[11px] font-medium bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                          {p.category_name || 'General'}
                        </span>
                      </td>

                      {/* Quantity */}
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-flex items-center gap-1 font-bold px-2 py-0.5 rounded text-xs ${
                            p.quantity === 0
                              ? 'bg-red-100 text-red-700'
                              : isLow
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {isLow && <AlertTriangle className="w-3 h-3 text-amber-600" />}
                          {p.quantity} {p.unit}
                        </span>
                      </td>

                      {/* Cost Price (Owner Only) */}
                      {isOwner && (
                        <td className="py-3 px-4 text-right font-medium text-slate-500">
                          {currency} {p.cost_price.toLocaleString()}
                        </td>
                      )}

                      {/* Sell Price */}
                      <td className="py-3 px-4 text-right font-extrabold text-slate-900">
                        {currency} {p.sell_price.toLocaleString()}
                      </td>

                      {/* Margin (Owner Only) */}
                      {isOwner && (
                        <td className="py-3 px-4 text-right">
                          <span className="text-emerald-700 font-bold">
                            +{currency} {margin.toLocaleString()}
                          </span>
                          <span className="text-[11px] text-slate-400 block">({marginPct}%)</span>
                        </td>
                      )}

                      {/* Actions */}
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => { setLabelProduct(p); setShowLabelModal(true); }}
                            className="p-1.5 text-slate-500 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-colors cursor-pointer"
                            title="Print Barcode Label"
                          >
                            <Tag className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              if (p.is_phone) openEditPhoneModal(p);
                              else openEditModal(p);
                            }}
                            className="p-1.5 text-slate-500 hover:text-brand-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                            title="Edit Item"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {isOwner && p.is_active && (
                            <button
                              onClick={() => { setDeactivateTarget(p); setShowDeactivateConfirm(true); }}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                              title="Deactivate Item (Soft Delete)"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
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
          <div className="border-t border-slate-100 px-4 py-3 flex items-center justify-center gap-2 bg-slate-50">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-colors"
            >
              ← Prev
            </button>
            <span className="text-xs font-medium text-slate-600">{currentPage} / {totalPages}</span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-colors"
            >
              Next →
            </button>
          </div>
        )}
      </div>

      {/* ─── ADD / EDIT PRODUCT MODAL ─────────────────────────────── */}
      <Modal
        isOpen={showProductModal}
        onClose={() => setShowProductModal(false)}
        title={editingProductId ? 'Edit Inventory Item' : 'Add New Inventory Item'}
        subtitle="Manage product barcodes, cost & sell pricing, and low-stock alerts"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveProduct} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Item Code *
              </label>
              <input
                type="text"
                required
                value={code}
                onChange={(e) => { setCode(e.target.value); setCodeError(''); }}
                placeholder="e.g. PRD-123456-01"
                className={`w-full px-3 py-2 border rounded-lg text-xs font-bold focus:ring-2 focus:ring-brand-500 ${codeError ? 'border-red-400 bg-red-50' : 'border-slate-300'}`}
              />
              {codeError && <p className="text-[11px] text-red-600 mt-1">{codeError}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Barcode / Scanner EAN (Optional)
              </label>
              <input
                type="text"
                value={barcode}
                onChange={(e) => { setBarcode(e.target.value); setCodeError(''); }}
                placeholder="Scan barcode label..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Item Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. iPhone 13 Clear Magnetic Case"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Category
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-brand-500"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Stock Quantity
              </label>
              <input
                type="number"
                min="0"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Low Stock Alert
              </label>
              <input
                type="number"
                min="1"
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          {/* Pricing Row */}
          <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Cost Price ({currency}) *
              </label>
              <input
                type="number"
                min="0"
                required
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Sell Price ({currency}) *
              </label>
              <input
                type="number"
                min="0"
                required
                value={sellPrice}
                onChange={(e) => setSellPrice(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-extrabold text-emerald-800 focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowProductModal(false)}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-xs font-bold shadow-md shadow-brand-600/30 cursor-pointer"
            >
              Save Item
            </button>
          </div>
        </form>
      </Modal>

      {/* ─── PHONE MODEL UNIT-BY-UNIT DETAILS MODAL ─────────────────────── */}
      <Modal
        isOpen={Boolean(selectedPhoneGroupKey)}
        onClose={() => setSelectedPhoneGroupKey(null)}
        title={`${groupedPhoneModels.find((g) => g.key === selectedPhoneGroupKey)?.modelName || (selectedGroupUnits[0] ? getCleanPhoneModelName(selectedGroupUnits[0].name) : 'Phone Units')} (${selectedPhoneGroupKey?.endsWith('__brand_new') ? 'Brand New' : 'Used'})`}
        subtitle={`Unit-by-unit breakdown: IMEI, Battery Health, Condition & Unit Prices (${selectedGroupUnits.reduce((s, u) => s + (u.quantity > 0 ? u.quantity : 0), 0)} units in stock)`}
        maxWidth="max-w-4xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-indigo-50/70 border border-indigo-200 rounded-xl p-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-black text-indigo-950">
                Total Units: {selectedGroupUnits.reduce((s, u) => s + (u.quantity > 0 ? u.quantity : 0), 0)}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                ✨ Brand New: {selectedGroupUnits.filter(u => u.phone_condition === 'brand_new').reduce((s, u) => s + u.quantity, 0)}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[11px]">
                📱 Used: {selectedGroupUnits.filter(u => u.phone_condition !== 'brand_new').reduce((s, u) => s + u.quantity, 0)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                const condKey = selectedPhoneGroupKey?.endsWith('__brand_new') ? 'brand_new' : 'used';
                const mName =
                  groupedPhoneModels.find((g) => g.key === selectedPhoneGroupKey)?.modelName ||
                  (selectedGroupUnits[0] ? getCleanPhoneModelName(selectedGroupUnits[0].name) : '');
                openAddPhoneModal(condKey, mName);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Another Unit</span>
            </button>
          </div>

          {selectedGroupUnits.length === 0 ? (
            <div className="py-10 text-center text-slate-400 text-xs">
              No units remaining for this model.
            </div>
          ) : (
            <div className="border border-slate-200 rounded-xl overflow-hidden max-h-[55vh] overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                  <tr>
                    <th className="py-2.5 px-3">#</th>
                    <th className="py-2.5 px-3">IMEI Number</th>
                    <th className="py-2.5 px-3 text-center">Condition</th>
                    <th className="py-2.5 px-3">Specs &amp; Notes</th>
                    {isOwner && <th className="py-2.5 px-3 text-right">Cost Price</th>}
                    <th className="py-2.5 px-3 text-right">Selling Price</th>
                    <th className="py-2.5 px-3 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedGroupUnits
                    .flatMap((unit) =>
                      Array.from({ length: Math.max(1, unit.quantity) }, (_, copyIdx) => ({ unit, copyIdx }))
                    )
                    .map(({ unit, copyIdx }, rowIdx) => {
                      const isNew = unit.phone_condition === 'brand_new';
                      const isImeiMatch = searchQuery.trim() && unit.imei?.toLowerCase().includes(searchQuery.trim().toLowerCase());

                      return (
                        <tr
                          key={`${unit.id}-${copyIdx}`}
                          className={`${isImeiMatch ? 'bg-indigo-50/90' : 'hover:bg-slate-50'} ${!unit.is_active ? 'opacity-50' : ''}`}
                        >
                          <td className="py-2.5 px-3 font-mono text-slate-400 font-bold">{rowIdx + 1}</td>
                          <td className="py-2.5 px-3">
                            <span className="font-mono font-black text-indigo-950 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                              {unit.imei || 'No IMEI'}
                            </span>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              {unit.quantity > 1 ? `Unit ${copyIdx + 1} of ${unit.quantity}` : '1 Unit'} • {unit.warranty_days ? `${unit.warranty_days}d Warranty` : 'No Warranty'}
                            </div>
                          </td>
                        <td className="py-2.5 px-3 text-center">
                          {isNew ? (
                            <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800">
                              ✨ Brand New
                            </span>
                          ) : (
                            <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800">
                              📱 Used
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap gap-1 items-center">
                            {unit.storage_capacity && (
                              <span className="text-[10px] font-bold bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded">
                                {unit.storage_capacity}
                              </span>
                            )}
                            {unit.phone_color && (
                              <span className="text-[10px] text-slate-600 font-medium">
                                {unit.phone_color}
                              </span>
                            )}
                            {unit.battery_health && (
                              <span className="text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.5 rounded">
                                🔋 {unit.battery_health}
                              </span>
                            )}
                          </div>
                          {unit.notes && (
                            <div className="text-[10px] text-slate-500 mt-0.5 max-w-[220px] truncate" title={unit.notes}>
                              {unit.notes}
                            </div>
                          )}
                        </td>
                        {isOwner && (
                          <td className="py-2.5 px-3 text-right font-medium text-slate-500">
                            {currency} {unit.cost_price.toLocaleString()}
                          </td>
                        )}
                        <td className="py-2.5 px-3 text-right font-black text-slate-900 text-sm">
                          {currency} {unit.sell_price.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditPhoneModal(unit)}
                              className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg cursor-pointer"
                              title="Edit This Unit"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => { setLabelProduct(unit); setShowLabelModal(true); }}
                              className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg cursor-pointer"
                              title="Print Barcode Label"
                            >
                              <Tag className="w-3.5 h-3.5" />
                            </button>
                            {isOwner && unit.is_active && (
                              <button
                                type="button"
                                onClick={() => { setDeactivateTarget(unit); setShowDeactivateConfirm(true); }}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                title="Deactivate Unit"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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
          )}

          <div className="flex justify-end pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setSelectedPhoneGroupKey(null)}
              className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </Modal>

      {/* ─── DEDICATED MOBILE PHONE INTAKE MODAL (USED & BRAND NEW) ──────── */}
      <Modal
        isOpen={showPhoneModal}
        onClose={() => setShowPhoneModal(false)}
        title={editingPhoneId ? 'Edit Mobile Phone' : 'Add Mobile Phone (Used / Brand New)'}
        subtitle="Mandatory 15-digit IMEI tracking, condition selector & warranty"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSavePhone} className="space-y-4">
          {phoneError && (
            <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl text-xs text-rose-700 font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{phoneError}</span>
            </div>
          )}

          {/* Condition Selector: Used Phone vs Brand New Phone */}
          <div>
            <label className="block text-xs font-black text-slate-700 uppercase mb-1.5">
              Phone Condition *
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setPhoneCondition('used');
                  if (!editingPhoneId) {
                    setPhoneWarrantyDays('30');
                    if (phoneBatteryHealth === '100%') setPhoneBatteryHealth('');
                  }
                }}
                className={`flex items-center justify-center gap-2.5 p-3 rounded-xl border-2 text-xs font-black transition-all cursor-pointer ${
                  phoneCondition === 'used'
                    ? 'border-amber-500 bg-amber-50/80 text-amber-950 shadow-sm'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center ${
                  phoneCondition === 'used' ? 'border-amber-600 bg-amber-600' : 'border-slate-300'
                }`}>
                  {phoneCondition === 'used' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                </div>
                <span>📱 Used Phone</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPhoneCondition('brand_new');
                  if (!editingPhoneId) {
                    setPhoneWarrantyDays('365');
                    setPhoneBatteryHealth('100%');
                  }
                }}
                className={`flex items-center justify-center gap-2.5 p-3 rounded-xl border-2 text-xs font-black transition-all cursor-pointer ${
                  phoneCondition === 'brand_new'
                    ? 'border-emerald-500 bg-emerald-50/80 text-emerald-950 shadow-sm'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center ${
                  phoneCondition === 'brand_new' ? 'border-emerald-600 bg-emerald-600' : 'border-slate-300'
                }`}>
                  {phoneCondition === 'brand_new' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                </div>
                <span>✨ Brand New Phone</span>
              </button>
            </div>
          </div>

          {/* Model Name & IMEI */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Phone Model / Name *
              </label>
              <select
                value={PREDEFINED_IPHONE_MODELS.includes(phoneModel) ? phoneModel : '__custom__'}
                onChange={(e) => {
                  if (e.target.value !== '__custom__') {
                    setPhoneModel(e.target.value);
                  } else {
                    setPhoneModel('');
                  }
                }}
                className="w-full px-3 py-2 mb-1.5 bg-indigo-50/40 border border-indigo-200 rounded-lg text-xs font-bold text-indigo-950 focus:ring-2 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="__custom__">-- Select Predefined iPhone Model (or Type Custom) --</option>
                {PREDEFINED_IPHONE_MODELS.map((m) => (
                  <option key={m} value={m}>
                    📱 {m}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="Or type custom model (e.g. Samsung S24 Ultra)"
                value={phoneModel}
                onChange={(e) => setPhoneModel(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-black text-indigo-900 uppercase mb-1 flex items-center justify-between">
                <span>15-Digit IMEI Number *</span>
                <span className="text-[10px] text-indigo-600 lowercase font-medium">mandatory for phones</span>
              </label>
              <input
                type="text"
                required
                placeholder="358912345678901"
                value={phoneImei}
                onChange={(e) => setPhoneImei(e.target.value.replace(/[^0-9]/g, '').slice(0, 16))}
                className="w-full px-3 py-2 border-2 border-indigo-300 bg-indigo-50/30 rounded-lg text-xs font-mono font-bold text-indigo-950 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Storage Capacity, Color & Battery Health */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Storage Capacity
              </label>
              <select
                value={phoneStorage}
                onChange={(e) => setPhoneStorage(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-brand-500"
              >
                <option value="64GB">64GB</option>
                <option value="128GB">128GB</option>
                <option value="256GB">256GB</option>
                <option value="512GB">512GB</option>
                <option value="1TB">1TB</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Device Color / Finish
              </label>
              <input
                type="text"
                placeholder="e.g. Midnight, Natural Titanium"
                value={phoneColor}
                onChange={(e) => setPhoneColor(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-black text-emerald-800 uppercase mb-1">
                Battery Health (%)
              </label>
              <input
                type="text"
                placeholder={phoneCondition === 'brand_new' ? '100%' : 'e.g. 89%'}
                value={phoneBatteryHealth}
                onChange={(e) => setPhoneBatteryHealth(e.target.value)}
                className="w-full px-3 py-2 border-2 border-emerald-200 bg-emerald-50/30 rounded-lg text-xs font-bold text-emerald-950 focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Pricing Row */}
          <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Cost Price ({currency})
              </label>
              <input
                type="number"
                min="0"
                value={phoneCostPrice}
                onChange={(e) => setPhoneCostPrice(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Selling Price ({currency}) *
              </label>
              <input
                type="number"
                min="0"
                required
                value={phoneSellPrice}
                onChange={(e) => setPhoneSellPrice(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-extrabold text-emerald-800 focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          {/* Warranty Days & Supplier */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Warranty Period (Days)
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  min="0"
                  value={phoneWarrantyDays}
                  onChange={(e) => setPhoneWarrantyDays(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold focus:ring-2 focus:ring-brand-500"
                />
                <button
                  type="button"
                  onClick={() => setPhoneWarrantyDays('30')}
                  className="px-2.5 py-1 text-[11px] font-bold bg-slate-100 hover:bg-slate-200 rounded border border-slate-300 cursor-pointer"
                >
                  30d
                </button>
                <button
                  type="button"
                  onClick={() => setPhoneWarrantyDays('365')}
                  className="px-2.5 py-1 text-[11px] font-bold bg-slate-100 hover:bg-slate-200 rounded border border-slate-300 cursor-pointer"
                >
                  1y
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Supplier / Source (Optional)
              </label>
              <select
                value={phoneSupplierId}
                onChange={(e) => setPhoneSupplierId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-brand-500"
              >
                <option value="">No Supplier / Customer Trade-in</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Condition Notes / Battery Health / Accessories included
            </label>
            <textarea
              rows={2}
              value={phoneNotes}
              onChange={(e) => setPhoneNotes(e.target.value)}
              placeholder="e.g. Battery health 89%, original display, box & cable included"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-brand-500 resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowPhoneModal(false)}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            {!editingPhoneId && (
              <button
                type="button"
                onClick={() => savePhoneUnit(true)}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold shadow-sm cursor-pointer"
              >
                + Save &amp; Add Another Unit
              </button>
            )}
            <button
              type="submit"
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-black shadow-md shadow-indigo-600/30 cursor-pointer"
            >
              {editingPhoneId ? 'Update Phone' : 'Save Phone to Stock'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ─── STOCK IN / PURCHASE ENTRY MODAL ─────────────────────── */}
      <Modal
        isOpen={showStockInModal}
        onClose={() => setShowStockInModal(false)}
        title="Supplier Stock In (Purchase Entry)"
        subtitle="Restock inventory from suppliers; mark cash or 30-day credit"
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleSaveStockIn} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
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
                    {s.name} {s.credit_balance > 0 ? `(Owed: Rs. ${s.credit_balance})` : ''}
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
                  className={`py-1 text-center rounded text-xs font-bold ${
                    purchasePaymentType === 'cash' ? 'bg-white shadow text-slate-900' : 'text-slate-600'
                  }`}
                >
                  Cash
                </button>
                <button
                  type="button"
                  onClick={() => setPurchasePaymentType('credit')}
                  className={`py-1 text-center rounded text-xs font-bold ${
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
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                Search Item to Add * (Type Name, Code, Barcode or Model)
              </label>
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="e.g. iPhone 13, Charger, Battery, Display, Case..."
                  value={stockInSearchText}
                  onFocus={() => setShowStockInDropdown(true)}
                  onChange={(e) => {
                    setStockInSearchText(e.target.value);
                    setShowStockInDropdown(true);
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
                  {products
                    .filter((p) => p.is_active && (
                      !stockInSearchText.trim() ||
                      p.name.toLowerCase().includes(stockInSearchText.toLowerCase()) ||
                      p.code.toLowerCase().includes(stockInSearchText.toLowerCase()) ||
                      (p.barcode && p.barcode.toLowerCase().includes(stockInSearchText.toLowerCase())) ||
                      (p.imei && p.imei.toLowerCase().includes(stockInSearchText.toLowerCase()))
                    ))
                    .slice(0, 15)
                    .map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setSelectedStockInProduct(p.id);
                          setStockInSearchText(`${p.name} (${p.code})`);
                          setStockInCost(p.cost_price.toString());
                          setStockInSell(p.sell_price.toString());
                          setShowStockInDropdown(false);
                        }}
                        className="w-full px-3 py-2 text-left hover:bg-brand-50 flex items-center justify-between transition-colors group cursor-pointer"
                      >
                        <div>
                          <div className="font-bold text-xs text-slate-800 group-hover:text-brand-700">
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
                    ))}

                  {products.filter((p) => p.is_active && (
                    p.name.toLowerCase().includes(stockInSearchText.toLowerCase()) ||
                    p.code.toLowerCase().includes(stockInSearchText.toLowerCase())
                  )).length === 0 && stockInSearchText.trim() !== '' && (
                    <div className="p-3 text-center text-xs text-slate-500">
                      <p>No existing product found matching "{stockInSearchText}".</p>
                      <button
                        type="button"
                        onClick={() => {
                          setShowStockInModal(false);
                          setName(stockInSearchText);
                          openAddModal();
                        }}
                        className="mt-1.5 px-3 py-1 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Create "{stockInSearchText}" as New Product</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <div>
                <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Quantity to Add *</label>
                <input
                  type="number"
                  min="1"
                  placeholder="Qty"
                  value={stockInQty}
                  onChange={(e) => setStockInQty(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-center font-bold text-slate-900 focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Cost Each ({currency}) *</label>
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

            {products.find(p => p.id === selectedStockInProduct)?.is_phone && (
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
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white rounded-lg text-xs font-bold"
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
                        {item.quantity}x {p?.name}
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
              onClick={() => setShowStockInModal(false)}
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

      {/* ─── STOCK ADJUST MODAL ───────────────────────────────────── */}
      <Modal
        isOpen={showAdjustModal}
        onClose={() => setShowAdjustModal(false)}
        title="Adjust Stock"
        subtitle="Correct inventory for damage, recount, return, or loss"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSaveAdjust} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Product * (Search &amp; Select)
            </label>
            <div className="relative mb-2">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search product by name, code, or barcode..."
                value={adjustSearchQuery}
                onChange={(e) => setAdjustSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
              />
            </div>

            {(() => {
              const q = adjustSearchQuery.trim().toLowerCase();
              const activeProds = products.filter((p) => p.is_active);
              const matchedProds = q
                ? activeProds.filter(
                    (p) =>
                      p.name.toLowerCase().includes(q) ||
                      p.code.toLowerCase().includes(q) ||
                      (p.barcode && p.barcode.toLowerCase().includes(q)) ||
                      (p.imei && p.imei.toLowerCase().includes(q))
                  )
                : [];
              const selectedProd = activeProds.find((p) => p.id === adjustProductId);

              return (
                <>
                  {selectedProd && (
                    <div className="mb-2 px-3 py-2 bg-purple-50 border border-purple-200 rounded-lg flex items-center justify-between text-xs">
                      <div>
                        <span className="font-black text-purple-950">{selectedProd.name}</span>
                        <span className="text-purple-700 font-mono text-[11px] ml-2">({selectedProd.code})</span>
                      </div>
                      <span className="font-bold text-purple-900 bg-purple-100 px-2 py-0.5 rounded">
                        Current Stock: {selectedProd.quantity}
                      </span>
                    </div>
                  )}

                  {q.length > 0 && (
                    <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 bg-white shadow-md">
                      {matchedProds.length === 0 ? (
                        <div className="py-4 text-center text-xs text-slate-400">
                          No matching products found.
                        </div>
                      ) : (
                        matchedProds.slice(0, 50).map((p) => {
                          const isPicked = p.id === adjustProductId;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setAdjustProductId(p.id);
                                setAdjustSearchQuery('');
                              }}
                              className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between transition-colors cursor-pointer ${
                                isPicked
                                  ? 'bg-purple-600 text-white font-bold'
                                  : 'hover:bg-slate-50 text-slate-800'
                              }`}
                            >
                              <div className="truncate pr-2">
                                <span className="font-bold">{p.name}</span>
                                <span className={`ml-2 font-mono text-[10px] ${isPicked ? 'text-purple-100' : 'text-slate-400'}`}>
                                  {p.code}{p.imei ? ` • ${p.imei}` : ''}
                                </span>
                              </div>
                              <span className={`shrink-0 text-[11px] font-bold px-2 py-0.5 rounded ${
                                isPicked ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                              }`}>
                                Stock: {p.quantity}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </>
              );
            })()}
          </div>

          <div className="grid grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1 whitespace-nowrap">
                Adjustment Qty (+/-) *
              </label>
              <input
                type="number"
                value={adjustQty}
                onChange={(e) => setAdjustQty(e.target.value)}
                placeholder="e.g. -2 or +5"
                className="w-full h-[36px] px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1 whitespace-nowrap">
                Reason *
              </label>
              <select
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value as typeof adjustReason)}
                className="w-full h-[36px] px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-brand-500"
              >
                <option value="recount">Recount / Correction</option>
                <option value="return">Customer Return</option>
                <option value="damage">Damage / Write-off</option>
                <option value="loss">Loss / Theft</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Notes (Optional)
            </label>
            <textarea
              value={adjustNotes}
              onChange={(e) => setAdjustNotes(e.target.value)}
              rows={2}
              placeholder="e.g. Broken screen protector, Supplier returned 3 units..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-brand-500 resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowAdjustModal(false)}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-lg text-xs font-bold"
            >
              Apply Adjustment
            </button>
          </div>
        </form>

        {/* Adjustment log */}
        <div className="mt-4 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={() => setShowAdjustLog(!showAdjustLog)}
            className="flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 transition-colors"
          >
            {showAdjustLog ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            Adjustment Log ({adjustLog.length})
          </button>
          {showAdjustLog && (
            <div className="mt-2 space-y-1 max-h-48 overflow-y-auto">
              {adjustLog.length === 0 ? (
                <p className="text-xs text-slate-400">No adjustments recorded yet.</p>
              ) : (
                adjustLog.map((log) => (
                  <div key={log.id} className="flex justify-between items-start text-xs py-1 border-b border-slate-100">
                    <div>
                      <span className="font-semibold text-slate-800">{log.product_name}</span>
                      <span className={`ml-2 font-black ${log.adjustment_qty > 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                        {log.adjustment_qty > 0 ? '+' : ''}{log.adjustment_qty}
                      </span>
                      <span className="ml-1 text-slate-500">({log.reason})</span>
                      {log.notes && <div className="text-[11px] text-slate-400">{log.notes}</div>}
                    </div>
                    <span className="text-[11px] text-slate-400 whitespace-nowrap ml-2">
                      {new Date(log.created_at).toLocaleDateString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </Modal>

      {/* ─── BARCODE LABEL PRINT MODAL ───────────────────────────── */}
      <Modal
        isOpen={showLabelModal}
        onClose={() => setShowLabelModal(false)}
        title="Print Barcode Label"
        subtitle="A Code128 label with product name, code, barcode, and price"
        maxWidth="max-w-sm"
      >
        {labelProduct && (
          <div className="flex flex-col items-center gap-4">
            <div id="barcode-label-print-target">
              <BarcodeLabel product={labelProduct} currency={currency} />
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowLabelModal(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handlePrintLabel}
                className="flex items-center gap-1.5 px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold"
              >
                <Tag className="w-3.5 h-3.5" />
                Print Label
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Deactivate confirm */}
      <ConfirmDialog
        isOpen={showDeactivateConfirm}
        onCancel={() => { setShowDeactivateConfirm(false); setDeactivateTarget(null); }}
        onConfirm={handleDeactivateConfirm}
        variant="warning"
        title="Deactivate Product?"
        message={`"${deactivateTarget?.name}" will be hidden from stock lists but its data is preserved. You can re-activate it via Edit.`}
        confirmLabel="Deactivate"
      />
    </div>
  );
};
