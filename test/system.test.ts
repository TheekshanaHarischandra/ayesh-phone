import assert from 'node:assert';
import { dataStore } from '../src/lib/dataStore';
import { sanitizeSriLankanPhoneNumber } from '../src/lib/whatsapp';
import { getCustomerCreditBreakdown } from '../src/lib/customerCredit';
import type { Product, Invoice, Repair, Expense } from '../src/types/database';

console.log('Running POS System Exhaustive Unit Tests Suite...\n');

// -----------------------------------------------------------------------------
// Test 1: Stock deduction on POS sale (by product_id, IMEI, and code)
// -----------------------------------------------------------------------------
{
  const testProd = dataStore.addProduct({
    code: 'TEST-CASE-01',
    name: 'iPhone 15 Matte Black Case',
    unit: 'Pcs',
    quantity: 10,
    low_stock_threshold: 2,
    cost_price: 1000,
    sell_price: 2500,
    is_phone: false,
    is_active: true,
  });

  assert.strictEqual(testProd.quantity, 10, 'Initial product quantity must be 10');

  // Sell 3 units
  dataStore.createInvoice({
    invoice_type: 'standard',
    customer_name: 'Amal Perera',
    subtotal: 7500,
    discount: 0,
    total_amount: 7500,
    payment_method: 'cash',
    amount_paid: 7500,
    change_due: 0,
    credit_amount: 0,
  }, [
    {
      product_id: testProd.id,
      item_type: 'inventory',
      description: testProd.name,
      quantity: 3,
      unit_price: 2500,
      cost_price: 1000,
      total_price: 7500,
    }
  ]);

  const updatedProd = dataStore.products.find(p => p.id === testProd.id);
  assert.strictEqual(updatedProd?.quantity, 7, 'Product stock must be deducted from 10 to 7 after selling 3 units');

  // Sell by IMEI fallback
  const testPhone = dataStore.addProduct({
    code: 'IPHONE-13-128',
    name: 'iPhone 13 128GB Starlight',
    unit: 'Pcs',
    quantity: 1,
    low_stock_threshold: 1,
    cost_price: 120000,
    sell_price: 155000,
    is_phone: true,
    imei: '352849102938475',
    is_active: true,
  });

  dataStore.createInvoice({
    invoice_type: 'new_iphone',
    customer_name: 'Nimal Silva',
    customer_phone: '0775519411',
    subtotal: 155000,
    discount: 0,
    total_amount: 155000,
    payment_method: 'cash',
    amount_paid: 155000,
    change_due: 0,
    credit_amount: 0,
    imei: '352849102938475',
    phone_model: 'iPhone 13 128GB Starlight',
  }, [
    {
      item_type: 'inventory',
      description: 'iPhone 13 128GB Starlight',
      quantity: 1,
      unit_price: 155000,
      cost_price: 120000,
      total_price: 155000,
      imei: '352849102938475',
    }
  ]);

  const updatedPhone = dataStore.products.find(p => p.id === testPhone.id);
  assert.strictEqual(updatedPhone?.quantity, 0, 'Phone stock must be deducted from 1 to 0 via IMEI matching');

  console.log('✅ Test 1 Passed: Stock deduction on POS sales by product_id and IMEI');
}

// -----------------------------------------------------------------------------
// Test 2: Stock bounds safety (Stock cannot go negative below 0)
// -----------------------------------------------------------------------------
{
  const lowStockProd = dataStore.addProduct({
    code: 'TEST-CABLE-01',
    name: 'Lightning to USB-C Cable',
    unit: 'Pcs',
    quantity: 2,
    low_stock_threshold: 1,
    cost_price: 500,
    sell_price: 1500,
    is_phone: false,
    is_active: true,
  });

  // Attempt to sell 5 units when only 2 in stock
  dataStore.createInvoice({
    invoice_type: 'standard',
    subtotal: 7500,
    discount: 0,
    total_amount: 7500,
    payment_method: 'cash',
    amount_paid: 7500,
    change_due: 0,
    credit_amount: 0,
  }, [
    {
      product_id: lowStockProd.id,
      item_type: 'inventory',
      description: lowStockProd.name,
      quantity: 5,
      unit_price: 1500,
      cost_price: 500,
      total_price: 7500,
    }
  ]);

  const updatedLowStock = dataStore.products.find(p => p.id === lowStockProd.id);
  assert.strictEqual(updatedLowStock?.quantity, 0, 'Stock quantity must never be negative, capped at 0');

  console.log('✅ Test 2 Passed: Stock bounds checking prevents negative quantities');
}

