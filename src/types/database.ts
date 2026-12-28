export type UserRole = 'owner' | 'staff' | 'technician';
export type CommissionType = 'percentage' | 'fixed';
export type InvoiceType = 'used_iphone' | 'new_iphone' | 'repair' | 'standard';
export type PaymentMethod = 'cash' | 'card' | 'credit' | 'multiple';
export type RepairStatus = 'received' | 'in_progress' | 'waiting_parts' | 'completed' | 'delivered' | 'unrepairable' | 'cancelled';
export type PurchasePaymentType = 'cash' | 'credit';
export type CustomerCreditType = 'credit_taken' | 'payment_received';
export type CreditReason = 'reload' | 'item_purchase' | 'repair' | 'payment';
export type DealerBalanceType = 'shop_owes_dealer' | 'dealer_owes_shop';
export type ExpenseCategory = 
  | 'rent' 
  | 'electricity' 
  | 'water' 
  | 'salary' 
  | 'tea_refreshment' 
  | 'staff_meals' 
  | 'staff_allowance' 
  | 'transport' 
  | 'misc';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  phone?: string;
  age?: number;
  id_number?: string;
  address?: string;
  commission_type?: CommissionType;
  commission_rate?: number;
  base_salary?: number;
  password_hash?: string;
  active: boolean;
  created_at?: string;
}

export interface ShopSettings {
  id: string;
  shop_name: string;
  shop_address: string;
  phone: string;
  phone_secondary?: string;
  whatsapp_number: string;
  email?: string;
  website?: string;
  currency_symbol: string;
  invoice_footer: string;
  used_iphone_tc: string;
  new_iphone_tc: string;
  repair_tc: string;
  whatsapp_template_repair_ready: string;
  whatsapp_template_repair_delivered: string;
  whatsapp_template_credit_reminder: string;
  print_thermal_width: number;
  default_low_stock_threshold: number;
}

export interface Category {
  id: string;
  name: string;
  description?: string;
}

export interface Supplier {
  id: string;
  name: string;
  contact_person?: string;
  phone?: string;
  email?: string;
  address?: string;
  credit_balance: number;
  created_at?: string;
}

