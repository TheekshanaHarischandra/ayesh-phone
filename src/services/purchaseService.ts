import { supabase, isLiveSupabaseConfigured, toUuidOrNull, generateUuid } from '../lib/supabase';
import { Purchase, PurchaseItem } from '../types/database';

export async function fetchPurchases(): Promise<Purchase[]> {
  if (!isLiveSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase
    .from('purchases')
    .select('*, items:purchase_items(*)')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return ((data || []) as any[]).map((p) => ({
    ...p,
    total_amount: Number(p.total_amount ?? 0),
    paid_amount: Number(p.paid_amount ?? 0),
    balance_amount: Number(p.balance_amount ?? 0),
  })) as Purchase[];
}

/**
 * Records a purchase and its items.
 * Note: Uses `.insert(...)` without `.select()` on `purchases` so staff users
 * (who have INSERT-only RLS on `purchases`) can record stock-in without RLS errors.
 */
export async function createPurchaseWithItems(
  purchase: Omit<Purchase, 'id' | 'created_at'>,
  items: Omit<PurchaseItem, 'id' | 'purchase_id'>[],
  createdBy?: string
): Promise<string> {
  if (!isLiveSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }

  const purchaseId = generateUuid();
  const { error: pError } = await supabase.from('purchases').insert({
    id: purchaseId,
    invoice_no: purchase.invoice_no || null,
    supplier_id: purchase.supplier_id,
    payment_type: purchase.payment_type,
    is_phone_purchase: Boolean(purchase.is_phone_purchase),
    total_amount: purchase.total_amount,
    paid_amount: purchase.paid_amount,
    balance_amount: purchase.balance_amount,
    purchase_date: purchase.purchase_date,
    due_date: purchase.due_date || null,
    notes: purchase.notes || null,
    created_by: toUuidOrNull(createdBy),
  });
  if (pError) throw pError;

  if (items.length > 0) {
    const itemRows = items.map((it) => ({
      purchase_id: purchaseId,
      product_id: toUuidOrNull(it.product_id),
      product_name: it.product_name,
      cost_price: it.cost_price,
      quantity: it.quantity,
      subtotal: it.subtotal,
      imei: it.imei || null,
    }));
    const { error: iError } = await supabase.from('purchase_items').insert(itemRows);
    if (iError) throw iError;
  }

  return purchaseId;
}
