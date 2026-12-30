import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useShop } from '../../context/ShopContext';
import { useAuth } from '../../context/AuthContext';
import { dataStore } from '../../lib/dataStore';
import { todayLocal } from '../../lib/dates';
import { Product, Invoice, Customer, InvoiceType } from '../../types/database';
import {
  Search, ShoppingCart, Plus, Minus, X, Printer,
  Receipt, CheckCircle, User, Phone, Banknote,
  CreditCard, AlertCircle, ChevronDown, ChevronUp, Package,
  Trash2, PauseCircle, PlayCircle, Users, FileText, Zap, AlertTriangle, ShieldCheck,
  Coffee, Utensils, Smartphone, Wrench
} from 'lucide-react';
import { useToast } from '../../components/common/Toast';
import { Modal } from '../../components/common/Modal';
import { PrintInvoiceModal } from '../../components/common/PrintInvoiceModal';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { CashDrawerModal } from '../../components/common/CashDrawerModal';
import { ImeiWarrantyModal } from '../../components/common/ImeiWarrantyModal';
import { openWhatsAppChat } from '../../lib/whatsapp';
import { getCustomerCreditBreakdown } from '../../lib/customerCredit';

interface CartItem {
  product_id?: string;
  code?: string;
  description: string;
  quantity: number;
  unit_price: number;
  cost_price: number;
  max_stock?: number;
  item_type: 'inventory' | 'manual';
  phone_model?: string;
  imei?: string;
  warranty_period?: string;
}

interface HeldBill {
  id: string;
  timestamp: string;
  customerName: string;
  customerPhone: string;
  items: CartItem[];
  discount: string;
  paymentMethod: 'cash' | 'card' | 'credit';
  amountPaid: string;
  invoiceType?: InvoiceType;
  phoneModel?: string;
  imei?: string;
  warrantyPeriod?: string;
}

const HELD_BILLS_STORAGE_KEY = 'ayesh_pos_held_bills';
const ACTIVE_DRAFT_KEY = 'ayesh_pos_active_draft';

