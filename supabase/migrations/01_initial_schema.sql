-- ============================================================================
-- AYESH PHONES & REPAIR MANAGEMENT SYSTEM - DATABASE SCHEMA
-- Migration: 01_initial_schema.sql
-- ============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enum types for clean data integrity
CREATE TYPE user_role AS ENUM ('owner', 'staff', 'technician');
CREATE TYPE commission_type AS ENUM ('percentage', 'fixed');
CREATE TYPE invoice_type AS ENUM ('used_iphone', 'new_iphone', 'repair', 'standard');
CREATE TYPE payment_method AS ENUM ('cash', 'card', 'credit', 'multiple');
CREATE TYPE repair_status AS ENUM ('received', 'in_progress', 'completed', 'delivered');
CREATE TYPE purchase_payment_type AS ENUM ('cash', 'credit');
CREATE TYPE customer_credit_type AS ENUM ('credit_taken', 'payment_received');
CREATE TYPE credit_reason AS ENUM ('reload', 'item_purchase', 'repair', 'payment');
CREATE TYPE dealer_balance_type AS ENUM ('shop_owes_dealer', 'dealer_owes_shop');
CREATE TYPE expense_category AS ENUM ('rent', 'electricity', 'water', 'salary', 'tea_refreshment', 'transport', 'misc');

-- ----------------------------------------------------------------------------
-- 1. Profiles Table (extends auth.users)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    role user_role NOT NULL DEFAULT 'staff',
    phone TEXT,
    commission_type commission_type DEFAULT 'percentage',
    commission_rate NUMERIC(10, 2) DEFAULT 0.00,
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 2. Shop Settings Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.shop_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shop_name TEXT NOT NULL DEFAULT 'Ayesh Phones & Mobile Care',
    shop_address TEXT NOT NULL DEFAULT 'Main Street, Colombo, Sri Lanka',
    phone TEXT NOT NULL DEFAULT '+94 77 123 4567',
    whatsapp_number TEXT NOT NULL DEFAULT '+94 77 123 4567',
    email TEXT DEFAULT 'info@ayeshphones.com',
    currency_symbol TEXT DEFAULT 'Rs.',
    invoice_footer TEXT DEFAULT 'Thank you for your business! Please keep this receipt for warranty claims.',
    used_iphone_tc TEXT DEFAULT '1. 30 Days checking warranty for motherboard.\n2. No warranty for physical damages, water damages, or display cracks.\n3. Original invoice must be presented for any warranty claim.\n4. Battery health and accessories carry no separate replacement warranty.',
    new_iphone_tc TEXT DEFAULT '1. 1 Year Apple Company Warranty / Hardware Warranty as specified.\n2. Warranty covers manufacturer defects only.\n3. Apple ID and iCloud credentials are the sole responsibility of the customer.\n4. No replacement without company service center inspection.',
    repair_tc TEXT DEFAULT '1. 30 Days service warranty for the specific repaired part only.\n2. No warranty for any subsequent water damage, drop damage, or unauthorized tampering.\n3. Devices not collected within 60 days may incur storage fees or disposal.',
    whatsapp_template_repair_ready TEXT DEFAULT 'Hello {customer_name}! Your {phone_model} (IMEI: {imei}) is successfully repaired and ready for pickup at {shop_name}. Total: {amount}. Thank you!',
    whatsapp_template_repair_delivered TEXT DEFAULT 'Dear {customer_name}, thank you for choosing {shop_name}! Your {phone_model} has been delivered. We appreciate your trust. Contact us anytime for mobile needs!',
    whatsapp_template_credit_reminder TEXT DEFAULT 'Dear {customer_name}, friendly reminder from {shop_name}: You have a pending credit balance of {amount} due on {due_date}. Kindly arrange payment. Thank you!',
    print_thermal_width INTEGER DEFAULT 80, -- 80mm or 58mm
    default_low_stock_threshold INTEGER DEFAULT 5,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 3. Categories Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 4. Suppliers Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.suppliers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    contact_person TEXT,
    phone TEXT,
    email TEXT,
    address TEXT,
    credit_balance NUMERIC(12, 2) DEFAULT 0.00,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 5. Products & Inventory Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    barcode TEXT UNIQUE,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
    unit TEXT DEFAULT 'pcs',
    quantity INTEGER NOT NULL DEFAULT 0,
    low_stock_threshold INTEGER NOT NULL DEFAULT 5,
    cost_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    sell_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    supplier_id UUID REFERENCES public.suppliers(id) ON DELETE SET NULL,
    is_phone BOOLEAN DEFAULT FALSE,
    imei TEXT,
    warranty_days INTEGER DEFAULT 0,
    notes TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 6. Purchases & Supplier Stock-In Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.purchases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_no TEXT,
    supplier_id UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
    payment_type purchase_payment_type NOT NULL DEFAULT 'cash',
    is_phone_purchase BOOLEAN DEFAULT FALSE,
    total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    paid_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    balance_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    purchase_date DATE NOT NULL DEFAULT CURRENT_DATE,
    due_date DATE,
    notes TEXT,
    created_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.purchase_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_id UUID NOT NULL REFERENCES public.purchases(id) ON DELETE CASCADE,
    product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
    product_name TEXT NOT NULL,
    cost_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    quantity INTEGER NOT NULL DEFAULT 1,
    subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    imei TEXT -- For phone purchases
);

