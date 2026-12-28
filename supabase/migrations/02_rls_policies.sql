-- ============================================================================
-- AYESH PHONES & REPAIR MANAGEMENT SYSTEM - ROW LEVEL SECURITY (RLS)
-- Migration: 02_rls_policies.sql
-- ============================================================================

-- Helper functions to check user roles efficiently in RLS policies
CREATE OR REPLACE FUNCTION public.get_current_user_role()
RETURNS user_role AS $$
    SELECT role FROM public.profiles WHERE id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles 
        WHERE id = auth.uid() AND role = 'owner' AND active = TRUE
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_staff_or_owner()
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles 
        WHERE id = auth.uid() AND role IN ('owner', 'staff') AND active = TRUE
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_technician()
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles 
        WHERE id = auth.uid() AND role = 'technician' AND active = TRUE
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- ----------------------------------------------------------------------------
-- Enable RLS on all tables
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_credit_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dealer_reloads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.repairs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.repair_parts_used ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.salaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_backups ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- PROFILES POLICIES
-- ----------------------------------------------------------------------------
-- Everyone can read their own profile; Owner can read and manage all profiles
CREATE POLICY "Users can read own profile" ON public.profiles
    FOR SELECT TO authenticated
    USING (auth.uid() = id OR public.is_owner());

CREATE POLICY "Owner can insert/update/delete profiles" ON public.profiles
    FOR ALL TO authenticated
    USING (public.is_owner())
    WITH CHECK (public.is_owner());

-- ----------------------------------------------------------------------------
-- SHOP SETTINGS POLICIES
-- ----------------------------------------------------------------------------
-- All active staff/techs can read settings (name, address, invoice T&Cs); only owner can update
CREATE POLICY "Authenticated users can read settings" ON public.shop_settings
    FOR SELECT TO authenticated
    USING (TRUE);

CREATE POLICY "Only owner can modify settings" ON public.shop_settings
    FOR ALL TO authenticated
    USING (public.is_owner())
    WITH CHECK (public.is_owner());

-- ----------------------------------------------------------------------------
-- CATEGORIES POLICIES
-- ----------------------------------------------------------------------------
CREATE POLICY "Authenticated users can view categories" ON public.categories
    FOR SELECT TO authenticated
    USING (TRUE);

CREATE POLICY "Staff and Owner can manage categories" ON public.categories
    FOR ALL TO authenticated
    USING (public.is_staff_or_owner())
    WITH CHECK (public.is_staff_or_owner());

-- ----------------------------------------------------------------------------
-- SUPPLIERS & SUPPLIER PAYMENTS POLICIES
-- ----------------------------------------------------------------------------
-- Staff can view suppliers for stock intake; only owner can see financial balances/payments
CREATE POLICY "Staff and Owner can view suppliers" ON public.suppliers
    FOR SELECT TO authenticated
    USING (public.is_staff_or_owner());

CREATE POLICY "Owner can manage suppliers" ON public.suppliers
    FOR ALL TO authenticated
    USING (public.is_owner())
    WITH CHECK (public.is_owner());

CREATE POLICY "Only Owner can view and manage supplier payments" ON public.supplier_payments
    FOR ALL TO authenticated
    USING (public.is_owner())
    WITH CHECK (public.is_owner());

-- ----------------------------------------------------------------------------
-- PRODUCTS POLICIES
-- ----------------------------------------------------------------------------
-- All authenticated users (Owner, Staff, Tech) can view products/stock
CREATE POLICY "Authenticated can view products" ON public.products
    FOR SELECT TO authenticated
    USING (TRUE);

CREATE POLICY "Staff and Owner can insert/update products" ON public.products
    FOR ALL TO authenticated
    USING (public.is_staff_or_owner())
    WITH CHECK (public.is_staff_or_owner());

CREATE POLICY "Only Owner can delete products" ON public.products
    FOR DELETE TO authenticated
    USING (public.is_owner());

-- ----------------------------------------------------------------------------
-- PURCHASES POLICIES (Cost prices restricted)
-- ----------------------------------------------------------------------------
CREATE POLICY "Owner full access to purchases" ON public.purchases
    FOR ALL TO authenticated
    USING (public.is_owner())
    WITH CHECK (public.is_owner());

CREATE POLICY "Staff can insert purchases (stock in)" ON public.purchases
    FOR INSERT TO authenticated
    WITH CHECK (public.is_staff_or_owner());

CREATE POLICY "Owner full access to purchase items" ON public.purchase_items
    FOR ALL TO authenticated
    USING (public.is_owner())
    WITH CHECK (public.is_owner());

CREATE POLICY "Staff can insert purchase items" ON public.purchase_items
    FOR INSERT TO authenticated
    WITH CHECK (public.is_staff_or_owner());

-- ----------------------------------------------------------------------------
-- CUSTOMERS & CREDIT POLICIES
-- ----------------------------------------------------------------------------
CREATE POLICY "Staff and Owner full access to customers" ON public.customers
    FOR ALL TO authenticated
    USING (public.is_staff_or_owner())
    WITH CHECK (public.is_staff_or_owner());

CREATE POLICY "Technician can view customers" ON public.customers
    FOR SELECT TO authenticated
    USING (public.is_technician());

CREATE POLICY "Staff and Owner full access to customer credit" ON public.customer_credit_transactions
    FOR ALL TO authenticated
    USING (public.is_staff_or_owner())
    WITH CHECK (public.is_staff_or_owner());

