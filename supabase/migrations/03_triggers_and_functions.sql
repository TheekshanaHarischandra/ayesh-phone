-- ============================================================================
-- AYESH PHONES & REPAIR MANAGEMENT SYSTEM - TRIGGERS & BUSINESS LOGIC
-- Migration: 03_triggers_and_functions.sql
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Sequential Number Generators (Invoices and Repairs)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.generate_invoice_number()
RETURNS TEXT AS $$
DECLARE
    prefix TEXT;
    today_code TEXT;
    seq_num INT;
    new_inv TEXT;
BEGIN
    today_code := to_char(CURRENT_DATE, 'YYYYMM');
    prefix := 'INV-' || today_code || '-';
    
    SELECT COALESCE(MAX(SUBSTRING(invoice_number FROM LENGTH(prefix) + 1)::INT), 0) + 1
    INTO seq_num
    FROM public.invoices
    WHERE invoice_number LIKE prefix || '%';
    
    new_inv := prefix || LPAD(seq_num::TEXT, 4, '0');
    RETURN new_inv;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.generate_repair_job_number()
RETURNS TEXT AS $$
DECLARE
    prefix TEXT;
    today_code TEXT;
    seq_num INT;
    new_job TEXT;
BEGIN
    today_code := to_char(CURRENT_DATE, 'YYYYMM');
    prefix := 'REP-' || today_code || '-';
    
    SELECT COALESCE(MAX(SUBSTRING(job_number FROM LENGTH(prefix) + 1)::INT), 0) + 1
    INTO seq_num
    FROM public.repairs
    WHERE job_number LIKE prefix || '%';
    
    new_job := prefix || LPAD(seq_num::TEXT, 4, '0');
    RETURN new_job;
END;
$$ LANGUAGE plpgsql;

-- ----------------------------------------------------------------------------
-- 2. Stock Reduction on Sales (Invoice Items)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_invoice_item_stock()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.product_id IS NOT NULL AND NEW.item_type = 'inventory' THEN
        -- Deduct from stock
        UPDATE public.products
        SET quantity = quantity - NEW.quantity,
            updated_at = NOW()
        WHERE id = NEW.product_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_invoice_item_stock ON public.invoice_items;
CREATE TRIGGER trg_invoice_item_stock
AFTER INSERT ON public.invoice_items
FOR EACH ROW
EXECUTE FUNCTION public.handle_invoice_item_stock();

-- ----------------------------------------------------------------------------
-- 3. Stock Reduction on Repair Parts Used
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_repair_part_stock()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.product_id IS NOT NULL THEN
        UPDATE public.products
        SET quantity = quantity - NEW.quantity,
            updated_at = NOW()
        WHERE id = NEW.product_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_repair_part_stock ON public.repair_parts_used;
CREATE TRIGGER trg_repair_part_stock
AFTER INSERT ON public.repair_parts_used
FOR EACH ROW
EXECUTE FUNCTION public.handle_repair_part_stock();

-- ----------------------------------------------------------------------------
-- 4. Stock Addition on Purchase Items (Stock In)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_purchase_item_stock()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.product_id IS NOT NULL THEN
        UPDATE public.products
        SET quantity = quantity + NEW.quantity,
            cost_price = CASE WHEN NEW.cost_price > 0 THEN NEW.cost_price ELSE cost_price END,
            updated_at = NOW()
        WHERE id = NEW.product_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_purchase_item_stock ON public.purchase_items;
CREATE TRIGGER trg_purchase_item_stock
AFTER INSERT ON public.purchase_items
FOR EACH ROW
EXECUTE FUNCTION public.handle_purchase_item_stock();

-- ----------------------------------------------------------------------------
-- 5. Customer Credit Balance Update Trigger
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_customer_credit_balance()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.type = 'credit_taken' THEN
        UPDATE public.customers
        SET credit_balance = credit_balance + NEW.amount,
            updated_at = NOW()
        WHERE id = NEW.customer_id;
    ELSIF NEW.type = 'payment_received' THEN
        UPDATE public.customers
        SET credit_balance = credit_balance - NEW.amount,
            updated_at = NOW()
        WHERE id = NEW.customer_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_customer_credit_balance ON public.customer_credit_transactions;
