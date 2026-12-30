import { supabase, isLiveSupabaseConfigured } from '../lib/supabase';
import { UserRole } from '../types/database';
import { dataStore } from '../lib/dataStore';
import { fetchCategories } from './categoryService';
import { fetchProducts } from './productService';
import {
  fetchCustomers,
  fetchCustomerCreditTransactions,
  fetchDealerReloads,
} from './customerService';
import { fetchSuppliers, fetchSupplierPayments } from './supplierService';
import { fetchInvoices } from './invoiceService';
import { fetchRepairs } from './repairService';
import {
  fetchExpenses,
  fetchProfiles,
  fetchSalaries,
  fetchShopSettings,
} from './dashboardService';

/**
 * Hydrates `dataStore` from Supabase according to the authenticated user's RLS role.
 */
export async function hydrateStoreFromSupabase(role: UserRole): Promise<void> {
  if (!isLiveSupabaseConfigured || !supabase) return;

  const isOwner = role === 'owner';
  const isStaffOrOwner = role === 'owner' || role === 'staff';

  const [
    settings,
    categories,
    products,
    customers,
    repairs,
    suppliers,
    creditTransactions,
    dealerReloads,
    invoices,
    profiles,
    supplierPayments,
    expenses,
    salaries,
  ] = await Promise.all([
    fetchShopSettings().catch(() => null),
    fetchCategories().catch(() => []),
    fetchProducts().catch(() => []),
    fetchCustomers().catch(() => []),
    fetchRepairs().catch(() => []),
    isStaffOrOwner ? fetchSuppliers().catch(() => []) : Promise.resolve([]),
    isStaffOrOwner ? fetchCustomerCreditTransactions().catch(() => []) : Promise.resolve([]),
    isStaffOrOwner ? fetchDealerReloads().catch(() => []) : Promise.resolve([]),
    isStaffOrOwner ? fetchInvoices().catch(() => []) : Promise.resolve([]),
    isOwner ? fetchProfiles().catch(() => []) : Promise.resolve([]),
    isOwner ? fetchSupplierPayments().catch(() => []) : Promise.resolve([]),
    isOwner ? fetchExpenses().catch(() => []) : Promise.resolve([]),
    isOwner ? fetchSalaries().catch(() => []) : Promise.resolve([]),
  ]);

  dataStore.hydrateFromSupabase({
    settings: settings || undefined,
    categories,
    products,
    customers,
    repairs,
    ...(isStaffOrOwner ? { suppliers, creditTransactions, dealerReloads, invoices } : {}),
    ...(isOwner ? { profiles, supplierPayments, expenses, salaries } : {}),
  });
}

/**
 * Subscribes to Supabase Realtime `postgres_changes` for role-permitted tables.
 * Updates only the affected collections without full-page reloads.
 */
export function subscribeSupabaseRealtime(role: UserRole): () => void {
  if (!isLiveSupabaseConfigured || !supabase) return () => {};

  const isStaffOrOwner = role === 'owner' || role === 'staff';
  const client = supabase;

  const refreshProducts = async () => {
    const products = await fetchProducts().catch(() => null);
    if (products) dataStore.hydrateFromSupabase({ products });
  };
  const refreshRepairs = async () => {
    const repairs = await fetchRepairs().catch(() => null);
    if (repairs) dataStore.hydrateFromSupabase({ repairs });
  };
  const refreshCustomers = async () => {
    const [customers, creditTransactions] = await Promise.all([
      fetchCustomers().catch(() => null),
      isStaffOrOwner ? fetchCustomerCreditTransactions().catch(() => null) : Promise.resolve(null),
    ]);
    dataStore.hydrateFromSupabase({
      ...(customers ? { customers } : {}),
      ...(creditTransactions ? { creditTransactions } : {}),
    });
  };
  const refreshInvoices = async () => {
    if (!isStaffOrOwner) return;
    const invoices = await fetchInvoices().catch(() => null);
    if (invoices) dataStore.hydrateFromSupabase({ invoices });
  };
  const refreshDealers = async () => {
    if (!isStaffOrOwner) return;
    const dealerReloads = await fetchDealerReloads().catch(() => null);
    if (dealerReloads) dataStore.hydrateFromSupabase({ dealerReloads });
  };

  const channel = client
    .channel(`pos_realtime_${role}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, refreshProducts)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'repairs' }, refreshRepairs)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'repair_parts_used' }, refreshRepairs)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'customers' }, refreshCustomers);

  if (isStaffOrOwner) {
    channel
      .on('postgres_changes', { event: '*', schema: 'public', table: 'invoices' }, refreshInvoices)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'customer_credit_transactions' }, refreshCustomers)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'dealer_reloads' }, refreshDealers);
  }

  channel.subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}
