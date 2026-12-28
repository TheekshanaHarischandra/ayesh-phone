// Two PCs sell the last item: PC B uses the app's real data store.
import assert from 'assert';
import { CloudSync, Remote, Row, Collections } from '../src/lib/cloudSync';

const mem = new Map<string, string>();
(global as any).localStorage = {
  getItem: (k: string) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k: string, v: string) => mem.set(k, String(v)),
  removeItem: (k: string) => mem.delete(k),
};
const d = require('../src/lib/dataStore').dataStore;

// Same rules as apply_changes() in supabase/cloud_sync.sql
const rows = new Map<string, Row>();
let seq = 0;
const remote: Remote = {
  async apply(_op, changes) {
    for (const ch of changes) {
      const cur: any = rows.get(`${ch.c}/${ch.id}`);
      const n = ch.inc?.quantity || 0;
      if (ch.c === 'products' && n < 0 && (Number(cur?.data.quantity) || 0) + n < 0) throw new Error('OUT_OF_STOCK ' + ch.id);
    }
    for (const ch of changes) {
      const key = `${ch.c}/${ch.id}`;
      const cur: any = rows.get(key);
      if (ch.del) { if (cur) rows.set(key, { ...cur, deleted: true, seq: ++seq }); continue; }
      const data: any = { ...cur?.data, ...ch.data };
      for (const [f, n] of Object.entries(ch.inc || {})) data[f] = (Number(cur?.data[f]) || 0) + n;
      rows.set(key, { collection: ch.c, id: ch.id, data: JSON.parse(JSON.stringify(data)), deleted: false, seq: ++seq });
    }
  },
  async pull(since) {
    return [...rows.values()].filter((r) => r.seq > since).sort((a, b) => a.seq - b.seq);
  },
};

(async () => {
  const sync = new CloudSync(remote, () => d.cloudCollections(), (n, docs) => d.applyCloudCollection(n, docs), localStorage);
  d.attachCloud(sync);
  const phone = d.addProduct({ code: 'L1', name: 'Last phone', unit: 'pcs', quantity: 1, low_stock_threshold: 1, cost_price: 50, sell_price: 100, is_phone: true, warranty_days: 0, is_active: true });
  const cust = d.addCustomer({ name: 'Credit buyer', phone: '0700000009' });
  await sync.uploadAll();

  // PC A sells it first
  const key = `products/${phone.id}`;
  const row = rows.get(key)!;
  rows.set(key, { ...row, data: { ...row.data, quantity: 0 } as any, seq: ++seq });

  const bills = d.invoices.length;
  const credits = d.creditTransactions.length;
  const op = d.batch(() => d.createInvoice(
    { invoice_type: 'standard', customer_id: cust.id, subtotal: 100, discount: 0, total_amount: 100, payment_method: 'credit', amount_paid: 0, change_due: 0, credit_amount: 100 },
    [{ product_id: phone.id, item_type: 'inventory', description: phone.name, quantity: 1, unit_price: 100, cost_price: 50, total_price: 100 }],
  ));
  assert.strictEqual(await d.confirmSaved(op), false, 'second sale must be refused');
  assert.strictEqual(d.invoices.length, bills, 'no bill kept');
  assert.strictEqual(d.creditTransactions.length, credits, 'no credit kept');
  assert.strictEqual(d.customers.find((c: any) => c.id === cust.id).credit_balance, 0);
  assert.strictEqual(d.products.find((p: any) => p.id === phone.id).quantity, 0);
  assert.strictEqual(sync.pending, 0);
  assert.ok(![...rows.values()].some((r) => r.collection === 'invoices' && !r.deleted && (r.data as any).customer_id === cust.id));
  console.log('Oversell test passed');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
