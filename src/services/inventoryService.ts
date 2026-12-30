import { supabase, isLiveSupabaseConfigured } from '../lib/supabase';
import { Product } from '../types/database';

/**
 * Adjusts a product's stock quantity directly in `public.products`.
 */
export async function adjustProductStock(
  productId: string,
  newQuantity: number,
  notes?: string
): Promise<void> {
  if (!isLiveSupabaseConfigured || !supabase) return;
  const safeQty = Math.max(0, Math.floor(newQuantity));
  const payload: Record<string, any> = {
    quantity: safeQty,
    updated_at: new Date().toISOString(),
  };
  if (notes !== undefined) {
    payload.notes = notes;
  }
  const { error } = await supabase.from('products').update(payload).eq('id', productId);
  if (error) throw error;
}

export async function getLowStockProducts(): Promise<Product[]> {
  if (!isLiveSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase.rpc('get_inventory_items');
  if (error) throw error;
  return ((data || []) as Product[]).filter(
    (p) => p.is_active && Number(p.quantity) <= Number(p.low_stock_threshold ?? 5)
  );
}
