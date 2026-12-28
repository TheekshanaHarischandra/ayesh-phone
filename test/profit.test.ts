import assert from 'node:assert';
import {
  calculateInvoiceProfit,
  calculateRepairProfit,
  calculateYearProfitSummary,
  calculateDayProfitSummary,
  toLocalDate,
} from '../src/lib/profit.ts';
import type { Invoice, Repair, Expense, CustomerCreditTransaction } from '../src/types/database';

console.log('Running Profit Calculation Tests...\n');

// -----------------------------------------------------------------------------
// Test 1: Sales Profit calculation (including manual item and discount)
// -----------------------------------------------------------------------------
{
  const normalInvoice: Invoice = {
    id: 'inv-test-1',
    invoice_number: 'INV-001',
    invoice_type: 'standard',
    subtotal: 5000,
    discount: 500,
    total_amount: 4500,
    payment_method: 'cash',
    amount_paid: 4500,
    change_due: 0,
    credit_amount: 0,
    created_at: '2026-11-19T10:00:00.000Z',
    items: [
      {
        id: 'item-1',
        invoice_id: 'inv-test-1',
        item_type: 'inventory',
        description: 'Case',
        quantity: 2,
        unit_price: 2000, // total 4000
        cost_price: 1200, // total cost 2400
        total_price: 4000,
      },
      {
        id: 'item-2',
        invoice_id: 'inv-test-1',
        item_type: 'manual', // manual item has 0 cost
        description: 'Service',
        quantity: 1,
        unit_price: 1000, // total 1000
        cost_price: 999, // should be treated as 0 cost for manual
        total_price: 1000,
      },
    ],
  };

  const res = calculateInvoiceProfit(normalInvoice);
  // Revenue = 4500 (total_amount after 500 discount)
  // Total Cost = (1200 * 2) + 0 = 2400
  // Profit = 4500 - 2400 = 2100
  assert.strictEqual(res.revenue, 4500, 'Invoice revenue must match total_amount');
  assert.strictEqual(res.cost, 2400, 'Manual items cost must be 0, inventory cost summed');
  assert.strictEqual(res.profit, 2100, 'Profit must equal revenue minus cost');

  // Voided invoice must yield 0
  const voidedInvoice: Invoice = { ...normalInvoice, voided: true };
  const voidedRes = calculateInvoiceProfit(voidedInvoice);
  assert.strictEqual(voidedRes.profit, 0, 'Voided invoice must yield 0 profit');
  assert.strictEqual(voidedRes.revenue, 0, 'Voided invoice must yield 0 revenue');

  console.log('✅ Test 1 Passed: calculateInvoiceProfit with discounts, manual items, and void status');
}

// -----------------------------------------------------------------------------
// Test 2: Repair Profit calculation (final price - parts cost - commission)
// -----------------------------------------------------------------------------
{
  const deliveredRepair: Repair = {
    id: 'rep-test-1',
    job_number: 'REP-001',
    imei: '123456789012345',
    phone_model: 'iPhone 12',
    customer_name: 'Kamal',
    customer_phone: '0771234567',
    problem_description: 'Screen replacement',
    estimated_price: 15000,
    actual_price: 16000,
    advance_paid: 5000,
    status: 'delivered',
    technician_id: 'tech-1',
    technician_name: 'Nuwan',
    technician_commission: 2000,
    received_date: '2026-11-10T09:00:00.000Z',
    delivered_date: '2026-11-19T14:00:00.000Z',
    warranty_days: 30,
    parts_used: [
      {
        id: 'part-1',
        repair_id: 'rep-test-1',
        part_name: 'OLED Display',
        quantity: 1,
        cost_price: 7000,
        sell_price: 12000,
      },
      {
        id: 'part-2',
        repair_id: 'rep-test-1',
        part_name: 'Adhesive gasket',
        quantity: 2,
        cost_price: 250,
        sell_price: 500,
      },
    ],
  };

  const res = calculateRepairProfit(deliveredRepair);
  // Income = actual_price (16000)
  // Parts Cost = 7000 * 1 + 250 * 2 = 7500
  // Commission = 2000
  // Parts + Commission = 9500
  // Profit = 16000 - 9500 = 6500
  assert.strictEqual(res.income, 16000, 'Income must match final actual price');
  assert.strictEqual(res.partsCost, 7500, 'Parts cost must sum all parts used');
  assert.strictEqual(res.commission, 2000, 'Commission must match technician commission');
  assert.strictEqual(res.profit, 6500, 'Profit must equal Income - (Parts + Commission)');

  console.log('✅ Test 2 Passed: calculateRepairProfit with multiple parts and commission');
}