// -----------------------------------------------------------------------------
// Test 3: Stock restoration on invoice void
// -----------------------------------------------------------------------------
{
  const voidTestProd = dataStore.addProduct({
    code: 'TEST-ADAPTER-20W',
    name: 'Apple 20W USB-C Power Adapter',
    unit: 'Pcs',
    quantity: 15,
    low_stock_threshold: 2,
    cost_price: 4000,
    sell_price: 7500,
    is_phone: false,
    is_active: true,
  });

  const invToVoid = dataStore.createInvoice({
    invoice_type: 'standard',
    subtotal: 15000,
    discount: 0,
    total_amount: 15000,
    payment_method: 'cash',
    amount_paid: 15000,
    change_due: 0,
    credit_amount: 0,
  }, [
    {
      product_id: voidTestProd.id,
      item_type: 'inventory',
      description: voidTestProd.name,
      quantity: 2,
      unit_price: 7500,
      cost_price: 4000,
      total_price: 15000,
    }
  ]);

  let prodAfterSale = dataStore.products.find(p => p.id === voidTestProd.id);
  assert.strictEqual(prodAfterSale?.quantity, 13, 'Stock must be 13 after selling 2');

  // Void the invoice
  dataStore.voidInvoice(invToVoid.id);

  let prodAfterVoid = dataStore.products.find(p => p.id === voidTestProd.id);
  assert.strictEqual(prodAfterVoid?.quantity, 15, 'Stock must be restored back to 15 after invoice is voided');

  console.log('✅ Test 3 Passed: Stock restoration on invoice void');
}

// -----------------------------------------------------------------------------
// Test 4: Repair parts stock deduction and actual_price increment
// -----------------------------------------------------------------------------
{
  const repairPartProd = dataStore.addProduct({
    code: 'PART-IPHONE11-LCD',
    name: 'iPhone 11 Original LCD Display',
    unit: 'Pcs',
    quantity: 6,
    low_stock_threshold: 1,
    cost_price: 9000,
    sell_price: 16000,
    is_phone: false,
    is_active: true,
  });

  const rep = dataStore.createRepair({
    customer_name: 'Kasun Bandara',
    customer_phone: '0715519411',
    phone_model: 'iPhone 11',
    imei: '359988776655443',
    problem_description: 'Cracked screen and touch issue',
    estimated_price: 15000,
    actual_price: 5000, // Service labor charge initial
    advance_paid: 2000,
    status: 'in_progress',
    warranty_days: 90,
  });

  assert.strictEqual(repairPartProd.quantity, 6, 'Initial display stock must be 6');

  // Add 1 display part to the repair job
  dataStore.addPartToRepair(rep.id, {
    product_id: repairPartProd.id,
    part_name: repairPartProd.name,
    quantity: 1,
    cost_price: repairPartProd.cost_price,
    sell_price: repairPartProd.sell_price,
  });

  const prodAfterRepair = dataStore.products.find(p => p.id === repairPartProd.id);
  assert.strictEqual(prodAfterRepair?.quantity, 5, 'Part stock must be reduced from 6 to 5 when assigned to repair');

  const updatedRep = dataStore.repairs.find(r => r.id === rep.id);
  assert.strictEqual(updatedRep?.parts_used?.length, 1, 'Repair must have 1 part attached');
  assert.strictEqual(updatedRep?.parts_used?.[0].product_id, repairPartProd.id);

  // Remove the part from the repair job
  const partId = updatedRep?.parts_used?.[0].id;
  if (partId) {
    dataStore.removePartFromRepair(rep.id, partId);
  }

  const prodAfterRemove = dataStore.products.find(p => p.id === repairPartProd.id);
  assert.strictEqual(prodAfterRemove?.quantity, 6, 'Part stock must be restored to 6 when part is removed from repair');

  console.log('✅ Test 4 Passed: Repair parts inventory deduction & restoration');
}