-- ----------------------------------------------------------------------------
-- 7. Supplier Payments Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.supplier_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
    purchase_id UUID REFERENCES public.purchases(id) ON DELETE SET NULL,
    amount NUMERIC(12, 2) NOT NULL,
    payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
    payment_method TEXT DEFAULT 'cash',
    notes TEXT,
    created_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 8. Customers Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    address TEXT,
    credit_balance NUMERIC(12, 2) DEFAULT 0.00,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 9. Customer Credit Transactions (Reloads & Credit tracking)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customer_credit_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
    type customer_credit_type NOT NULL,
    amount NUMERIC(12, 2) NOT NULL,
    reason credit_reason NOT NULL DEFAULT 'item_purchase',
    description TEXT NOT NULL, -- e.g. "Reload Dialog 500", "Back cover credit"
    due_date DATE,
    created_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 10. Dealer Reload Balances (Shop's balance with reload suppliers)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dealer_reloads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dealer_name TEXT NOT NULL,
    network_provider TEXT NOT NULL, -- Dialog, Mobitel, Airtel, Hutch
    phone TEXT,
    balance_type dealer_balance_type NOT NULL DEFAULT 'shop_owes_dealer',
    current_balance NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    notes TEXT,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 11. Invoices & Sales Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_number TEXT UNIQUE NOT NULL,
    invoice_type invoice_type NOT NULL DEFAULT 'standard',
    customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
    customer_name TEXT,
    customer_phone TEXT,
    subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    discount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    payment_method payment_method NOT NULL DEFAULT 'cash',
    amount_paid NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    change_due NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    credit_amount NUMERIC(12, 2) DEFAULT 0.00,
    warranty_period TEXT,
    terms_conditions TEXT,
    imei TEXT,
    phone_model TEXT,
    notes TEXT,
    created_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Invoice line items (including stock items and owner-added manual line items)
CREATE TABLE IF NOT EXISTS public.invoice_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
    product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
    item_type TEXT NOT NULL DEFAULT 'inventory', -- 'inventory', 'manual', 'repair_service'
    description TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    unit_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    cost_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    total_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00
);

-- ----------------------------------------------------------------------------
-- 12. Repairs Management Table (IMEI based)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.repairs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_number TEXT UNIQUE NOT NULL,
    imei TEXT NOT NULL,
    phone_model TEXT NOT NULL,
    passcode TEXT,
    customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    problem_description TEXT NOT NULL,
    estimated_price NUMERIC(12, 2) DEFAULT 0.00,
    actual_price NUMERIC(12, 2) DEFAULT 0.00,
    advance_paid NUMERIC(12, 2) DEFAULT 0.00,
    status repair_status NOT NULL DEFAULT 'received',
    technician_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    work_done TEXT,
    technician_notes TEXT,
    technician_commission NUMERIC(10, 2) DEFAULT 0.00,
    received_date TIMESTAMPTZ DEFAULT NOW(),
    completed_date TIMESTAMPTZ,
    delivered_date TIMESTAMPTZ,
    warranty_days INTEGER DEFAULT 30,
    created_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Parts used in a repair (auto-deducted from inventory)
CREATE TABLE IF NOT EXISTS public.repair_parts_used (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    repair_id UUID NOT NULL REFERENCES public.repairs(id) ON DELETE CASCADE,
    product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
    part_name TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    cost_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    sell_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 13. Expenses Table (Owner Only)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category expense_category NOT NULL DEFAULT 'misc',
    title TEXT NOT NULL,
    amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
    is_fixed BOOLEAN DEFAULT FALSE, -- e.g. monthly shop rent, electricity
    notes TEXT,
    created_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 14. Salaries & Commission Settlements (Owner Only)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.salaries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    month_year TEXT NOT NULL, -- e.g. "2026-11"
    basic_salary NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    commission_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    deductions NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    net_paid NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 15. System Backups Table (Metadata)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.system_backups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    backup_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_size_kb NUMERIC(10, 2),
    record_counts JSONB,
    created_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- Performance Indexes for 3+ Concurrent Terminals
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_products_barcode ON public.products(barcode);
CREATE INDEX IF NOT EXISTS idx_products_code ON public.products(code);
CREATE INDEX IF NOT EXISTS idx_products_name ON public.products(name);
CREATE INDEX IF NOT EXISTS idx_products_imei ON public.products(imei);
CREATE INDEX IF NOT EXISTS idx_invoices_number ON public.invoices(invoice_number);
CREATE INDEX IF NOT EXISTS idx_invoices_created_at ON public.invoices(created_at);
CREATE INDEX IF NOT EXISTS idx_invoices_customer ON public.invoices(customer_id);
CREATE INDEX IF NOT EXISTS idx_repairs_imei ON public.repairs(imei);
CREATE INDEX IF NOT EXISTS idx_repairs_job_number ON public.repairs(job_number);
CREATE INDEX IF NOT EXISTS idx_repairs_status ON public.repairs(status);
CREATE INDEX IF NOT EXISTS idx_repairs_technician ON public.repairs(technician_id);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON public.customers(phone);
CREATE INDEX IF NOT EXISTS idx_customers_name ON public.customers(name);
CREATE INDEX IF NOT EXISTS idx_purchases_due_date ON public.purchases(due_date);
CREATE INDEX IF NOT EXISTS idx_credit_due_date ON public.customer_credit_transactions(due_date);

