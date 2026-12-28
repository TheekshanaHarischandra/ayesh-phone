import assert from 'assert';

const mem = new Map<string, string>();
(global as any).localStorage = {
  getItem: (k: string) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k: string, v: string) => mem.set(k, String(v)),
  removeItem: (k: string) => mem.delete(k),
};

const load = () => {
  delete require.cache[require.resolve('../src/lib/dataStore')];
  return require('../src/lib/dataStore').dataStore;
};
const { todayLocal } = require('../src/lib/dates');
const { calculateDayProfitSummary } = require('../src/lib/profit');

const d = load();
const today = todayLocal();
const item = (p: any) => ({ product_id: p.id, item_type: 'inventory', description: p.name, quantity: 1, unit_price: 100, cost_price: 0, total_price: 100 });
const sell = (extra: any, items: any[]) => d.createInvoice({ invoice_type: 'standard', subtotal: 100, discount: 0, total_amount: 100, payment_method: 'cash', amount_paid: 100, change_due: 0, credit_amount: 0, ...extra }, items);
const drawer = () => d.getDrawerCalculations(today);

const phone = d.addProduct({ code: 'R1', name: 'Reg phone', unit: 'pcs', quantity: 1, low_stock_threshold: 1, cost_price: 50, sell_price: 100, is_phone: true, warranty_days: 0, is_active: true });
sell({}, [item(phone)]);

const first = sell({}, []);
d.deleteInvoice(first.id);
assert.notStrictEqual(sell({}, []).invoice_number, first.invoice_number, 'invoice number must not repeat');

const big = d.addCustomer({ name: 'Big', phone: '0700000000' });
sell({ customer_id: big.id, payment_method: 'credit', total_amount: 150000, amount_paid: 0, credit_amount: 150000 }, []);

const cu = d.addCustomer({ name: 'Void', phone: '0700000001' });
const credit = sell({ customer_id: cu.id, payment_method: 'credit', total_amount: 5000, amount_paid: 0, credit_amount: 5000 }, []);
d.voidInvoice(credit.id);
assert.strictEqual(cu.credit_balance, 0, 'void must reverse credit');

const sup = d.suppliers[0];
const paidBefore = drawer().cashSupplierPayouts;
d.recordSupplierPayment(sup.id, 2000);
assert.strictEqual(drawer().cashSupplierPayouts - paidBefore, 2000, 'supplier cash leaves drawer');

const cashNow = () => drawer().cashSales + drawer().cashRepairs;
const profitCash = () => calculateDayProfitSummary(today, { invoices: d.invoices, repairs: d.repairs, expenses: d.expenses }).cashIn;
const newRepair = () => d.createRepair({ imei: '1', phone_model: 'x', customer_name: 'z', customer_phone: '1', problem_description: 'p', estimated_price: 5000, actual_price: 5000, advance_paid: 1000, status: 'completed', technician_commission: 0, warranty_days: 30 });

// delivered through the POS
let c0 = cashNow(), p0 = profitCash();
const rep = newRepair();
const bill = sell({ invoice_type: 'repair', total_amount: 4000, amount_paid: 4000 }, []);
d.updateRepair(rep.id, { status: 'delivered', advance_paid: 5000 }, bill);
assert.strictEqual(cashNow() - c0, 5000, 'drawer counts POS repair once');
assert.strictEqual(profitCash() - p0, 5000, 'profit counts POS repair once');
d.voidInvoice(bill.id);
assert.strictEqual(cashNow() - c0, 1000, 'void leaves only the advance');

// delivered from the Repairs screen
c0 = cashNow(); p0 = profitCash();
const rep2 = newRepair();
d.updateRepair(rep2.id, { status: 'delivered', advance_paid: 5000 });
assert.strictEqual(cashNow() - c0, 5000);
assert.strictEqual(profitCash() - p0, 5000);

// card and credit deliveries put no cash in the drawer
c0 = cashNow();
d.deliverRepair(newRepair().id, { advance_paid: 1000 }, 4000, 'card');
assert.strictEqual(cashNow() - c0, 1000, 'card balance is not drawer cash');
const onCredit = newRepair();
d.deliverRepair(onCredit.id, { advance_paid: 1000 }, 4000, 'credit');
assert.strictEqual(cashNow() - c0, 2000, 'credit balance is not drawer cash');
assert.strictEqual(d.customers.find((c: any) => c.name === 'z').credit_balance, 4000, 'credit recorded');

// restart
const d2 = load();
assert.strictEqual(d2.products.find((p: any) => p.id === phone.id).quantity, 0, 'sold stock stays 0');
assert.strictEqual(d2.customers.find((c: any) => c.id === big.id).credit_balance, 150000, 'large credit survives');
d2.healCustomerBalances();
assert.ok(!d2.customers.some((c: any) => c.name === 'supun'), 'no hard-coded customer');
assert.strictEqual(d2.customers.find((c: any) => c.id === big.id).credit_balance, 150000);

console.log('All regression tests passed');