// -----------------------------------------------------------------------------
// Test 4B: Repair intake for dead / No Power device with Optional IMEI
// -----------------------------------------------------------------------------
{
  const deadPhoneRepair = dataStore.createRepair({
    customer_name: 'Dinesh Gamage',
    customer_phone: '0778899001',
    phone_model: 'iPhone 12 Pro Max (Dead / No Power)',
    imei: 'N/A (No Power)',
    problem_description: 'Device completely dead, does not turn on or charge',
    estimated_price: 18000,
    actual_price: 18000,
    advance_paid: 3000,
    status: 'received',
  });

  assert.ok(deadPhoneRepair.id, 'Repair must be created without requiring a valid 15-digit IMEI');
  assert.strictEqual(deadPhoneRepair.imei, 'N/A (No Power)');

  // When technician repairs power and reads real IMEI, update it via updateRepair
  dataStore.updateRepair(deadPhoneRepair.id, {
    imei: '351234567890123',
    status: 'in_progress',
  });

  const updatedDeadPhone = dataStore.repairs.find(r => r.id === deadPhoneRepair.id);
  assert.strictEqual(updatedDeadPhone?.imei, '351234567890123', 'IMEI must be successfully updatable after phone powers on');

  console.log('✅ Test 4B Passed: Dead / No Power iPhone repair intake with Optional IMEI');
}

// -----------------------------------------------------------------------------
// Test 5: iPhone Trade-in / Exchange device auto-inventory addition
// -----------------------------------------------------------------------------
{
  const tradeInInv = dataStore.createInvoice({
    invoice_type: 'used_iphone',
    customer_name: 'Saman Kumara',
    subtotal: 180000,
    discount: 0,
    exchange_device_model: 'iPhone XR 64GB Coral',
    exchange_device_imei: '356611223344556',
    exchange_device_valuation: 45000,
    total_amount: 135000, // 180000 - 45000 trade-in
    payment_method: 'cash',
    amount_paid: 135000,
    change_due: 0,
    credit_amount: 0,
  }, [
    {
      item_type: 'manual',
      description: 'iPhone 13 Pro 128GB Sierra Blue',
      quantity: 1,
      unit_price: 180000,
      cost_price: 150000,
      total_price: 180000,
    }
  ]);

  assert.strictEqual(tradeInInv.total_amount, 135000, 'Total amount must reflect trade-in deduction');

  // Verify the traded-in phone was added to products
  const tradedInProd = dataStore.products.find(p => p.imei === '356611223344556');
  assert.ok(tradedInProd, 'Trade-in phone must be automatically added to inventory');
  assert.strictEqual(tradedInProd?.is_phone, true, 'Trade-in product must be marked is_phone=true');
  assert.strictEqual(tradedInProd?.cost_price, 45000, 'Trade-in phone cost price must equal valuation amount');
  assert.strictEqual(tradedInProd?.quantity, 1, 'Trade-in phone quantity must be 1');

  console.log('✅ Test 5 Passed: Trade-in / Exchange device automatic inventory intake');
}

// -----------------------------------------------------------------------------
// Test 6: Technician Commission Settlement (Completed / Delivered only)
// -----------------------------------------------------------------------------
{
  const techProfile = dataStore.profiles.find(p => p.role === 'technician') || dataStore.profiles[0];

  const completedJob1 = dataStore.createRepair({
    customer_name: 'Customer A',
    phone_model: 'iPhone 11',
    imei: '111111111111111',
    problem_description: 'Battery replacement',
    actual_price: 8500,
    status: 'completed',
    completed_date: new Date().toISOString(),
    technician_id: techProfile.id,
    technician_name: techProfile.full_name,
    technician_commission: 1500,
    technician_commission_paid: false,
  });

  const deliveredJob2 = dataStore.createRepair({
    customer_name: 'Customer B',
    phone_model: 'iPhone 12',
    imei: '222222222222222',
    problem_description: 'Charging port replacement',
    actual_price: 9000,
    status: 'delivered',
    delivered_date: new Date().toISOString(),
    technician_id: techProfile.id,
    technician_name: techProfile.full_name,
    technician_commission: 2000,
    technician_commission_paid: false,
  });

  const initialExpensesCount = dataStore.expenses.length;

  const settlement = dataStore.settleTechnicianCommission(
    techProfile.id,
    [completedJob1.id, deliveredJob2.id],
    'Commission settlement batch test'
  );

  assert.strictEqual(settlement.count, 2, 'Settlement must process 2 eligible jobs');
  assert.strictEqual(settlement.totalAmount, 3500, 'Total settlement amount must be 1500 + 2000 = 3500');

  // Verify jobs marked as commission paid
  const j1 = dataStore.repairs.find(r => r.id === completedJob1.id);
  const j2 = dataStore.repairs.find(r => r.id === deliveredJob2.id);
  assert.strictEqual(j1?.technician_commission_paid, true);
  assert.strictEqual(j2?.technician_commission_paid, true);

  // Verify expense created
  assert.strictEqual(dataStore.expenses.length, initialExpensesCount + 1, 'Salary expense entry must be created');
  const settlementExpense = dataStore.expenses[0];
  assert.strictEqual(settlementExpense.amount, 3500);
  assert.strictEqual(settlementExpense.category, 'salary');

  console.log('✅ Test 6 Passed: Technician commission settlement & automatic expense logging');
}