export const SellingPage: React.FC = () => {
  const { currency, settings } = useShop();
  const { user, isOwner } = useAuth();
  const { addToast } = useToast();

  // Load any previously auto-held active draft on mount
  const initialDraft = useMemo<HeldBill | null>(() => {
    try {
      const raw = localStorage.getItem(ACTIVE_DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
          return parsed as HeldBill;
        }
      }
    } catch (e) {
      console.error('Failed to load active POS draft', e);
    }
    return null;
  }, []);

  const [autoRestoredNotice, setAutoRestoredNotice] = useState<boolean>(Boolean(initialDraft));
  const activeDraftIdRef = useRef<string | null>(initialDraft ? initialDraft.id : null);

  const [products, setProducts] = useState<Product[]>(dataStore.products);
  const [invoices, setInvoices] = useState<Invoice[]>(dataStore.invoices);
  const [customers, setCustomers] = useState<Customer[]>(dataStore.customers);

  useEffect(() => {
    const unsub = dataStore.subscribe(() => {
      setProducts([...dataStore.products]);
      setInvoices([...dataStore.invoices]);
      setCustomers([...dataStore.customers]);
    });
    return unsub;
  }, []);

  // Top view switcher for right panel: 'cart' or 'today_invoices'
  const [rightTab, setRightTab] = useState<'cart' | 'today_invoices'>('cart');

  // Invoice Type state: 3 distinct types required by shop + standard
  const [invoiceType, setInvoiceType] = useState<InvoiceType>(initialDraft?.invoiceType || 'standard');
  const [phoneModel, setPhoneModel] = useState(initialDraft?.phoneModel || '');
  const [imei, setImei] = useState(initialDraft?.imei || '');
  const [warrantyPeriod, setWarrantyPeriod] = useState(initialDraft?.warrantyPeriod || '');

  // Dedicated Character-by-Character Phone & IMEI Lookup State for Phone Bills
  const [phoneSearchQuery, setPhoneSearchQuery] = useState('');
  const [selectedPhoneIndex, setSelectedPhoneIndex] = useState(0);
  const [showPhoneDropdown, setShowPhoneDropdown] = useState(false);
  const phoneSearchInputRef = useRef<HTMLInputElement>(null);
  const phoneDropdownRef = useRef<HTMLDivElement>(null);

  // Dedicated Job Number & Device Lookup State for Repair Invoices
  const [selectedRepairId, setSelectedRepairId] = useState<string | null>(null);
  const [repairSearchQuery, setRepairSearchQuery] = useState('');
  const [selectedRepairIndex, setSelectedRepairIndex] = useState(0);
  const [showRepairDropdown, setShowRepairDropdown] = useState(false);
  const repairSearchInputRef = useRef<HTMLInputElement>(null);
  const repairDropdownRef = useRef<HTMLDivElement>(null);

  // Customer state
  const [customerName, setCustomerName] = useState(
    initialDraft?.customerName && initialDraft.customerName !== 'Walk-in (Auto-Held)'
      ? initialDraft.customerName
      : ''
  );
  const [customerPhone, setCustomerPhone] = useState(initialDraft?.customerPhone || '');
  const [showCustomerPicker, setShowCustomerPicker] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustIndex, setSelectedCustIndex] = useState(0);

  // Item Search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Product[]>([]);
  const [selectedSearchIndex, setSelectedSearchIndex] = useState<number>(0);
  const [showDropdown, setShowDropdown] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Warranty State
  const [isCustomWarranty, setIsCustomWarranty] = useState<boolean>(false);

  // Manual Item
  const [showManual, setShowManual] = useState(false);
  const [manualDesc, setManualDesc] = useState('');
  const [manualPrice, setManualPrice] = useState('');
  const [manualQty, setManualQty] = useState('1');

  // Cart & Pricing
  const [cart, setCart] = useState<CartItem[]>(initialDraft?.items || []);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | 'credit'>(initialDraft?.paymentMethod || 'cash');
  const [discount, setDiscount] = useState(initialDraft?.discount || '0');
  const [amountPaid, setAmountPaid] = useState(initialDraft?.amountPaid || '');
  const [qtyTempInputs, setQtyTempInputs] = useState<Record<number, string>>({});

  // iPhone / Phone Exchange (Trade-In) State
  const [hasExchange, setHasExchange] = useState<boolean>(false);
  const [exchangeModel, setExchangeModel] = useState<string>('');
  const [exchangeImei, setExchangeImei] = useState<string>('');
  const [exchangeValuation, setExchangeValuation] = useState<string>('');

  // Held Bills
  const [heldBills, setHeldBills] = useState<HeldBill[]>(() => {
    try {
      const saved = localStorage.getItem(HELD_BILLS_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [showRecallModal, setShowRecallModal] = useState(false);

  // Modals & Feedback
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [showDrawerModal, setShowDrawerModal] = useState(false);
  const [showWarrantyModal, setShowWarrantyModal] = useState(false);
  const [confirmError, setConfirmError] = useState('');
  const savingRef = useRef(false);
  const [partialPaymentConfirm, setPartialPaymentConfirm] = useState(false);
  const [stockNotice, setStockNotice] = useState('');
  const [showLowStockModal, setShowLowStockModal] = useState(false);

  // Quick Daily Staff Expense Modal in POS Terminal
  const [showStaffExpenseModal, setShowStaffExpenseModal] = useState(false);
  const [posExpEmpId, setPosExpEmpId] = useState('');
  const [posExpCategory, setPosExpCategory] = useState<string>('staff_meals');
  const [posExpAmount, setPosExpAmount] = useState('');
  const [posExpTitle, setPosExpTitle] = useState('');
  const [posExpNotes, setPosExpNotes] = useState('');

  // 5-item A4 Invoice limit warning modal state
  const [pendingItemWarning, setPendingItemWarning] = useState<{
    type: 'inventory' | 'manual';
    product?: Product;
  } | null>(null);

  // Low stock items memoized
  const lowStockProducts = useMemo(() => 
    products.filter(p => p.is_active && p.quantity <= (p.low_stock_threshold || 5)),
    [products]
  );

  // Fast O(1) Barcode & SKU Lookup Maps for instantaneous scanner response (0ms delay)
  const { barcodeMap, codeMap } = useMemo(() => {
    const bMap = new Map<string, Product>();
    const cMap = new Map<string, Product>();
    for (const p of products) {
      if (p.is_active) {
        if (p.barcode) bMap.set(p.barcode.trim().toLowerCase(), p);
        if (p.code) cMap.set(p.code.trim().toLowerCase(), p);
      }
    }
    return { barcodeMap: bMap, codeMap: cMap };
  }, [products]);

  // Today summary memoized
  const todayStr = todayLocal();
  const todayInvoices = useMemo(() => 
    invoices.filter(inv => inv.created_at.split('T')[0] === todayStr),
    [invoices, todayStr]
  );
  const todayRevenue = useMemo(() => 
    todayInvoices.reduce((s, i) => s + i.total_amount, 0),
    [todayInvoices]
  );

  // Live refs to guarantee freshest values during unmount cleanup
  const cartRef = useRef(cart);
  cartRef.current = cart;
  const customerNameRef = useRef(customerName);
  customerNameRef.current = customerName;
  const customerPhoneRef = useRef(customerPhone);
  customerPhoneRef.current = customerPhone;
  const discountRef = useRef(discount);
  discountRef.current = discount;
  const paymentMethodRef = useRef(paymentMethod);
  paymentMethodRef.current = paymentMethod;
  const amountPaidRef = useRef(amountPaid);
  amountPaidRef.current = amountPaid;
  const invoiceTypeRef = useRef(invoiceType);
  invoiceTypeRef.current = invoiceType;
  const phoneModelRef = useRef(phoneModel);
  phoneModelRef.current = phoneModel;
  const imeiRef = useRef(imei);
  imeiRef.current = imei;
  const warrantyPeriodRef = useRef(warrantyPeriod);
  warrantyPeriodRef.current = warrantyPeriod;
  const isInvoiceCompletedRef = useRef(false);

  // Focus search input on mount
  useEffect(() => {
    searchInputRef.current?.focus();
  }, []);

  // Keep active draft synced to localStorage while cart is being populated
  useEffect(() => {
    if (cart.length > 0) {
      const draftId = activeDraftIdRef.current || `HOLD-AUTO-${Date.now().toString().slice(-6)}`;
      activeDraftIdRef.current = draftId;
      const draft: HeldBill = {
        id: draftId,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        items: cart,
        discount,
        paymentMethod,
        amountPaid,
        invoiceType,
        phoneModel,
        imei,
        warrantyPeriod,
      };
      try {
        localStorage.setItem(ACTIVE_DRAFT_KEY, JSON.stringify(draft));
      } catch {}
    } else {
      try {
        localStorage.removeItem(ACTIVE_DRAFT_KEY);
      } catch {}
    }
  }, [cart, customerName, customerPhone, discount, paymentMethod, amountPaid, invoiceType, phoneModel, imei, warrantyPeriod]);

  // AUTO-HOLD ON TAB SWITCH / UNMOUNT:
  // When switching away from Selling to Repairs, Stock, Dashboard, etc.,
  // automatically hold the in-progress bill so no data is ever lost.
  useEffect(() => {
    return () => {
      if (!isInvoiceCompletedRef.current && cartRef.current && cartRef.current.length > 0) {
        const draftId = activeDraftIdRef.current || `HOLD-AUTO-${Date.now().toString().slice(-6)}`;
        const autoHeld: HeldBill = {
          id: draftId,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          customerName: customerNameRef.current.trim() || 'Walk-in (Auto-Held)',
          customerPhone: customerPhoneRef.current.trim(),
          items: [...cartRef.current],
          discount: discountRef.current,
          paymentMethod: paymentMethodRef.current,
          amountPaid: amountPaidRef.current,
          invoiceType: invoiceTypeRef.current,
          phoneModel: phoneModelRef.current,
          imei: imeiRef.current,
          warrantyPeriod: warrantyPeriodRef.current,
        };
        try {
          localStorage.setItem(ACTIVE_DRAFT_KEY, JSON.stringify(autoHeld));
          const existingStr = localStorage.getItem(HELD_BILLS_STORAGE_KEY);
          const existing: HeldBill[] = existingStr ? JSON.parse(existingStr) : [];
          const filtered = existing.filter(b => b.id !== draftId);
          const updated = [autoHeld, ...filtered];
          localStorage.setItem(HELD_BILLS_STORAGE_KEY, JSON.stringify(updated));
          window.dispatchEvent(new Event('pos_held_bills_changed'));
        } catch (err) {
          console.error('Failed to auto-hold bill on tab change:', err);
        }
      }
    };
  }, []);

  // Save held bills to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(HELD_BILLS_STORAGE_KEY, JSON.stringify(heldBills));
      window.dispatchEvent(new Event('pos_held_bills_changed'));
    } catch (e) {
      console.error('Failed to save held bills', e);
    }
  }, [heldBills]);

  // Product Search Filter
  useEffect(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      setSearchResults([]);
      setShowDropdown(false);
      setSelectedSearchIndex(0);
      return;
    }
    const results = products.filter(p =>
      p.is_active && (
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q))
      )
    ).slice(0, 8);
    setSearchResults(results);
    setSelectedSearchIndex(0);
    setShowDropdown(results.length > 0);
  }, [searchQuery, products]);

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
      if (phoneDropdownRef.current && !phoneDropdownRef.current.contains(e.target as Node)) {
        setShowPhoneDropdown(false);
      }
      if (repairDropdownRef.current && !repairDropdownRef.current.contains(e.target as Node)) {
        setShowRepairDropdown(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Auto focus phone or repair search when relevant invoice type is selected
  useEffect(() => {
    if (invoiceType === 'used_iphone' || invoiceType === 'new_iphone') {
      setTimeout(() => {
        phoneSearchInputRef.current?.focus();
      }, 60);
    } else if (invoiceType === 'repair') {
      setTimeout(() => {
        repairSearchInputRef.current?.focus();
      }, 60);
    }
  }, [invoiceType]);

  // Listen to cross-module trigger to load a repair into POS (e.g. from Repairs -> Deliver in POS)
  useEffect(() => {
    const handleSelectRepairJob = (e: any) => {
      const repId = e.detail?.repairId;
      if (repId) {
        setInvoiceType('repair');
        const rep = dataStore.repairs.find((r) => r.id === repId);
        if (rep) {
          selectRepairJob(rep);
        }
      }
    };
    window.addEventListener('pos:select-repair-job', handleSelectRepairJob);
    return () => window.removeEventListener('pos:select-repair-job', handleSelectRepairJob);
  }, []);

  // Totals calculations
  const subtotal = cart.reduce((s, c) => s + c.quantity * c.unit_price, 0);
  const totalCartCost = cart.reduce((s, c) => s + c.quantity * (c.cost_price || 0), 0);
  const parsedDiscount = Math.max(0, parseFloat(discount) || 0);
  const parsedExchange = hasExchange ? Math.max(0, parseFloat(exchangeValuation) || 0) : 0;
  const clampedDiscount = Math.min(subtotal, parsedDiscount);
  const grandTotal = Math.max(0, subtotal - clampedDiscount - parsedExchange);

  // Handle amount paid logic
  const parsedPaid = amountPaid === '' ? grandTotal : (parseFloat(amountPaid) || 0);
  const isCreditSale = paymentMethod === 'credit';
  const balanceDue = isCreditSale ? grandTotal : Math.max(0, grandTotal - parsedPaid);
  const changeDue = !isCreditSale && parsedPaid > grandTotal ? parsedPaid - grandTotal : 0;

  // Add inventory item to cart with stock cap & 5-item warning check
  const addToCart = (product: Product, bypassLimitCheck = false) => {
    if (product.quantity <= 0) {
      setStockNotice(`"${product.name}" is out of stock!`);
      setTimeout(() => setStockNotice(''), 3000);
      return;
    }

    const isNewItem = !cart.some(c => c.product_id === product.id);
    if (!bypassLimitCheck && isNewItem && cart.length >= 5) {
      setPendingItemWarning({ type: 'inventory', product });
      return;
    }

    setCart(prev => {
      const idx = prev.findIndex(c => c.product_id === product.id);
      if (idx >= 0) {
        const currentQty = prev[idx].quantity;
        if (currentQty >= product.quantity) {
          setStockNotice(`Max stock reached (${product.quantity} in stock) for "${product.name}"`);
          setTimeout(() => setStockNotice(''), 3000);
          return prev;
        }
        const updated = [...prev];
        updated[idx] = { ...updated[idx], quantity: currentQty + 1 };
        return updated;
      }
      return [...prev, {
        product_id: product.id,
        code: product.code,
        description: product.name,
        quantity: 1,
        unit_price: product.sell_price,
        cost_price: product.cost_price,
        max_stock: product.quantity,
        item_type: 'inventory',
        imei: product.imei,
        warranty_period: product.warranty_days ? `${product.warranty_days} Days Warranty` : undefined,
      }];
    });

    setSearchQuery('');
    setShowDropdown(false);
    setRightTab('cart');
    searchInputRef.current?.focus();
  };

  // Dedicated Phone Stock & IMEI Matching for Phone Invoices (character-by-character search)
  const isPhoneInvoice = invoiceType === 'used_iphone' || invoiceType === 'new_iphone';
  const matchingPhones = useMemo(() => {
    if (!isPhoneInvoice) return [];
    const query = phoneSearchQuery.trim().toLowerCase();
    // Only return matching phones when the user actually types a search query
    if (!query) return [];
    const conditionTarget = invoiceType === 'used_iphone' ? 'used' : 'brand_new';

    return products.filter((p) => {
      if (!p.is_phone || !p.is_active || p.quantity <= 0) return false;
      const matchName = p.name.toLowerCase().includes(query);
      const matchImei = p.imei?.toLowerCase().includes(query) || false;
      const matchCode = p.code.toLowerCase().includes(query);
      const matchColor = p.phone_color?.toLowerCase().includes(query) || false;
      const matchStorage = p.storage_capacity?.toLowerCase().includes(query) || false;
      return matchName || matchImei || matchCode || matchColor || matchStorage;
    }).sort((a, b) => {
      // Prioritize condition match
      if (a.phone_condition === conditionTarget && b.phone_condition !== conditionTarget) return -1;
      if (b.phone_condition === conditionTarget && a.phone_condition !== conditionTarget) return 1;
      return 0;
    });
  }, [products, isPhoneInvoice, phoneSearchQuery, invoiceType]);

  const selectPhoneItem = (phone: Product) => {
    addToCart(phone);
    setPhoneModel(phone.name);
    setImei(phone.imei || '');
    const wText = phone.warranty_days
      ? `${phone.warranty_days} Days Warranty`
      : (phone.phone_condition === 'used' ? '1 Month Checking Warranty' : '1 Year Apple Care Warranty');
    setWarrantyPeriod(wText);
    setPhoneSearchQuery('');
    setShowPhoneDropdown(false);
    setSelectedPhoneIndex(0);
  };

  const handlePhoneSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showPhoneDropdown || matchingPhones.length === 0) {
      if (e.key === 'ArrowDown') {
        setShowPhoneDropdown(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedPhoneIndex((prev) => Math.min(matchingPhones.length - 1, prev + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedPhoneIndex((prev) => Math.max(0, prev - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (matchingPhones[selectedPhoneIndex]) {
        selectPhoneItem(matchingPhones[selectedPhoneIndex]);
      }
    } else if (e.key === 'Escape') {
      setShowPhoneDropdown(false);
    }
  };

  // Dedicated Job Number & Device Search for Repair Invoices
  const matchingRepairs = useMemo(() => {
    if (invoiceType !== 'repair') return [];
    const query = repairSearchQuery.trim().toLowerCase();
    if (!query) return [];

    return dataStore.repairs.filter((r) => {
      const matchJob = r.job_number.toLowerCase().includes(query);
      const matchModel = r.phone_model.toLowerCase().includes(query);
      const matchImei = r.imei?.toLowerCase().includes(query) || false;
      const matchCust = r.customer_name.toLowerCase().includes(query);
      const matchPhone = r.customer_phone.toLowerCase().includes(query);
      return matchJob || matchModel || matchImei || matchCust || matchPhone;
    }).sort((a, b) => {
      if (a.status === 'completed' && b.status !== 'completed') return -1;
      if (b.status === 'completed' && a.status !== 'completed') return 1;
      return 0;
    });
  }, [invoiceType, repairSearchQuery]);

  const selectedRepair = useMemo(() => {
    if (!selectedRepairId) return null;
    return dataStore.repairs.find((r) => r.id === selectedRepairId) || null;
  }, [selectedRepairId]);

  const selectRepairJob = (repair: typeof dataStore.repairs[0]) => {
    setSelectedRepairId(repair.id);
    setCustomerName(repair.customer_name);
    setCustomerPhone(repair.customer_phone);
    setPhoneModel(repair.phone_model);
    setImei(repair.imei || '');
    setWarrantyPeriod(`${repair.warranty_days || 30} Days Service Warranty`);
    setRepairSearchQuery('');
    setShowRepairDropdown(false);
    setSelectedRepairIndex(0);

    const totalCost = repair.actual_price || repair.estimated_price;
    const advance = repair.advance_paid || 0;
    const balanceDue = Math.max(0, totalCost - advance);

    const serviceDescription = advance > 0
      ? `Repair Service: ${repair.phone_model} (Job #${repair.job_number} - Advance Paid: Rs. ${advance.toLocaleString()})`
      : `Repair Service: ${repair.phone_model} (Job #${repair.job_number})`;

    setCart((prev) => {
      const withoutRepair = prev.filter((c) => !c.description.startsWith('Repair Service:'));
      return [
        ...withoutRepair,
        {
          description: serviceDescription,
          quantity: 1,
          unit_price: balanceDue,
          cost_price: 0,
          item_type: 'manual',
          phone_model: repair.phone_model,
          imei: repair.imei,
          warranty_period: `${repair.warranty_days || 30} Days Service Warranty`,
        },
      ];
    });

    setRightTab('cart');
    addToast(`🔧 Repair Job #${repair.job_number} (${repair.phone_model}) loaded to bill!`, 'success');
  };

  const handleRepairSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showRepairDropdown || matchingRepairs.length === 0) {
      if (e.key === 'ArrowDown') setShowRepairDropdown(true);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedRepairIndex((prev) => Math.min(matchingRepairs.length - 1, prev + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedRepairIndex((prev) => Math.max(0, prev - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (matchingRepairs[selectedRepairIndex]) {
        selectRepairJob(matchingRepairs[selectedRepairIndex]);
      }
    } else if (e.key === 'Escape') {
      setShowRepairDropdown(false);
    }
  };

  // Add manual non-stock item with 5-item warning check
  const addManualItem = (bypassLimitCheck = false) => {
    if (!manualDesc.trim() || !manualPrice) return;
    if (!bypassLimitCheck && cart.length >= 5) {
      setPendingItemWarning({ type: 'manual' });
      return;
    }
    const price = parseFloat(manualPrice) || 0;
    const qty = Math.max(1, parseInt(manualQty) || 1);

    setCart(prev => [...prev, {
      description: manualDesc.trim(),
      quantity: qty,
      unit_price: price,
      cost_price: 0,
      item_type: 'manual',
    }]);

    setManualDesc('');
    setManualPrice('');
    setManualQty('1');
    setShowManual(false);
    setRightTab('cart');
    searchInputRef.current?.focus();
  };

  // Update quantity with stock cap validation
  const updateQty = (idx: number, newQty: number) => {
    const item = cart[idx];
    if (!item) return;

    if (newQty < 1) return;

    if (item.max_stock !== undefined && newQty > item.max_stock) {
      setStockNotice(`Cannot exceed available stock of ${item.max_stock} units.`);
      setTimeout(() => setStockNotice(''), 3000);
      newQty = item.max_stock;
    }

    setCart(prev => prev.map((c, i) => i === idx ? { ...c, quantity: newQty } : c));
  };

  const updatePrice = (idx: number, price: number) => {
    const sanitized = Math.max(0, price);
    setCart(prev => prev.map((c, i) => i === idx ? { ...c, unit_price: sanitized } : c));
  };

  const removeItem = (idx: number) => {
    setCart(prev => prev.filter((_, i) => i !== idx));
  };

  // Clear active cart & discard draft
  const handleClearCart = () => {
    const draftId = activeDraftIdRef.current;
    setCart([]);
    setCustomerName('');
    setCustomerPhone('');
    setDiscount('0');
    setAmountPaid('');
    setPaymentMethod('cash');
    setInvoiceType('standard');
    setPhoneModel('');
    setImei('');
    setWarrantyPeriod('');
    setAutoRestoredNotice(false);
    activeDraftIdRef.current = null;
    try {
      localStorage.removeItem(ACTIVE_DRAFT_KEY);
      if (draftId) {
        setHeldBills(prev => prev.filter(b => b.id !== draftId));
        const existingStr = localStorage.getItem(HELD_BILLS_STORAGE_KEY);
        if (existingStr) {
          const existing: HeldBill[] = JSON.parse(existingStr);
          const updated = existing.filter(b => b.id !== draftId);
          localStorage.setItem(HELD_BILLS_STORAGE_KEY, JSON.stringify(updated));
        }
        window.dispatchEvent(new Event('pos_held_bills_changed'));
      }
    } catch {}
    searchInputRef.current?.focus();
  };

  // Hold current bill manually
  const handleHoldBill = () => {
    if (cart.length === 0) return;
    const draftId = activeDraftIdRef.current;
    const newHeld: HeldBill = {
      id: `HOLD-${Date.now().toString().slice(-6)}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      items: [...cart],
      discount,
      paymentMethod,
      amountPaid,
      invoiceType,
      phoneModel,
      imei,
      warrantyPeriod,
    };
    setHeldBills(prev => {
      const filtered = draftId ? prev.filter(b => b.id !== draftId) : prev;
      return [newHeld, ...filtered];
    });
    try {
      localStorage.removeItem(ACTIVE_DRAFT_KEY);
      const existingStr = localStorage.getItem(HELD_BILLS_STORAGE_KEY);
      const existing: HeldBill[] = existingStr ? JSON.parse(existingStr) : [];
      const filtered = draftId ? existing.filter(b => b.id !== draftId) : existing;
      localStorage.setItem(HELD_BILLS_STORAGE_KEY, JSON.stringify([newHeld, ...filtered]));
      window.dispatchEvent(new Event('pos_held_bills_changed'));
    } catch {}
    activeDraftIdRef.current = null;
    setAutoRestoredNotice(false);

    // Reset active cart & fields
    setCart([]);
    setCustomerName('');
    setCustomerPhone('');
    setDiscount('0');
    setAmountPaid('');
    setPaymentMethod('cash');
    setInvoiceType('standard');
    setPhoneModel('');
    setImei('');
    setWarrantyPeriod('');
    searchInputRef.current?.focus();
  };

  // Recall a held bill
  const handleRecallBill = (bill: HeldBill) => {
    activeDraftIdRef.current = bill.id;
    setCart(bill.items);
    setCustomerName(bill.customerName === 'Walk-in (Auto-Held)' ? '' : bill.customerName);
    setCustomerPhone(bill.customerPhone);
    setDiscount(bill.discount);
    setPaymentMethod(bill.paymentMethod);
    setAmountPaid(bill.amountPaid);
    setInvoiceType(bill.invoiceType || 'standard');
    setPhoneModel(bill.phoneModel || '');
    setImei(bill.imei || '');
    setWarrantyPeriod(bill.warrantyPeriod || '');
    setAutoRestoredNotice(false);

    // Remove from held list
    setHeldBills(prev => prev.filter(b => b.id !== bill.id));
    try {
      localStorage.setItem(ACTIVE_DRAFT_KEY, JSON.stringify(bill));
      const existingStr = localStorage.getItem(HELD_BILLS_STORAGE_KEY);
      if (existingStr) {
        const existing: HeldBill[] = JSON.parse(existingStr);
        const updated = existing.filter(b => b.id !== bill.id);
        localStorage.setItem(HELD_BILLS_STORAGE_KEY, JSON.stringify(updated));
      }
      window.dispatchEvent(new Event('pos_held_bills_changed'));
    } catch {}
    setShowRecallModal(false);
    setRightTab('cart');
    searchInputRef.current?.focus();
  };

  const deleteHeldBill = (id: string) => {
    setHeldBills(prev => prev.filter(b => b.id !== id));
    if (activeDraftIdRef.current === id) {
      activeDraftIdRef.current = null;
      try {
        localStorage.removeItem(ACTIVE_DRAFT_KEY);
      } catch {}
    }
    try {
      const existingStr = localStorage.getItem(HELD_BILLS_STORAGE_KEY);
      if (existingStr) {
        const existing: HeldBill[] = JSON.parse(existingStr);
        const updated = existing.filter(b => b.id !== id);
        localStorage.setItem(HELD_BILLS_STORAGE_KEY, JSON.stringify(updated));
      }
      window.dispatchEvent(new Event('pos_held_bills_changed'));
    } catch {}
  };

  const handleRecordPosStaffExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(posExpAmount);
    if (isNaN(amount) || amount <= 0) return;

    const emp = dataStore.profiles.find((p) => p.id === posExpEmpId);
    const empName = emp ? emp.full_name : 'Staff Member';

    let defaultTitle = 'Daily Staff Expense';
    if (posExpCategory === 'staff_meals') defaultTitle = `Staff Meals / Lunch: ${empName}`;
    else if (posExpCategory === 'tea_refreshment') defaultTitle = `Staff Tea & Snacks: ${empName}`;
    else if (posExpCategory === 'transport') defaultTitle = `Staff Transport / Fuel: ${empName}`;
    else if (posExpCategory === 'staff_allowance') defaultTitle = `Daily Allowance: ${empName}`;

    dataStore.addExpense({
      category: posExpCategory as any,
      title: posExpTitle.trim() || defaultTitle,
      amount,
      expense_date: todayLocal(),
      is_fixed: false,
      employee_id: posExpEmpId || undefined,
      employee_name: empName,
      notes: posExpNotes ? `${posExpNotes} (From POS Drawer)` : 'Taken from POS Cash Drawer',
    });

    setPosExpAmount('');
    setPosExpTitle('');
    setPosExpNotes('');
    setShowStaffExpenseModal(false);
  };

  // Pre-confirm invoice validation
  const executeConfirmInvoice = async () => {
    setConfirmError('');

    if (cart.length === 0) {
      setConfirmError('Please add at least one item to the cart.');
      return;
    }

    if (hasExchange) {
      if (!exchangeModel.trim()) {
        setConfirmError('Please enter the exchanged phone/device model (e.g. iPhone 11 64GB).');
        return;
      }
      if (parsedExchange <= 0) {
        setConfirmError('Please enter a valid exchange trade-in valuation amount.');
        return;
      }
    }

    if (isCreditSale) {
      if (!customerName.trim() || !customerPhone.trim()) {
        setConfirmError('Customer name and phone number are required for credit sales.');
        return;
      }
    }

    // Auto-create or resolve customer so credit ledger and balance tracking work
    let customerId: string | undefined = undefined;
    const trimmedName = customerName.trim();
    const trimmedPhone = customerPhone.trim();

    if (trimmedName || trimmedPhone) {
      let existing: Customer | undefined;
      if (trimmedName) {
        // Match by name first so different customer names are never conflated by shared test phone numbers
        existing = customers.find(c => c.name.trim().toLowerCase() === trimmedName.toLowerCase());
        if (existing && trimmedPhone && (!existing.phone || existing.phone === '—')) {
          existing.phone = trimmedPhone;
        }
      } else if (trimmedPhone) {
        // Only match by phone if customer name was not provided
        existing = customers.find(c => c.phone.trim() === trimmedPhone);
      }

      if (!existing && (isCreditSale || trimmedName)) {
        existing = dataStore.addCustomer({
          name: trimmedName || 'Valued Customer',
          phone: trimmedPhone || '—',
        });
      }
      if (existing) {
        customerId = existing.id;
      }
    }

    const actualPaid = isCreditSale 
      ? 0 
      : (paymentMethod === 'card' ? grandTotal : (parsedPaid > 0 ? parsedPaid : grandTotal));
    const actualCredit = isCreditSale 
      ? grandTotal 
      : (paymentMethod === 'cash' && amountPaid.trim() !== '' && parsedPaid > 0 && parsedPaid < grandTotal ? grandTotal - parsedPaid : 0);

    if (savingRef.current) return;
    savingRef.current = true;
    let inv!: Invoice;
    let delivered = '';
    // Bill, stock, credit and repair status reach the cloud together or not at all
    const op = dataStore.batch(() => {
      inv = dataStore.createInvoice({
        invoice_type: invoiceType,
        repair_id: selectedRepairId || undefined,
        repair_advance_deducted: selectedRepair ? (selectedRepair.advance_paid || 0) : undefined,
        customer_id: customerId,
        customer_name: trimmedName || 'Walk-in Customer',
        customer_phone: trimmedPhone || undefined,
        subtotal,
        discount: clampedDiscount,
        total_amount: grandTotal,
        payment_method: paymentMethod,
        amount_paid: actualPaid,
        change_due: changeDue,
        credit_amount: actualCredit,
        imei: imei.trim() || undefined,
        phone_model: phoneModel.trim() || undefined,
        warranty_period: warrantyPeriod.trim() || undefined,
        exchange_device_model: hasExchange && exchangeModel.trim() ? exchangeModel.trim() : undefined,
        exchange_device_imei: hasExchange && exchangeImei.trim() ? exchangeImei.trim() : undefined,
        exchange_device_valuation: hasExchange && parsedExchange > 0 ? parsedExchange : undefined,
        created_by_name: user?.full_name || 'Staff',
      }, cart.map((c, idx) => ({
        product_id: c.product_id,
        item_type: c.item_type,
        description: c.description,
        quantity: c.quantity,
        unit_price: c.unit_price,
        cost_price: c.cost_price,
        total_price: c.quantity * c.unit_price,
        imei: c.imei || ((idx === 0 && imei.trim()) ? imei.trim() : undefined),
        phone_model: c.imei ? c.description : ((idx === 0 && phoneModel.trim()) ? phoneModel.trim() : undefined),
        warranty_period: c.warranty_period || ((idx === 0 && warrantyPeriod.trim()) ? warrantyPeriod.trim() : undefined),
      })));

      // If this was a repair delivery bill, mark the repair as delivered and fully settled
      if (selectedRepairId) {
        const rep = dataStore.repairs.find(r => r.id === selectedRepairId);
        if (rep) {
          dataStore.updateRepair(selectedRepairId, {
            status: 'delivered',
            delivered_date: new Date().toISOString(),
            advance_paid: rep.actual_price || rep.estimated_price,
          }, inv);
          delivered = rep.job_number;
        }
      }
    });
    const saved = await dataStore.confirmSaved(op);
    savingRef.current = false;
    if (!saved) {
      dataStore.invoices = dataStore.invoices.filter((i) => i.id !== inv.id);
      dataStore.refreshFromCloud();
      setConfirmError(
        dataStore.lastSyncError ||
          'Not saved to Supabase: check your connection/permissions or stock availability.'
      );
      return;
    }

    setSelectedInvoice(inv);
    setShowPrintModal(true);
    if (delivered) addToast(`🔧 Repair Job #${delivered} marked as Delivered!`, 'success');
    setSelectedRepairId(null);

    isInvoiceCompletedRef.current = true;
    const currentDraftId = activeDraftIdRef.current;
    activeDraftIdRef.current = null;
    setAutoRestoredNotice(false);
    try {
      localStorage.removeItem(ACTIVE_DRAFT_KEY);
      if (currentDraftId) {
        setHeldBills(prev => prev.filter(b => b.id !== currentDraftId));
        const existingStr = localStorage.getItem(HELD_BILLS_STORAGE_KEY);
        if (existingStr) {
          const existing: HeldBill[] = JSON.parse(existingStr);
          const updated = existing.filter(b => b.id !== currentDraftId);
          localStorage.setItem(HELD_BILLS_STORAGE_KEY, JSON.stringify(updated));
        }
        window.dispatchEvent(new Event('pos_held_bills_changed'));
      }
    } catch {}

    // Reset selling form state after invoice creation
    setCart([]);
    setCustomerName('');
    setCustomerPhone('');
    setDiscount('0');
    setAmountPaid('');
    setPaymentMethod('cash');
    setInvoiceType('standard');
    setPhoneModel('');
    setImei('');
    setWarrantyPeriod('');
    setHasExchange(false);
    setExchangeModel('');
    setExchangeImei('');
    setExchangeValuation('');
    setPartialPaymentConfirm(false);
  };

  const handleConfirmClick = () => {
    setConfirmError('');

    if (cart.length === 0) {
      setConfirmError('Please add at least one item to the cart.');
      return;
    }

    if (hasExchange) {
      if (!exchangeModel.trim()) {
        setConfirmError('Please enter the exchanged phone/device model (e.g. iPhone 11 64GB).');
        return;
      }
      if (parsedExchange <= 0) {
        setConfirmError('Please enter a valid exchange trade-in valuation amount.');
        return;
      }
    }

    if (isCreditSale) {
      if (!customerName.trim() || !customerPhone.trim()) {
        setConfirmError('Customer name and phone number are required for credit sales.');
        return;
      }
      executeConfirmInvoice();
      return;
    }

    // Only check if partial payment on cash when cashier typed an explicit lower cash amount
    if (!isCreditSale && paymentMethod === 'cash' && amountPaid.trim() !== '' && parsedPaid > 0 && parsedPaid < grandTotal) {
      setPartialPaymentConfirm(true);
      return;
    }

    executeConfirmInvoice();
  };

  const handleViewInvoice = (inv: Invoice) => {
    setSelectedInvoice(inv);
    setShowPrintModal(true);

  };

  const filteredCustomers = customers.filter(c =>
    c.name.toLowerCase().includes(customerSearch.toLowerCase()) ||
    c.phone.includes(customerSearch)
  ).slice(0, 6);

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-100">
      {/* ── Fixed Header ─────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between px-6 py-3 bg-white border-b border-slate-200 shadow-xs shrink-0">
        <div className="flex items-center gap-2.5">
          <ShoppingCart className="w-5 h-5 text-brand-600" />
          <h2 className="text-lg font-black text-slate-800">Selling Terminal</h2>
          <span className="text-xs text-slate-400 font-medium hidden sm:inline">
            Create invoice & instant checkout
          </span>
        </div>

        <div className="flex items-center gap-2.5 text-xs font-semibold">
          {/* Held Bills Pill */}
          {heldBills.length > 0 && (
            <button
              onClick={() => setShowRecallModal(true)}
              className="flex items-center gap-1.5 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 px-3 py-1.5 rounded-xl transition-colors cursor-pointer"
            >
              <PauseCircle className="w-4 h-4 text-amber-600" />
              <span>Held Bills</span>
              <span className="bg-amber-600 text-white rounded-full px-1.5 py-0.2 text-[11px] font-bold">
                {heldBills.length}
              </span>
            </button>
          )}

          <button
            onClick={() => setShowWarrantyModal(true)}
            className="flex items-center gap-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-2xs"
            title="Check Phone Origin & Warranty"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>IMEI Warranty</span>
          </button>

          {isOwner && (
            <button
              onClick={() => setShowDrawerModal(true)}
              className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-2xs"
              title="Day End Cash Drawer & Z-Report"
            >
              <Banknote className="w-3.5 h-3.5 text-brand-400" />
              <span>Day-End Drawer</span>
            </button>
          )}

          {/* Quick Staff Expense Button in POS Header */}
          <button
            onClick={() => {
              setPosExpEmpId(dataStore.profiles[0]?.id || '');
              setPosExpCategory('staff_meals');
              setPosExpAmount('');
              setPosExpTitle('');
              setPosExpNotes('');
              setShowStaffExpenseModal(true);
            }}
            className="flex items-center gap-1.5 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-2xs"
            title="Record Staff Meals, Tea, Transport or Daily Allowances from Cash Drawer"
          >
            <Coffee className="w-3.5 h-3.5 text-rose-600" />
            <span>Staff Expense</span>
          </button>

          <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 text-emerald-700 px-3 py-1.5 rounded-xl">
            <Receipt className="w-3.5 h-3.5" />
            Today: <strong>{todayInvoices.length}</strong> bills
          </div>
          <div className="flex items-center gap-1.5 bg-brand-50 border border-brand-200 text-brand-700 px-3 py-1.5 rounded-xl">
            <Banknote className="w-3.5 h-3.5" />
            Revenue: <strong>{currency} {todayRevenue.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong>
          </div>
        </div>
      </div>

      {/* ── Main Viewport (Full Flex, No Scrolling Gap) ────────────────── */}
      <div className="flex-1 flex flex-col lg:flex-row gap-4 p-4 overflow-hidden">

        {/* ═══ LEFT — Search & Customer Intake ════════════════════════════ */}
        <div className="w-full lg:w-[45%] flex flex-col gap-3 overflow-y-auto">

          {/* Invoice Type Selection Card (3 Shop-Specific Invoice Types) */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 shrink-0">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-brand-600" />
                <span>Invoice Type & Terms</span>
              </h3>
              <span className="text-[11px] font-bold text-brand-700 bg-brand-50 px-2.5 py-0.5 rounded-full border border-brand-200">
                {invoiceType === 'used_iphone' ? 'Used iPhone Bill'
                  : invoiceType === 'new_iphone' ? 'Brand New iPhone Bill'
                  : invoiceType === 'repair' ? 'Repair Service Bill'
                  : 'Standard Bill'}
              </span>
            </div>

            {/* Quick 4-Way Buttons */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setInvoiceType('used_iphone');
                  setPhoneSearchQuery('');
                  setShowPhoneDropdown(false);
                  if (!warrantyPeriod) setWarrantyPeriod('1 Month Checking Warranty');
                }}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold border-2 transition-all cursor-pointer ${
                  invoiceType === 'used_iphone'
                    ? 'bg-purple-600 border-purple-600 text-white shadow-sm'
                    : 'border-slate-200 text-slate-700 hover:border-purple-300 hover:text-purple-700 bg-white'
                }`}
              >
                <span>📱</span>
                <span>Used iPhone</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setInvoiceType('new_iphone');
                  setPhoneSearchQuery('');
                  setShowPhoneDropdown(false);
                  if (!warrantyPeriod) setWarrantyPeriod('1 Year Apple Care Warranty');
                }}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold border-2 transition-all cursor-pointer ${
                  invoiceType === 'new_iphone'
                    ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                    : 'border-slate-200 text-slate-700 hover:border-blue-300 hover:text-blue-700 bg-white'
                }`}
              >
                <span>📦</span>
                <span>New iPhone</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setInvoiceType('repair');
                  setPhoneSearchQuery('');
                  setShowPhoneDropdown(false);
                  if (!warrantyPeriod) setWarrantyPeriod('1 Month Service Warranty');
                }}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold border-2 transition-all cursor-pointer ${
                  invoiceType === 'repair'
                    ? 'bg-amber-600 border-amber-600 text-white shadow-sm'
                    : 'border-slate-200 text-slate-700 hover:border-amber-300 hover:text-amber-700 bg-white'
                }`}
              >
                <span>🔧</span>
                <span>Repair Bill</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setInvoiceType('standard');
                  setPhoneSearchQuery('');
                  setShowPhoneDropdown(false);
                }}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold border-2 transition-all cursor-pointer ${
                  invoiceType === 'standard'
                    ? 'bg-slate-800 border-slate-800 text-white shadow-sm'
                    : 'border-slate-200 text-slate-700 hover:border-slate-400 bg-white'
                }`}
              >
                <span>🛒</span>
                <span>Standard</span>
              </button>
            </div>

            {/* Dedicated Interactive Phone & IMEI Lookup (Live character-by-character search) */}
            {isPhoneInvoice && (
              <div className="mt-3 pt-3 border-t border-slate-100 space-y-2.5 animate-in fade-in">
                <div className="relative" ref={phoneDropdownRef}>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[11px] font-black text-indigo-950 uppercase tracking-wider flex items-center gap-1.5">
                      <Smartphone className="w-4 h-4 text-indigo-600" />
                      <span>{invoiceType === 'used_iphone' ? 'Used Phone & IMEI Search' : 'Brand New Phone & IMEI Search'}</span>
                    </label>
                    <span className="text-[10px] text-slate-500 font-medium">
                      Type Model or IMEI (Use ↑ ↓ &amp; Enter)
                    </span>
                  </div>

                  <div className="relative">
                    <input
                      ref={phoneSearchInputRef}
                      type="text"
                      placeholder="Type Model (e.g. 13 Pro) or IMEI (e.g. 3589...) to filter live list..."
                      value={phoneSearchQuery}
                      onFocus={() => {
                        if (phoneSearchQuery.trim()) setShowPhoneDropdown(true);
                      }}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPhoneSearchQuery(val);
                        setShowPhoneDropdown(val.trim().length > 0);
                        setSelectedPhoneIndex(0);
                      }}
                      onKeyDown={handlePhoneSearchKeyDown}
                      className="w-full pl-9 pr-8 py-2.5 bg-indigo-50/40 border-2 border-indigo-200 focus:border-indigo-600 rounded-xl text-xs font-bold text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-indigo-500/20 shadow-xs"
                    />
                    <Search className="w-4 h-4 text-indigo-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    {phoneSearchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setPhoneSearchQuery('');
                          setShowPhoneDropdown(false);
                          setSelectedPhoneIndex(0);
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold p-0.5 cursor-pointer"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  {/* Live Dropdown List - Only appears when actively searching */}
                  {showPhoneDropdown && phoneSearchQuery.trim().length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-indigo-200 rounded-xl shadow-2xl z-50 max-h-64 overflow-y-auto divide-y divide-slate-100 animate-in fade-in">
                      <div className="px-3 py-1.5 bg-slate-50 text-[10px] font-black uppercase text-slate-500 flex justify-between items-center sticky top-0 z-10 border-b border-slate-100">
                        <span>
                          {matchingPhones.length > 0
                            ? `${matchingPhones.length} In-Stock Phone(s)`
                            : 'No In-Stock Match'}
                        </span>
                        <span className="text-indigo-600 lowercase font-medium">Use ↑ ↓ &amp; Enter to Add</span>
                      </div>

                      {matchingPhones.length === 0 ? (
                        <div className="p-3 text-center text-xs text-slate-400">
                          No matching phones in stock. You can type phone details manually below.
                        </div>
                      ) : (
                        matchingPhones.map((phone, idx) => {
                          const isSelected = idx === selectedPhoneIndex;
                          const isBrandNew = phone.phone_condition === 'brand_new';
                          return (
                            <div
                              key={phone.id}
                              onClick={() => selectPhoneItem(phone)}
                              onMouseEnter={() => setSelectedPhoneIndex(idx)}
                              className={`p-2.5 transition-colors cursor-pointer flex items-center justify-between ${
                                isSelected
                                  ? 'bg-indigo-50 border-l-4 border-l-indigo-600 font-semibold'
                                  : 'hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex-1 min-w-0 pr-3">
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-xs text-slate-900 truncate">
                                    {phone.name}
                                  </span>
                                  {isBrandNew ? (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-emerald-100 text-emerald-800">
                                      Brand New
                                    </span>
                                  ) : (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-amber-100 text-amber-800">
                                      Used
                                    </span>
                                  )}
                                  {phone.storage_capacity && (
                                    <span className="text-[10px] font-bold bg-slate-100 text-slate-600 px-1 rounded">
                                      {phone.storage_capacity}
                                    </span>
                                  )}
                                  {phone.battery_health && (
                                    <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-1 rounded">
                                      🔋 {phone.battery_health}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 mt-1">
                                  {phone.imei ? (
                                    <span className="font-mono text-xs font-black text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">
                                      IMEI: {phone.imei}
                                    </span>
                                  ) : (
                                    <span className="text-[10px] text-slate-400 italic">No IMEI</span>
                                  )}
                                  {phone.phone_color && (
                                    <span className="text-[10px] text-slate-500">
                                      Color: {phone.phone_color}
                                    </span>
                                  )}
                                  <span className="text-[10px] text-slate-400 font-mono">
                                    {phone.code}
                                  </span>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <div className="text-xs font-black text-emerald-700">
                                  {currency} {phone.sell_price.toLocaleString()}
                                </div>
                                <div className="text-[10px] text-slate-500 mt-0.5">
                                  {phone.quantity} in stock
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>

                {/* Selected Active Phone Confirmation Pill */}
                {(phoneModel || imei) && (
                  <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-xl flex items-center justify-between text-xs animate-in fade-in">
                    <div className="flex items-center gap-2">
                      <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <div className="font-bold text-emerald-950">
                          {phoneModel || 'Mobile Device'}
                        </div>
                        <div className="text-[11px] text-emerald-700 font-mono font-medium">
                          IMEI: <span className="font-bold">{imei || '—'}</span> &bull; Warranty: {warrantyPeriod || 'None'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPhoneModel('');
                        setImei('');
                      }}
                      className="text-[11px] font-bold text-slate-400 hover:text-rose-600 px-2 py-1 rounded hover:bg-white transition-colors cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Dedicated Interactive Repair Job Lookup by Job Number */}
            {invoiceType === 'repair' && (
              <div className="mt-3 pt-3 border-t border-slate-100 space-y-2.5 animate-in fade-in">
                <div className="relative" ref={repairDropdownRef}>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[11px] font-black text-amber-950 uppercase tracking-wider flex items-center gap-1.5">
                      <Wrench className="w-4 h-4 text-amber-600" />
                      <span>Search Repair by Job Number / Customer</span>
                    </label>
                    <span className="text-[10px] text-slate-500 font-medium">
                      Type Job # (e.g. 001) or Name (Use ↑ ↓ &amp; Enter)
                    </span>
                  </div>

                  <div className="relative">
                    <input
                      ref={repairSearchInputRef}
                      type="text"
                      placeholder="Type Job Number (e.g. 001), Device Model, or Customer Name..."
                      value={repairSearchQuery}
                      onFocus={() => {
                        if (repairSearchQuery.trim()) setShowRepairDropdown(true);
                      }}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRepairSearchQuery(val);
                        setShowRepairDropdown(val.trim().length > 0);
                        setSelectedRepairIndex(0);
                      }}
                      onKeyDown={handleRepairSearchKeyDown}
                      className="w-full pl-9 pr-8 py-2.5 bg-amber-50/40 border-2 border-amber-200 focus:border-amber-600 rounded-xl text-xs font-bold text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-amber-500/20 shadow-xs"
                    />
                    <Search className="w-4 h-4 text-amber-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    {repairSearchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setRepairSearchQuery('');
                          setShowRepairDropdown(false);
                          setSelectedRepairIndex(0);
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold p-0.5 cursor-pointer"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  {/* Live Repair Dropdown List - only when searching */}
                  {showRepairDropdown && repairSearchQuery.trim().length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-amber-200 rounded-xl shadow-2xl z-50 max-h-72 overflow-y-auto divide-y divide-slate-100 animate-in fade-in">
                      <div className="px-3 py-1.5 bg-slate-50 text-[10px] font-black uppercase text-slate-500 flex justify-between items-center sticky top-0 z-10 border-b border-slate-100">
                        <span>
                          {matchingRepairs.length > 0
                            ? `${matchingRepairs.length} Matching Repair Job(s)`
                            : 'No Matching Repair Job'}
                        </span>
                        <span className="text-amber-600 lowercase font-medium">Use ↑ ↓ &amp; Enter to Select</span>
                      </div>

                      {matchingRepairs.length === 0 ? (
                        <div className="p-3 text-center text-xs text-slate-400">
                          No repair jobs match "{repairSearchQuery}". You can enter repair details manually below.
                        </div>
                      ) : (
                        matchingRepairs.map((r, idx) => {
                          const isSelected = idx === selectedRepairIndex;
                          const rCost = r.actual_price || r.estimated_price;
                          const rAdv = r.advance_paid || 0;
                          const rBal = Math.max(0, rCost - rAdv);

                          return (
                            <div
                              key={r.id}
                              onClick={() => selectRepairJob(r)}
                              onMouseEnter={() => setSelectedRepairIndex(idx)}
                              className={`p-2.5 transition-colors cursor-pointer flex items-center justify-between ${
                                isSelected
                                  ? 'bg-amber-50 border-l-4 border-l-amber-600 font-semibold'
                                  : 'hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex-1 min-w-0 pr-3">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-xs font-black text-amber-950 bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300">
                                    #{r.job_number}
                                  </span>
                                  <span className="font-bold text-xs text-slate-900 truncate">
                                    {r.phone_model}
                                  </span>
                                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-black uppercase ${
                                    r.status === 'completed'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : r.status === 'delivered'
                                      ? 'bg-blue-100 text-blue-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}>
                                    {r.status}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-600">
                                  <span className="font-medium text-slate-800">
                                    👤 {r.customer_name} ({r.customer_phone})
                                  </span>
                                  {r.imei && (
                                    <span className="font-mono text-slate-500">
                                      IMEI: {r.imei}
                                    </span>
                                  )}
                                </div>
                                {r.problem_description && (
                                  <div className="text-[10px] text-slate-400 truncate mt-0.5">
                                    Issue: {r.problem_description}
                                  </div>
                                )}
                              </div>
                              <div className="text-right shrink-0">
                                <div className="text-xs font-black text-slate-900">
                                  Total: {currency} {rCost.toLocaleString()}
                                </div>
                                {rAdv > 0 && (
                                  <div className="text-[10px] text-emerald-700 font-medium">
                                    Adv: -{currency} {rAdv.toLocaleString()}
                                  </div>
                                )}
                                <div className="text-xs font-black text-amber-700 mt-0.5">
                                  Due: {currency} {rBal.toLocaleString()}
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>

                {/* Selected Active Repair Job Confirmation Badge */}
                {selectedRepair && (
                  <div className="p-3 bg-amber-50/90 border-2 border-amber-300 rounded-xl flex items-center justify-between text-xs animate-in fade-in">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-amber-600 text-white flex items-center justify-center font-mono font-bold text-xs shrink-0 shadow-xs">
                        #{selectedRepair.job_number.slice(-3)}
                      </div>
                      <div>
                        <div className="font-bold text-amber-950 flex items-center gap-2">
                          <span>Job #{selectedRepair.job_number} &bull; {selectedRepair.phone_model}</span>
                          <span className="text-[10px] bg-amber-200/80 text-amber-900 px-1.5 py-0.5 rounded font-bold uppercase">
                            {selectedRepair.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-amber-800 font-medium mt-0.5">
                          Customer: <strong>{selectedRepair.customer_name}</strong> ({selectedRepair.customer_phone}) &bull; IMEI: <span className="font-mono">{selectedRepair.imei || '—'}</span>
                        </div>
                        <div className="text-[11px] text-amber-900 font-bold mt-0.5">
                          Total: {currency} {(selectedRepair.actual_price || selectedRepair.estimated_price).toLocaleString()}
                          {selectedRepair.advance_paid > 0 && ` | Adv Paid: -${currency} ${selectedRepair.advance_paid.toLocaleString()}`}
                          {` | Balance Due: ${currency} ${(Math.max(0, (selectedRepair.actual_price || selectedRepair.estimated_price) - (selectedRepair.advance_paid || 0))).toLocaleString()}`}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRepairId(null);
                        setPhoneModel('');
                        setImei('');
                      }}
                      className="text-[11px] font-bold text-slate-500 hover:text-rose-600 px-2 py-1 rounded bg-white hover:bg-rose-50 border border-slate-200 transition-colors cursor-pointer shrink-0"
                    >
                      Change Job
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Device & Warranty Inputs when phone or repair is chosen */}
            {invoiceType !== 'standard' && (
              <div className="mt-3 pt-3 border-t border-slate-100 space-y-2.5 animate-in fade-in">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                      Phone Model
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. iPhone 13 Pro 128GB"
                      value={phoneModel}
                      onChange={e => setPhoneModel(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-semibold border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500 bg-slate-50/50"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                      15-Digit IMEI Number
                    </label>
                    <input
                      type="text"
                      placeholder="358912345678901"
                      value={imei}
                      onChange={e => setImei(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono font-bold border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500 bg-slate-50/50"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                    Warranty Period
                  </label>
                  <select
                    value={isCustomWarranty ? 'CUSTOM' : (warrantyPeriod || '1 Month Checking Warranty')}
                    onChange={e => {
                      const val = e.target.value;
                      if (val === 'CUSTOM') {
                        setIsCustomWarranty(true);
                      } else {
                        setIsCustomWarranty(false);
                        setWarrantyPeriod(val);
                      }
                    }}
                    className="w-full px-3 py-2 text-xs font-semibold border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white"
                  >
                    <option value="1 Month Checking Warranty">1 Month Checking Warranty</option>
                    <option value="3 Months Phone Warranty">3 Months Phone Warranty</option>
                    <option value="6 Months Phone Warranty">6 Months Phone Warranty</option>
                    <option value="1 Year Apple Care Warranty">1 Year Apple Care Warranty</option>
                    <option value="1 Year Company Warranty">1 Year Company Warranty</option>
                    <option value="1 Month Service Warranty">1 Month Service Warranty</option>
                    <option value="3 Months Service Warranty">3 Months Service Warranty</option>
                    <option value="No Warranty">No Warranty</option>
                    <option value="CUSTOM">Custom Warranty Period...</option>
                  </select>
                  {isCustomWarranty && (
                    <input
                      type="text"
                      placeholder="Type custom warranty text..."
                      value={warrantyPeriod}
                      onChange={e => setWarrantyPeriod(e.target.value)}
                      className="mt-2 w-full px-3 py-1.5 text-xs font-semibold border border-brand-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500"
                    />
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Customer Selection Card */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 shrink-0">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <User className="w-3.5 h-3.5" /> Customer Details
              </h3>
              <button
                type="button"
                onClick={() => setShowCustomerPicker(v => !v)}
                className="text-[11px] text-brand-600 hover:text-brand-800 font-bold flex items-center gap-1"
              >
                <Users className="w-3.5 h-3.5" />
                {showCustomerPicker ? 'Close Directory' : 'Pick Existing'}
              </button>
            </div>

            {/* Quick Customer Picker Dropdown */}
            {showCustomerPicker && (
              <div className="mb-3 p-2.5 bg-brand-50/50 rounded-xl border border-brand-200 space-y-2">
                <input
                  type="text"
                  placeholder="Search existing customer by name or phone... (Use ↑ ↓ & Enter)"
                  value={customerSearch}
                  onChange={e => {
                    setCustomerSearch(e.target.value);
                    setSelectedCustIndex(0);
                  }}
                  onKeyDown={e => {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setSelectedCustIndex(prev => Math.min(filteredCustomers.length - 1, prev + 1));
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setSelectedCustIndex(prev => Math.max(0, prev - 1));
                    } else if (e.key === 'Enter') {
                      e.preventDefault();
                      if (filteredCustomers.length > 0 && filteredCustomers[selectedCustIndex]) {
                        const c = filteredCustomers[selectedCustIndex];
                        setCustomerName(c.name);
                        setCustomerPhone(c.phone);
                        setShowCustomerPicker(false);
                      }
                    }
                  }}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500 font-medium"
                  autoFocus
                />
                <div className="max-h-36 overflow-y-auto divide-y divide-slate-100">
                  {filteredCustomers.map((c, idx) => {
                    const isSelected = idx === selectedCustIndex;
                    return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setCustomerName(c.name);
                        setCustomerPhone(c.phone);
                        setShowCustomerPicker(false);
                      }}
                      className={`w-full text-left p-2 rounded-lg flex items-center justify-between text-xs transition-colors ${
                        isSelected ? 'bg-brand-100 font-bold border-l-4 border-l-brand-600' : 'hover:bg-white'
                      }`}
                    >
                      <div>
                        <span className="font-bold text-slate-800 block">{c.name}</span>
                        <span className="font-mono text-slate-500 text-[11px]">{c.phone}</span>
                      </div>
                      {c.credit_balance > 0 && (
                        <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded border border-amber-300">
                          Owes: {currency} {c.credit_balance.toLocaleString()}
                        </span>
                      )}
                    </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="relative">
                <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Customer name (Required for credit)"
                  value={customerName}
                  onChange={e => setCustomerName(e.target.value)}
                  className="pl-9 pr-3 py-2 w-full border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
              <div className="relative">
                <Phone className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Phone number"
                  value={customerPhone}
                  onChange={e => setCustomerPhone(e.target.value)}
                  className="pl-9 pr-3 py-2 w-full border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
            </div>

            {/* Selected Customer Credit Balance Notice */}
            {(() => {
              const tName = customerName.trim().toLowerCase();
              const tPhone = customerPhone.trim();
              if (!tName && !tPhone) return null;

              // Strictly prioritize matching by name if name is entered
              let matchedCust: Customer | undefined;
              if (tName) {
                matchedCust = customers.find(c => c.name.trim().toLowerCase() === tName);
              } else if (tPhone) {
                matchedCust = customers.find(c => c.phone.trim() === tPhone);
              }

              if (!matchedCust) return null;
              const bd = getCustomerCreditBreakdown(matchedCust.id, dataStore.creditTransactions, matchedCust.credit_balance);
              const currentBalance = bd.totalBalance;
              if (currentBalance <= 0) return null;

              return (
                <div className="mt-2.5 p-2.5 bg-amber-50 border border-amber-300 rounded-xl flex items-center justify-between text-xs animate-in fade-in shadow-xs">
                  <div className="flex items-center gap-2 text-amber-900 font-bold">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    <div>
                      <span>Customer owes previous credit: {currency} {currentBalance.toLocaleString()}</span>
                      <span className="text-[11px] font-normal text-amber-800 ml-2">
                        (Goods: {currency} {bd.goodsCredit.toLocaleString()} | Reload: {currency} {bd.reloadCredit.toLocaleString()})
                      </span>
                    </div>
                  </div>
                  <span className="text-[10px] bg-amber-200/90 text-amber-900 font-bold px-2 py-0.5 rounded">
                    Existing Credit: {matchedCust.name}
                  </span>
                </div>
              );
            })()}
          </div>

          {/* Item Search & Barcode Lookup */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 shrink-0">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5" /> Scan Barcode / Search Stock
            </h3>

            <div ref={searchRef} className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 z-10" />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Scan barcode or enter code / product name... (Use ↑ ↓ & Enter)"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setSelectedSearchIndex(prev => Math.min(searchResults.length - 1, prev + 1));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setSelectedSearchIndex(prev => Math.max(0, prev - 1));
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    const cleanQ = searchQuery.trim().toLowerCase();
                    const exactMatch = barcodeMap.get(cleanQ) || codeMap.get(cleanQ);
                    if (exactMatch) {
                      addToCart(exactMatch);
                      return;
                    }
                    if (searchResults.length > 0 && searchResults[selectedSearchIndex]) {
                      addToCart(searchResults[selectedSearchIndex]);
                    }
                  }
                }}
                className="pl-9 pr-3 py-2.5 w-full border-2 border-brand-300 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 bg-brand-50/20"
                autoFocus
              />

              {/* Autocomplete Dropdown with Keyboard Navigation */}
              {showDropdown && (
                <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden max-h-72 overflow-y-auto">
                  {searchResults.map((p, idx) => {
                    const isSelected = idx === selectedSearchIndex;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => addToCart(p)}
                        disabled={p.quantity <= 0}
                        className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 transition-colors border-b border-slate-100 last:border-0 ${
                          isSelected
                            ? 'bg-brand-100 border-l-4 border-l-brand-600'
                            : p.quantity <= 0
                            ? 'bg-slate-50 opacity-50 cursor-not-allowed'
                            : 'hover:bg-brand-50 cursor-pointer'
                        }`}
                      >
                        <div>
                          <span className="font-mono text-[11px] text-slate-400 mr-1.5 bg-slate-100 px-1 py-0.5 rounded">
                            {p.code}
                          </span>
                          <span className={`text-xs ${isSelected ? 'font-black text-brand-900' : 'font-bold text-slate-800'}`}>
                            {p.name}
                          </span>
                          {p.quantity <= 0 ? (
                            <span className="ml-2 text-[11px] text-rose-500 font-bold">Out of Stock</span>
                          ) : (
                            <span className="ml-2 text-[11px] text-slate-400">Stock: {p.quantity}</span>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-black text-brand-700 text-xs">
                            {currency} {p.sell_price.toLocaleString()}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <p className="text-[11px] text-slate-400 mt-2 flex items-center gap-1.5">
              <span>Navigate with <kbd className="bg-slate-100 border border-slate-300 rounded px-1 font-mono text-[10px]">↑</kbd> <kbd className="bg-slate-100 border border-slate-300 rounded px-1 font-mono text-[10px]">↓</kbd> and press <kbd className="bg-slate-100 border border-slate-300 rounded px-1 font-mono text-[10px]">Enter</kbd> to add to cart without mouse</span>
            </p>

            {/* Manual Item Toggle */}
            <button
              type="button"
              onClick={() => setShowManual(v => !v)}
              className="mt-3 flex items-center gap-1 text-xs text-brand-600 hover:text-brand-800 font-bold transition-colors"
            >
              {showManual ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              <span>Add Custom / Service Charge (Manual Item)</span>
            </button>

            {showManual && (
              <div className="mt-3 p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <input
                  type="text"
                  placeholder="Item description *"
                  value={manualDesc}
                  onChange={e => setManualDesc(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
                <div className="flex gap-2">
                  <input
                    type="number"
                    placeholder="Unit price *"
                    value={manualPrice}
                    onChange={e => setManualPrice(e.target.value)}
                    onWheel={e => (e.target as HTMLElement).blur()}
                    min="0"
                    className="flex-1 border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                  <input
                    type="number"
                    placeholder="Qty"
                    value={manualQty}
                    onChange={e => setManualQty(e.target.value)}
                    onWheel={e => (e.target as HTMLElement).blur()}
                    min="1"
                    className="w-16 border border-slate-200 rounded-lg px-2 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500 text-center"
                  />
                  <button
                    type="button"
                    onClick={() => addManualItem()}
                    disabled={!manualDesc.trim() || !manualPrice}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Add
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Stock Notice Banner */}
          {stockNotice && (
            <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-300 text-amber-800 rounded-xl text-xs font-bold animate-in fade-in">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
              <span>{stockNotice}</span>
            </div>
          )}
        </div>

        {/* ═══ RIGHT — Tabbed Section: Customer Cart OR Today's Invoices ═══ */}
        <div className="w-full lg:w-[55%] flex flex-col bg-slate-50 p-4 rounded-2xl border border-slate-200 overflow-hidden">

          {/* Top Tabs */}
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 shrink-0">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRightTab('cart')}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-black transition-all ${
                  rightTab === 'cart'
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
                }`}
              >
                <ShoppingCart className="w-4 h-4" />
                <span>Customer Cart</span>
                {cart.length > 0 && (
                  <span className={`text-[11px] px-1.5 py-0.2 rounded-full font-black ${
                    rightTab === 'cart' ? 'bg-white text-brand-700' : 'bg-brand-600 text-white'
                  }`}>
                    {cart.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setRightTab('today_invoices')}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-black transition-all ${
                  rightTab === 'today_invoices'
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
                }`}
              >
                <Receipt className="w-4 h-4" />
                <span>Today's Invoices</span>
                <span className={`text-[11px] px-1.5 py-0.2 rounded-full font-black ${
                  rightTab === 'today_invoices' ? 'bg-white text-brand-700' : 'bg-slate-200 text-slate-700'
                }`}>
                  {todayInvoices.length}
                </span>
              </button>
            </div>

            {/* Quick Actions in Cart Header */}
            {rightTab === 'cart' && cart.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleHoldBill}
                  className="flex items-center gap-1 text-xs text-amber-700 hover:text-amber-800 font-bold border border-amber-300 bg-amber-50 hover:bg-amber-100 px-2.5 py-1 rounded-lg transition-colors shadow-xs"
                  title="Temporarily hold this bill to serve another customer"
                >
                  <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
                  <span>Hold Bill</span>
                </button>

                {cart.length >= 5 && (
                  <span className="text-[10px] font-bold bg-amber-500/15 text-amber-700 border border-amber-400/40 px-2 py-0.5 rounded-lg flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3 text-amber-600" />
                    <span>A4 1-Page Max (5 Items)</span>
                  </span>
                )}

                <button
                  type="button"
                  onClick={handleClearCart}
                  className="flex items-center gap-1 text-xs text-rose-600 hover:text-rose-700 font-bold border border-rose-200 hover:bg-rose-50 px-2.5 py-1 rounded-lg transition-colors bg-white shadow-xs"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                  <span>Clear</span>
                </button>
              </div>
            )}
          </div>

          {/* TAB 1: CUSTOMER CART */}
          {rightTab === 'cart' ? (
            <div className="flex-1 flex flex-col justify-between overflow-hidden pt-3 gap-3">
              {/* Cart Table Container */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex-1 flex flex-col min-h-0">
                {cart.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-slate-400 py-8">
                    <ShoppingCart className="w-12 h-12 mb-2 text-slate-300 stroke-[1.5]" />
                    <div className="text-sm font-bold text-slate-600">Cart is empty</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Scan a barcode or search products on the left
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2 px-4 py-2 bg-slate-50 border-b border-slate-100 text-[11px] font-bold text-slate-500 uppercase tracking-wider shrink-0">
                      <div className="flex-1">Item Details</div>
                      <div className="w-28 text-center">Quantity</div>
                      <div className="w-24 text-right">Unit Price</div>
                      <div className="w-24 text-right">Total</div>
                      <div className="w-10 text-center">Remove</div>
                    </div>

                    <div className="divide-y divide-slate-100 overflow-y-auto flex-1">
                      {cart.map((item, idx) => {
                        const isAtMaxStock = item.max_stock !== undefined && item.quantity >= item.max_stock;
                        return (
                          <div key={idx} className="flex items-center gap-2 px-4 py-2.5 hover:bg-slate-50/80 transition-colors">
                            {/* Item Name & Code */}
                            <div className="flex-1 min-w-0">
                              <div className="font-bold text-slate-800 text-xs leading-tight truncate">
                                {item.description}
                              </div>
                              <div className="flex items-center gap-2 mt-0.5">
                                {item.code && (
                                  <span className="text-[11px] font-mono text-slate-400 bg-slate-100 px-1 rounded">
                                    {item.code}
                                  </span>
                                )}
                                {item.item_type === 'manual' && (
                                  <span className="text-[11px] bg-amber-100 text-amber-800 font-bold px-1 rounded">
                                    MANUAL
                                  </span>
                                )}
                                {item.max_stock !== undefined && (
                                  <span className="text-[11px] text-slate-400">
                                    (Stock: {item.max_stock})
                                  </span>
                                )}
                                {isOwner && item.cost_price > 0 && (
                                  <span className="text-[10px] font-mono text-slate-500 bg-slate-100 px-1 rounded">
                                    Cost: {currency} {item.cost_price.toLocaleString()}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Qty Controls */}
                            <div className="flex items-center gap-1 w-28 justify-center shrink-0">
                              <button
                                type="button"
                                onClick={() => updateQty(idx, item.quantity - 1)}
                                disabled={item.quantity <= 1}
                                className="w-6 h-6 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-colors text-slate-700"
                              >
                                <Minus className="w-3 h-3" />
                              </button>

                              <input
                                type="number"
                                value={qtyTempInputs[idx] !== undefined ? qtyTempInputs[idx] : item.quantity}
                                onChange={e => {
                                  setQtyTempInputs(prev => ({ ...prev, [idx]: e.target.value }));
                                }}
                                onBlur={() => {
                                  const raw = qtyTempInputs[idx];
                                  if (raw !== undefined) {
                                    const parsed = parseInt(raw) || 1;
                                    updateQty(idx, parsed);
                                    setQtyTempInputs(prev => {
                                      const copy = { ...prev };
                                      delete copy[idx];
                                      return copy;
                                    });
                                  }
                                }}
                                onWheel={e => (e.target as HTMLElement).blur()}
                                className="w-11 text-center border border-slate-200 rounded-lg text-xs font-bold py-0.5 focus:outline-none focus:ring-2 focus:ring-brand-500"
                                min="1"
                                max={item.max_stock}
                              />

                              <button
                                type="button"
                                onClick={() => updateQty(idx, item.quantity + 1)}
                                disabled={isAtMaxStock}
                                title={isAtMaxStock ? 'Max stock reached' : 'Increase quantity'}
                                className="w-6 h-6 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-colors text-slate-700"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>

                            {/* Unit Price */}
                            <div className="w-24 shrink-0">
                              <input
                                type="number"
                                value={item.unit_price}
                                onChange={e => updatePrice(idx, parseFloat(e.target.value) || 0)}
                                onWheel={e => (e.target as HTMLElement).blur()}
                                className="w-full text-right border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-brand-500"
                                min="0"
                              />
                            </div>

                            {/* Row Total */}
                            <div className="w-24 text-right font-black text-slate-900 text-xs shrink-0">
                              {currency} {(item.quantity * item.unit_price).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </div>

                            {/* Delete Button */}
                            <div className="w-10 flex justify-center shrink-0">
                              <button
                                type="button"
                                onClick={() => removeItem(idx)}
                                className="w-7 h-7 flex items-center justify-center rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-500 hover:text-rose-700 transition-colors"
                                title="Remove item from bill"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              {/* Checkout & Settlement Card */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 space-y-2.5 shrink-0">
                {/* Payment Method Switcher */}
                <div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('cash')}
                      className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold border-2 transition-all ${
                        paymentMethod === 'cash'
                          ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                          : 'border-slate-200 text-slate-600 hover:border-emerald-300 hover:text-emerald-600 bg-white'
                      }`}
                    >
                      <Banknote className="w-3.5 h-3.5" /> Cash
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('card')}
                      className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold border-2 transition-all ${
                        paymentMethod === 'card'
                          ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                          : 'border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-600 bg-white'
                      }`}
                    >
                      <CreditCard className="w-3.5 h-3.5" /> Card
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('credit')}
                      className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold border-2 transition-all ${
                        paymentMethod === 'credit'
                          ? 'bg-amber-500 border-amber-500 text-white shadow-sm'
                          : 'border-slate-200 text-slate-600 hover:border-amber-300 hover:text-amber-600 bg-white'
                      }`}
                    >
                      <AlertCircle className="w-3.5 h-3.5" /> Credit Sale
                    </button>
                  </div>
                </div>

                {/* iPhone / Phone Exchange (Trade-In) Option */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={hasExchange}
                        onChange={(e) => setHasExchange(e.target.checked)}
                        className="w-4 h-4 text-brand-600 rounded border-slate-300 focus:ring-brand-500 cursor-pointer"
                      />
                      <Smartphone className="w-4 h-4 text-indigo-600" />
                      <span>Phone / iPhone Exchange (Trade-In)</span>
                    </label>
                    {hasExchange && parsedExchange > 0 && (
                      <span className="text-xs font-black font-mono text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                        - {currency} {parsedExchange.toLocaleString()}
                      </span>
                    )}
                  </div>

                  {hasExchange && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 border-t border-slate-200 text-xs">
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                          Exchanged Model *
                        </label>
                        <input
                          type="text"
                          value={exchangeModel}
                          onChange={(e) => setExchangeModel(e.target.value)}
                          placeholder="e.g. iPhone 11 64GB"
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                          Device IMEI
                        </label>
                        <input
                          type="text"
                          value={exchangeImei}
                          onChange={(e) => setExchangeImei(e.target.value.replace(/[^0-9]/g, '').slice(0, 15))}
                          placeholder="15-digit IMEI"
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                          Trade-In Valuation ({currency}) *
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={exchangeValuation}
                          onChange={(e) => setExchangeValuation(e.target.value)}
                          placeholder="e.g. 45000"
                          className="w-full px-2.5 py-1.5 bg-white border border-indigo-300 rounded-lg text-xs font-bold text-indigo-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                      <div className="sm:col-span-3 text-[11px] text-indigo-700 font-medium bg-indigo-50/70 p-1.5 rounded-lg border border-indigo-100">
                        Trade-in allowance is deducted from customer bill & auto-stocked as pre-owned inventory.
                      </div>
                    </div>
                  )}
                </div>

                {/* Subtotal, Discount & Paid Summary */}
                <div className="flex gap-3">
                  <div className="flex-1 bg-slate-50 rounded-xl p-2.5 space-y-1 text-xs">
                    <div className="flex justify-between text-slate-500">
                      <span>Subtotal</span>
                      <span className="font-semibold">{currency} {subtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                    </div>
                    {clampedDiscount > 0 && (
                      <div className="flex justify-between text-rose-600">
                        <span>Discount</span>
                        <span className="font-semibold">- {currency} {clampedDiscount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                      </div>
                    )}
                    {hasExchange && parsedExchange > 0 && (
                      <div className="flex justify-between text-indigo-700 font-semibold">
                        <span>Trade-In ({exchangeModel || 'Old Phone'})</span>
                        <span>- {currency} {parsedExchange.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                      </div>
                    )}
                    {isOwner && totalCartCost > 0 && (
                      <div className="flex justify-between text-slate-500 font-mono text-[10.5px]">
                        <span>Item Cost Total (Admin)</span>
                        <span>{currency} {totalCartCost.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-slate-900 font-black text-sm pt-1 border-t border-slate-200">
                      <span>Grand Total</span>
                      <span>{currency} {grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5 w-44">
                    <div>
                      <div className="flex justify-between text-[11px] font-bold text-slate-500 uppercase">
                        <span>Discount ({currency})</span>
                        {clampedDiscount > 0 && (
                          <span className="text-emerald-700 font-mono">Max: {subtotal}</span>
                        )}
                      </div>
                      <input
                        type="number"
                        value={discount}
                        onChange={e => {
                          const val = e.target.value;
                          const num = parseFloat(val) || 0;
                          if (num > subtotal) {
                            setDiscount(String(subtotal));
                          } else {
                            setDiscount(val);
                          }
                        }}
                        onWheel={e => (e.target as HTMLElement).blur()}
                        min="0"
                        max={subtotal}
                        className="mt-0.5 w-full text-right border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-brand-500"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-slate-500 uppercase">
                        {isCreditSale ? 'Credit Sale Amount' : `Paid Amount (${currency})`}
                      </label>
                      <input
                        type="number"
                        value={isCreditSale ? grandTotal.toFixed(2) : amountPaid}
                        placeholder={grandTotal.toFixed(2)}
                        onChange={e => {
                          if (!isCreditSale) {
                            setAmountPaid(e.target.value);
                          }
                        }}
                        onWheel={e => (e.target as HTMLElement).blur()}
                        disabled={isCreditSale}
                        className="mt-0.5 w-full text-right border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:bg-slate-100 disabled:text-slate-400"
                        min="0"
                      />
                    </div>
                  </div>
                </div>

                {/* Change or Balance Due Indicators */}
                {!isCreditSale && changeDue > 0 && (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1 flex justify-between items-center text-xs">
                    <span className="text-emerald-700 font-bold">Change Due to Customer:</span>
                    <span className="text-sm font-black text-emerald-800">
                      {currency} {changeDue.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                )}

                {balanceDue > 0 && (
                  <div className={`rounded-lg px-3 py-1 flex justify-between items-center text-xs border ${
                    isCreditSale
                      ? 'bg-amber-50 border-amber-200 text-amber-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}>
                    <span className="font-bold">
                      {isCreditSale ? 'Full Amount on Credit:' : 'Balance Due (Unsettled):'}
                    </span>
                    <span className="text-sm font-black">
                      {currency} {balanceDue.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                )}

                {/* Confirm Error Alert */}
                {confirmError && (
                  <div className="flex items-center gap-2 text-rose-600 text-xs font-semibold bg-rose-50 border border-rose-200 rounded-lg px-3 py-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{confirmError}</span>
                  </div>
                )}

                {/* Confirm Button */}
                <button
                  type="button"
                  onClick={handleConfirmClick}
                  disabled={cart.length === 0}
                  className="w-full flex items-center justify-center gap-2 py-3 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-black text-xs uppercase tracking-wide rounded-xl transition-all active:scale-[0.98] shadow-md shadow-emerald-600/25"
                >
                  <CheckCircle className="w-4 h-4" />
                  <span>Confirm Sale & Issue Invoice</span>
                </button>
              </div>
            </div>
          ) : (
            /* TAB 2: TODAY'S INVOICES */
            <div className="flex-1 flex flex-col overflow-hidden pt-3 min-h-0">
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex-1 flex flex-col">
                <div className="overflow-x-auto overflow-y-auto flex-1">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 text-slate-500 font-bold uppercase text-[11px] tracking-wider sticky top-0 border-b border-slate-200 z-10">
                      <tr>
                        <th className="py-2.5 px-3">Bill #</th>
                        <th className="py-2.5 px-3">Time</th>
                        <th className="py-2.5 px-3">Customer</th>
                        <th className="py-2.5 px-3">Items</th>
                        <th className="py-2.5 px-3">Pay Mode</th>
                        <th className="py-2.5 px-3 text-right">Total</th>
                        <th className="py-2.5 px-3 text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {todayInvoices.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-12 text-center text-slate-400">
                            <Receipt className="w-8 h-8 mx-auto mb-2 opacity-30" />
                            <div className="text-xs font-semibold">No bills created today yet</div>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              Issue a sale to record today's first invoice
                            </div>
                          </td>
                        </tr>
                      ) : (
                        todayInvoices.map(inv => (
                          <tr
                            key={inv.id}
                            onClick={() => handleViewInvoice(inv)}
                            className="hover:bg-brand-50/60 cursor-pointer transition-colors"
                          >
                            <td className="py-2.5 px-3 font-bold font-mono text-brand-600">
                              {inv.invoice_number}
                            </td>
                            <td className="py-2.5 px-3 text-slate-500">
                              {new Date(inv.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-slate-800">{inv.customer_name || 'Walk-in'}</div>
                              {inv.customer_phone && <div className="text-[11px] text-slate-400">{inv.customer_phone}</div>}
                            </td>
                            <td className="py-2.5 px-3 max-w-[150px]">
                              {inv.items && inv.items.length > 0 ? (
                                <div className="truncate font-medium text-slate-700">
                                  {inv.items.map(it => `${it.quantity}× ${it.description}`).join(', ')}
                                </div>
                              ) : <span className="text-slate-400">—</span>}
                            </td>
                            <td className="py-2.5 px-3">
                              <span className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                                inv.payment_method === 'cash' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : inv.payment_method === 'card' ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}>
                                {inv.payment_method}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right font-extrabold text-slate-900">
                              {currency} {inv.total_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </td>
                            <td className="py-2.5 px-3 text-center" onClick={e => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => handleViewInvoice(inv)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs active:scale-95"
                              >
                                <Printer className="w-3 h-3" /> View / Print
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Recall Held Bills Modal */}
      {showRecallModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in"
          onClick={e => { if (e.target === e.currentTarget) setShowRecallModal(false); }}
        >
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-lg w-full p-6 text-slate-800 modal-animate">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                <PauseCircle className="w-4 h-4 text-amber-600" />
                <span>Recall Held Bills ({heldBills.length})</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowRecallModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 max-h-72 overflow-y-auto space-y-2">
              {heldBills.map(bill => {
                const billTotal = bill.items.reduce((s, it) => s + it.quantity * it.unit_price, 0);
                return (
                  <div
                    key={bill.id}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3 hover:bg-brand-50/50 transition-colors"
                  >
                    <div>
                      <div className="font-bold text-xs text-slate-900 flex items-center gap-2">
                        <span>{bill.customerName || 'Walk-in Customer'}</span>
                        <span className="text-[11px] font-mono text-slate-400">{bill.timestamp}</span>
                        {bill.id.startsWith('HOLD-AUTO-') && (
                          <span className="text-[10px] font-black uppercase bg-amber-100 text-amber-800 border border-amber-300 px-1.5 py-0.2 rounded flex items-center gap-1">
                            <PauseCircle className="w-2.5 h-2.5" /> Auto-Held
                          </span>
                        )}
                        {bill.invoiceType && bill.invoiceType !== 'standard' && (
                          <span className="text-[10px] font-bold uppercase bg-brand-100 text-brand-800 px-1.5 py-0.2 rounded">
                            {bill.invoiceType.replace('_', ' ')}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {bill.items.length} item(s) {bill.phoneModel ? `· ${bill.phoneModel}` : ''} · {currency} {billTotal.toLocaleString()}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleRecallBill(bill)}
                        className="flex items-center gap-1 px-3 py-1.5 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-xs font-bold shadow-xs transition-colors"
                      >
                        <PlayCircle className="w-3.5 h-3.5" />
                        <span>Resume</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteHeldBill(bill.id)}
                        className="p-1.5 hover:bg-rose-100 text-rose-500 rounded-lg transition-colors"
                        title="Discard held bill"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Partial Payment Confirmation Dialog */}
      <ConfirmDialog
        isOpen={partialPaymentConfirm}
        title="Unsettled Balance Confirmation"
        message={`Customer is paying ${currency} ${parsedPaid.toLocaleString()}, which is less than the Grand Total of ${currency} ${grandTotal.toLocaleString()}. An unpaid balance of ${currency} ${(grandTotal - parsedPaid).toLocaleString()} will be recorded as credit. Do you wish to proceed?`}
        confirmLabel="Record as Partial & Continue"
        cancelLabel="Back to Payment"
        variant="warning"
        onConfirm={executeConfirmInvoice}
        onCancel={() => setPartialPaymentConfirm(false)}
      />

      {/* Print Invoice Modal */}
      <PrintInvoiceModal
        isOpen={showPrintModal}
        invoice={selectedInvoice}
        onClose={() => {
          setShowPrintModal(false);
          searchInputRef.current?.focus();
        }}
      />

      {/* Cash Drawer & Day-End Closing Modal */}
      <CashDrawerModal
        isOpen={showDrawerModal}
        onClose={() => setShowDrawerModal(false)}
      />

      {/* Instant IMEI Warranty Lookup Modal */}
      <ImeiWarrantyModal
        isOpen={showWarrantyModal}
        onClose={() => setShowWarrantyModal(false)}
      />

      {/* 5-Item A4 Invoice Limit Warning Modal (Portaled) */}
      {pendingItemWarning && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-950/80 animate-in fade-in">
          <div className="bg-slate-900 border-2 border-amber-500/60 rounded-2xl shadow-2xl max-w-md w-full p-6 text-slate-100 modal-animate">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-3 bg-amber-500/20 border border-amber-500/40 rounded-xl text-amber-400">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-base text-white">Item Limit Notice</h3>
                <p className="text-xs text-amber-300 font-medium">Single A4 Page Invoice Advice</p>
              </div>
            </div>

            <div className="bg-amber-950/30 border border-amber-500/30 rounded-xl p-3.5 mb-5 space-y-2 text-xs text-slate-200">
              <p>
                For a single-page A4 invoice, we recommend <strong>up to 5 items</strong>.
              </p>
              <p className="text-amber-200 font-semibold">
                This bill already has {cart.length} items. Adding more may print it on 2 pages.
              </p>
              {pendingItemWarning.product && (
                <div className="mt-2 pt-2 border-t border-amber-500/30 text-xs font-mono text-white">
                  + Add Item: {pendingItemWarning.product.name}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setPendingItemWarning(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (pendingItemWarning.type === 'inventory' && pendingItemWarning.product) {
                    addToCart(pendingItemWarning.product, true);
                  } else if (pendingItemWarning.type === 'manual') {
                    addManualItem(true);
                  }
                  setPendingItemWarning(null);
                }}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black shadow-lg shadow-amber-600/30 transition-all cursor-pointer"
              >
                Add Anyway
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* POS Quick Daily Staff Expense Modal */}
      <Modal
        isOpen={showStaffExpenseModal}
        onClose={() => setShowStaffExpenseModal(false)}
        title="Record Staff Daily Expense (Cash Out)"
        subtitle="Quick deduction from drawer for staff meals, tea, or allowances"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleRecordPosStaffExpense} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Staff Member *
              </label>
              <select
                value={posExpEmpId}
                onChange={(e) => setPosExpEmpId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-brand-500"
              >
                <option value="">All Staff / General</option>
                {dataStore.profiles.filter(p => p.active).map((emp) => (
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
                value={posExpCategory}
                onChange={(e) => setPosExpCategory(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold text-slate-800 focus:ring-2 focus:ring-brand-500"
              >
                <option value="staff_meals">🍛 Staff Meals / Food</option>
                <option value="tea_refreshment">☕ Tea & Refreshments</option>
                <option value="transport">🚗 Staff Transport / Fuel</option>
                <option value="staff_allowance">💵 Daily Allowance / Advance</option>
                <option value="misc">📦 Other Petty Expense</option>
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
                value={posExpAmount}
                onChange={(e) => setPosExpAmount(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-black text-rose-700 font-mono focus:ring-2 focus:ring-brand-500 text-sm"
                autoFocus
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Title / Note (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Lunch for Nuwan"
                value={posExpTitle}
                onChange={(e) => setPosExpTitle(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500"
              />
            </div>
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
              Deduct & Record Expense
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
