-- ============================================================================
-- AYESH PHONES & REPAIR MANAGEMENT SYSTEM - PRODUCTION TRIGGER & RLS FIXES
-- Migration: 04_production_fixes.sql
-- Run this in Supabase SQL Editor to fix stock/balance reversal on UPDATE/DELETE
-- and add missing repair_status enum values and RLS policies.
-- ============================================================================

-- 1. Add missing repair_status enum values used by the frontend
ALTER TYPE repair_status ADD VALUE IF NOT EXISTS 'waiting_parts';
ALTER TYPE repair_status ADD VALUE IF NOT EXISTS 'unrepairable';
ALTER TYPE repair_status ADD VALUE IF NOT EXISTS 'cancelled';

-- 2. Safe stock handling for invoice_items (INSERT, UPDATE, DELETE) with negative-stock guard
CREATE OR REPLACE FUNCTION public.handle_invoice_item_stock()
RETURNS TRIGGER AS $$
DECLARE
    current_qty INTEGER;
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.product_id IS NOT NULL AND NEW.item_type = 'inventory' THEN
            SELECT quantity INTO current_qty FROM public.products WHERE id = NEW.product_id FOR UPDATE;
            IF current_qty IS NULL OR current_qty < NEW.quantity THEN
                RAISE EXCEPTION 'OUT_OF_STOCK: Insufficient stock for product %', NEW.description;
            END IF;
            UPDATE public.products
            SET quantity = quantity - NEW.quantity, updated_at = NOW()
            WHERE id = NEW.product_id;
        END IF;
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        IF OLD.product_id IS NOT NULL AND OLD.item_type = 'inventory' THEN
            UPDATE public.products
            SET quantity = quantity + OLD.quantity, updated_at = NOW()
            WHERE id = OLD.product_id;
        END IF;
        RETURN OLD;
    ELSIF TG_OP = 'UPDATE' THEN
        IF OLD.product_id IS NOT NULL AND OLD.item_type = 'inventory' THEN
            UPDATE public.products
            SET quantity = quantity + OLD.quantity, updated_at = NOW()
            WHERE id = OLD.product_id;
        END IF;
        IF NEW.product_id IS NOT NULL AND NEW.item_type = 'inventory' THEN
            SELECT quantity INTO current_qty FROM public.products WHERE id = NEW.product_id FOR UPDATE;
            IF current_qty IS NULL OR current_qty < NEW.quantity THEN
                RAISE EXCEPTION 'OUT_OF_STOCK: Insufficient stock for product %', NEW.description;
            END IF;
            UPDATE public.products
            SET quantity = quantity - NEW.quantity, updated_at = NOW()
            WHERE id = NEW.product_id;
        END IF;
        RETURN NEW;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_invoice_item_stock ON public.invoice_items;
CREATE TRIGGER trg_invoice_item_stock
AFTER INSERT OR UPDATE OR DELETE ON public.invoice_items
FOR EACH ROW
EXECUTE FUNCTION public.handle_invoice_item_stock();

-- 3. Safe stock handling for repair_parts_used (INSERT, UPDATE, DELETE)
CREATE OR REPLACE FUNCTION public.handle_repair_part_stock()
RETURNS TRIGGER AS $$
DECLARE
    current_qty INTEGER;
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.product_id IS NOT NULL THEN
            SELECT quantity INTO current_qty FROM public.products WHERE id = NEW.product_id FOR UPDATE;
            IF current_qty IS NULL OR current_qty < NEW.quantity THEN
                RAISE EXCEPTION 'OUT_OF_STOCK: Insufficient stock for part %', NEW.part_name;
            END IF;
            UPDATE public.products
            SET quantity = quantity - NEW.quantity, updated_at = NOW()
            WHERE id = NEW.product_id;
        END IF;
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        IF OLD.product_id IS NOT NULL THEN
            UPDATE public.products
            SET quantity = quantity + OLD.quantity, updated_at = NOW()
            WHERE id = OLD.product_id;
        END IF;
        RETURN OLD;
    ELSIF TG_OP = 'UPDATE' THEN
        IF OLD.product_id IS NOT NULL THEN
            UPDATE public.products
            SET quantity = quantity + OLD.quantity, updated_at = NOW()
            WHERE id = OLD.product_id;
        END IF;
        IF NEW.product_id IS NOT NULL THEN
            SELECT quantity INTO current_qty FROM public.products WHERE id = NEW.product_id FOR UPDATE;
            IF current_qty IS NULL OR current_qty < NEW.quantity THEN
                RAISE EXCEPTION 'OUT_OF_STOCK: Insufficient stock for part %', NEW.part_name;
            END IF;
            UPDATE public.products
            SET quantity = quantity - NEW.quantity, updated_at = NOW()
            WHERE id = NEW.product_id;
        END IF;
        RETURN NEW;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_repair_part_stock ON public.repair_parts_used;
CREATE TRIGGER trg_repair_part_stock
AFTER INSERT OR UPDATE OR DELETE ON public.repair_parts_used
FOR EACH ROW
EXECUTE FUNCTION public.handle_repair_part_stock();

-- 4. Safe stock reversal for purchase_items (INSERT, UPDATE, DELETE)
CREATE OR REPLACE FUNCTION public.handle_purchase_item_stock()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.product_id IS NOT NULL THEN
            UPDATE public.products
            SET quantity = quantity + NEW.quantity,
                cost_price = CASE WHEN NEW.cost_price > 0 THEN NEW.cost_price ELSE cost_price END,
                updated_at = NOW()
            WHERE id = NEW.product_id;
        END IF;
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        IF OLD.product_id IS NOT NULL THEN
            UPDATE public.products
            SET quantity = GREATEST(0, quantity - OLD.quantity), updated_at = NOW()
            WHERE id = OLD.product_id;
        END IF;
        RETURN OLD;
    ELSIF TG_OP = 'UPDATE' THEN
        IF OLD.product_id IS NOT NULL THEN
            UPDATE public.products
            SET quantity = GREATEST(0, quantity - OLD.quantity), updated_at = NOW()
            WHERE id = OLD.product_id;
        END IF;
        IF NEW.product_id IS NOT NULL THEN
            UPDATE public.products
            SET quantity = quantity + NEW.quantity,
                cost_price = CASE WHEN NEW.cost_price > 0 THEN NEW.cost_price ELSE cost_price END,
                updated_at = NOW()
            WHERE id = NEW.product_id;
        END IF;
        RETURN NEW;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_purchase_item_stock ON public.purchase_items;
CREATE TRIGGER trg_purchase_item_stock
AFTER INSERT OR UPDATE OR DELETE ON public.purchase_items
FOR EACH ROW
EXECUTE FUNCTION public.handle_purchase_item_stock();

-- 5. Allow Staff, Owner, and assigned Technician to delete repair_parts_used
DROP POLICY IF EXISTS "Staff, Owner and assigned Tech can delete repair parts" ON public.repair_parts_used;
CREATE POLICY "Staff, Owner and assigned Tech can delete repair parts" ON public.repair_parts_used
    FOR DELETE TO authenticated
    USING (
        public.is_staff_or_owner() OR (
            public.is_technician() AND EXISTS (
                SELECT 1 FROM public.repairs
                WHERE id = repair_id AND technician_id = auth.uid()
            )
        )
    );

-- 6. Ensure `authenticated` role has table/sequence/function grants (RLS still enforces all row rules)
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;
