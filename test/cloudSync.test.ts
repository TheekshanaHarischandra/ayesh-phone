import assert from 'assert';
import { CloudSync, Remote, Row, Collections } from '../src/lib/cloudSync';

// Same rules as apply_changes() in supabase/cloud_sync.sql
const rows = new Map<string, Row>();
const ops = new Set<string>();
let seq = 0;
let offline = false;
let loseReply = false;
const remote: Remote = {
  async apply(op, changes) {
    if (offline) throw new Error('offline');
    if (!ops.has(op)) {
      for (const ch of changes) {
        const n = ch.inc?.quantity || 0;
        const cur: any = rows.get(`${ch.c}/${ch.id}`);
        if (ch.c === 'products' && n < 0 && (Number(cur?.data.quantity) || 0) + n < 0) throw new Error('OUT_OF_STOCK ' + ch.id);
      }
      ops.add(op);
      for (const ch of changes) {
        const key = `${ch.c}/${ch.id}`;
        const cur: any = rows.get(key);
        if (ch.del) { if (cur) rows.set(key, { ...cur, deleted: true, seq: ++seq }); continue; }
        const data: any = { ...cur?.data, ...ch.data };
        for (const [f, n] of Object.entries(ch.inc || {})) data[f] = (Number(cur?.data[f]) || 0) + n;
        rows.set(key, { collection: ch.c, id: ch.id, data: JSON.parse(JSON.stringify(data)), deleted: false, seq: ++seq });
      }
    }
    if (loseReply) { loseReply = false; throw new Error('reply lost'); }
  },
  async pull(since) {
    if (offline) throw new Error('offline');
    return [...rows.values()].filter((r) => r.seq > since).sort((a, b) => a.seq - b.seq).slice(0, 2);
  },
};

function pc(initial: Collections) {
  const data = initial;
  const mem = new Map<string, string>();
  const sync = new CloudSync(remote, () => data, (n, d) => { data[n] = d; },
    { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => { mem.set(k, v); } });
  return { data, sync };
}

(async () => {
  const a = pc({ products: [{ id: 'p1', quantity: 10, name: 'Cable', sell_price: 100 }], invoices: [] });
  await a.sync.uploadAll();
  const b = pc({ products: [{ id: 'demo', quantity: 1 }], invoices: [] });
  await b.sync.adoptCloud();
  assert.deepStrictEqual(b.data.products.map((p) => p.id), ['p1'], 'second PC takes the cloud data');

  // both sell at the same time, and one also edits the price
  a.data.products[0].quantity -= 2; a.data.invoices.push({ id: 'ia' }); a.sync.capture();
  b.data.products[0].quantity -= 3; b.data.products[0].sell_price = 120; b.data.invoices.push({ id: 'ib' }); b.sync.capture();
  await a.sync.sync(); await b.sync.sync(); await a.sync.sync();
  for (const x of [a, b]) {
    assert.strictEqual(x.data.products[0].quantity, 5);
    assert.strictEqual(x.data.products[0].sell_price, 120);
    assert.strictEqual(x.data.invoices.length, 2);
  }

  // connection drops, then the reply is lost: nothing is lost or counted twice
  a.data.products[0].quantity -= 1; a.sync.capture();
  offline = true;
  await assert.rejects(a.sync.sync());
  assert.strictEqual(a.sync.pending, 1);
  offline = false; loseReply = true;
  await assert.rejects(a.sync.sync());
  await a.sync.sync(); await b.sync.sync();
  assert.strictEqual(b.data.products[0].quantity, 4);

  a.data.invoices = a.data.invoices.filter((i) => i.id !== 'ia'); a.sync.capture();
  await a.sync.sync(); await b.sync.sync();
  assert.deepStrictEqual(b.data.invoices.map((i) => i.id), ['ib'], 'delete reaches other PC');

  await assert.rejects(b.sync.uploadAll(), /already has data/);

  // both PCs sell the last item: the second sale is refused as a whole
  a.data.products[0].quantity = 1; a.sync.capture();
  await a.sync.sync(); await b.sync.sync();
  let warned = '';
  b.sync.onRejected = (r) => { warned = r; };
  a.data.products[0].quantity -= 1; a.data.invoices.push({ id: 'last-a' }); a.sync.capture();
  b.data.products[0].quantity -= 1; b.data.invoices.push({ id: 'last-b' });
  const op = b.sync.capture()!;
  await a.sync.sync(); await b.sync.sync();
  assert.ok(b.sync.wasRejected(op));
  assert.match(warned, /OUT_OF_STOCK/);
  assert.strictEqual(b.data.products[0].quantity, 0);
  assert.ok(!b.data.invoices.some((i) => i.id === 'last-b'), 'refused bill removed');
  assert.ok(b.data.invoices.some((i) => i.id === 'last-a'));
  assert.strictEqual(b.sync.pending, 0);
  console.log('All cloud sync tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
