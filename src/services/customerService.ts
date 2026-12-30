import { supabase, isLiveSupabaseConfigured, toUuidOrNull } from '../lib/supabase';
import { Customer, CustomerCreditTransaction, DealerReload } from '../types/database';

export async function fetchCustomers(): Promise<Customer[]> {
  if (!isLiveSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase
    .from('customers')
    .select('*')
    .order('name', { ascending: true });
  if (error) throw error;
  return ((data || []) as any[]).map((c) => ({
    ...c,
    credit_balance: Number(c.credit_balance ?? 0),
  })) as Customer[];
}

export async function createCustomer(
  input: Omit<Customer, 'id' | 'credit_balance' | 'created_at'> & { id?: string }
): Promise<Customer> {
  if (!isLiveSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const { data, error } = await supabase
    .from('customers')
    .insert({
      ...(toUuidOrNull(input.id) ? { id: toUuidOrNull(input.id) } : {}),
      name: input.name.trim(),
      phone: input.phone.trim(),
      address: input.address || null,
      notes: input.notes || null,
    })
    .select('*')
    .single();
  if (error) throw error;
  return { ...data, credit_balance: Number(data.credit_balance ?? 0) } as Customer;
}

export async function updateCustomer(id: string, updates: Partial<Customer>): Promise<Customer> {
  if (!isLiveSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const payload: Record<string, any> = { updated_at: new Date().toISOString() };
  if (updates.name !== undefined) payload.name = updates.name.trim();
  if (updates.phone !== undefined) payload.phone = updates.phone.trim();
  if (updates.address !== undefined) payload.address = updates.address;
  if (updates.notes !== undefined) payload.notes = updates.notes;
  if (updates.credit_balance !== undefined) payload.credit_balance = updates.credit_balance;

  const { data, error } = await supabase
    .from('customers')
    .update(payload)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return { ...data, credit_balance: Number(data.credit_balance ?? 0) } as Customer;
}

export async function fetchCustomerCreditTransactions(): Promise<CustomerCreditTransaction[]> {
  if (!isLiveSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase
    .from('customer_credit_transactions')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return ((data || []) as any[]).map((tx) => ({
    ...tx,
    amount: Number(tx.amount ?? 0),
  })) as CustomerCreditTransaction[];
}

/**
 * Inserts a credit transaction; DB trigger `trg_customer_credit_balance`
 * automatically updates `customers.credit_balance`.
 */
export async function createCustomerCreditTransaction(
  tx: Omit<CustomerCreditTransaction, 'id' | 'created_at'> & { id?: string },
  createdBy?: string
): Promise<CustomerCreditTransaction> {
  if (!isLiveSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const { data, error } = await supabase
    .from('customer_credit_transactions')
    .insert({
      ...(toUuidOrNull(tx.id) ? { id: toUuidOrNull(tx.id) } : {}),
      customer_id: tx.customer_id,
      type: tx.type,
      amount: tx.amount,
      reason: tx.reason,
      description: tx.description,
      due_date: tx.due_date || null,
      created_by: toUuidOrNull(createdBy),
    })
    .select('*')
    .single();
  if (error) throw error;
  return { ...data, amount: Number(data.amount ?? 0) } as CustomerCreditTransaction;
}

export async function fetchDealerReloads(): Promise<DealerReload[]> {
  if (!isLiveSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase
    .from('dealer_reloads')
    .select('*')
    .order('dealer_name', { ascending: true });
  if (error) throw error;
  return ((data || []) as any[]).map((d) => ({
    ...d,
    current_balance: Number(d.current_balance ?? 0),
  })) as DealerReload[];
}

export async function createDealerReload(
  dealer: Omit<DealerReload, 'id' | 'updated_at'>
): Promise<DealerReload> {
  if (!isLiveSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const { data, error } = await supabase
    .from('dealer_reloads')
    .insert({
      dealer_name: dealer.dealer_name.trim(),
      network_provider: dealer.network_provider.trim(),
      phone: dealer.phone || null,
      balance_type: dealer.balance_type,
      current_balance: dealer.current_balance ?? 0,
      notes: dealer.notes || null,
    })
    .select('*')
    .single();
  if (error) throw error;
  return { ...data, current_balance: Number(data.current_balance ?? 0) } as DealerReload;
}

export async function updateDealerReload(
  id: string,
  updates: Partial<DealerReload>
): Promise<DealerReload> {
  if (!isLiveSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const { data, error } = await supabase
    .from('dealer_reloads')
    .update({
      ...updates,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return { ...data, current_balance: Number(data.current_balance ?? 0) } as DealerReload;
}
