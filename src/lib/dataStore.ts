import { isLiveSupabaseConfigured, supabase, generateUuid } from './supabase';
import {
  fetchProducts as sbFetchProducts,
  createProduct as sbCreateProduct,
  updateProduct as sbUpdateProduct,
  deleteProduct as sbDeleteProduct,
} from '../services/productService';
import {
  createCustomer as sbCreateCustomer,
  updateCustomer as sbUpdateCustomer,
  createCustomerCreditTransaction as sbCreateCreditTx,
  createDealerReload as sbCreateDealerReload,
  updateDealerReload as sbUpdateDealerReload,
} from '../services/customerService';
import {
  createSupplier as sbCreateSupplier,
  createSupplierPayment as sbCreateSupplierPayment,
} from '../services/supplierService';
import {
  createInvoiceWithItems as sbCreateInvoice,
  updateInvoiceNotes as sbUpdateInvoiceNotes,
  deleteInvoice as sbDeleteInvoice,
} from '../services/invoiceService';
import {
  createRepair as sbCreateRepair,
  updateRepair as sbUpdateRepair,
  addRepairPart as sbAddRepairPart,
  removeRepairPart as sbRemoveRepairPart,
} from '../services/repairService';
import { createPurchaseWithItems as sbCreatePurchase } from '../services/purchaseService';
import { adjustProductStock as sbAdjustStock } from '../services/inventoryService';
import {
  updateShopSettings as sbUpdateShopSettings,
  updateProfileRow as sbUpdateProfile,
  createExpense as sbCreateExpense,
  deleteExpenseRow as sbDeleteExpense,
  createSalary as sbCreateSalary,
} from '../services/dashboardService';
import type { CloudSync, Collections } from './cloudSync';
import { 
  initialShopSettings, initialProfiles, initialCategories, initialSuppliers, 
  initialProducts, initialCustomers, initialCreditTransactions, 
  initialDealerReloads, initialRepairs, initialInvoices, initialExpenses, initialSalaries 
} from './mockData';
import { 
  ShopSettings, Profile, Category, Supplier, Product, Customer, 
  CustomerCreditTransaction, DealerReload, Invoice, InvoiceItem, 
  Repair, RepairPartUsed, Expense, Salary, UserRole,
  StockAdjustmentLog, StockAdjustmentReason, SupplierPayment,
  CashDrawerClosing, BankDeposit
} from '../types/database';
import { getCustomerCreditBreakdown } from './customerCredit';
import { localDay, monthLocal, todayLocal } from './dates';
import { repairPayments } from './repairCash';

// Local storage keys for persistent offline / demo state
const STORAGE_PREFIX = 'ayesh_phones_';

function getStoredItem<T>(key: string, defaultValue: T): T {
  try {
    if (typeof localStorage === 'undefined') return defaultValue;
    const item = localStorage.getItem(STORAGE_PREFIX + key);
    return item ? JSON.parse(item) : defaultValue;
  } catch {
    return defaultValue;
  }
}

// 'saved_at' says how new the browser copy is, so startup can compare it with the disk copy
let localWriteFailed = false;

function setStoredItem<T>(key: string, value: T): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
    if (!localWriteFailed && !key.startsWith('seq_')) {
      localStorage.setItem(STORAGE_PREFIX + 'saved_at', JSON.stringify(new Date().toISOString()));
    }
  } catch (e: any) {
    localWriteFailed = true; // browser copy is incomplete: trust the disk copy next start
    try {
      localStorage.setItem(STORAGE_PREFIX + 'saved_at', JSON.stringify('0'));
    } catch {}
    if (e?.name === 'QuotaExceededError' || e?.code === 22) {
      console.warn(`[Storage Quota Warning]: LocalStorage reached browser limit on "${key}". Persistent Electron disk snapshot is actively securing data.`);
    } else {
      console.error('Storage save error', e);
    }
  }
}

export class DataStore {
  private static instance: DataStore;

  // Read before anything is written during startup
  private startStamp = getStoredItem('saved_at', '');
  private hadLocalData = getStoredItem<unknown>('invoices', null) !== null;
  private diskReady = true;
  
  settings: ShopSettings = getStoredItem('settings', initialShopSettings);
  profiles: Profile[] = getStoredItem('profiles', initialProfiles).filter((p) => p.id !== 'p-tech-002');
  categories: Category[] = getStoredItem('categories', initialCategories);
  suppliers: Supplier[] = getStoredItem('suppliers', initialSuppliers);
  products: Product[] = getStoredItem('products', initialProducts);
  customers: Customer[] = getStoredItem('customers', initialCustomers);
  creditTransactions: CustomerCreditTransaction[] = getStoredItem('credit_transactions', initialCreditTransactions);
  dealerReloads: DealerReload[] = getStoredItem('dealer_reloads', initialDealerReloads);
  repairs: Repair[] = getStoredItem('repairs', initialRepairs);
  invoices: Invoice[] = getStoredItem('invoices', initialInvoices);
  expenses: Expense[] = getStoredItem('expenses', initialExpenses);
  salaries: Salary[] = getStoredItem('salaries', initialSalaries);
  stockAdjustments: StockAdjustmentLog[] = getStoredItem('stock_adjustments', []);
  supplierPayments: SupplierPayment[] = getStoredItem('supplier_payments', []);
  drawerClosings: CashDrawerClosing[] = getStoredItem('drawer_closings', []);
  bankDeposits: BankDeposit[] = getStoredItem('bank_deposits', []);

  private listeners: Set<() => void> = new Set();

  private constructor() {
    // Migrate settings to Ahesh Mobile Nochchiyagama if older settings are cached
    if (
      this.settings.shop_name === 'Ayesh Phones & Mobile Care' || 
      this.settings.shop_name === 'Ayesh Mobile' || 
      this.settings.shop_name?.includes('Ayesh') || 
      !this.settings.website || 
      this.settings.website.includes('ayesh')
    ) {
      this.settings = { 
        ...this.settings, 
        shop_name: 'Ahesh Mobile',
        website: 'www.aheshmobile.lk',
        whatsapp_template_repair_ready: (this.settings.whatsapp_template_repair_ready || initialShopSettings.whatsapp_template_repair_ready).replace(/Ayesh/g, 'Ahesh'),
        whatsapp_template_repair_delivered: (this.settings.whatsapp_template_repair_delivered || initialShopSettings.whatsapp_template_repair_delivered).replace(/Ayesh/g, 'Ahesh'),
        whatsapp_template_credit_reminder: (this.settings.whatsapp_template_credit_reminder || initialShopSettings.whatsapp_template_credit_reminder).replace(/Ayesh/g, 'Ahesh'),
      };
      setStoredItem('settings', this.settings);
    }
    this.migrateProfiles();

    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (e) => {
        if (e.key && e.key.startsWith(STORAGE_PREFIX)) {
          this.reloadFromStorage();
          this.notify();
        }
      });

      // Cross-tab & Mobile Web Portal BroadcastChannel for zero-latency local sync
      if ('BroadcastChannel' in window) {
        try {
          const bc = new BroadcastChannel('ayesh_pos_realtime_sync');
          bc.onmessage = (event) => {
            const { action, payload } = event.data || {};
            if (action === 'EXPENSE_ADDED' && payload) {
              const exists = this.expenses.some((e) => e.id === payload.id);
              if (!exists) {
                this.expenses.unshift(payload);
                setStoredItem('expenses', this.expenses);
                this.notify();
              }
            } else if (action === 'FORCE_REFRESH') {
              this.reloadFromStorage();
              this.notify();
            }
          };
        } catch (err) {
          console.warn('BroadcastChannel sync init:', err);
        }
      }

      // Listen to remote expenses arriving via local HTTP sync server in Electron
      if ((window as any).electronAPI?.onRemoteExpense) {
        (window as any).electronAPI.onRemoteExpense((exp: any) => {
          if (exp && exp.id) {
            const exists = this.expenses.some((e) => e.id === exp.id);
            if (!exists) {
              this.expenses.unshift(exp);
              setStoredItem('expenses', this.expenses);
              this.notify();
            }
          }
        });
      }

      if ((window as any).electronAPI?.onRemoteRefresh) {
        (window as any).electronAPI.onRemoteRefresh(() => {
          this.reloadFromStorage();
          this.notify();
        });
      }

      // Automated background sync for mobile portal expenses every 10 seconds
      setInterval(() => {
        this.syncMobileExpenses().catch(() => {});
      }, 10000);

      // Initial auto-sync and snapshot broadcast on startup
      setTimeout(() => {
        this.syncMobileExpenses().catch(() => {});
        this.broadcastPortalSnapshot();
      }, 1500);

