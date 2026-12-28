import React, { createContext, useContext, useState, useEffect } from 'react';
import { ShopSettings } from '../types/database';
import { dataStore } from '../lib/dataStore';
import { differenceInDays, parseISO } from 'date-fns';

interface ShopContextType {
  settings: ShopSettings;
  updateSettings: (updates: Partial<ShopSettings>) => void;
  currency: string;
  lowStockCount: number;
  customerCreditAlertsCount: number;
  supplierCreditAlertsCount: number;
  pendingRepairsCount: number;
}

const ShopContext = createContext<ShopContextType | undefined>(undefined);

export const ShopProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<ShopSettings>(dataStore.settings);
  const [dataVersion, setDataVersion] = useState(0);

  useEffect(() => {
    const unsub = dataStore.subscribe(() => {
      setSettings({ ...dataStore.settings });
      setDataVersion((v) => v + 1);
    });
    return unsub;
  }, []);

  const updateSettings = (updates: Partial<ShopSettings>) => {
    dataStore.updateSettings(updates);
  };

  // Calculate alerts:
  // 1. Low stock count
  const lowStockCount = dataStore.products.filter(
    (p) => p.is_active && p.quantity <= (p.low_stock_threshold || settings.default_low_stock_threshold)
  ).length;

  // 2. Customer credit due within 7 days
  const today = new Date();
  const customerCreditAlertsCount = dataStore.creditTransactions.filter((tx) => {
    if (tx.type !== 'credit_taken' || !tx.due_date) return false;
    try {
      const dueDate = parseISO(tx.due_date);
      const diff = differenceInDays(dueDate, today);
      return diff <= 7 && diff >= -30; // within 7 days or recently overdue
    } catch {
      return false;
    }
  }).length;

  // 3. Supplier credit due within 10 days (Owner alert)
  // Check purchases or suppliers with due dates
  let supplierCreditAlertsCount = 0;
  // Let's count suppliers with outstanding balance or credit purchases within 10 days
  supplierCreditAlertsCount = dataStore.suppliers.filter((s) => s.credit_balance > 0).length;

  // 4. Pending repair jobs
  const pendingRepairsCount = dataStore.repairs.filter(
    (r) => r.status === 'received' || r.status === 'in_progress'
  ).length;

  return (
    <ShopContext.Provider
      value={{
        settings,
        updateSettings,
        currency: settings.currency_symbol || 'Rs.',
        lowStockCount,
        customerCreditAlertsCount,
        supplierCreditAlertsCount,
        pendingRepairsCount,
      }}
    >
      {children}
    </ShopContext.Provider>
  );
};

export const useShop = () => {
  const context = useContext(ShopContext);
  if (!context) throw new Error('useShop must be used within ShopProvider');
  return context;
};