// -----------------------------------------------------------------------------
// Test 7: Mobile Web Portal Expense Sync & Sync Code Import
// -----------------------------------------------------------------------------
{
  const initialMobileCount = dataStore.expenses.filter(e => e.is_mobile_portal).length;

  // Add mobile expense directly
  const mobExp = dataStore.addExpense({
    title: 'Staff Lunch (Outside delivery)',
    amount: 1800,
    category: 'meals',
    expense_date: '2026-11-25',
    is_fixed: false,
    is_mobile_portal: true,
    source: 'mobile_portal',
    notes: '[📱 Mobile Web Portal]',
  });

  assert.strictEqual(mobExp.is_mobile_portal, true);
  assert.strictEqual(mobExp.source, 'mobile_portal');
  assert.strictEqual(dataStore.expenses.filter(e => e.is_mobile_portal).length, initialMobileCount + 1);

  // Test import via Base64 sync code
  const outsideExp = {
    id: 'exp-code-test-' + Date.now(),
    title: 'Emergency Fuel for Generator',
    amount: 3200,
    category: 'fuel',
    expense_date: '2026-11-25',
    is_fixed: false,
    notes: 'Bought from petrol shed via phone',
  };

  const syncCode = 'AHESH-EXP:' + Buffer.from(JSON.stringify([outsideExp])).toString('base64');
  const importRes = dataStore.importMobileExpensesFromCode(syncCode);

  assert.strictEqual(importRes.success, true);
  assert.strictEqual(importRes.count, 1);

  const importedExp = dataStore.expenses.find(e => e.id === outsideExp.id);
  assert.ok(importedExp, 'Imported expense must exist in dataStore');
  assert.strictEqual(importedExp?.amount, 3200);
  assert.strictEqual(importedExp?.is_mobile_portal, true);

  // Verify duplicate import is cleanly rejected / not doubled
  const duplicateRes = dataStore.importMobileExpensesFromCode(syncCode);
  assert.strictEqual(duplicateRes.count, 0, 'Duplicate expense import must be ignored');

  console.log('✅ Test 7 Passed: Mobile web portal expense synchronization & Base64 sync code import');
}

// -----------------------------------------------------------------------------
// Test 8: Sri Lankan Phone Number Sanitization for WhatsApp Messages
// -----------------------------------------------------------------------------
{
  assert.strictEqual(sanitizeSriLankanPhoneNumber('0775519411'), '94775519411');
  assert.strictEqual(sanitizeSriLankanPhoneNumber('071-551-9411'), '94715519411');
  assert.strictEqual(sanitizeSriLankanPhoneNumber('+94 77 123 4567'), '94771234567');
  assert.strictEqual(sanitizeSriLankanPhoneNumber('94712345678'), '94712345678');
  assert.strictEqual(sanitizeSriLankanPhoneNumber('076 888 9999'), '94768889999');

  console.log('✅ Test 8 Passed: WhatsApp Sri Lankan phone number sanitization (07X -> 947X)');
}