      // The cloud copy is authoritative when configured: no local repair or disk restore
      if (!isLiveSupabaseConfigured) this.healCustomerBalances();

      // Startup: use the disk copy only if the browser copy is missing or older
      if (!isLiveSupabaseConfigured && window.electronAPI?.loadLocalDatabase) {
        this.diskReady = false; // do not overwrite the disk copy before reading it
        window.electronAPI.loadLocalDatabase().then((res) => {
          try {
            if (res && res.success && res.data) this.restoreFromDisk(JSON.parse(res.data));
          } catch (e) {
            console.error('Failed to restore from disk snapshot:', e);
          }
          this.diskReady = true;
          this.healCustomerBalances();
          this.saveToDiskNow();
        });
      }
      setTimeout(() => this.broadcastPortalSnapshot(), 1200);
    }
  }

  private restoreFromDisk(disk: any): void {
    const newer = !!this.startStamp && String(disk.savedAt || '') > this.startStamp;
    if (this.hadLocalData && !newer) return;
    for (const name of Object.keys(this.cloudCollections())) {
      const value = name === 'settings' ? disk.settings && [disk.settings] : disk[name];
      if (Array.isArray(value)) this.applyCloudCollection(name, value);
    }
    this.migrateProfiles();
    this.notify();
  }

  private migrateProfiles(): void {
    const LEGACY_1234_HASH = '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4';
    const ROLE_HASHES: Record<UserRole, string> = {
      owner: '9d8805abeeaa55fbc13a422b7e057c329eb5921ad01f8dec4baf56d922d4ec53', // Ahesh2315@
      staff: 'fa54f6e92c24f21e9c8eee5ade1622e507f2f4b4fb7ab60723d73174eed119ee', // Ahesh1234
      technician: '83be6f17ac2e537a712795ad25e4934cc6a86105913f60b5fc7d9e3bb7433ac1', // Gihan1234
    };
    let profilesChanged = false;
    this.profiles = this.profiles.map((p) => {
      const updated = { ...p };
      if (!updated.password_hash || updated.password_hash === LEGACY_1234_HASH) {
        updated.password_hash = ROLE_HASHES[updated.role] || ROLE_HASHES.staff;
        profilesChanged = true;
      }
      if (updated.full_name?.includes('Ayesh')) {
        updated.full_name = updated.full_name.replace(/Ayesh/g, 'Ahesh');
        profilesChanged = true;
      }
      if (updated.email?.includes('ayesh')) {
        updated.email = updated.email.replace(/ayesh/g, 'ahesh');
        profilesChanged = true;
      }
      return updated;
    });
    if (profilesChanged) {
      setStoredItem('profiles', this.profiles);
    }
  }

  public reloadFromStorage() {
    this.settings = getStoredItem('settings', initialShopSettings);
    this.profiles = getStoredItem('profiles', initialProfiles).filter((p) => p.id !== 'p-tech-002');
    this.categories = getStoredItem('categories', initialCategories);
    this.suppliers = getStoredItem('suppliers', initialSuppliers);
    this.products = getStoredItem('products', initialProducts);
    this.customers = getStoredItem('customers', initialCustomers);
    this.creditTransactions = getStoredItem('credit_transactions', initialCreditTransactions);
    this.dealerReloads = getStoredItem('dealer_reloads', initialDealerReloads);
    this.repairs = getStoredItem('repairs', initialRepairs);
    this.invoices = getStoredItem('invoices', initialInvoices);
    this.expenses = getStoredItem('expenses', initialExpenses);
    this.salaries = getStoredItem('salaries', initialSalaries);
    this.stockAdjustments = getStoredItem('stock_adjustments', []);
    this.supplierPayments = getStoredItem('supplier_payments', []);
    this.drawerClosings = getStoredItem('drawer_closings', []);
    this.bankDeposits = getStoredItem('bank_deposits', []);
  }

  public static getInstance(): DataStore {
    if (!DataStore.instance) {
      DataStore.instance = new DataStore();
    }
    return DataStore.instance;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private diskSaveTimeout: any = null;

  public broadcastPortalSnapshot() {
    try {
      const snapshot = {
        timestamp: Date.now(),
        invoices: this.invoices.slice(0, 150),
        repairs: this.repairs.slice(0, 150),
        expenses: this.expenses.slice(0, 150),
        settings: this.settings,
      };

      // 1. Electron IPC broadcast
      if (typeof window !== 'undefined' && (window as any).electronAPI?.broadcastSnapshot) {
        (window as any).electronAPI.broadcastSnapshot(snapshot);
      }

      // 2. BroadcastChannel
      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        try {
          const bc = new BroadcastChannel('ayesh_pos_realtime_sync');
          bc.postMessage({ action: 'PORTAL_SNAPSHOT', payload: snapshot });
        } catch {}
      }

      // 3. Dual HTTP POST to local ports
      if (typeof window !== 'undefined') {
        const host = window.location.hostname || 'localhost';
        const str = JSON.stringify(snapshot);
        const headers = { 'Content-Type': 'application/json' };
        fetch(`http://${host}:5173/api/save-snapshot`, { method: 'POST', headers, body: str }).catch(() => {});
        fetch(`http://${host}:5182/api/save-snapshot`, { method: 'POST', headers, body: str }).catch(() => {});
      }
    } catch (e) {
      console.warn('broadcastPortalSnapshot error:', e);
    }
  }

  public saveToDiskNow() {
    this.broadcastPortalSnapshot();
    if (this.diskReady && typeof window !== 'undefined' && window.electronAPI?.saveLocalDatabase) {
      try {
        const snapshot = {
          settings: this.settings,
          profiles: this.profiles,
          categories: this.categories,
          suppliers: this.suppliers,
          products: this.products,
          customers: this.customers,
          creditTransactions: this.creditTransactions,
          dealerReloads: this.dealerReloads,
          repairs: this.repairs,
          invoices: this.invoices,
          expenses: this.expenses,
          salaries: this.salaries,
          stockAdjustments: this.stockAdjustments,
          supplierPayments: this.supplierPayments,
          drawerClosings: this.drawerClosings,
          bankDeposits: this.bankDeposits,
          savedAt: (!localWriteFailed && getStoredItem('saved_at', '')) || new Date().toISOString(),
        };
        window.electronAPI.saveLocalDatabase(JSON.stringify(snapshot, null, 2));
      } catch (err) {
        console.error('Disk save snapshot error:', err);
      }
    }
  }

  private notify() {
    this.listeners.forEach((fn) => fn());
    if (this.diskSaveTimeout) {
      clearTimeout(this.diskSaveTimeout);
    }
    this.diskSaveTimeout = setTimeout(() => {
      this.saveToDiskNow();
    }, 400);
  }

  // --------------------------------------------------------------------------
  // Cloud sync (see cloudSync.ts)
  // --------------------------------------------------------------------------
  private cloud: CloudSync | null = null;

  private batching = false;
  private pendingSyncs: Promise<void>[] = [];
  public lastSyncError: string | null = null;

  /** Send everything done inside fn to the cloud as one all-or-nothing operation. */
  batch(fn: () => void): string | undefined {
    this.batching = true;
    this.lastSyncError = null;
    try {
      fn();
    } finally {
      this.batching = false;
    }
    return this.cloud?.capture();
  }

  /** False when Supabase or cloud sync refused the operation. */
  async confirmSaved(op: string | undefined): Promise<boolean> {
    if (isLiveSupabaseConfigured && supabase) {
      const pending = [...this.pendingSyncs];
      if (pending.length === 0) return true;
      try {
        await Promise.all(pending);
        return true;
      } catch (e: any) {
        this.lastSyncError = e?.message || 'Supabase database update failed.';
        // Reconcile products from Supabase so POS never shows stale local stock
        await this.refreshProductsFromSupabase();
        return false;
      }
    }
    if (!this.cloud || !op) return true;
    try {
      if (await this.cloud.sync()) this.refreshFromCloud();
    } catch (e) {
      console.warn('Cloud save pending:', e); // stays queued; saving pauses until online
    }
    return !this.cloud.wasRejected(op);
  }

  async refreshProductsFromSupabase(): Promise<void> {
    if (!isLiveSupabaseConfigured || !supabase) return;
    try {
      const products = await sbFetchProducts();
      this.products = products;
      this.notify();
    } catch (err) {
      console.warn('[Supabase] Failed to refresh products:', err);
    }
  }

  // With the cloud, let stock go below zero locally so the server can refuse it
  private takeStock(quantity: number, taken: number): number {
    return this.cloud ? quantity - taken : Math.max(0, quantity - taken);
  }

  attachCloud(cloud: CloudSync): void {
    this.cloud = cloud;
  }

  cloudCollections(): Collections {
    return {
      settings: [this.settings],
      profiles: this.profiles,
      categories: this.categories,
      suppliers: this.suppliers,
      products: this.products,
      customers: this.customers,
      creditTransactions: this.creditTransactions,
      dealerReloads: this.dealerReloads,
      repairs: this.repairs,
      invoices: this.invoices,
      expenses: this.expenses,
      salaries: this.salaries,
      stockAdjustments: this.stockAdjustments,
      supplierPayments: this.supplierPayments,
      drawerClosings: this.drawerClosings,
      bankDeposits: this.bankDeposits,
    } as unknown as Collections;
  }

  applyCloudCollection(name: string, docs: any[]): void {
    if (name === 'settings') {
      if (docs[0]) this.settings = docs[0];
    } else {
      (this as any)[name] = docs.slice(); // new array so screens re-render
    }
    const key = name.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase());
    setStoredItem(key, name === 'settings' ? this.settings : docs);
  }

  refreshFromCloud(): void {
    this.notify();
  }

  private syncToSupabase(task: () => Promise<void>): void {
    if (!isLiveSupabaseConfigured || !supabase) return;
    const promise = task()
      .catch((err: any) => {
        const rawMsg = err?.message || 'Failed to save change to Supabase.';
        const msg = rawMsg.toLowerCase().includes('permission denied')
          ? 'Supabase permission denied: sign in once under Settings → Database Connection → Supabase Cloud Account Login.'
          : rawMsg;
        this.lastSyncError = msg;
        console.error('[Supabase Sync Error]:', err);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('supabase:sync-error', { detail: msg })
          );
        }
        throw err;
      })
      .finally(() => {
        this.pendingSyncs = this.pendingSyncs.filter((p) => p !== promise);
      });
    this.pendingSyncs.push(promise);
    // Prevent unhandled rejection warning when caller does not await confirmSaved()
    promise.catch(() => {});
  }

  private async getAuthUserId(): Promise<string | undefined> {
    if (!supabase) return undefined;
    const { data } = await supabase.auth.getSession();
    return data.session?.user?.id;
  }

  hydrateFromSupabase(data: {
    settings?: ShopSettings;
    profiles?: Profile[];
    categories?: Category[];
    suppliers?: Supplier[];
    products?: Product[];
    customers?: Customer[];
    creditTransactions?: CustomerCreditTransaction[];
    dealerReloads?: DealerReload[];
    repairs?: Repair[];
    invoices?: Invoice[];
    expenses?: Expense[];
    salaries?: Salary[];
    supplierPayments?: SupplierPayment[];
  }): void {
    if (data.settings) this.settings = data.settings;
    if (data.profiles && data.profiles.length > 0) {
      // Preserve local POS login profiles (and their password_hash) when merging DB profiles
      const merged = [...this.profiles];
      for (const dbProf of data.profiles) {
        const idx = merged.findIndex(
          (p) => p.id === dbProf.id || p.email.toLowerCase() === dbProf.email.toLowerCase()
        );
        if (idx !== -1) {
          merged[idx] = { ...merged[idx], ...dbProf, password_hash: merged[idx].password_hash };
        } else {
          merged.push(dbProf);
        }
      }
      this.profiles = merged;
    }
    if (data.categories) this.categories = data.categories;
    if (data.suppliers) this.suppliers = data.suppliers;
    if (data.products) this.products = data.products;
    if (data.customers) this.customers = data.customers;
    if (data.creditTransactions) this.creditTransactions = data.creditTransactions;
    if (data.dealerReloads) this.dealerReloads = data.dealerReloads;
    if (data.repairs) this.repairs = data.repairs;
    if (data.invoices) this.invoices = data.invoices;
    if (data.expenses) this.expenses = data.expenses;
    if (data.salaries) this.salaries = data.salaries;
    if (data.supplierPayments) this.supplierPayments = data.supplierPayments;
    this.notify();
  }

  private persistAll() {
    setStoredItem('settings', this.settings);
    setStoredItem('profiles', this.profiles);
    setStoredItem('categories', this.categories);
    setStoredItem('suppliers', this.suppliers);
    setStoredItem('products', this.products);
    setStoredItem('customers', this.customers);
    setStoredItem('credit_transactions', this.creditTransactions);
    setStoredItem('dealer_reloads', this.dealerReloads);
    setStoredItem('repairs', this.repairs);
    setStoredItem('invoices', this.invoices);
    setStoredItem('expenses', this.expenses);
    setStoredItem('salaries', this.salaries);
    setStoredItem('stock_adjustments', this.stockAdjustments);
    setStoredItem('supplier_payments', this.supplierPayments);
    setStoredItem('drawer_closings', this.drawerClosings);
    setStoredItem('bank_deposits', this.bankDeposits);
    if (!this.batching) this.cloud?.capture();

    this.broadcastPortalSnapshot();

    if (typeof window !== 'undefined' && (window as any).electronAPI?.broadcastSnapshot) {
      try {
        (window as any).electronAPI.broadcastSnapshot({
          settings: this.settings,
          invoices: this.invoices,
          repairs: this.repairs,
          expenses: this.expenses,
        });
      } catch {}
    }
  }

  // --------------------------------------------------------------------------
  // Employee Management Methods (Admin Only)
  // --------------------------------------------------------------------------
  createEmployee(employeeData: Omit<Profile, 'id' | 'created_at' | 'active'>): Profile {
    const rolePrefix = employeeData.role === 'technician' ? 'p-tech' : 'p-staff';
    const newProfile: Profile = {
      ...employeeData,
      id: `${rolePrefix}-${Date.now()}`,
      active: true,
      created_at: new Date().toISOString(),
    };

    this.profiles.push(newProfile);
    this.persistAll();
    this.notify();


    return newProfile;
  }

  updateProfile(id: string, updates: Partial<Profile>): Profile | undefined {
    const idx = this.profiles.findIndex((p) => p.id === id);
    if (idx === -1) return undefined;
    this.profiles[idx] = { ...this.profiles[idx], ...updates };
    this.persistAll();
    this.notify();
    this.syncToSupabase(async () => {
      await sbUpdateProfile(id, updates);
    });

    return this.profiles[idx];
  }

  deleteEmployee(id: string): void {
    const idx = this.profiles.findIndex((p) => p.id === id);
    if (idx !== -1) {
      this.profiles.splice(idx, 1);
      this.persistAll();
      this.notify();

    }
  }

  // --------------------------------------------------------------------------
  // Product & Inventory Methods
  // --------------------------------------------------------------------------
  getProducts(role: UserRole): Product[] {
    if (role === 'owner') {
      return this.products;
    }
    // RLS: Mask cost_price for staff and technician
    return this.products.map((p) => ({
      ...p,
      cost_price: 0.0,
    }));
  }

  addProduct(product: Omit<Product, 'id'>): Product {
    const newProduct: Product = {
      ...product,
      id: generateUuid(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    this.products.unshift(newProduct);
    this.persistAll();
    this.notify();

    this.syncToSupabase(async () => {
      const created = await sbCreateProduct(newProduct);
      const idx = this.products.findIndex((p) => p.id === newProduct.id);
      if (idx !== -1) {
        this.products[idx] = { ...newProduct, ...created };
        this.notify();
      }
    });

    return newProduct;
  }

  updateProduct(id: string, updates: Partial<Product>): void {
    const idx = this.products.findIndex((p) => p.id === id);
    if (idx !== -1) {
      this.products[idx] = { ...this.products[idx], ...updates, updated_at: new Date().toISOString() };
      this.persistAll();
      this.notify();
      this.syncToSupabase(async () => {
        await sbUpdateProduct(id, updates);
      });
    }
  }

  deleteProduct(id: string): void {
    this.products = this.products.filter((p) => p.id !== id);
    this.persistAll();
    this.notify();
    this.syncToSupabase(async () => {
      await sbDeleteProduct(id);
    });
  }

  // Soft-delete: set is_active = false
  deactivateProduct(id: string): void {
    const idx = this.products.findIndex((p) => p.id === id);
    if (idx !== -1) {
      this.products[idx] = { ...this.products[idx], is_active: false, updated_at: new Date().toISOString() };
      this.persistAll();
      this.notify();
      this.syncToSupabase(async () => {
        await sbUpdateProduct(id, { is_active: false });
      });
    }
  }

  // Stock Adjust
  addStockAdjustment(
    productId: string,
    adjustmentQty: number,
    reason: StockAdjustmentReason,
    notes?: string,
    createdBy?: string
  ): void {
    const prod = this.products.find((p) => p.id === productId);
    if (!prod) return;
    prod.quantity = this.takeStock(prod.quantity, -adjustmentQty);
    prod.updated_at = new Date().toISOString();

    const log: StockAdjustmentLog = {
      id: 'sadj-' + Date.now(),
      product_id: productId,
      product_name: prod.name,
      adjustment_qty: adjustmentQty,
      reason,
      notes,
      created_by: createdBy,
      created_at: new Date().toISOString(),
    };
    this.stockAdjustments.unshift(log);
    this.persistAll();
    this.notify();
    this.syncToSupabase(async () => {
      await sbAdjustStock(productId, prod.quantity, prod.notes);
    });
  }

  // Stock In / Purchase entry
  recordStockIn(
    supplierId: string, 
    paymentType: 'cash' | 'credit', 
    dueDate: string | undefined, 
    items: Array<{ productId: string; quantity: number; costPrice: number; sellPrice?: number; imei?: string; isPhone?: boolean }>
  ): void {
    let totalCost = 0;
    items.forEach((item) => {
      const prod = this.products.find((p) => p.id === item.productId);
      if (prod) {
        prod.quantity += Number(item.quantity);
        prod.cost_price = Number(item.costPrice);
        if (item.sellPrice && item.sellPrice > 0) prod.sell_price = Number(item.sellPrice);
        if (item.imei) prod.imei = item.imei;
        prod.updated_at = new Date().toISOString();
      }
      totalCost += Number(item.costPrice) * Number(item.quantity);
    });

    // If purchase is on credit, update supplier credit balance
    if (paymentType === 'credit') {
      const sup = this.suppliers.find((s) => s.id === supplierId);
      if (sup) {
        sup.credit_balance = (sup.credit_balance || 0) + totalCost;
      }
    }

    this.persistAll();
    this.notify();
    this.syncToSupabase(async () => {
      const uid = await this.getAuthUserId();
      await sbCreatePurchase(
        {
          supplier_id: supplierId,
          payment_type: paymentType,
          is_phone_purchase: items.some((i) => Boolean(i.isPhone)),
          total_amount: totalCost,
          paid_amount: paymentType === 'cash' ? totalCost : 0,
          balance_amount: paymentType === 'credit' ? totalCost : 0,
          purchase_date: todayLocal(),
          due_date: dueDate,
        },
        items.map((it) => {
          const prod = this.products.find((p) => p.id === it.productId);
          return {
            product_id: it.productId,
            product_name: prod?.name || 'Item',
            cost_price: Number(it.costPrice),
            quantity: Number(it.quantity),
            subtotal: Number(it.costPrice) * Number(it.quantity),
            imei: it.imei,
          };
        }),
        uid
      );
      await this.refreshProductsFromSupabase();
    });
  }

  // --------------------------------------------------------------------------
  // Invoices & Sales Methods
  // --------------------------------------------------------------------------
  // Next number for this month. The last used value is remembered so deletes never free a number.
  private nextNumber(prefix: 'INV' | 'REP', existing: string[]): string {
    // Each PC has its own code, so two PCs can never produce the same number
    const pc = (typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_PREFIX + 'terminal_code')) || '';
    const head = `${prefix}-${monthLocal().replace('-', '')}-${pc ? pc + '-' : ''}`;
    const highest = existing
      .filter((n) => n?.startsWith(head))
      .reduce((max, n) => Math.max(max, parseInt(n.slice(head.length), 10) || 0), 0);
    const next = Math.max(highest, getStoredItem<number>('seq_' + head, 0)) + 1;
    setStoredItem('seq_' + head, next);
    return head + String(next).padStart(4, '0');
  }

  createInvoice(
    invoiceData: Omit<Invoice, 'id' | 'invoice_number' | 'created_at'>, 
    items: Array<Omit<InvoiceItem, 'id' | 'invoice_id'>>
  ): Invoice {
    const invoiceNumber = this.nextNumber('INV', this.invoices.map((i) => i.invoice_number));

    const newInvoice: Invoice = {
      ...invoiceData,
      created_by_name: invoiceData.created_by_name || 'Staff Member',
      id: generateUuid(),
      invoice_number: invoiceNumber,
      created_at: new Date().toISOString(),
      items: [],
    };

    const newItems: InvoiceItem[] = items.map((item, i) => ({
      ...item,
      id: `ii-${Date.now()}-${i}`,
      invoice_id: newInvoice.id,
    }));

    newInvoice.items = newItems;

    // Deduct stock for inventory items with multi-criteria fallback (never deduct for manual-only items)
    newItems.forEach((item) => {
      if (item.item_type === 'manual') return;
      let prod = item.product_id ? this.products.find((p) => p.id === item.product_id) : undefined;
      if (!prod && item.imei) {
        prod = this.products.find((p) => p.imei && p.imei.toLowerCase() === item.imei?.toLowerCase());
      }
      if (!prod && item.description) {
        prod = this.products.find((p) => (p.code && p.code.toLowerCase() === item.description.toLowerCase()) || (item.item_type === 'inventory' && p.name && p.name.toLowerCase() === item.description.toLowerCase()));
      }
      if (prod && (item.item_type === 'inventory' || item.product_id || item.imei || prod.is_phone)) {
        prod.quantity = this.takeStock(prod.quantity, item.quantity);
        prod.updated_at = new Date().toISOString();
      }
    });

    // If sale was on credit (or partial payment where balance is on credit), record in customer credit
    const creditToRecord = newInvoice.payment_method === 'credit'
      ? newInvoice.total_amount
      : (newInvoice.credit_amount || 0);

    if (creditToRecord > 0 && newInvoice.customer_id) {
      const itemsList = newItems && newItems.length > 0
        ? newItems.map(it => `${it.quantity}x ${it.description}`).join(', ')
        : 'Goods / Items';

      this.addCustomerCredit({
        customer_id: newInvoice.customer_id,
        type: 'credit_taken',
        amount: creditToRecord,
        reason: 'item_purchase',
        target_category: 'item_purchase',
        description: `📦 Goods Credit: ${itemsList} (Bill #${newInvoice.invoice_number})`,
        due_date: todayLocal(new Date(Date.now() + 7 * 86400000)),
        invoice_id: newInvoice.id,
      });
    }

    // If an iPhone / device was traded in / exchanged: auto-add it to inventory as pre-owned phone
    if (newInvoice.exchange_device_model && newInvoice.exchange_device_valuation && newInvoice.exchange_device_valuation > 0) {
      const codeSeq = String(this.products.length + 1).padStart(4, '0');
      const exchangeProd: Product = {
        id: 'prod-ex-' + Date.now(),
        code: `EX-${codeSeq}`,
        name: `${newInvoice.exchange_device_model} (Trade-In)`,
        unit: 'Pcs',
        quantity: 1,
        low_stock_threshold: 1,
        cost_price: newInvoice.exchange_device_valuation,
        sell_price: Math.round(newInvoice.exchange_device_valuation * 1.15),
        is_phone: true,
        imei: newInvoice.exchange_device_imei || undefined,
        warranty_days: 30,
        notes: `Acquired via customer trade-in exchange on Invoice ${newInvoice.invoice_number}`,
        is_active: true,
        created_at: new Date().toISOString(),
      };
      this.products.unshift(exchangeProd);
    }

    this.invoices.unshift(newInvoice);
    this.persistAll();
    this.notify();

    this.syncToSupabase(async () => {
      const uid = await this.getAuthUserId();
      const created = await sbCreateInvoice({ ...invoiceData, id: newInvoice.id }, items, uid);
      const idx = this.invoices.findIndex((i) => i.id === newInvoice.id);
      if (idx !== -1) {
        this.invoices[idx] = { ...newInvoice, ...created };
        this.notify();
      }
      await this.refreshProductsFromSupabase();
    });

    return newInvoice;
  }

  // Shared helper to restore stock and reverse trade-in inventory for an invoice
  private restoreInvoiceInventory(inv: Invoice, removeTradeIn: boolean): void {
    (inv.items || []).forEach((item) => {
      if (item.item_type === 'manual') return;
      let prod = item.product_id ? this.products.find((p) => p.id === item.product_id) : undefined;
      if (!prod && item.imei) {
        prod = this.products.find((p) => p.imei && p.imei.toLowerCase() === item.imei?.toLowerCase());
      }
      if (!prod && item.description) {
        prod = this.products.find((p) => (p.code && p.code.toLowerCase() === item.description.toLowerCase()) || (item.item_type === 'inventory' && p.name && p.name.toLowerCase() === item.description.toLowerCase()));
      }
      if (prod && (item.item_type === 'inventory' || item.product_id || item.imei || prod.is_phone)) {
        prod.quantity += item.quantity;
        prod.updated_at = new Date().toISOString();
      }
    });

    // Reverse any trade-in phone automatically created by this invoice
    if (inv.exchange_device_model && inv.exchange_device_valuation) {
      const marker = `Invoice ${inv.invoice_number}`;
      if (removeTradeIn) {
        this.products = this.products.filter((p) => !(p.is_phone && p.notes?.includes(marker)));
      } else {
        this.products.forEach((p) => {
          if (p.is_phone && p.notes?.includes(marker)) {
            p.quantity = 0;
            p.is_active = false;
            p.updated_at = new Date().toISOString();
          }
        });
      }
    }
  }

  // Void invoice (owner only): marks voided and restores inventory
  voidInvoice(id: string): void {
    const idx = this.invoices.findIndex((inv) => inv.id === id);
    if (idx === -1) return;
    const inv = this.invoices[idx];
    if (inv.voided) return; // already voided

    this.restoreInvoiceInventory(inv, false);
    this.reverseInvoiceMoney(inv);
    const voidedNotes = inv.notes?.includes('[VOIDED]')
      ? inv.notes
      : `${inv.notes ? inv.notes + ' ' : ''}[VOIDED]`;
    this.invoices[idx] = { ...inv, voided: true, notes: voidedNotes };
    this.persistAll();
    this.notify();
    this.syncToSupabase(async () => {
      await sbUpdateInvoiceNotes(id, voidedNotes);
      for (const item of inv.items || []) {
        if (item.item_type === 'manual') continue;
        const prod = item.product_id
          ? this.products.find((p) => p.id === item.product_id)
          : undefined;
        if (prod) {
          await sbAdjustStock(prod.id, prod.quantity, prod.notes);
        }
      }
      await this.refreshProductsFromSupabase();
    });
  }

  // Removes the credit and repair payment that this invoice created.
  private reverseInvoiceMoney(inv: Invoice): void {
    const belongs = (tx: CustomerCreditTransaction) =>
      tx.invoice_id
        ? tx.invoice_id === inv.id
        : tx.customer_id === inv.customer_id && !!tx.description?.includes(`Bill #${inv.invoice_number})`);
    const removed = this.creditTransactions.filter(belongs);
    if (removed.length > 0) {
      this.creditTransactions = this.creditTransactions.filter((tx) => !belongs(tx));
      const cust = this.customers.find((c) => c.id === inv.customer_id);
      if (cust) {
        cust.credit_balance = this.creditTransactions.some((t) => t.customer_id === cust.id)
          ? getCustomerCreditBreakdown(cust.id, this.creditTransactions).totalBalance
          : Math.max(0, cust.credit_balance - removed.reduce((s, t) => s + Number(t.amount), 0));
      }
    }

    this.repairs = this.repairs.map((r) => {
      const taken = r.payments?.filter((p) => p.invoice_id === inv.id) || [];
      if (taken.length === 0) return r;
      return {
        ...r,
        advance_paid: Math.max(0, r.advance_paid - taken.reduce((s, p) => s + p.amount, 0)),
        payments: r.payments!.filter((p) => p.invoice_id !== inv.id),
      };
    });
  }

  // Permanently delete invoice (Admin / Owner only): restores stock & reverses credit
  deleteInvoice(id: string): void {
    const idx = this.invoices.findIndex((inv) => inv.id === id);
    if (idx === -1) return;
    const inv = this.invoices[idx];

    if (!inv.voided) {
      this.restoreInvoiceInventory(inv, true);
      this.reverseInvoiceMoney(inv);
    }

    this.invoices.splice(idx, 1);
    this.persistAll();
    this.notify();
    this.syncToSupabase(async () => {
      await sbDeleteInvoice(id);
    });
  }

  // --------------------------------------------------------------------------
  // Repairs Management Methods (IMEI based)
  // --------------------------------------------------------------------------
  createRepair(repairData: Omit<Repair, 'id' | 'job_number' | 'created_at' | 'received_date'> & { received_date?: string }): Repair {
    const jobNumber = this.nextNumber('REP', this.repairs.map((r) => r.job_number));

    const newRepair: Repair = {
      ...repairData,
      id: generateUuid(),
      job_number: jobNumber,
      received_date: new Date().toISOString(),
      created_at: new Date().toISOString(),
      parts_used: [],
      payments: repairData.advance_paid > 0
        ? [{ amount: repairData.advance_paid, date: new Date().toISOString(), kind: 'advance' }]
        : [],
    };

    this.repairs.unshift(newRepair);
    this.persistAll();
    this.notify();

    this.syncToSupabase(async () => {
      const uid = await this.getAuthUserId();
      const created = await sbCreateRepair({ ...repairData, id: newRepair.id }, uid);
      const idx = this.repairs.findIndex((r) => r.id === newRepair.id);
      if (idx !== -1) {
        this.repairs[idx] = { ...newRepair, ...created };
        this.notify();
      }
    });

    return newRepair;
  }

  updateRepair(id: string, updates: Partial<Repair>, invoice?: Invoice, method?: 'cash' | 'card'): void {
    const idx = this.repairs.findIndex((r) => r.id === id);
    if (idx !== -1) {
      const rep = this.repairs[idx];

      // Auto timestamps
      if (updates.status === 'completed' && rep.status !== 'completed' && !updates.completed_date) {
        updates.completed_date = new Date().toISOString();
      }
      if (updates.status === 'delivered' && rep.status !== 'delivered' && !updates.delivered_date) {
        updates.delivered_date = new Date().toISOString();
      }

      // Calculate technician commission if technician is assigned and status completed/delivered
      const effectiveTechId = updates.technician_id || rep.technician_id;
      const effectivePrice = updates.actual_price ?? rep.actual_price;

      if (effectiveTechId && (updates.status === 'completed' || updates.status === 'delivered')) {
        const tech = this.profiles.find((p) => p.id === effectiveTechId);
        if (tech) {
          if (tech.commission_type === 'percentage') {
            updates.technician_commission = Math.round((effectivePrice * (tech.commission_rate || 0)) / 100);
          } else {
            updates.technician_commission = tech.commission_rate || 0;
          }
        }
      }

      if (updates.advance_paid !== undefined) {
        const received = invoice
          ? Math.min(invoice.amount_paid || 0, invoice.total_amount)
          : updates.advance_paid - (rep.advance_paid || 0);
        if (received !== 0) {
          updates.payments = [
            ...repairPayments(rep),
            { amount: received, date: new Date().toISOString(), kind: 'balance', invoice_id: invoice?.id, method },
          ];
        } else if (!rep.payments) {
          updates.payments = repairPayments(rep);
        }
      }

      this.repairs[idx] = { ...rep, ...updates };
      this.persistAll();
      this.notify();
      this.syncToSupabase(async () => {
        await sbUpdateRepair(id, updates);
      });
    }
  }

  // Hand over a repaired device and record how the balance was settled
  deliverRepair(id: string, updates: Partial<Repair>, amount: number, method: 'cash' | 'card' | 'credit'): void {
    const rep = this.repairs.find((r) => r.id === id);
    if (!rep) return;
    const done: Partial<Repair> = { ...updates, status: 'delivered' };
    const advance = updates.advance_paid ?? rep.advance_paid ?? 0;

    if (method !== 'credit') {
      this.updateRepair(id, { ...done, advance_paid: advance + amount }, undefined, method);
      return;
    }

    // Nothing is received now: the amount goes to the customer's credit ledger
    done.payments = repairPayments(rep);
    delete done.advance_paid;
    this.updateRepair(id, done);
    if (amount <= 0) return;
    const customer =
      this.customers.find((c) => c.id === rep.customer_id) ||
      this.customers.find((c) => c.name.trim().toLowerCase() === rep.customer_name.trim().toLowerCase()) ||
      this.addCustomer({ name: rep.customer_name, phone: rep.customer_phone });
    this.addCustomerCredit({
      customer_id: customer.id,
      type: 'credit_taken',
      amount,
      reason: 'repair',
      target_category: 'repair',
      description: `Repair balance (Job #${rep.job_number})`,
      due_date: todayLocal(new Date(Date.now() + 7 * 86400000)),
    });
  }

  addPartToRepair(repairId: string, part: Omit<RepairPartUsed, 'id' | 'repair_id' | 'created_at'>): void {
    const rep = this.repairs.find((r) => r.id === repairId);
    if (!rep) return;

    const newPart: RepairPartUsed = {
      ...part,
      id: generateUuid(),
      repair_id: repairId,
      created_at: new Date().toISOString(),
    };

    if (!rep.parts_used) rep.parts_used = [];
    rep.parts_used.push(newPart);

    // Auto-deduct part from inventory with fallback matching
    const prod = part.product_id
      ? this.products.find((p) => p.id === part.product_id)
      : this.products.find((p) => p.name.toLowerCase() === (part.part_name || '').toLowerCase());
    if (prod) {
      prod.quantity = this.takeStock(prod.quantity, part.quantity);
      prod.updated_at = new Date().toISOString();
    }

    this.persistAll();
    this.notify();
    this.syncToSupabase(async () => {
      const created = await sbAddRepairPart(repairId, { ...part, id: newPart.id });
      const pIdx = rep.parts_used?.findIndex((p) => p.id === newPart.id) ?? -1;
      if (pIdx !== -1 && rep.parts_used) {
        rep.parts_used[pIdx] = { ...newPart, ...created };
        this.notify();
      }
    });
  }

  removePartFromRepair(repairId: string, partId: string): void {
    const rep = this.repairs.find((r) => r.id === repairId);
    if (!rep || !rep.parts_used) return;
    const partIdx = rep.parts_used.findIndex((p) => p.id === partId);
    if (partIdx === -1) return;

    const part = rep.parts_used[partIdx];
    // Restore inventory stock with fallback matching
    const prod = part.product_id
      ? this.products.find((p) => p.id === part.product_id)
      : this.products.find((p) => p.name.toLowerCase() === (part.part_name || '').toLowerCase());
    if (prod) {
      prod.quantity += part.quantity;
      prod.updated_at = new Date().toISOString();
    }
    // Deduct part selling price from actual_price
    if (part.sell_price) {
      rep.actual_price = Math.max(0, (rep.actual_price || 0) - part.sell_price);
    }
    rep.parts_used.splice(partIdx, 1);
    this.persistAll();
    this.notify();
    this.syncToSupabase(async () => {
      await sbRemoveRepairPart(partId);
    });
  }

  getRepairsByImei(imei: string): Repair[] {
    const cleanImei = imei.trim().toLowerCase();
    if (!cleanImei) return [];
    return this.repairs.filter((r) => r.imei.toLowerCase().includes(cleanImei));
  }

  // --------------------------------------------------------------------------
  // Customers & Credit Management (Reloads & items)
  // --------------------------------------------------------------------------
  addCustomer(customer: Omit<Customer, 'id' | 'credit_balance' | 'created_at'>): Customer {
    const newCustomer: Customer = {
      ...customer,
      id: generateUuid(),
      credit_balance: 0.0,
      created_at: new Date().toISOString(),
    };
    this.customers.push(newCustomer);
    this.persistAll();
    this.notify();
    this.syncToSupabase(async () => {
      const created = await sbCreateCustomer({ ...customer, id: newCustomer.id });
      const idx = this.customers.findIndex((c) => c.id === newCustomer.id);
      if (idx !== -1) {
        this.customers[idx] = { ...newCustomer, ...created };
        this.notify();
      }
    });

    return newCustomer;
  }

  addCustomerCredit(txData: Omit<CustomerCreditTransaction, 'id' | 'created_at'>): CustomerCreditTransaction {
    const newTx: CustomerCreditTransaction = {
      ...txData,
      id: generateUuid(),
      created_at: new Date().toISOString(),
    };

    const customer = this.customers.find((c) => c.id === txData.customer_id);
    if (customer) {
      if (txData.type === 'credit_taken') {
        customer.credit_balance = (customer.credit_balance || 0) + Number(txData.amount);
      } else {
        customer.credit_balance = Math.max(0, (customer.credit_balance || 0) - Number(txData.amount));
      }
    }

    this.creditTransactions.unshift(newTx);
    this.persistAll();
    this.notify();
    this.syncToSupabase(async () => {
      const uid = await this.getAuthUserId();
      const created = await sbCreateCreditTx({ ...txData, id: newTx.id }, uid);
      const idx = this.creditTransactions.findIndex((t) => t.id === newTx.id);
      if (idx !== -1) {
        this.creditTransactions[idx] = { ...newTx, ...created };
        this.notify();
      }
    });

    return newTx;
  }

  /**
   * Keeps each customer's credit_balance equal to their ledger, and fills amount_paid on
   * old cash invoices. Customers without ledger entries keep their stored balance.
   */
  public healCustomerBalances() {
    let changed = false;

    for (const c of this.customers) {
      if (!this.creditTransactions.some((t) => t.customer_id === c.id)) continue;
      const { totalBalance } = getCustomerCreditBreakdown(c.id, this.creditTransactions);
      if (c.credit_balance !== totalBalance) {
        c.credit_balance = totalBalance;
        changed = true;
      }
    }

    for (const inv of this.invoices) {
      if (!inv.voided && inv.payment_method === 'cash' && !inv.amount_paid && !inv.credit_amount) {
        inv.amount_paid = inv.total_amount;
        changed = true;
      }
    }

    if (changed) this.persistAll();
  }

  updateCustomer(id: string, updates: Partial<Customer>): Customer | null {
    const cust = this.customers.find((c) => c.id === id);
    if (!cust) return null;

    if (updates.name !== undefined) cust.name = updates.name.trim();
    if (updates.phone !== undefined) cust.phone = updates.phone.trim();
    if (updates.address !== undefined) cust.address = updates.address.trim();
    if (updates.notes !== undefined) cust.notes = updates.notes.trim();

    this.persistAll();
    this.notify();
    this.syncToSupabase(async () => {
      await sbUpdateCustomer(id, updates);
    });

    return cust;
  }

  adjustCustomerBalance(
    customerId: string,
    newBalance: number,
    targetCategory: 'item_purchase' | 'reload' | 'repair' = 'item_purchase',
    reasonNote?: string
  ): Customer | null {
    const cust = this.customers.find((c) => c.id === customerId);
    if (!cust) return null;

    const oldBalance = cust.credit_balance || 0;
    const cleanNewBalance = Math.max(0, Number(newBalance) || 0);
    const diff = cleanNewBalance - oldBalance;
    cust.credit_balance = cleanNewBalance;

    if (diff !== 0) {
      const isIncrease = diff > 0;
      const tx: CustomerCreditTransaction = {
        id: 'cct-adj-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
        customer_id: cust.id,
        type: isIncrease ? 'credit_taken' : 'payment_received',
        amount: Math.abs(diff),
        reason: targetCategory,
        target_category: targetCategory,
        description: reasonNote || `Manual balance adjustment (${oldBalance} -> ${cleanNewBalance})`,
        created_at: new Date().toISOString(),
      };
      this.creditTransactions.unshift(tx);
      this.syncToSupabase(async () => {
        const uid = await this.getAuthUserId();
        await sbCreateCreditTx(tx, uid);
      });
    }

    this.persistAll();
    this.notify();

    return cust;
  }

  // --------------------------------------------------------------------------
  // Dealer Reloads Methods
  // --------------------------------------------------------------------------
  updateDealerReload(id: string, updates: Partial<DealerReload>): void {
    const idx = this.dealerReloads.findIndex((d) => d.id === id);
    if (idx !== -1) {
      this.dealerReloads[idx] = { ...this.dealerReloads[idx], ...updates, updated_at: new Date().toISOString() };
      this.persistAll();
      this.notify();
      this.syncToSupabase(async () => {
        await sbUpdateDealerReload(id, updates);
      });
    }
  }

  addDealerReload(dealer: Omit<DealerReload, 'id' | 'updated_at'>): DealerReload {
    const newDealer: DealerReload = {
      ...dealer,
      id: generateUuid(),
      updated_at: new Date().toISOString(),
    };
    this.dealerReloads.push(newDealer);
    this.persistAll();
    this.notify();
    this.syncToSupabase(async () => {
      const created = await sbCreateDealerReload(dealer);
      const idx = this.dealerReloads.findIndex((d) => d.id === newDealer.id);
      if (idx !== -1) {
        this.dealerReloads[idx] = { ...newDealer, ...created };
        this.notify();
      }
    });
    return newDealer;
  }

  // --------------------------------------------------------------------------
  // Suppliers & Supplier Payments Methods
  // --------------------------------------------------------------------------
  addSupplier(supplier: Omit<Supplier, 'id' | 'credit_balance' | 'created_at'>): Supplier {
    const newSupplier: Supplier = {
      ...supplier,
      id: generateUuid(),
      credit_balance: 0.0,
      created_at: new Date().toISOString(),
    };
    this.suppliers.push(newSupplier);
    this.persistAll();
    this.notify();
    this.syncToSupabase(async () => {
      const created = await sbCreateSupplier({ ...supplier, id: newSupplier.id });
      const idx = this.suppliers.findIndex((s) => s.id === newSupplier.id);
      if (idx !== -1) {
        this.suppliers[idx] = { ...newSupplier, ...created };
        this.notify();
      }
    });
    return newSupplier;
  }

  recordSupplierPayment(supplierId: string, amount: number, notes?: string): void {
    const sup = this.suppliers.find((s) => s.id === supplierId);
    if (sup) {
      sup.credit_balance = Math.max(0, (sup.credit_balance || 0) - amount);
      const payment: SupplierPayment = {
        id: 'sp-' + Date.now(),
        supplier_id: supplierId,
        amount,
        payment_date: new Date().toISOString(),
        payment_method: 'cash',
        notes,
      };
      this.supplierPayments.unshift(payment);
      this.persistAll();
      this.notify();
      this.syncToSupabase(async () => {
        const uid = await this.getAuthUserId();
        await sbCreateSupplierPayment(supplierId, amount, notes, uid);
      });
    }
  }

  // --------------------------------------------------------------------------
  // Expenses & Salaries Methods (Owner Only)
  // --------------------------------------------------------------------------
  addExpense(expense: Omit<Expense, 'id' | 'created_at'>): Expense {
    const newExpense: Expense = {
      ...expense,
      id: generateUuid(),
      created_at: new Date().toISOString(),
    };
    this.expenses.unshift(newExpense);
    this.persistAll();
    this.notify();
    this.syncToSupabase(async () => {
      const uid = await this.getAuthUserId();
      const created = await sbCreateExpense({ ...expense, id: newExpense.id }, uid);
      const idx = this.expenses.findIndex((e) => e.id === newExpense.id);
      if (idx !== -1) {
        this.expenses[idx] = { ...newExpense, ...created };
        this.notify();
      }
    });

    // Broadcast across windows / tabs for immediate live update
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        const bc = new BroadcastChannel('ayesh_pos_realtime_sync');
        bc.postMessage({ action: 'EXPENSE_ADDED', payload: newExpense });
      } catch {}
    }


    return newExpense;
  }

  // Synchronize Mobile Portal Expenses from all available sources
  async syncMobileExpenses(): Promise<{ syncedCount: number; totalMobileCount: number }> {
    let gathered: Expense[] = [];

    // 1. Check Electron IPC
    if ((window as any).electronAPI?.getPendingMobileExpenses) {
      try {
        const diskList = await (window as any).electronAPI.getPendingMobileExpenses();
        if (Array.isArray(diskList)) {
          gathered.push(...diskList);
        }
      } catch (err) {
        console.warn('IPC getPendingMobileExpenses error:', err);
      }
    }

    // 2. Fetch from Electron Local HTTP Server (Port 5182)
    try {
      const host = window.location.hostname || 'localhost';
      const res = await fetch(`http://${host}:5182/api/pending-expenses`, { cache: 'no-store' });
      if (res.ok) {
        const list = await res.json();
        if (Array.isArray(list)) gathered.push(...list);
      }
    } catch {}

    // 3. Fetch from Vite Dev Server middleware (same port or 5173)
    try {
      const port = window.location.port || '5173';
      const host = window.location.hostname || 'localhost';
      const res = await fetch(`http://${host}:${port}/api/pending-expenses`, { cache: 'no-store' });
      if (res.ok) {
        const list = await res.json();
        if (Array.isArray(list)) gathered.push(...list);
      }
    } catch {}

    // 4. Check localStorage backup key
    try {
      if (typeof localStorage !== 'undefined') {
        const localStored = localStorage.getItem('ayesh_mobile_portal_expenses');
        if (localStored) {
          const parsed = JSON.parse(localStored);
          if (Array.isArray(parsed)) gathered.push(...parsed);
        }
      }
    } catch {}

    let syncedCount = 0;
    for (const exp of gathered) {
      if (exp && exp.id) {
        const existingIdx = this.expenses.findIndex((e) => e.id === exp.id);
        if (existingIdx === -1) {
          this.expenses.unshift({
            ...exp,
            is_mobile_portal: true,
            source: 'mobile_portal',
          });
          syncedCount++;
        }
      }
    }

    if (syncedCount > 0) {
      this.persistAll();
      this.notify();
    }

    const totalMobileCount = this.expenses.filter((e) => e.is_mobile_portal || e.source === 'mobile_portal').length;
    return { syncedCount, totalMobileCount };
  }

  // Import mobile expenses from a text sync code (e.g. copied from phone on 4G)
  importMobileExpensesFromCode(syncCode: string): { success: boolean; count: number; error?: string } {
    try {
      let raw = syncCode.trim();
      if (raw.startsWith('AHESH-EXP:')) {
        raw = atob(raw.substring('AHESH-EXP:'.length));
      } else if (raw.startsWith('AYESH-EXP:')) {
        raw = atob(raw.substring('AYESH-EXP:'.length));
      }
      const data = JSON.parse(raw);
      const items: Expense[] = Array.isArray(data) ? data : (data.expenses ? data.expenses : [data]);

      let count = 0;
      for (const item of items) {
        if (item && item.amount) {
          const id = item.id || 'exp-m-' + Date.now() + '-' + Math.random().toString(36).substring(4);
          const exists = this.expenses.some((e) => e.id === id);
          if (!exists) {
            this.expenses.unshift({
              ...item,
              id,
              is_mobile_portal: true,
              source: 'mobile_portal',
              notes: item.notes || '[📱 Mobile Web Portal]',
            });
            count++;
          }
        }
      }

      if (count > 0) {
        this.persistAll();
        this.notify();
      }

      return { success: true, count };
    } catch (err: any) {
      return { success: false, count: 0, error: err.message || 'Invalid sync code format' };
    }
  }

  deleteExpense(id: string): void {
    this.expenses = this.expenses.filter((e) => e.id !== id);
    this.persistAll();
    this.notify();
    this.syncToSupabase(async () => {
      await sbDeleteExpense(id);
    });
  }

  recordSalaryPayment(salary: Omit<Salary, 'id'>): Salary {
    const newSalary: Salary = {
      ...salary,
      id: generateUuid(),
    };
    this.salaries.unshift(newSalary);
    this.persistAll();
    this.notify();
    this.syncToSupabase(async () => {
      const uid = await this.getAuthUserId();
      const created = await sbCreateSalary({ ...salary, id: newSalary.id }, uid);
      const idx = this.salaries.findIndex((s) => s.id === newSalary.id);
      if (idx !== -1) {
        this.salaries[idx] = { ...newSalary, ...created };
        this.notify();
      }
    });
    return newSalary;
  }

  // --------------------------------------------------------------------------
  // Technician Commission Settlement (Feature 3)
  // --------------------------------------------------------------------------
  settleTechnicianCommission(
    technicianId: string,
    repairIds: string[],
    notes?: string,
    customCommissions?: Record<string, number>
  ): { count: number; totalAmount: number; techName: string } {
    const tech = this.profiles.find((p) => p.id === technicianId);
    const techName = tech?.full_name || 'Technician';
    let totalAmount = 0;
    const nowIso = new Date().toISOString();

    this.repairs = this.repairs.map((r) => {
      if (repairIds.includes(r.id)) {
        let comm = 0;
        if (customCommissions && typeof customCommissions[r.id] === 'number') {
          comm = customCommissions[r.id];
        } else if (r.technician_commission && r.technician_commission > 0) {
          comm = r.technician_commission;
        } else if (tech) {
          const finalPrice = r.actual_price || r.estimated_price || 0;
          if (tech.commission_type === 'percentage') {
            comm = Math.round((finalPrice * (tech.commission_rate || 15)) / 100);
          } else {
            comm = tech.commission_rate || 0;
          }
        }
        totalAmount += comm;
        return {
          ...r,
          technician_commission: comm,
          technician_commission_paid: true,
          technician_commission_paid_at: nowIso,
        };
      }
      return r;
    });

    if (totalAmount > 0) {
      const expenseDate = todayLocal();
      this.expenses.unshift({
        id: 'exp-' + Date.now(),
        category: 'salary',
        title: `Technician Commission - ${techName}`,
        amount: totalAmount,
        expense_date: expenseDate,
        is_fixed: false,
        notes: `Settlement for ${repairIds.length} repair jobs (IDs: ${repairIds.join(',')}). ${notes || ''}`.trim(),
        created_at: nowIso,
      });
    }

    this.persistAll();
    this.notify();
    return { count: repairIds.length, totalAmount, techName };
  }

  unsettleTechnicianCommission(repairIds: string[]): { count: number; restoredAmount: number } {
    let restoredAmount = 0;
    this.repairs = this.repairs.map((r) => {
      if (repairIds.includes(r.id) && r.technician_commission_paid) {
        restoredAmount += r.technician_commission || 0;
        return {
          ...r,
          technician_commission_paid: false,
          technician_commission_paid_at: undefined,
        };
      }
      return r;
    });

    this.expenses = this.expenses.filter((exp) => {
      if (exp.category === 'salary' && exp.title.startsWith('Technician Commission')) {
        const matchesAnyJob = repairIds.some((id) => (exp.notes || '').includes(id));
        if (matchesAnyJob) return false;
      }
      return true;
    });

    this.persistAll();
    this.notify();
    return { count: repairIds.length, restoredAmount };
  }

  // --------------------------------------------------------------------------
  // Cash Drawer / Day-End Closing (Feature 2)
  // --------------------------------------------------------------------------
  getDrawerCalculations(dateStr: string, openingCash: number = 0) {
    // Cash Sales
    const dayInvoices = this.invoices.filter(
      (inv) => !inv.voided && inv.created_at && localDay(inv.created_at).startsWith(dateStr)
    );
    let cashSales = 0;
    let cardSales = 0;
    let creditSales = 0;

    dayInvoices.forEach((inv) => {
      if (inv.payment_method === 'cash') {
        const paid = (inv.amount_paid && inv.amount_paid > 0) ? inv.amount_paid : (inv.total_amount || 0);
        const change = inv.change_due || 0;
        const netCash = Math.max(0, paid - change);
        cashSales += netCash;
      } else if (inv.payment_method === 'multiple') {
        const paid = inv.amount_paid ?? 0;
        const change = inv.change_due || 0;
        const netCash = Math.max(0, paid - change);
        cashSales += netCash;
      } else if (inv.payment_method === 'card') {
        cardSales += inv.total_amount || 0;
      } else if (inv.payment_method === 'credit') {
        creditSales += inv.total_amount || 0;
      }

      if (inv.payment_method !== 'credit' && inv.credit_amount && inv.credit_amount > 0) {
        creditSales += inv.credit_amount;
      }
    });

    // Credit Reloads & Goods issued on this day from ledger
    let creditReloadsGiven = 0;
    let creditGoodsGiven = 0;
    this.creditTransactions.forEach((tx) => {
      if (tx.created_at && localDay(tx.created_at).startsWith(dateStr) && tx.type === 'credit_taken') {
        if (tx.reason === 'reload' || tx.target_category === 'reload') {
          creditReloadsGiven += Number(tx.amount) || 0;
        } else {
          creditGoodsGiven += Number(tx.amount) || 0;
        }
      }
    });

    // Cash Repairs
    let cashRepairs = 0;
    this.repairs.forEach((r) => {
      repairPayments(r).forEach((p) => {
        // Money taken on a POS invoice is already counted in cashSales
        if (!p.invoice_id && p.method !== 'card' && localDay(p.date) === dateStr) cashRepairs += p.amount;
      });
    });

    // Customer Credit Payments (Recoveries)
    let cashCreditPayments = 0;
    this.creditTransactions.forEach((tx) => {
      if (tx.created_at && localDay(tx.created_at).startsWith(dateStr) && tx.type === 'payment_received') {
        cashCreditPayments += Number(tx.amount) || 0;
      }
    });

    // Cash Expenses & Commissions (exclude fixed monthly overheads paid outside the physical cash drawer)
    let cashExpenses = 0;
    let cashCommissionPayouts = 0;
    this.expenses.forEach((e) => {
      if (e.expense_date === dateStr) {
        if (e.title.toLowerCase().includes('commission')) {
          cashCommissionPayouts += e.amount || 0;
        } else if (!e.is_fixed) {
          cashExpenses += e.amount || 0;
        }
      }
    });

    // Supplier Cash Payouts
    let cashSupplierPayouts = 0;
    this.supplierPayments.forEach((sp) => {
      if (localDay(sp.payment_date) === dateStr && sp.payment_method === 'cash') {
        cashSupplierPayouts += sp.amount || 0;
      }
    });

    const totalCashIn = cashSales + cashRepairs + cashCreditPayments;
    const totalCashOut = cashExpenses + cashCommissionPayouts + cashSupplierPayouts;
    const expectedInDrawer = openingCash + totalCashIn - totalCashOut;

    return {
      openingCash,
      cashSales,
      cardSales,
      creditSales,
      creditReloadsGiven,
      creditGoodsGiven,
      cashRepairs,
      cashCreditPayments,
      totalCashIn,
      cashExpenses,
      cashCommissionPayouts,
      cashSupplierPayouts,
      totalCashOut,
      expectedInDrawer,
    };
  }

  saveDrawerClosing(closing: Omit<CashDrawerClosing, 'id' | 'closed_at'>): CashDrawerClosing {
    const existingIndex = this.drawerClosings.findIndex((c) => c.closing_date === closing.closing_date);
    const newClosing: CashDrawerClosing = {
      ...closing,
      id: existingIndex >= 0 ? this.drawerClosings[existingIndex].id : ('cdc-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6)),
      closed_at: new Date().toISOString(),
    };
    if (existingIndex >= 0) {
      this.drawerClosings[existingIndex] = newClosing;
    } else {
      this.drawerClosings.unshift(newClosing);
    }
    this.persistAll();
    this.notify();
    return newClosing;
  }

  // --------------------------------------------------------------------------
  // Bank Deposits (Owner Savings from Profit)
  // --------------------------------------------------------------------------
  addBankDeposit(deposit: Omit<BankDeposit, 'id' | 'created_at'>): BankDeposit {
    const newDeposit: BankDeposit = {
      ...deposit,
      id: 'bd-' + Date.now(),
      created_at: new Date().toISOString(),
    };
    this.bankDeposits.unshift(newDeposit);
    this.persistAll();
    this.notify();
    return newDeposit;
  }

  deleteBankDeposit(id: string): void {
    const idx = this.bankDeposits.findIndex((d) => d.id === id);
    if (idx !== -1) {
      this.bankDeposits.splice(idx, 1);
      this.persistAll();
      this.notify();
    }
  }

  // --------------------------------------------------------------------------
  // Settings & WhatsApp Helpers
  // --------------------------------------------------------------------------
  updateSettings(updates: Partial<ShopSettings>): void {
    this.settings = { ...this.settings, ...updates };
    this.persistAll();
    this.notify();
    if (this.settings.id) {
      this.syncToSupabase(async () => {
        await sbUpdateShopSettings(this.settings.id, updates);
      });
    }
  }

  // Backup & Restore
  exportFullBackup(): string {
    const backupData = {
      version: '1.0',
      exported_at: new Date().toISOString(),
      shop_name: this.settings.shop_name,
      settings: this.settings,
      profiles: this.profiles,
      categories: this.categories,
      suppliers: this.suppliers,
      products: this.products,
      customers: this.customers,
      creditTransactions: this.creditTransactions,
      dealerReloads: this.dealerReloads,
      repairs: this.repairs,
      invoices: this.invoices,
      expenses: this.expenses,
      salaries: this.salaries,
      stockAdjustments: this.stockAdjustments,
      supplierPayments: this.supplierPayments,
      drawerClosings: this.drawerClosings,
      bankDeposits: this.bankDeposits,
    };
    return JSON.stringify(backupData, null, 2);
  }

  restoreBackup(jsonString: string): boolean {
    try {
      const data = JSON.parse(jsonString);
      if (!data.settings || !data.products) {
        throw new Error('Invalid backup file format');
      }
      if (data.settings) this.settings = data.settings;
      if (data.profiles) this.profiles = data.profiles;
      if (data.categories) this.categories = data.categories;
      if (data.suppliers) this.suppliers = data.suppliers;
      if (data.products) this.products = data.products;
      if (data.customers) this.customers = data.customers;
      if (data.creditTransactions) this.creditTransactions = data.creditTransactions;
      if (data.dealerReloads) this.dealerReloads = data.dealerReloads;
      if (data.repairs) this.repairs = data.repairs;
      if (data.invoices) this.invoices = data.invoices;
      if (data.expenses) this.expenses = data.expenses;
      if (data.salaries) this.salaries = data.salaries;
      if (data.stockAdjustments) this.stockAdjustments = data.stockAdjustments;
      if (data.supplierPayments) this.supplierPayments = data.supplierPayments;
      if (data.drawerClosings) this.drawerClosings = data.drawerClosings;
      if (data.bankDeposits) this.bankDeposits = data.bankDeposits;

      this.persistAll();
      this.notify();
      return true;
    } catch (err) {
      console.error('Failed to restore backup:', err);
      return false;
    }
  }
}

export const dataStore = DataStore.getInstance();