CREATE TRIGGER trg_customer_credit_balance
AFTER INSERT ON public.customer_credit_transactions
FOR EACH ROW
EXECUTE FUNCTION public.handle_customer_credit_balance();

-- ----------------------------------------------------------------------------
-- 6. Supplier Credit Balance Update Trigger
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_supplier_purchase_balance()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.payment_type = 'credit' AND NEW.balance_amount > 0 THEN
        UPDATE public.suppliers
        SET credit_balance = credit_balance + NEW.balance_amount,
            updated_at = NOW()
        WHERE id = NEW.supplier_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_supplier_purchase_balance ON public.purchases;
CREATE TRIGGER trg_supplier_purchase_balance
AFTER INSERT ON public.purchases
FOR EACH ROW
EXECUTE FUNCTION public.handle_supplier_purchase_balance();

CREATE OR REPLACE FUNCTION public.handle_supplier_payment_balance()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE public.suppliers
    SET credit_balance = credit_balance - NEW.amount,
        updated_at = NOW()
    WHERE id = NEW.supplier_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_supplier_payment_balance ON public.supplier_payments;
CREATE TRIGGER trg_supplier_payment_balance
AFTER INSERT ON public.supplier_payments
FOR EACH ROW
EXECUTE FUNCTION public.handle_supplier_payment_balance();

-- ----------------------------------------------------------------------------
-- 7. Automatic Technician Commission Calculation
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_repair_commission()
RETURNS TRIGGER AS $$
DECLARE
    tech_comm_type commission_type;
    tech_rate NUMERIC;
    calculated_comm NUMERIC := 0.00;
BEGIN
    -- Only calculate if technician is assigned and status is marked completed or delivered
    IF NEW.technician_id IS NOT NULL AND NEW.status IN ('completed', 'delivered') AND (OLD.status NOT IN ('completed', 'delivered') OR NEW.actual_price <> OLD.actual_price) THEN
        SELECT commission_type, commission_rate 
        INTO tech_comm_type, tech_rate
        FROM public.profiles
        WHERE id = NEW.technician_id;

        IF tech_comm_type = 'percentage' THEN
            calculated_comm := ROUND((COALESCE(NEW.actual_price, 0.00) * COALESCE(tech_rate, 0.00) / 100.0), 2);
        ELSE
            calculated_comm := COALESCE(tech_rate, 0.00);
        END IF;

        NEW.technician_commission := calculated_comm;
    END IF;
    
    -- Auto-record completion or delivery dates
    IF NEW.status = 'completed' AND OLD.status <> 'completed' AND NEW.completed_date IS NULL THEN
        NEW.completed_date := NOW();
    END IF;
    IF NEW.status = 'delivered' AND OLD.status <> 'delivered' AND NEW.delivered_date IS NULL THEN
        NEW.delivered_date := NOW();
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_repair_commission ON public.repairs;
CREATE TRIGGER trg_repair_commission
BEFORE UPDATE ON public.repairs
FOR EACH ROW
EXECUTE FUNCTION public.handle_repair_commission();

-- ----------------------------------------------------------------------------
-- 8. Enable Realtime Publications for instantaneous sync across 3+ terminals
-- ----------------------------------------------------------------------------
ALTER PUBLICATION supabase_realtime ADD TABLE public.products;
ALTER PUBLICATION supabase_realtime ADD TABLE public.invoices;
ALTER PUBLICATION supabase_realtime ADD TABLE public.repairs;
ALTER PUBLICATION supabase_realtime ADD TABLE public.repair_parts_used;
ALTER PUBLICATION supabase_realtime ADD TABLE public.customers;
ALTER PUBLICATION supabase_realtime ADD TABLE public.customer_credit_transactions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.dealer_reloads;
ALTER PUBLICATION supabase_realtime ADD TABLE public.purchases;