// -----------------------------------------------------------------------------
// Test 9: Customer Credit & Repayment Tracking
// -----------------------------------------------------------------------------
{
  const cust = dataStore.addCustomer({
    name: 'Kusal Mendis',
    phone: '0779988776',
    address: 'Nochchiyagama',
  });

  assert.strictEqual(cust.credit_balance, 0, 'New customer initial credit balance must be 0');

  // Customer buys goods on credit
  dataStore.addCustomerCredit({
    customer_id: cust.id,
    type: 'credit_taken',
    amount: 12000,
    reason: 'item_purchase',
    description: 'Purchase on credit',
  });

  const custAfterCredit = dataStore.customers.find(c => c.id === cust.id);
  assert.strictEqual(custAfterCredit?.credit_balance, 12000, 'Customer credit balance must increase to 12000');

  // Customer pays back 5000
  dataStore.addCustomerCredit({
    customer_id: cust.id,
    type: 'payment_received',
    amount: 5000,
    reason: 'credit_repayment',
    description: 'Repayment of 5000 cash',
  });

  const custAfterRepayment = dataStore.customers.find(c => c.id === cust.id);
  assert.strictEqual(custAfterRepayment?.credit_balance, 7000, 'Customer credit balance must decrease to 7000');

  console.log('✅ Test 9 Passed: Customer credit purchase and repayment balance tracking');
}

// -----------------------------------------------------------------------------
// Test 9B: Customer Goods Credit vs Reload Credit Distinct Breakdown Tracking
// -----------------------------------------------------------------------------
{
  const multiCreditCust = dataStore.addCustomer({
    name: 'Chamara Silva',
    phone: '0712349988',
    address: 'Nochchiyagama Town',
  });

  // Customer takes Phone Reload on credit (Rs. 1,500)
  dataStore.addCustomerCredit({
    customer_id: multiCreditCust.id,
    type: 'credit_taken',
    amount: 1500,
    reason: 'reload',
    target_category: 'reload',
    description: '⚡ [Dialog] Phone Reload to 0712349988',
  });

  // Customer takes Goods (20W Charger) on credit (Rs. 4,500)
  dataStore.addCustomerCredit({
    customer_id: multiCreditCust.id,
    type: 'credit_taken',
    amount: 4500,
    reason: 'item_purchase',
    target_category: 'item_purchase',
    description: '📦 Goods: Apple 20W Fast Charger',
  });

  const updatedCust = dataStore.customers.find(c => c.id === multiCreditCust.id);
  assert.strictEqual(updatedCust?.credit_balance, 6000, 'Total customer credit balance must be Rs. 6000 (1500 + 4500)');

  // Verify breakdown utility computes distinct balances for the same customer
  const { getCustomerCreditBreakdown } = require('../src/lib/customerCredit');
  const breakdownBeforePay = getCustomerCreditBreakdown(multiCreditCust.id, dataStore.creditTransactions, updatedCust?.credit_balance);
  assert.strictEqual(breakdownBeforePay.reloadCredit, 1500, 'Reload credit must be exactly Rs. 1500');
  assert.strictEqual(breakdownBeforePay.goodsCredit, 4500, 'Goods credit must be exactly Rs. 4500');
  assert.strictEqual(breakdownBeforePay.totalBalance, 6000, 'Total balance must be Rs. 6000');

  // Customer settles reload credit only (Rs. 1,500)
  dataStore.addCustomerCredit({
    customer_id: multiCreditCust.id,
    type: 'payment_received',
    amount: 1500,
    reason: 'payment',
    target_category: 'reload',
    description: '⚡ Payment for Phone Reload Credit',
  });

  const custAfterReloadSettled = dataStore.customers.find(c => c.id === multiCreditCust.id);
  assert.strictEqual(custAfterReloadSettled?.credit_balance, 4500, 'Credit balance after reload settlement must be Rs. 4500');

  const breakdownAfterReloadPay = getCustomerCreditBreakdown(multiCreditCust.id, dataStore.creditTransactions, custAfterReloadSettled?.credit_balance);
  assert.strictEqual(breakdownAfterReloadPay.reloadCredit, 0, 'Reload credit must now be settled to Rs. 0');
  assert.strictEqual(breakdownAfterReloadPay.goodsCredit, 4500, 'Goods credit must remain Rs. 4500');
  assert.strictEqual(breakdownAfterReloadPay.totalBalance, 4500, 'Total balance must match Rs. 4500');

  console.log('✅ Test 9B Passed: Customer Goods Credit vs Reload Credit Distinct Breakdown Tracking');
}