// -----------------------------------------------------------------------------
// Test 3: Annual & Monthly P&L aggregation (no double counting of repair invoice or salary)
// -----------------------------------------------------------------------------
{
  const invoices: Invoice[] = [
    {
      id: 'inv-1',
      invoice_number: 'INV-1',
      invoice_type: 'standard',
      subtotal: 10000,
      discount: 0,
      total_amount: 10000,
      payment_method: 'cash',
      amount_paid: 10000,
      change_due: 0,
      credit_amount: 0,
      created_at: '2026-03-15T10:00:00',
      items: [
        {
          id: 'it-1',
          invoice_id: 'inv-1',
          item_type: 'inventory',
          description: 'Accessory',
          quantity: 1,
          unit_price: 10000,
          cost_price: 6000,
          total_price: 10000,
        },
      ],
    },
    // Repair invoice: should NOT be counted in sales revenue or sales profit to avoid double counting
    {
      id: 'inv-rep',
      invoice_number: 'INV-REP-1',
      invoice_type: 'repair',
      subtotal: 5000,
      discount: 0,
      total_amount: 5000,
      payment_method: 'cash',
      amount_paid: 5000,
      change_due: 0,
      credit_amount: 0,
      created_at: '2026-03-15T11:00:00',
    },
  ];

  const repairs: Repair[] = [
    {
      id: 'rep-1',
      job_number: 'REP-1',
      imei: '999999999999999',
      phone_model: 'iPhone X',
      customer_name: 'Test',
      customer_phone: '0770000000',
      problem_description: 'Battery',
      estimated_price: 5000,
      actual_price: 5000,
      advance_paid: 0,
      status: 'delivered',
      technician_commission: 500,
      received_date: '2026-03-10T10:00:00',
      delivered_date: '2026-03-15T12:00:00',
      warranty_days: 30,
      parts_used: [
        {
          id: 'p-1',
          repair_id: 'rep-1',
          part_name: 'Battery',
          quantity: 1,
          cost_price: 2500,
          sell_price: 5000,
        },
      ],
    },
  ];

  const expenses: Expense[] = [
    {
      id: 'exp-1',
      category: 'rent',
      title: 'Shop Rent March',
      amount: 1500,
      expense_date: '2026-03-01',
      is_fixed: true,
    },
    // Salary expense (recorded as expense, not double counted)
    {
      id: 'exp-2',
      category: 'salary',
      title: 'Salary Nuwan',
      amount: 1000,
      expense_date: '2026-03-31',
      is_fixed: true,
    },
  ];

  const summary = calculateYearProfitSummary(2026, { invoices, repairs, expenses });

  // March (index 2)
  const march = summary.months[2];
  assert.strictEqual(march.salesRevenue, 10000, 'Sales revenue must exclude invoice_type repair');
  assert.strictEqual(march.salesProfit, 4000, 'Sales profit = 10000 - 6000 = 4000');
  assert.strictEqual(march.repairIncome, 5000, 'Repair income = 5000');
  assert.strictEqual(march.repairProfit, 2000, 'Repair profit = 5000 - 2500 - 500 = 2000');
  assert.strictEqual(march.expenses, 2500, 'Expenses = 1500 rent + 1000 salary = 2500');
  assert.strictEqual(march.netProfit, 3500, 'Net profit = 4000 + 2000 - 2500 = 3500');
  assert.strictEqual(summary.netProfit, 3500, 'Year net profit must match');
  assert.strictEqual(summary.bestMonth?.monthName, 'March', 'Best month must be March');

  console.log('✅ Test 3 Passed: calculateYearProfitSummary without double counting repair invoice or salary');
}

