-- ============================================================================
-- AYESH PHONES & REPAIR MANAGEMENT SYSTEM - SEED DATA
-- Migration: seed.sql
-- ============================================================================

-- 1. Insert Initial Shop Settings
INSERT INTO public.shop_settings (
    id, shop_name, shop_address, phone, whatsapp_number, email, currency_symbol,
    invoice_footer, used_iphone_tc, new_iphone_tc, repair_tc
) VALUES (
    '00000000-0000-0000-0000-000000000001',
    'Ayesh Phones & Mobile Care',
    'No. 42, Galle Road, Colombo 04, Sri Lanka',
    '+94 77 123 4567',
    '+94771234567',
    'ayeshphones@gmail.com',
    'Rs.',
    'Thank you for trusting Ayesh Phones! Please produce this receipt for all warranty validations.',
    '1. 30 Days checking warranty for motherboard.\n2. No warranty for physical impact, water damages, or display lines/cracks.\n3. Original invoice required for claims.\n4. Battery health and external housing carry no post-delivery warranty.',
    '1. 1 Year Apple Official International/Company Warranty.\n2. Covers manufacturer faults.\n3. Keep original box, accessories and purchase bill.\n4. iCloud lock/forgotten passwords void assistance.',
    '1. 30 Days hardware warranty on the specific replaced component.\n2. Liquid damage or drops void warranty.\n3. Please collect device within 30 days.'
) ON CONFLICT (id) DO NOTHING;

-- 2. Insert Categories
INSERT INTO public.categories (id, name, description) VALUES
('c0000001-0000-0000-0000-000000000001', 'Back Covers', 'Silicone, leather, magnetic and transparent back covers'),
('c0000001-0000-0000-0000-000000000002', 'Tempered Glass', '9D, privacy, matte, and clear tempered screen protectors'),
('c0000001-0000-0000-0000-000000000003', 'Chargers & Cables', 'Fast chargers, Type-C, Lightning, 20W/30W adapters'),
('c0000001-0000-0000-0000-000000000004', 'Repair Spare Parts', 'Displays, batteries, charging ports, speakers, flex cables'),
('c0000001-0000-0000-0000-000000000005', 'Used iPhones', 'Pre-owned tested iPhones with checking warranty'),
('c0000001-0000-0000-0000-000000000006', 'Brand New iPhones', 'Factory sealed brand new iPhones with company warranty'),
('c0000001-0000-0000-0000-000000000007', 'Reloads & Services', 'Prepaid reloads, bill payments, and software work')
ON CONFLICT (name) DO NOTHING;

-- 3. Insert Suppliers
INSERT INTO public.suppliers (id, name, contact_person, phone, email, address, credit_balance) VALUES
('s0000001-0000-0000-0000-000000000001', 'Lanka Mobile Accessories Wholesalers', 'Mr. Kamal Perera', '+94 71 888 1234', 'sales@lankamobile.lk', '1st Cross Street, Pettah, Colombo', 0.00),
('s0000001-0000-0000-0000-000000000002', 'Apple City Direct Importers', 'Mr. Rifaz', '+94 77 999 5678', 'rifaz@applecity.lk', 'Liberty Plaza, Colombo 03', 0.00),
('s0000001-0000-0000-0000-000000000003', 'iFix Parts Distributor', 'Mr. Nuwan Bandara', '+94 76 555 4321', 'nuwan@ifixparts.lk', 'Kandy Road, Kiribathgoda', 0.00)
ON CONFLICT (id) DO NOTHING;

-- 4. Insert Reload Dealers
INSERT INTO public.dealer_reloads (dealer_name, network_provider, phone, balance_type, current_balance, notes) VALUES
('Dialog Axiata Direct Distributor', 'Dialog', '+94 77 000 1111', 'dealer_owes_shop', 25000.00, 'Main Dialog balance'),
('Mobitel Agency', 'Mobitel', '+94 71 000 2222', 'shop_owes_dealer', 12500.00, 'Weekly settlement due on Friday'),
('Airtel / Hutch Distributor', 'Airtel', '+94 75 000 3333', 'dealer_owes_shop', 5000.00, 'Combined balance')
ON CONFLICT DO NOTHING;