// -----------------------------------------------------------------------------
// Test 9C: Customer Healing (Supun Rs. 1000) & Manual Balance Adjustment
// -----------------------------------------------------------------------------
{
  const seeded = dataStore.addCustomer({ name: 'supun', phone: '0772820226' });
  dataStore.addCustomerCredit({ customer_id: seeded.id, type: 'credit_taken', amount: 1000, reason: 'item_purchase', description: 'Goods' });
  dataStore.healCustomerBalances();

  const supun = dataStore.customers.find(c => c.name.trim().toLowerCase() === 'supun');
  assert.ok(supun, 'Supun customer must exist after healCustomerBalances()');
  assert.strictEqual(supun?.credit_balance, 1000, 'Supun credit balance must be strictly Rs. 1,000');

  const breakdown = getCustomerCreditBreakdown(supun!.id, dataStore.creditTransactions, supun?.credit_balance);
  assert.strictEqual(breakdown.totalBalance, 1000, 'Supun total credit balance must be Rs. 1,000');

  // Test adding Reload Credit (Rs. 500)
  dataStore.addCustomerCredit({
    customer_id: supun!.id,
    type: 'credit_taken',
    amount: 500,
    reason: 'reload',
    target_category: 'reload',
    description: '⚡ [Dialog] Phone Reload Credit',
  });

  const bAfterReload = getCustomerCreditBreakdown(supun!.id, dataStore.creditTransactions, supun?.credit_balance);
  assert.strictEqual(bAfterReload.goodsCredit, 1000, 'Goods credit must remain Rs. 1,000');
  assert.strictEqual(bAfterReload.reloadCredit, 500, 'Reload credit must be exactly Rs. 500');
  assert.strictEqual(bAfterReload.totalBalance, 1500, 'Total credit must properly sum to Rs. 1,500');
  assert.strictEqual(supun?.credit_balance, 1500, 'Customer credit balance must be 1500');

  // Verify that subsequent healCustomerBalances does NOT erase new transactions
  dataStore.healCustomerBalances();
  assert.strictEqual(supun?.credit_balance, 1500, 'Balance must remain 1500 after healing run');

  // Reset back to baseline for subsequent tests
  dataStore.adjustCustomerBalance(supun!.id, 1000, 'item_purchase', 'Restored to Rs. 1,000 baseline');
  assert.strictEqual(supun?.credit_balance, 1000, 'Supun balance must be Rs. 1000');

  console.log('✅ Test 9C Passed: Supun balance healing, strict customer resolution & manual adjustment');
}

// -----------------------------------------------------------------------------
// Test 10: Cash Drawer Calculations & Closing
// -----------------------------------------------------------------------------
{
  const today = '2026-11-25';
  const drawerCalc = dataStore.getDrawerCalculations(today, 5000);

  assert.ok(typeof drawerCalc.expectedInDrawer === 'number', 'Expected drawer cash must be a number');
  assert.strictEqual(drawerCalc.openingCash, 5000, 'Opening float must match provided amount');
  assert.ok(drawerCalc.totalCashIn >= 0, 'Total cash in must be >= 0');
  assert.ok(drawerCalc.totalCashOut >= 0, 'Total cash out must be >= 0');

  // Save drawer closing
  const closing = dataStore.saveDrawerClosing({
    closing_date: today,
    opening_float: 5000,
    cash_sales: drawerCalc.cashSales,
    repair_collections: drawerCalc.cashRepairs,
    credit_repayments: drawerCalc.cashCreditPayments,
    drawer_expenses: drawerCalc.cashExpenses,
    expected_cash: drawerCalc.expectedInDrawer,
    actual_counted: drawerCalc.expectedInDrawer,
    cash_difference: 0,
    is_closed: true,
    closed_by_name: 'Ahesh Wickramasinghe (Owner)',
    next_day_float: 5000,
  });

  assert.strictEqual(closing.is_closed, true, 'Drawer closing must be marked is_closed=true');
  assert.strictEqual(closing.actual_counted, drawerCalc.expectedInDrawer);
  assert.strictEqual(closing.next_day_float, 5000);

  console.log('✅ Test 10 Passed: Cash Drawer closing calculations, balancing & next day float');
}