// -----------------------------------------------------------------------------
// Test 4: Day Summary calculation with Cash In and Credit Given
// -----------------------------------------------------------------------------
{
  const targetDate = '2026-11-19';

  const invoices: Invoice[] = [
    // 1 cash sale
    {
      id: 'inv-cash',
      invoice_number: 'INV-C',
      invoice_type: 'standard',
      subtotal: 3000,
      discount: 0,
      total_amount: 3000,
      payment_method: 'cash',
      amount_paid: 3000,
      change_due: 0,
      credit_amount: 0,
      created_at: `${targetDate}T10:00:00`,
      items: [
        {
          id: 'i-1',
          invoice_id: 'inv-cash',
          item_type: 'inventory',
          description: 'Charger',
          quantity: 1,
          unit_price: 3000,
          cost_price: 1800,
          total_price: 3000,
        },
      ],
    },
    // 1 credit sale
    {
      id: 'inv-cred',
      invoice_number: 'INV-CR',
      invoice_type: 'standard',
      subtotal: 5000,
      discount: 0,
      total_amount: 5000,
      payment_method: 'credit',
      amount_paid: 1000, // customer paid 1000 cash, 4000 on credit
      change_due: 0,
      credit_amount: 4000,
      created_at: `${targetDate}T14:30:00`,
      items: [
        {
          id: 'i-2',
          invoice_id: 'inv-cred',
          item_type: 'inventory',
          description: 'Power bank',
          quantity: 1,
          unit_price: 5000,
          cost_price: 3200,
          total_price: 5000,
        },
      ],
    },
  ];

  // 1 repair delivered
  const repairs: Repair[] = [
    {
      id: 'rep-del',
      job_number: 'REP-D',
      imei: '111111111111111',
      phone_model: 'iPhone 11',
      customer_name: 'Dinesh',
      customer_phone: '0711111111',
      problem_description: 'Display',
      estimated_price: 12000,
      actual_price: 12000,
      advance_paid: 4000, // advance was paid earlier or today
      status: 'delivered',
      technician_commission: 1500,
      received_date: `${targetDate}T09:00:00`,
      delivered_date: `${targetDate}T16:00:00`,
      warranty_days: 30,
      parts_used: [
        {
          id: 'p-1',
          repair_id: 'rep-del',
          part_name: 'Display',
          quantity: 1,
          cost_price: 6000,
          sell_price: 10000,
        },
      ],
    },
    // 1 completed repair NOT yet delivered
    {
      id: 'rep-comp',
      job_number: 'REP-C',
      imei: '222222222222222',
      phone_model: 'iPhone 13',
      customer_name: 'Saman',
      customer_phone: '0722222222',
      problem_description: 'Camera',
      estimated_price: 8000,
      actual_price: 8000,
      advance_paid: 0,
      status: 'completed', // pending delivery
      technician_commission: 1000,
      received_date: `${targetDate}T11:00:00`,
      warranty_days: 30,
    },
  ];

  // 1 expense
  const expenses: Expense[] = [
    {
      id: 'exp-day',
      category: 'tea_refreshment',
      title: 'Tea & Snacks',
      amount: 450,
      expense_date: targetDate,
      is_fixed: false,
    },
  ];

  const creditTransactions: CustomerCreditTransaction[] = [
    {
      id: 'cct-1',
      customer_id: 'c-1',
      type: 'payment_received',
      amount: 2000,
      reason: 'payment',
      description: 'Old credit payment',
      created_at: `${targetDate}T12:00:00`,
    },
  ];

  const day = calculateDayProfitSummary(targetDate, {
    invoices,
    repairs,
    expenses,
    creditTransactions,
    totalShopCustomerCredit: 25000,
  });

  // Sales profit:
  // inv 1: 3000 - 1800 = 1200
  // inv 2: 5000 - 3200 = 1800
  // Total sales profit = 3000
  assert.strictEqual(day.salesProfit, 3000, 'Sales profit must sum both cash and credit invoices');

  // Repair profit:
  // 12000 - 6000 - 1500 = 4500 (completed repair rep-comp is NOT delivered, so not in profit yet)
  assert.strictEqual(day.repairProfit, 4500, 'Delivered repair profit = 4500');

  // Pending repair value:
  assert.strictEqual(day.pendingRepairValue, 8000, 'Pending repair value must count completed repair (8000)');

  // Expenses:
  assert.strictEqual(day.expenses, 450, 'Expenses must match 450');

  // Net Profit:
  // 3000 (sales profit) + 4500 (repair profit) - 450 (expenses) = 7050
  assert.strictEqual(day.netProfit, 7050, 'Net profit must be 3000 + 4500 - 450 = 7050');

  // Cash In:
  // inv 1 (3000) + inv 2 partial (1000) + repair advance (4000) + repair balance (8000) + credit repayment (2000) = 18000
  assert.strictEqual(day.cashIn, 18000, 'Cash in must accurately track all collected funds');

  // Credit Given:
  // inv 2 credit (5000 total_amount on credit sale)
  assert.strictEqual(day.creditGiven, 5000, 'Credit given must track new credit extended today');

  console.log('✅ Test 4 Passed: calculateDayProfitSummary with cash in, credit given, and pending repair value');
}

