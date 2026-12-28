# Ayesh Phones & Mobile Care - POS & Repair Management System

Production-ready Desktop POS and IMEI-centric Repair Management system built for mobile phone shops, repair centers, phone sales, accessories, and reload dealers.

---

## 🌟 Key Features

1. **High-Speed Touch & Keyboard POS**:
   - Keyboard-wedge Barcode Scanner support (`Enter` key auto-detection) & instant text search.
   - 3 Specialized Invoice Types with the same store design but customized Terms & Conditions:
     - **Used iPhone Sale**: IMEI, phone model, battery health, and checking warranty.
     - **Brand New iPhone Sale**: Apple official company warranty and iCloud credentials notice.
     - **Repair Invoice**: Repair issue, parts replaced, warranty, and technician sign-off.
   - Owner can add custom manual line items (e.g. data transfer, special service charges) to any invoice.
   - One-click printing in **80mm Thermal Receipt** and **A4 Document** format.

2. **IMEI-Centric Repair Management**:
   - Intake recording: customer name, contact, phone model, IMEI (primary key), problem, estimated price, advance paid.
   - Historical IMEI search: view the complete repair history of any device across visits.
   - Status pipeline: `Received` → `In Progress` → `Completed` → `Delivered`.
   - Technician Job Sheet: records work done, technician diagnostics, and parts used (auto-deducted from inventory stock).
   - Printable **Service Report & Warranty Certificate** with customer, IMEI, problem, work done, parts replaced, and warranty duration.
   - 1-Click WhatsApp notifications: "Repair Ready for Pickup" and "Delivered Thank You & Warranty".

3. **Customers & Credit (Reloads & Shop items)**:
   - Tracks credit balances for customer phone reloads (Dialog, Mobitel, Airtel, Hutch) and accessory purchases.
   - Running ledger with partial payments and settlement recording.
   - In-app alerts when credit is due within 7 days.
   - 1-Click WhatsApp payment reminder (`wa.me` click-to-chat).
   - Shop reload agency balances: tracks money owed to or by reload dealers.

4. **Suppliers & 30-Day Credit Purchases**:
   - Wholesale supplier directory (Pettah, Colombo, Kandy).
   - Cash vs. Credit stock purchases.
   - Automatic 10-day prior payment due alert banner for the shop owner.

5. **Multi-Role Security & Row-Level Security (RLS)**:
   - **Owner / Admin**: Full access, profit/loss metrics, cost prices, shop expenses, staff salaries & commissions, and user management.
   - **Staff (Cashier)**: Sales, stock lookup, customers, credit, invoices, repair intake. **Cost prices, profit data, supplier prices, and owner dashboard are strictly hidden via Supabase RLS policies**.
   - **Technician**: Access restricted to assigned repairs, work done logging, parts deduction, and personal commission tracking.

6. **Executive Dashboard (Owner Only)**:
   - Day-End Financial Summary: Today's sales, Cost of Goods Sold (COGS), daily expenses, and net profit/loss.
   - Monthly analysis with interactive charts (revenue, costs, repair income, overhead expenses, net profit).
   - Best-selling accessories & top customers by lifetime value.
   - Employee & technician commission calculation and salary settlements.

7. **Database Backup & Crash Recovery**:
   - 1-Click "Backup Now" creates a complete JSON snapshot file.
   - 1-Click "Restore From File" recovers 100% of store data immediately on any replacement computer.
   - Supabase Realtime synchronization across 3+ terminals simultaneously.

8. **AI Stock Prediction (Future Feature Placeholder)**:
   - Clean explainer modal and menu item for upcoming machine-learning restock forecasting.

---

## 🛠️ Tech Stack

- **Desktop Framework**: Electron 35
- **Frontend**: React 18 + TypeScript + Vite
- **Styling**: Tailwind CSS
- **Icons**: Lucide React
- **Analytics & Charts**: Recharts
- **Backend & Cloud Database**: Supabase (PostgreSQL, Row Level Security, Auth, Realtime)
- **Packaging**: electron-builder (Windows NSIS Installer and Portable `.exe`)

---

## 🚀 Quick Start & Development

### Prerequisites
- Node.js (v18 or higher recommended)
- npm or pnpm

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
Update with your Supabase credentials:
```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```
*(Note: If you run without Supabase credentials, the app operates in offline/standalone demo mode with full persistence via local storage!)*

### 3. Run in Development Mode
To start Vite dev server and launch the Electron desktop window:
```bash
npm run dev
```

---

## 🗄️ Supabase Cloud Database Setup