// -----------------------------------------------------------------------------
// Test 11: Bug-Fix Verifications (Trade-In Cleanup, Split Drawer Cash, Fixed Expenses, Manual Item Guard)
// -----------------------------------------------------------------------------
{
  // 11A. Trade-in invoice deletion removes auto-created trade-in phone from inventory
  const basePhone = dataStore.addProduct({
    code: 'PH-BASE-11A',
    name: 'iPhone 15 Pro Test',
    unit: 'pcs',
    quantity: 1,
    low_stock_threshold: 1,
    cost_price: 200000,
    sell_price: 250000,
    is_phone: true,
    phone_condition: 'brand_new',
    imei: '351111222233334',
    warranty_days: 365,
    is_active: true,
  });

  const exInv = dataStore.createInvoice({
    invoice_type: 'new_iphone',
    customer_name: 'Test Exchange Buyer',
    subtotal: 250000,
    discount: 0,
    total_amount: 190000,
    payment_method: 'cash',
    amount_paid: 190000,
    change_due: 0,
    credit_amount: 0,
    exchange_device_model: 'iPhone 11 Test',
    exchange_device_imei: '359999888877776',
    exchange_device_valuation: 60000,
  }, [{
    item_type: 'inventory',
    product_id: basePhone.id,
    description: basePhone.name,
    quantity: 1,
    unit_price: 250000,
    cost_price: 200000,
    total_price: 250000,
    imei: basePhone.imei,
  }]);

  assert.strictEqual(
    dataStore.products.some(p => p.imei === '359999888877776'),
    true,
    'Trade-in phone must be added to inventory on sale'
  );
  dataStore.deleteInvoice(exInv.id);
  assert.strictEqual(
    dataStore.products.some(p => p.imei === '359999888877776'),
    false,
    'Trade-in phone must be removed from inventory when invoice is deleted'
  );
  assert.strictEqual(
    dataStore.products.find(p => p.id === basePhone.id)?.quantity,
    1,
    'Sold phone stock must be restored when invoice is deleted'
  );

  // 11B. Manual item with matching phone name must NOT deduct phone stock
  dataStore.createInvoice({
    invoice_type: 'standard',
    customer_name: 'Manual Item Buyer',
    subtotal: 1500,
    discount: 0,
    total_amount: 1500,
    payment_method: 'cash',
    amount_paid: 1500,
    change_due: 0,
    credit_amount: 0,
  }, [{
    item_type: 'manual',
    description: 'iPhone 15 Pro Test',
    quantity: 1,
    unit_price: 1500,
    cost_price: 500,
    total_price: 1500,
  }]);
  assert.strictEqual(
    dataStore.products.find(p => p.id === basePhone.id)?.quantity,
    1,
    'Manual item must not deduct inventory stock'
  );

  // 11C. Split payment (multiple) with 0 cash paid must NOT count total_amount as cashSales
  const testDate = '2026-12-10';
  const beforeCalc = dataStore.getDrawerCalculations(testDate, 0);
  const zeroCashMultipleInv = dataStore.createInvoice({
    invoice_type: 'standard',
    customer_name: 'Split Zero Cash',
    subtotal: 25000,
    discount: 0,
    total_amount: 25000,
    payment_method: 'multiple',
    amount_paid: 0,
    change_due: 0,
    credit_amount: 25000,
  }, [{
    item_type: 'manual',
    description: 'Service Charge',
    quantity: 1,
    unit_price: 25000,
    cost_price: 0,
    total_price: 25000,
  }]);
  zeroCashMultipleInv.created_at = `${testDate}T10:00:00.000Z`;
  const afterSplitCalc = dataStore.getDrawerCalculations(testDate, 0);
  assert.strictEqual(
    afterSplitCalc.cashSales,
    beforeCalc.cashSales,
    'multiple payment with amount_paid=0 must not inflate cashSales'
  );

  // 11D. Fixed monthly overhead expense (is_fixed=true) must not be subtracted from physical cash drawer
  dataStore.addExpense({
    category: 'electricity',
    title: 'Monthly Electricity (Bank)',
    amount: 12000,
    expense_date: testDate,
    is_fixed: true,
  });
  const afterFixedExpCalc = dataStore.getDrawerCalculations(testDate, 0);
  assert.strictEqual(
    afterFixedExpCalc.cashExpenses,
    beforeCalc.cashExpenses,
    'Fixed overhead expense must not be deducted from physical cash drawer'
  );

  console.log('✅ Test 11 Passed: Trade-in cleanup, manual item guard, split cash=0 & fixed expense drawer checks');
}

console.log('\n======================================================');
console.log('All 11 POS System Unit Tests Passed with 100% Success! 🎉');
console.log('======================================================\n');
