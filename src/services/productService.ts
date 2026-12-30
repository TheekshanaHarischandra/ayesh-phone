import { supabase, isLiveSupabaseConfigured, toUuidOrNull } from '../lib/supabase';
import { Product } from '../types/database';

/**
 * Fetches inventory via `get_inventory_items()` RPC so cost_price is
 * automatically masked to 0.00 for non-owner roles by PostgreSQL.
 */
export async function fetchProducts(): Promise<Product[]> {
  if (!isLiveSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase.rpc('get_inventory_items');
  if (error) throw error;
  return ((data || []) as any[]).map((row) => ({
    ...row,
    cost_price: Number(row.cost_price ?? 0),
    sell_price: Number(row.sell_price ?? 0),
    quantity: Number(row.quantity ?? 0),
    low_stock_threshold: Number(row.low_stock_threshold ?? 5),
    warranty_days: Number(row.warranty_days ?? 0),
  })) as Product[];
}

export async function createProduct(input: Omit<Product, 'id'> & { id?: string }): Promise<Product> {
  if (!isLiveSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const payload = {
    ...(toUuidOrNull(input.id) ? { id: toUuidOrNull(input.id) } : {}),
    barcode: input.barcode || null,
    code: input.code.trim(),
    name: input.name.trim(),
    category_id: toUuidOrNull(input.category_id),
    unit: input.unit || 'pcs',
    quantity: input.quantity ?? 0,
    low_stock_threshold: input.low_stock_threshold ?? 5,
    cost_price: input.cost_price ?? 0,
    sell_price: input.sell_price ?? 0,
    supplier_id: toUuidOrNull(input.supplier_id),
    is_phone: Boolean(input.is_phone),
    imei: input.imei || null,
    warranty_days: input.warranty_days ?? 0,
    notes: input.notes || null,
    is_active: input.is_active ?? true,
  };
  const { data, error } = await supabase
    .from('products')
    .insert(payload)
    .select('*')
    .single();
  if (error) throw error;
  return data as Product;
}

export async function updateProduct(id: string, updates: Partial<Product>): Promise<Product> {
  if (!isLiveSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const allowed: Record<string, any> = {};
  const fields = [
    'barcode',
    'code',
    'name',
    'category_id',
    'unit',
    'quantity',
    'low_stock_threshold',
    'cost_price',
    'sell_price',
    'supplier_id',
    'is_phone',
    'imei',
    'warranty_days',
    'notes',
    'is_active',
  ] as const;

  for (const key of fields) {
    if ((updates as any)[key] !== undefined) {
      if (key === 'category_id' || key === 'supplier_id') {
        allowed[key] = toUuidOrNull((updates as any)[key]);
      } else {
        allowed[key] = (updates as any)[key];
      }
    }
  }
  allowed.updated_at = new Date().toISOString();

  const { data, error } = await supabase
    .from('products')
    .update(allowed)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data as Product;
}

export async function deleteProduct(id: string): Promise<void> {
  if (!isLiveSupabaseConfigured || !supabase) return;
  const { error } = await supabase.from('products').delete().eq('id', id);
  if (error) throw error;
}
