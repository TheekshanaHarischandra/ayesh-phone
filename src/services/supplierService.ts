import { supabase, isLiveSupabaseConfigured, toUuidOrNull } from '../lib/supabase';
import { Supplier, SupplierPayment } from '../types/database';

export async function fetchSuppliers(): Promise<Supplier[]> {
  if (!isLiveSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase
    .from('suppliers')
    .select('*')
    .order('name', { ascending: true });
  if (error) throw error;
  return ((data || []) as any[]).map((s) => ({
    ...s,
    credit_balance: Number(s.credit_balance ?? 0),
  })) as Supplier[];
}

export async function createSupplier(
  input: Omit<Supplier, 'id' | 'credit_balance' | 'created_at'> & { id?: string }
): Promise<Supplier> {
  if (!isLiveSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const { data, error } = await supabase
    .from('suppliers')
    .insert({
      ...(toUuidOrNull(input.id) ? { id: toUuidOrNull(input.id) } : {}),
      name: input.name.trim(),
      contact_person: input.contact_person || null,
      phone: input.phone || null,
      email: input.email || null,
      address: input.address || null,
    })
    .select('*')
    .single();
  if (error) throw error;
  return { ...data, credit_balance: Number(data.credit_balance ?? 0) } as Supplier;
}

export async function fetchSupplierPayments(): Promise<SupplierPayment[]> {
  if (!isLiveSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase
    .from('supplier_payments')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return ((data || []) as any[]).map((p) => ({
    ...p,
    amount: Number(p.amount ?? 0),
  })) as SupplierPayment[];
}

/**
 * Inserts a supplier payment; DB trigger `trg_supplier_payment_balance`
 * automatically reduces `suppliers.credit_balance`.
 */
export async function createSupplierPayment(
  supplierId: string,
  amount: number,
  notes?: string,
  createdBy?: string
): Promise<SupplierPayment> {
  if (!isLiveSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const { data, error } = await supabase
    .from('supplier_payments')
    .insert({
      supplier_id: supplierId,
      amount,
      payment_method: 'cash',
      notes: notes || null,
      created_by: toUuidOrNull(createdBy),
    })
    .select('*')
    .single();
  if (error) throw error;
  return { ...data, amount: Number(data.amount ?? 0) } as SupplierPayment;
}