Log in to your [Supabase Dashboard](https://supabase.com) and navigate to the **SQL Editor**. Execute the migration scripts in the `supabase/` folder in the following sequence:

1. **`supabase/migrations/01_initial_schema.sql`**
   - Creates enums, tables (`profiles`, `shop_settings`, `products`, `invoices`, `repairs`, `customers`, `suppliers`, `expenses`, `salaries`, etc.), and performance indexes.
2. **`supabase/migrations/02_rls_policies.sql`**
   - Configures PostgreSQL Row Level Security (RLS) policies ensuring staff cannot view cost prices, profit, or expenses, and technicians can only access assigned repairs.
3. **`supabase/migrations/03_triggers_and_functions.sql`**
   - Installs triggers for stock auto-deduction on sales/repairs, stock auto-increment on purchase receipt, customer credit balance updates, technician commission calculation, and sequential invoice/job numbering.
4. **`supabase/seed.sql`**
   - Seeds initial store settings, product categories, sample inventory items, reload dealers, and sample customer accounts.

### Setting Up the Owner User Account in Supabase:
1. In Supabase Dashboard, go to **Authentication** → **Users** → **Add User** (Create user with email e.g., `owner@ayeshphones.com` and password).
2. Copy the generated User UID from Supabase Auth.
3. In the SQL Editor, execute:
```sql
INSERT INTO public.profiles (id, email, full_name, role, phone)
VALUES ('<PASTE_USER_UUID_HERE>', 'owner@ayeshphones.com', 'Ayesh Wickramasinghe (Owner)', 'owner', '+94 77 123 4567')
ON CONFLICT (id) DO UPDATE SET role = 'owner';
```

---

## 📦 Building Windows Executables

You can generate both a standard Windows installer (`.exe`) and a standalone **portable executable** that launches directly without installation:

### Build Windows Installer (.exe with desktop shortcut):
```bash
npm run package:win
```
The installer will be generated in the `release/` folder:
`release/Ayesh Phones POS & Repairs Setup 1.0.0.exe`

### Build Portable Executable (double-click to run immediately):
```bash
npm run package:portable
```
The portable executable will be generated in the `release/`:
`release/Ayesh Phones POS & Repairs 1.0.0.exe`

### Build Both at once:
```bash
npm run package:all
```

---

## 🖥️ Multi-PC Setup (3 Terminals Concurrently)

To connect 3 PCs (e.g., Cashier Terminal 1, Cashier Terminal 2, and Technician Terminal):
1. Configure your live Supabase URL and Anon Key in `.env` before compiling, or deploy the compiled application.
2. Install the app on all 3 computers.
3. Log in with different staff or technician credentials on each terminal:
   - **Terminal 1 (Front Counter 1)**: Cashier Account
   - **Terminal 2 (Front Counter 2)**: Cashier Account
   - **Terminal 3 (Repair Bench)**: Technician Account
4. Supabase Realtime automatically syncs product stock deductions, new repair jobs, and customer credit balances across all 3 screens without page reloads.

---

## 🔄 Disaster Recovery & New PC Installation

If a shop PC crashes:
1. Copy the portable `.exe` or installer to the new computer.
2. Open the app and log in with your username/password.
3. Because data lives in the cloud on Supabase, all inventory, customer balances, invoices, and repair jobs will load instantly!
4. **Manual Backup / Restore**: The Owner can click **Shop Settings** → **Database Backup & Restore** → **Backup Now** to save a snapshot `.json` file anytime, or click **Restore From File** to restore a previous snapshot.

---

## 🖨️ Hardware & Printer Setup

- **Barcode Scanners**: Any standard USB or Bluetooth keyboard-wedge barcode scanner works out-of-the-box. The POS search input automatically listens for scans.
- **Thermal Receipt Printers (80mm)**: Supports ESC/POS 80mm thermal printers (e.g. Epson TM-T88, Xprinter, Rongta). Set default page width to 80mm in print preview.
- **A4 Printers**: Standard inkjet or laser printers for full A4 warranty invoices and official service reports.

---

## 🌐 Sinhala Translation / Localization (i18n Readiness)

The user interface has been designed with clean, straightforward English labels. All labels and Terms & Conditions are centralized in:
- `src/context/ShopContext.tsx`
- `src/types/database.ts`
- `src/lib/mockData.ts` (and Supabase `shop_settings` table for T&C and WhatsApp messages)
Sinhala or Tamil language strings can easily be toggled in future updates without modifying core business logic.

"# Ayesh-POS-System" 
"# Ayesh-POS-System" 