-- 5. Insert Sample Products (Accessories, Parts, Phones)
INSERT INTO public.products (barcode, code, name, category_id, unit, quantity, low_stock_threshold, cost_price, sell_price, supplier_id, is_phone, warranty_days, notes) VALUES
('8931234001', 'ACC-BC-01', 'iPhone 13/14 Clear Magnetic Case', 'c0000001-0000-0000-0000-000000000001', 'pcs', 25, 5, 800.00, 1500.00, 's0000001-0000-0000-0000-000000000001', FALSE, 0, 'High clarity anti-yellowing'),
('8931234002', 'ACC-BC-02', 'iPhone 15 Pro Max Silicone Case Black', 'c0000001-0000-0000-0000-000000000001', 'pcs', 18, 5, 1100.00, 2200.00, 's0000001-0000-0000-0000-000000000001', FALSE, 0, 'Original feel silicone'),
('8931234003', 'ACC-TG-01', 'iPhone 11 9D Full Tempered Glass', 'c0000001-0000-0000-0000-000000000002', 'pcs', 45, 10, 250.00, 650.00, 's0000001-0000-0000-0000-000000000001', FALSE, 0, 'Edge to edge curved'),
('8931234004', 'ACC-TG-02', 'iPhone 14 Pro Privacy Tempered Glass', 'c0000001-0000-0000-0000-000000000002', 'pcs', 20, 5, 450.00, 1200.00, 's0000001-0000-0000-0000-000000000001', FALSE, 0, 'Anti-spy 28 degree'),
('8931234005', 'ACC-CHG-01', 'Apple 20W USB-C Power Adapter (Grade AAA)', 'c0000001-0000-0000-0000-000000000003', 'pcs', 15, 3, 2200.00, 4200.00, 's0000001-0000-0000-0000-000000000001', FALSE, 90, '3 months replacement warranty'),
('8931234006', 'ACC-CAB-01', 'Braided Type-C to Lightning Cable 1M', 'c0000001-0000-0000-0000-000000000003', 'pcs', 30, 8, 650.00, 1400.00, 's0000001-0000-0000-0000-000000000001', FALSE, 30, 'Fast charge 2.4A'),
('8931234007', 'REP-LCD-11', 'iPhone 11 OLED Display Assembly', 'c0000001-0000-0000-0000-000000000004', 'pcs', 4, 2, 8500.00, 14500.00, 's0000001-0000-0000-0000-000000000003', FALSE, 30, 'Grade A replacement display'),
('8931234008', 'REP-BAT-12', 'iPhone 12 High Capacity Battery 2815mAh', 'c0000001-0000-0000-0000-000000000004', 'pcs', 6, 2, 4500.00, 8500.00, 's0000001-0000-0000-0000-000000000003', FALSE, 180, '6 months battery warranty'),
('8931234009', 'PH-USED-13P', 'iPhone 13 Pro 128GB Sierra Blue (Used 95%)', 'c0000001-0000-0000-0000-000000000005', 'pcs', 1, 1, 160000.00, 185000.00, 's0000001-0000-0000-0000-000000000002', TRUE, 30, 'IMEI: 354921098472615, 87% Battery, pristine condition')
ON CONFLICT (code) DO NOTHING;

-- 6. Insert Sample Customers
INSERT INTO public.customers (name, phone, address, credit_balance, notes) VALUES
('Sunil Shantha', '0772345678', '45 Temple Road, Dehiwala', 1500.00, 'Regular customer, takes reloads on credit'),
('Mohamed Farhan', '0714567890', '12 Hospital Road, Wellawatte', 0.00, 'iPhone 13 screen repaired'),
('Kasun Rathnayake', '0789876543', '88 School Lane, Moratuwa', 5200.00, 'Purchased 20W charger on credit')
ON CONFLICT DO NOTHING;

-- 7. Note for Auth / Admin setup
-- To create the first Owner user:
-- 1. Sign up a user in Supabase Auth (e.g. ayesh@ayeshphones.com / YourPassword123)
-- 2. Run:
--    INSERT INTO public.profiles (id, email, full_name, role, phone)
--    VALUES ('<USER_UUID_FROM_AUTH>', 'ayesh@ayeshphones.com', 'Ayesh Wickramasinghe (Owner)', 'owner', '+94 77 123 4567')
--    ON CONFLICT (id) DO UPDATE SET role = 'owner';

