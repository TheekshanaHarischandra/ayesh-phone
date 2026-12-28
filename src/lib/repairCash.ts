import type { Repair, RepairPayment } from '../types/database';

/**
 * Money received for a repair, each with the time it was received.
 * Older records have no payment list, so it is derived from advance_paid and the delivery.
 */
export function repairPayments(rep: Repair): RepairPayment[] {
  if (rep.payments) return rep.payments;
  const list: RepairPayment[] = [];
  const advance = rep.advance_paid || 0;
  if (advance > 0) list.push({ amount: advance, date: rep.received_date || rep.created_at || '', kind: 'advance' });
  if (rep.status === 'delivered') {
    const due = Math.max(0, (rep.actual_price || rep.estimated_price || 0) - advance);
    if (due > 0) list.push({ amount: due, date: rep.delivered_date || rep.received_date, kind: 'balance' });
  }
  return list;
}

/** Advance taken when the device was received. */
export function intakeAdvance(rep: Repair): number {
  if (!rep.payments) return rep.advance_paid || 0;
  return rep.payments.filter((p) => p.kind === 'advance').reduce((s, p) => s + p.amount, 0);
}
