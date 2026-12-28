import { CustomerCreditTransaction } from '../types/database';

export interface CustomerCreditBreakdown {
  goodsCredit: number;   // outstanding goods / items credit
  reloadCredit: number;  // outstanding reload credit
  repairCredit: number;  // outstanding repair credit
  totalBalance: number;  // total outstanding balance
  totalGoodsTaken: number;
  totalReloadTaken: number;
  totalRepairTaken: number;
  totalPaid: number;
}

export function getCustomerCreditBreakdown(
  customerId: string,
  transactions: CustomerCreditTransaction[],
  customerBalance?: number
): CustomerCreditBreakdown {
  const custTx = transactions.filter((t) => t.customer_id === customerId);

  let goodsTaken = 0;
  let reloadTaken = 0;
  let repairTaken = 0;
  let goodsPaid = 0;
  let reloadPaid = 0;
  let repairPaid = 0;
  let generalPaid = 0;

  for (const t of custTx) {
    const amt = Math.max(0, Number(t.amount) || 0);
    if (t.type === 'credit_taken') {
      if (t.reason === 'reload' || t.target_category === 'reload') {
        reloadTaken += amt;
      } else if (t.reason === 'repair' || t.target_category === 'repair') {
        repairTaken += amt;
      } else {
        goodsTaken += amt; // 'item_purchase' or other goods
      }
    } else if (t.type === 'payment_received') {
      const target = t.target_category;
      const desc = (t.description || '').toLowerCase();
      if (target === 'reload' || desc.includes('reload')) {
        reloadPaid += amt;
      } else if (target === 'item_purchase' || desc.includes('item') || desc.includes('goods') || desc.includes('badu')) {
        goodsPaid += amt;
      } else if (target === 'repair' || desc.includes('repair')) {
        repairPaid += amt;
      } else {
        generalPaid += amt;
      }
    }
  }

  let netGoods = Math.max(0, goodsTaken - goodsPaid);
  let netReload = Math.max(0, reloadTaken - reloadPaid);
  let netRepair = Math.max(0, repairTaken - repairPaid);

  if (generalPaid > 0) {
    // Deduct general payments: first against reload, then goods, then repair
    const fromReload = Math.min(netReload, generalPaid);
    netReload -= fromReload;
    generalPaid -= fromReload;

    const fromGoods = Math.min(netGoods, generalPaid);
    netGoods -= fromGoods;
    generalPaid -= fromGoods;

    const fromRepair = Math.min(netRepair, generalPaid);
    netRepair -= fromRepair;
    generalPaid -= fromRepair;
  }

  const computedTotal = netGoods + netReload + netRepair;
  let totalBalance = computedTotal;

  if (custTx.length > 0) {
    // When ledger transactions exist, the ledger is 100% authoritative
    totalBalance = computedTotal;
  } else if (customerBalance !== undefined && customerBalance > 0) {
    // Legacy customer record with initial balance and no transaction history yet
    netGoods = customerBalance;
    totalBalance = customerBalance;
  } else {
    netGoods = 0;
    netReload = 0;
    netRepair = 0;
    totalBalance = 0;
  }

  return {
    goodsCredit: netGoods,
    reloadCredit: netReload,
    repairCredit: netRepair,
    totalBalance,
    totalGoodsTaken: goodsTaken,
    totalReloadTaken: reloadTaken,
    totalRepairTaken: repairTaken,
    totalPaid: goodsPaid + reloadPaid + repairPaid + generalPaid,
  };
}
