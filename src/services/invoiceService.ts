import { supabase, isLiveSupabaseConfigured, toUuidOrNull } from '../lib/supabase';
import { Invoice, InvoiceItem } from '../types/database';

export async function fetchInvoices(): Promise<Invoice[]> {
  if (!isLiveSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase
    .from('invoices')
    .select('*, items:invoice_items(*)')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return ((data || []) as any[]).map((inv) => ({
    ...inv,
    voided: Boolean(inv.notes && String(inv.notes).includes('[VOIDED]')),
    subtotal: Number(inv.subtotal ?? 0),
    discount: Number(inv.discount ?? 0),
    total_amount: Number(inv.total_amount ?? 0),
    amount_paid: Number(inv.amount_paid ?? 0),
    change_due: Number(inv.change_due ?? 0),
    credit_amount: Number(inv.credit_amount ?? 0),
    items: (inv.items || []).map((it: any) => ({
      ...it,
      quantity: Number(it.quantity ?? 1),
      unit_price: Number(it.unit_price ?? 0),
      cost_price: Number(it.cost_price ?? 0),
      total_price: Number(it.total_price ?? 0),
    })),
  })) as Invoice[];
}

export async function generateNextInvoiceNumber(): Promise<string> {
  if (!isLiveSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const { data, error } = await supabase.rpc('generate_invoice_number');
  if (error) throw error;
  return String(data);
}

/**
 * Saves an invoice and its line items to Supabase.
 * Note: `trg_invoice_item_stock` automatically deducts product stock on `invoice_items` insert.
 */
export async function createInvoiceWithItems(
  invoice: Omit<Invoice, 'id' | 'invoice_number' | 'created_at'> & { id?: string; invoice_number?: string },
  items: Omit<InvoiceItem, 'id' | 'invoice_id'>[],
  createdBy?: string
): Promise<Invoice> {
  if (!isLiveSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }

  const invoiceNumber = invoice.invoice_number || (await generateNextInvoiceNumber());

  const { data: createdInv, error: invError } = await supabase
    .from('invoices')
    .insert({
      ...(toUuidOrNull(invoice.id) ? { id: toUuidOrNull(invoice.id) } : {}),
      invoice_number: invoiceNumber,
      invoice_type: invoice.invoice_type,
      customer_id: toUuidOrNull(invoice.customer_id),
      customer_name: invoice.customer_name || null,
      customer_phone: invoice.customer_phone || null,
      subtotal: invoice.subtotal,
      discount: invoice.discount,
      total_amount: invoice.total_amount,
      payment_method: invoice.payment_method,
      amount_paid: invoice.amount_paid,
      change_due: invoice.change_due,
      credit_amount: invoice.credit_amount ?? 0,
      warranty_period: invoice.warranty_period || null,
      terms_conditions: invoice.terms_conditions || null,
      imei: invoice.imei || null,
      phone_model: invoice.phone_model || null,
      notes: invoice.notes || null,
      created_by: toUuidOrNull(createdBy),
    })
    .select('*')
    .single();

  if (invError) throw invError;

  let insertedItems: InvoiceItem[] = [];
  if (items.length > 0) {
    const itemRows = items.map((it) => ({
      invoice_id: createdInv.id,
      product_id: toUuidOrNull(it.product_id),
      item_type: it.item_type || 'inventory',
      description: it.description,
      quantity: it.quantity,
      unit_price: it.unit_price,
      cost_price: it.cost_price ?? 0,
      total_price: it.total_price,
    }));

    const { data: itemsData, error: itemsError } = await supabase
      .from('invoice_items')
      .insert(itemRows)
      .select('*');

    if (itemsError) {
      // Roll back the invoice header if item insertion fails (e.g. out of stock)
      await supabase.from('invoices').delete().eq('id', createdInv.id);
      throw itemsError;
    }
    insertedItems = (itemsData || []) as InvoiceItem[];
  }

  return {
    ...createdInv,
    subtotal: Number(createdInv.subtotal ?? 0),
    discount: Number(createdInv.discount ?? 0),
    total_amount: Number(createdInv.total_amount ?? 0),
    amount_paid: Number(createdInv.amount_paid ?? 0),
    change_due: Number(createdInv.change_due ?? 0),
    credit_amount: Number(createdInv.credit_amount ?? 0),
    items: insertedItems,
  } as Invoice;
}

export async function updateInvoiceNotes(id: string, notes: string): Promise<void> {
  if (!isLiveSupabaseConfigured || !supabase) return;
  const { error } = await supabase.from('invoices').update({ notes }).eq('id', id);
  if (error) throw error;
}

export async function deleteInvoice(id: string): Promise<void> {
  if (!isLiveSupabaseConfigured || !supabase) return;
  const { error } = await supabase.from('invoices').delete().eq('id', id);
  if (error) throw error;
}
