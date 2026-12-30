import { supabase, isLiveSupabaseConfigured, toUuidOrNull } from '../lib/supabase';
import { Repair, RepairPartUsed } from '../types/database';

export async function fetchRepairs(): Promise<Repair[]> {
  if (!isLiveSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase
    .from('repairs')
    .select('*, parts_used:repair_parts_used(*)')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return ((data || []) as any[]).map((r) => ({
    ...r,
    estimated_price: Number(r.estimated_price ?? 0),
    actual_price: Number(r.actual_price ?? 0),
    advance_paid: Number(r.advance_paid ?? 0),
    technician_commission: Number(r.technician_commission ?? 0),
    warranty_days: Number(r.warranty_days ?? 30),
    parts_used: (r.parts_used || []).map((p: any) => ({
      ...p,
      quantity: Number(p.quantity ?? 1),
      cost_price: Number(p.cost_price ?? 0),
      sell_price: Number(p.sell_price ?? 0),
    })),
  })) as Repair[];
}

export async function generateNextRepairJobNumber(): Promise<string> {
  if (!isLiveSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const { data, error } = await supabase.rpc('generate_repair_job_number');
  if (error) throw error;
  return String(data);
}

export async function createRepair(
  input: Omit<Repair, 'id' | 'job_number' | 'created_at' | 'received_date'> & {
    id?: string;
    job_number?: string;
    received_date?: string;
  },
  createdBy?: string
): Promise<Repair> {
  if (!isLiveSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const jobNumber = input.job_number || (await generateNextRepairJobNumber());

  const { data, error } = await supabase
    .from('repairs')
    .insert({
      ...(toUuidOrNull(input.id) ? { id: toUuidOrNull(input.id) } : {}),
      job_number: jobNumber,
      imei: input.imei || 'N/A',
      phone_model: input.phone_model,
      passcode: input.passcode || null,
      customer_id: toUuidOrNull(input.customer_id),
      customer_name: input.customer_name,
      customer_phone: input.customer_phone,
      problem_description: input.problem_description,
      estimated_price: input.estimated_price ?? 0,
      actual_price: input.actual_price ?? 0,
      advance_paid: input.advance_paid ?? 0,
      status: input.status || 'received',
      technician_id: toUuidOrNull(input.technician_id),
      work_done: input.work_done || null,
      technician_notes: input.technician_notes || null,
      technician_commission: input.technician_commission ?? 0,
      received_date: input.received_date || new Date().toISOString(),
      warranty_days: input.warranty_days ?? 30,
      created_by: toUuidOrNull(createdBy),
    })
    .select('*')
    .single();
  if (error) throw error;
  return { ...data, parts_used: [] } as Repair;
}

export async function updateRepair(id: string, updates: Partial<Repair>): Promise<Repair> {
  if (!isLiveSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const allowed: Record<string, any> = { updated_at: new Date().toISOString() };
  const fields = [
    'imei',
    'phone_model',
    'passcode',
    'customer_id',
    'customer_name',
    'customer_phone',
    'problem_description',
    'estimated_price',
    'actual_price',
    'advance_paid',
    'status',
    'technician_id',
    'work_done',
    'technician_notes',
    'technician_commission',
    'completed_date',
    'delivered_date',
    'warranty_days',
  ] as const;

  for (const key of fields) {
    if ((updates as any)[key] !== undefined) {
      if (key === 'customer_id' || key === 'technician_id') {
        allowed[key] = toUuidOrNull((updates as any)[key]);
      } else {
        allowed[key] = (updates as any)[key];
      }
    }
  }

  const { data, error } = await supabase
    .from('repairs')
    .update(allowed)
    .eq('id', id)
    .select('*, parts_used:repair_parts_used(*)')
    .single();
  if (error) throw error;
  return data as Repair;
}

/**
 * Inserts a repair part; `trg_repair_part_stock` automatically deducts product stock.
 */
export async function addRepairPart(
  repairId: string,
  part: Omit<RepairPartUsed, 'id' | 'repair_id' | 'created_at'> & { id?: string }
): Promise<RepairPartUsed> {
  if (!isLiveSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const { data, error } = await supabase
    .from('repair_parts_used')
    .insert({
      ...(toUuidOrNull(part.id) ? { id: toUuidOrNull(part.id) } : {}),
      repair_id: repairId,
      product_id: toUuidOrNull(part.product_id),
      part_name: part.part_name,
      quantity: part.quantity,
      cost_price: part.cost_price ?? 0,
      sell_price: part.sell_price ?? 0,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as RepairPartUsed;
}

export async function removeRepairPart(partId: string): Promise<void> {
  if (!isLiveSupabaseConfigured || !supabase) return;
  const { error } = await supabase.from('repair_parts_used').delete().eq('id', partId);
  if (error) throw error;
}