CREATE POLICY "Staff and Owner full access to dealer reloads" ON public.dealer_reloads
    FOR ALL TO authenticated
    USING (public.is_staff_or_owner())
    WITH CHECK (public.is_staff_or_owner());

-- ----------------------------------------------------------------------------
-- INVOICES & INVOICE ITEMS POLICIES
-- ----------------------------------------------------------------------------
CREATE POLICY "Staff and Owner full access to invoices" ON public.invoices
    FOR ALL TO authenticated
    USING (public.is_staff_or_owner())
    WITH CHECK (public.is_staff_or_owner());

CREATE POLICY "Staff and Owner full access to invoice items" ON public.invoice_items
    FOR ALL TO authenticated
    USING (public.is_staff_or_owner())
    WITH CHECK (public.is_staff_or_owner());

-- ----------------------------------------------------------------------------
-- REPAIRS POLICIES
-- ----------------------------------------------------------------------------
-- Owner and Staff have full access to repairs
CREATE POLICY "Staff and Owner full access to repairs" ON public.repairs
    FOR ALL TO authenticated
    USING (public.is_staff_or_owner())
    WITH CHECK (public.is_staff_or_owner());

-- Technician can view repairs assigned to them OR received repairs needing assignment
CREATE POLICY "Technicians view assigned or received repairs" ON public.repairs
    FOR SELECT TO authenticated
    USING (
        public.is_technician() AND (technician_id = auth.uid() OR status = 'received')
    );

CREATE POLICY "Technicians update assigned repairs" ON public.repairs
    FOR UPDATE TO authenticated
    USING (
        public.is_technician() AND technician_id = auth.uid()
    )
    WITH CHECK (
        public.is_technician() AND technician_id = auth.uid()
    );

CREATE POLICY "Repair parts used viewable by authenticated" ON public.repair_parts_used
    FOR SELECT TO authenticated
    USING (TRUE);

CREATE POLICY "Staff, Owner and assigned Tech can insert repair parts" ON public.repair_parts_used
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_staff_or_owner() OR (
            public.is_technician() AND EXISTS (
                SELECT 1 FROM public.repairs 
                WHERE id = repair_id AND technician_id = auth.uid()
            )
        )
    );

-- ----------------------------------------------------------------------------
-- EXPENSES POLICIES (Strictly Owner Only)
-- ----------------------------------------------------------------------------
CREATE POLICY "Only Owner can view and manage expenses" ON public.expenses
    FOR ALL TO authenticated
    USING (public.is_owner())
    WITH CHECK (public.is_owner());

-- ----------------------------------------------------------------------------
-- SALARIES POLICIES (Strictly Owner Only)
-- ----------------------------------------------------------------------------
CREATE POLICY "Only Owner can view and manage salaries" ON public.salaries
    FOR ALL TO authenticated
    USING (public.is_owner())
    WITH CHECK (public.is_owner());

-- ----------------------------------------------------------------------------
-- SYSTEM BACKUPS POLICIES (Strictly Owner Only)
-- ----------------------------------------------------------------------------
CREATE POLICY "Only Owner can view and manage backups" ON public.system_backups
    FOR ALL TO authenticated
    USING (public.is_owner())
    WITH CHECK (public.is_owner());

-- ----------------------------------------------------------------------------
-- SECURE VIEW / RESTRICTION FOR NON-OWNERS (Masking Cost Prices)
-- ----------------------------------------------------------------------------
-- Create secure function to fetch inventory items where cost_price is masked for staff/tech
CREATE OR REPLACE FUNCTION public.get_inventory_items()
RETURNS TABLE (
    id UUID,
    barcode TEXT,
    code TEXT,
    name TEXT,
    category_id UUID,
    category_name TEXT,
    unit TEXT,
    quantity INTEGER,
    low_stock_threshold INTEGER,
    cost_price NUMERIC, -- Will be 0 or NULL for non-owners
    sell_price NUMERIC,
    supplier_id UUID,
    supplier_name TEXT,
    is_phone BOOLEAN,
    imei TEXT,
    warranty_days INTEGER,
    notes TEXT,
    is_active BOOLEAN
) AS $$
BEGIN
    IF public.is_owner() THEN
        RETURN QUERY
        SELECT 
            p.id, p.barcode, p.code, p.name, p.category_id, c.name AS category_name,
            p.unit, p.quantity, p.low_stock_threshold, p.cost_price, p.sell_price,
            p.supplier_id, s.name AS supplier_name, p.is_phone, p.imei, p.warranty_days,
            p.notes, p.is_active
        FROM public.products p
        LEFT JOIN public.categories c ON p.category_id = c.id
        LEFT JOIN public.suppliers s ON p.supplier_id = s.id
        ORDER BY p.name ASC;
    ELSE
        RETURN QUERY
        SELECT 
            p.id, p.barcode, p.code, p.name, p.category_id, c.name AS category_name,
            p.unit, p.quantity, p.low_stock_threshold, 0.00::NUMERIC AS cost_price, p.sell_price,
            p.supplier_id, s.name AS supplier_name, p.is_phone, p.imei, p.warranty_days,
            p.notes, p.is_active
        FROM public.products p
        LEFT JOIN public.categories c ON p.category_id = c.id
        LEFT JOIN public.suppliers s ON p.supplier_id = s.id
        WHERE p.is_active = TRUE
        ORDER BY p.name ASC;
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