export interface Product {
  id: string;
  barcode?: string;
  code: string;
  name: string;
  category_id?: string;
  category_name?: string;
  unit: string;
  quantity: number;
  low_stock_threshold: number;
  cost_price: number; // Masked to 0 for non-owners in RLS
  sell_price: number;
  supplier_id?: string;
  supplier_name?: string;
  is_phone: boolean;
  phone_condition?: 'used' | 'brand_new';
  phone_color?: string;
  storage_capacity?: string;
  battery_health?: string;
  imei?: string;
  warranty_days: number;
  notes?: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Purchase {
  id: string;
  invoice_no?: string;
  supplier_id: string;
  supplier_name?: string;
  payment_type: PurchasePaymentType;
  is_phone_purchase: boolean;
  total_amount: number;
  paid_amount: number;
  balance_amount: number;
  purchase_date: string;
  due_date?: string;
  notes?: string;
  items?: PurchaseItem[];
  created_by?: string;
  created_at?: string;
}

export interface PurchaseItem {
  id: string;
  purchase_id: string;
  product_id?: string;
  product_name: string;
  cost_price: number;
  quantity: number;
  subtotal: number;
  imei?: string;
}

export interface SupplierPayment {
  id: string;
  supplier_id: string;
  purchase_id?: string;
  amount: number;
  payment_date: string;
  payment_method: string;
  notes?: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address?: string;
  credit_balance: number;
  notes?: string;
  created_at?: string;
}

export interface CustomerCreditTransaction {
  invoice_id?: string;
  id: string;
  customer_id: string;
  type: CustomerCreditType;
  amount: number;
  reason: CreditReason;
  target_category?: 'all' | 'item_purchase' | 'reload' | 'repair';
  description: string;
  due_date?: string;
  created_by?: string;
  created_at?: string;
}

export interface DealerReload {
  id: string;
  dealer_name: string;
  network_provider: string; // Dialog, Mobitel, Airtel, Hutch
  phone?: string;
  balance_type: DealerBalanceType;
  current_balance: number;
  notes?: string;
  updated_at?: string;
}

export type StockAdjustmentReason = 'damage' | 'recount' | 'return' | 'loss';

export interface StockAdjustmentLog {
  id: string;
  product_id: string;
  product_name: string;
  adjustment_qty: number; // positive = add, negative = remove
  reason: StockAdjustmentReason;
  notes?: string;
  created_by?: string;
  created_at: string;
}

export interface Invoice {
  id: string;
  invoice_number: string;
  invoice_type: InvoiceType;
  customer_id?: string;
  customer_name?: string;
  customer_phone?: string;
  customer_address?: string;
  subtotal: number;
  vat_tax?: number;
  discount: number;
  total_amount: number;
  payment_method: PaymentMethod;
  amount_paid: number;
  change_due: number;
  credit_amount: number;
  warranty_period?: string;
  terms_conditions?: string;
  imei?: string;
  phone_model?: string;
  exchange_device_model?: string;
  exchange_device_imei?: string;
  exchange_device_valuation?: number;
  notes?: string;
  voided?: boolean;
  repair_id?: string;
  repair_advance_deducted?: number;
  items?: InvoiceItem[];
  created_by?: string;
  created_by_name?: string;
  created_at: string;
}

export interface InvoiceItem {
  id: string;
  invoice_id: string;
  product_id?: string;
  item_type: 'inventory' | 'manual' | 'repair_service';
  description: string;
  quantity: number;
  unit_price: number;
  cost_price: number;
  total_price: number;
  imei?: string;
  phone_model?: string;
  warranty_period?: string;
}

export interface RepairPayment {
  amount: number;
  date: string; // ISO
  kind: 'advance' | 'balance';
  invoice_id?: string; // set when the money was taken on a POS invoice
  method?: 'cash' | 'card'; // missing means cash
}

export interface Repair {
  payments?: RepairPayment[];
  id: string;
  job_number: string;
  imei: string;
  phone_model: string;
  passcode?: string;
  customer_id?: string;
  customer_name: string;
  customer_phone: string;
  problem_description: string;
  estimated_price: number;
  actual_price: number;
  advance_paid: number;
  status: RepairStatus;
  technician_id?: string;
  technician_name?: string;
  work_done?: string;
  technician_notes?: string;
  technician_commission: number;
  technician_commission_paid?: boolean;
  technician_commission_paid_at?: string;
  received_date: string;
  expected_delivery_date?: string;
  completed_date?: string;
  delivered_date?: string;
  warranty_days: number;
  parts_used?: RepairPartUsed[];
  created_by?: string;
  created_at?: string;
}

export interface RepairPartUsed {
  id: string;
  repair_id: string;
  product_id?: string;
  part_name: string;
  quantity: number;
  cost_price: number;
  sell_price: number;
  created_at?: string;
}

export interface Expense {
  id: string;
  category: ExpenseCategory;
  title: string;
  amount: number;
  expense_date: string;
  is_fixed: boolean;
  employee_id?: string;
  employee_name?: string;
  notes?: string;
  is_mobile_portal?: boolean;
  source?: 'mobile_portal' | 'pos_terminal';
  created_by?: string;
  created_at?: string;
}

export interface Salary {
  id: string;
  employee_id: string;
  employee_name?: string;
  month_year: string;
  basic_salary: number;
  commission_amount: number;
  deductions: number;
  net_paid: number;
  payment_date: string;
  notes?: string;
}

export interface SystemBackup {
  id: string;
  backup_name: string;
  file_path: string;
  file_size_kb: number;
  record_counts: Record<string, number>;
  created_at: string;
}

export interface CashDrawerClosing {
  id: string;
  closing_date: string; // YYYY-MM-DD
  closed_at: string; // ISO
  closed_by?: string;
  closed_by_name?: string;
  opening_cash: number;
  cash_sales: number;
  cash_repairs: number;
  cash_credit_payments: number;
  total_cash_in: number;
  cash_expenses: number;
  cash_supplier_payouts: number;
  cash_commission_payouts: number;
  total_cash_out: number;
  expected_in_drawer: number;
  actual_counted: number;
  difference: number; // actual - expected
  bank_deposit?: number; // Cash deposited to bank from today's profit
  bank_name?: string;
  next_day_float?: number; // Cash left in drawer for next day opening (default 0)
  is_closed?: boolean;
  notes?: string;
}

export interface BankDeposit {
  id: string;
  deposit_date: string; // YYYY-MM-DD
  bank_name: string; // e.g. "BOC", "Commercial Bank", "HNB", "Sampath", "People's Bank", etc.
  account_number?: string;
  amount: number;
  source: 'daily_profit' | 'cash_drawer' | 'other';
  notes?: string;
  created_by?: string;
  created_at: string;
}



