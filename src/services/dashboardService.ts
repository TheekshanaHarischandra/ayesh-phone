import { supabase, isLiveSupabaseConfigured, toUuidOrNull } from '../lib/supabase';
import { Expense, Profile, Salary, ShopSettings } from '../types/database';

export async function fetchShopSettings(): Promise<ShopSettings | null> {
  if (!isLiveSupabaseConfigured || !supabase) return null;
  const { data, error } = await supabase.from('shop_settings').select('*').limit(1).maybeSingle();
  if (error) throw error;
  return (data as ShopSettings) || null;
}

export async function updateShopSettings(
  id: string,
  updates: Partial<ShopSettings>
): Promise<ShopSettings> {
  if (!isLiveSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const { data, error } = await supabase
    .from('shop_settings')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data as ShopSettings;
}

export async function fetchProfiles(): Promise<Profile[]> {
  if (!isLiveSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, full_name, role, phone, commission_type, commission_rate, active, created_at')
    .order('full_name', { ascending: true });
  if (error) throw error;
  return ((data || []) as any[]).map((p) => ({
    ...p,
    commission_rate: Number(p.commission_rate ?? 0),
  })) as Profile[];
}

export async function updateProfileRow(id: string, updates: Partial<Profile>): Promise<Profile> {
  if (!isLiveSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const payload: Record<string, any> = { updated_at: new Date().toISOString() };
  if (updates.full_name !== undefined) payload.full_name = updates.full_name;
  if (updates.role !== undefined) payload.role = updates.role;
  if (updates.phone !== undefined) payload.phone = updates.phone;
  if (updates.commission_type !== undefined) payload.commission_type = updates.commission_type;
  if (updates.commission_rate !== undefined) payload.commission_rate = updates.commission_rate;
  if (updates.active !== undefined) payload.active = updates.active;

  const { data, error } = await supabase
    .from('profiles')
    .update(payload)
    .eq('id', id)
    .select('id, email, full_name, role, phone, commission_type, commission_rate, active, created_at')
    .single();
  if (error) throw error;
  return data as Profile;
}

export async function fetchExpenses(): Promise<Expense[]> {
  if (!isLiveSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase
    .from('expenses')
    .select('*')
    .order('expense_date', { ascending: false });
  if (error) throw error;
  return ((data || []) as any[]).map((e) => ({
    ...e,
    amount: Number(e.amount ?? 0),
  })) as Expense[];
}

export async function createExpense(
  input: Omit<Expense, 'id' | 'created_at'> & { id?: string },
  createdBy?: string
): Promise<Expense> {
  if (!isLiveSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const { data, error } = await supabase
    .from('expenses')
    .insert({
      ...(toUuidOrNull(input.id) ? { id: toUuidOrNull(input.id) } : {}),
      category: input.category,
      title: input.title,
      amount: input.amount,
      expense_date: input.expense_date,
      is_fixed: Boolean(input.is_fixed),
      notes: input.notes || null,
      created_by: toUuidOrNull(createdBy),
    })
    .select('*')
    .single();
  if (error) throw error;
  return { ...data, amount: Number(data.amount ?? 0) } as Expense;
}

export async function deleteExpenseRow(id: string): Promise<void> {
  if (!isLiveSupabaseConfigured || !supabase) return;
  const { error } = await supabase.from('expenses').delete().eq('id', id);
  if (error) throw error;
}

export async function fetchSalaries(): Promise<Salary[]> {
  if (!isLiveSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase
    .from('salaries')
    .select('*')
    .order('payment_date', { ascending: false });
  if (error) throw error;
  return ((data || []) as any[]).map((s) => ({
    id: s.id,
    employee_id: s.employee_id,
    month_year: s.month_year,
    basic_salary: Number(s.base_salary ?? 0),
    commission_amount: Number(s.commission_earned ?? 0),
    deductions: Number(s.deductions ?? 0),
    net_paid: Number(s.net_paid ?? 0),
    payment_date: s.payment_date,
    notes: s.notes || undefined,
  })) as Salary[];
}

export async function createSalary(
  input: Omit<Salary, 'id'> & { id?: string },
  createdBy?: string
): Promise<Salary> {
  if (!isLiveSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const { data, error } = await supabase
    .from('salaries')
    .insert({
      ...(toUuidOrNull(input.id) ? { id: toUuidOrNull(input.id) } : {}),
      employee_id: input.employee_id,
      month_year: input.month_year,
      base_salary: input.basic_salary,
      commission_earned: input.commission_amount,
      bonus: 0,
      deductions: input.deductions,
      net_paid: input.net_paid,
      payment_date: input.payment_date,
      notes: input.notes || null,
      created_by: toUuidOrNull(createdBy),
    })
    .select('*')
    .single();
  if (error) throw error;
  return {
    id: data.id,
    employee_id: data.employee_id,
    month_year: data.month_year,
    basic_salary: Number(data.base_salary ?? 0),
    commission_amount: Number(data.commission_earned ?? 0),
    deductions: Number(data.deductions ?? 0),
    net_paid: Number(data.net_paid ?? 0),
    payment_date: data.payment_date,
    notes: data.notes || undefined,
  } as Salary;
}