// -----------------------------------------------------------------------------
// Test 5: Empty dataset returns all zeroes cleanly without errors
// -----------------------------------------------------------------------------
{
  const emptyYear = calculateYearProfitSummary(2025, { invoices: [], repairs: [], expenses: [] });
  assert.strictEqual(emptyYear.totalRevenue, 0);
  assert.strictEqual(emptyYear.netProfit, 0);
  assert.strictEqual(emptyYear.marginPercent, 0);
  assert.strictEqual(emptyYear.bestMonth, null);
  assert.strictEqual(emptyYear.months.length, 12);
  assert.strictEqual(emptyYear.months.every((m) => !m.hasData && m.netProfit === 0), true);

  const emptyDay = calculateDayProfitSummary('2025-01-01', { invoices: [], repairs: [], expenses: [] });
  assert.strictEqual(emptyDay.salesRevenue, 0);
  assert.strictEqual(emptyDay.salesProfit, 0);
  assert.strictEqual(emptyDay.repairProfit, 0);
  assert.strictEqual(emptyDay.expenses, 0);
  assert.strictEqual(emptyDay.netProfit, 0);
  assert.strictEqual(emptyDay.marginPercent, 0);
  assert.strictEqual(emptyDay.cashIn, 0);
  assert.strictEqual(emptyDay.creditGiven, 0);
  assert.strictEqual(emptyDay.pendingRepairValue, 0);

  console.log('✅ Test 5 Passed: Empty dataset yields 0 and handles empty state cleanly');
}

// -----------------------------------------------------------------------------
// Test 6: 11:30 PM local sale date attribution
// -----------------------------------------------------------------------------
{
  // A local date timestamp representing 11:30 PM on 2026-11-19
  const localDateObj = new Date(2026, 10, 19, 23, 30, 0); // Month is 0-indexed: 10 = Nov
  const isoStr = localDateObj.toISOString();

  const formattedLocalDate = toLocalDate(isoStr);
  assert.strictEqual(
    formattedLocalDate,
    '2026-11-19',
    'Sale at 11:30 PM local time must belong to that local calendar day, not the next'
  );

  console.log('✅ Test 6 Passed: 11:30 PM local transaction date attribution');
}

console.log('\nAll 6 Profit Calculation Unit Tests Passed Successfully! 🎉');
