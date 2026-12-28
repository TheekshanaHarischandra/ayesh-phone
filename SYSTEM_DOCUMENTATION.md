# Ahesh Mobile — POS & Repair Management System (Complete System Documentation)

> **Developed & Maintained by:** **DevLogic Labs** (`+94 72 327 0863`)  
> **Client Store:** Ahesh Mobile, Puththalam Road, Nochchiyagama  
> **Document Language:** Sinhala + English Mixed (සිංහල + English)

---

## 1. System Overview (පද්ධතිය පිළිබඳ හැඳින්වීම)

**Ahesh Mobile POS & Repair Management System** යනු Mobile Phone අලෙවිසැලක් සහ Repair Workshop එකක් සඳහාම විශේෂයෙන් නිර්මාණය කරන ලද සම්පූර්ණ Desktop POS මෘදුකාංගයකි. සාමාන්‍ය කඩවල භාවිතා වන POS පද්ධතිවලට වඩා වෙනස්ව, මෙහි **Used / Brand New Phone & IMEI වෙන් කිරීම**, **Repair Job ID Lifecycle**, **Dual Credit (භාණ්ඩ ණය සහ රීලෝඩ් ණය)**, **Reload Dealer Float**, **Offline Atomic Storage** සහ **Live Print Preview / PDF Export** පහසුකම් ඇතුළත් වේ.

### ප්‍රධාන තාක්ෂණික සැකැස්ම (Tech Stack)
* **Desktop Container:** Electron (`electron/main.ts`, `electron/preload.ts`)
* **Frontend UI:** React + TypeScript + Vite + Tailwind CSS
* **Data Persistence:** Offline-First `localStorage` + Electron Atomic Disk Snapshot (`ahesh_pos_database.json`) + Daily Auto-Backups (`backups/ahesh_backup_YYYY-MM-DD.json`) + Optional Supabase Cloud Sync
* **Printing Engine:** Standalone Microsoft Edge / Chrome Live Print Preview (`--app` mode), Direct A4 PDF Export (`printToPDF`), සහ 80mm Thermal Receipt Support

---

## 2. User Roles & Security Architecture (පරිශීලක සීමාවන් සහ ආරක්ෂාව)

| Role (භූමිකාව) | Access Permissions (පෙනෙන සහ කළ හැකි දේවල්) | Restricted / Hidden (සඟවා ඇති දේවල්) |
| :--- | :--- | :--- |
| **Owner / Admin** | සියලුම Modules 12ටම පූර්ණ අවසරය (Dashboard, Selling, Repairs, Inventory, Customers, Suppliers, Invoices Delete/Void, Expenses, Bank Deposits, Employees, Profit, Settings, Cash Drawer Close) | සීමාවන් නැත |
| **Staff / Cashier** | Selling (POS), Repairs Intake/Delivery, Stock/Inventory, Customers & Credit, Invoices History (View & Reprint පමණි) | Profit, Expenses, Suppliers, Employees, Settings සහ **Invoice Delete / Void Buttons සම්පූර්ණයෙන්ම සඟවා ඇත** |
| **Technician** | `Repairs (IMEI)` Workshop සහ **Job Sheet** පමණි (Status, Work Done, Spare Parts) | POS Selling, Invoices, Customer Credit, Inventory මිල ගණන්, Profit සහ සියලු මූල්‍ය වාර්තා |

### ආරක්ෂක විධිවිධාන (Security Safeguards)
* **SHA-256 Password Hashing:** සියලුම User Passwords SHA-256 මඟින් Encrypt කර ගබඩා කෙරේ (`src/lib/crypto.ts`).
* **Admin-Only Financial Controls:** Invoice Delete/Void කිරීම, Cash Drawer Close කිරීම, Credit Manual Adjustment සහ Backup Restore Admin ට පමණක් සීමා වේ.
* **Atomic Disk Persistence:** සෑම වෙනසක්ම මුලින් `.tmp` ගොනුවකට ලියා Atomically `ahesh_pos_database.json` වෙත Rename කරන බැවින් හදිසි විදුලි විසන්ධි වීම් වලදී Data Corrupt නොවේ.
* **Full Audit Trail:** සෑම බිලක්ම, Stock Adjustment එකක්ම, Repair update එකක්ම සහ Drawer Closing එකක්ම සිදුකළ පුද්ගලයාගේ නම සහ වේලාව සටහන් වේ.

---

## 3. Master Inputs & Outputs Overview (සමස්ත ආදාන සහ ප්‍රතිදාන)

### 3.1 System Inputs (පද්ධතියට ලබාදෙන සියලුම දත්ත)
1. **Authentication Inputs:** Login Email / Role selection, Password (SHA-256 verified).
2. **Stock / Inventory Inputs:**
   * **Phones:** Model Name, Condition (`Used` / `Brand New`), IMEI Number, Cost Price, Selling Price, Warranty Period.
   * **Accessories & Parts:** Product Name, Code, Barcode, Category, Quantity, Cost/Sell Price, Low Stock Threshold.
   * **Stock Adjustments:** Adjustment Quantity (`+`/`-`), Reason (`Damaged`, `Returned`, `Audit Correction`, etc.), Notes.
3. **POS Selling Inputs:**
   * **Invoice Type:** `Standard`, `Used Phone`, `Brand New Phone`, හෝ `Repair Delivery` (Job ID).
   * **Customer:** `Pick Existing` හෝ නව Customer Name & Phone.
   * **Items:** Barcode Scan, Keyboard Search (`↑` `↓` `Enter`), Character-by-character Phone/IMEI Lookup, Quantity, Price Override, Discount.
   * **Trade-In / Exchange:** Old Phone Model, IMEI, Valuation Amount.
   * **Payment:** `Cash`, `Card`, `Credit` (Goods vs Reload + Expected Due Date), හෝ `Split / Partial`.
4. **Repair Workshop Inputs:**
   * **Intake:** Customer Name, Phone, Device Model, IMEI (Dead/No Power phones සඳහා Optional), Problem Description, Estimated Price, Advance Paid, Expected Delivery Date.
   * **Job Sheet (Technician):** Repair Status (`Pending`, `Diagnosing`, `Waiting Parts`, `Ready`, `Delivered`), Work Done notes, Spare Parts used from Inventory.
   * **Delivery & Payouts:** Balance collection amount & method, Technician commission settlement selection.
5. **Customers & Reload Dealers Inputs:**
   * **Customer Credit:** Collect Payment (Goods / Reload / Auto-Split), Add Credit / Reload + Due Date, Manual Adjustment (Admin).
   * **Reload Dealers:** Dealer selection (Dialog, Mobitel, Airtel, Hutch), Reload Purchase amount, Dealer Payment amount.
6. **Accounting, Expenses & Settings Inputs:**
   * **Suppliers:** Supplier details, Stock-In bills, Supplier payments.
   * **Expenses & Bank Deposits:** Daily/Fixed expenses (Rent, Electricity, Water, Internet), Mobile Portal Sync (`AHESH-EXP:...` code හෝ Wi-Fi), Admin Bank Deposits, Employee Salaries.
   * **Cash Drawer (Z-Report):** Opening Cash Float, Physical Cash Count (හෝ Note Denomination Counter: 5000, 1000, 500, 100, 50, 20, Coins), Next Day Float, Closing Notes.
   * **Settings:** Shop Name/Address/Phones/WhatsApp/Email, 3 Warranty T&Cs (Used Phone, Brand New Phone, Repair), 3 WhatsApp Templates, Staff/Technician accounts, Restore JSON Backup file.

### 3.2 System Outputs (පද්ධතියෙන් ලැබෙන සියලුම ප්‍රතිදාන)
1. **Printable Documents & A4 PDFs (Live Edge/Chrome Preview):**
   * **Sales Invoices** (80mm Thermal Receipt, A4 Invoice, Save as PDF) — Phone/Repair බිල්වල IMEI සහිතව; Standard බිල්වල IMEI රහිතව.
   * **Repair Intake Slips** (80mm Thermal / A4) — Job ID (`JOB-XXXX`) සහිතව.
   * **Official Service Report & Warranty Certificate** — IMEI විස්තර සහ පහළින් ස්ථිර `Service & Warranty Policy` කොටස සහිතව.
   * **IMEI Verification Slip** — Warranty status, origin verification සහ repair history.
   * **Code128 Barcode Labels** — Product Name, Code, Barcode, Selling Price.
   * **Technician Commission Payout Voucher** — Settled repair jobs ලැයිස්තුව සහ අත්සන් තීරු.
   * **End-of-Day Z-Report Slip** — Inflows, Outflows, Expected vs Actual, Variance, Next Day Float.
   * **Profit Reports** — Daily Audit, Monthly Overview, Custom Range Report.
   * **Official User Manual (PDF)** — DevLogic Labs Logo සහිත සිංහල + English සම්පූර්ණ අත්පොත.
2. **WhatsApp Automated Messages:**
   * Sales Receipt message, Repair "Ready for Pickup" / "Delivered" alerts, Itemized Credit Reminder (Goods + Reload + Due Date), සහ Owner Day-End Z-Report summary.
3. **Real-Time UI Dashboards, Badges & Alerts:**
   * Admin Dashboard KPIs (Today Sales, Cash Inflow, Net Profit, Credit Receivables, Pending Repairs, Low Stock).
   * Sidebar Live Badges (Held Bills count, Pending Repairs count, Low Stock count, Credit Due Alerts).
   * Customer Existing Credit Warning Banner (POS Selling හිදී Goods vs Reload breakdown).
   * Past Closed Day Z-Report Archives & Stock Adjustment Audit Logs.
4. **Data Exports & Backups:**
   * **Profit CSV Exports** (Excel සඳහා).
   * **Manual JSON Database Backups** (`ahesh_phones_backup_YYYY-MM-DD.json`).
   * **Automatic Daily Backups** (`backups/ahesh_backup_YYYY-MM-DD.json`).

---

## 4. Module-by-Module Detailed Breakdown (සෑම කොටසකම Input -> Process -> Output විස්තරය)

### 4.1 Selling (POS Billing Terminal) — `src/pages/Selling/index.tsx`
* **Inputs:**
  * Invoice Type (`Standard`, `Used Phone`, `Brand New Phone`, `Repair Delivery`).
  * Customer (`Pick Existing` හෝ අතින් Name/Phone).
  * Barcode Scan / Stock Search (`↑` `↓` `Enter`). Phone bills වලදී Type කරන විට පමණක් පෙනෙන Character-by-character Model/IMEI dropdown.
  * Trade-In Phone (Model, IMEI, Valuation), Discount, Payment Method (`Cash`, `Card`, `Credit`, `Split`).
* **Process:**
  * Inventory stock අඩු කිරීම (IMEI අනුව හෝ Product ID අනුව).
  * Trade-In phone එක ස්වයංක්‍රීයව Inventory එකට එකතු කිරීම.
  * Credit නම් `Goods Credit` හෝ `Reload Credit` ලෙස Customer Ledger එකට එකතු කිරීම.
  * `Hold Bill` මඟින් cart එක `localStorage` හි සුරැකීම.
* **Outputs:**
  * Live Customer Previous Credit Banner (Goods vs Reload).
  * Completed Invoice -> **PrintInvoiceModal** (A4 / 80mm Thermal / Save PDF / WhatsApp Receipt).

### 4.2 Instant IMEI Checker — `src/components/common/ImeiWarrantyModal.tsx`
* **Inputs:** IMEI Number (8+ characters / barcode scan).
* **Process:** Invoices සහ Repairs database දෙකම scan කර Phone origin, purchase date, remaining warranty days සහ past repair records සොයයි.
* **Outputs:** Warranty Active/Expired badge, History list, **Print Verification Slip**, සහ **Intake Device** shortcut.

### 4.3 Repairs Workshop (IMEI & Job Sheet) — `src/pages/Repairs/index.tsx`
* **Inputs:**
  * **New Repair Intake:** Customer, Phone Model, IMEI (Optional for dead phones), Problem, Est. Price, Advance, Expected Delivery Date.
  * **Job Sheet:** Status, Work Done, Spare Parts from Inventory.
  * **Deliver / Settle:** Balance amount & Payment method.
  * **Tech Payouts (Admin):** Technician & completed jobs selection.
* **Process:**
  * Unique `JOB-XXXX` ජනනය කරයි.
  * Spare parts දැමූ විට Inventory stock අඩු කරයි (remove කළොත් restore කරයි).
  * Technician Payout settle කළ විට Expense record එකක් ස්වයංක්‍රීයව සාදයි.
* **Outputs:**
  * **Repair Intake Slip** (`PrintRepairIntakeModal.tsx` - 80mm / A4).
  * **Official Service Report & Warranty Certificate** (`PrintServiceReportModal.tsx` - Fixed bottom `Service & Warranty Policy` සහිතව).
  * **WhatsApp Ready / Delivered** පණිවිඩ.
  * **Technician Payout Voucher** (`TechnicianPayoutModal.tsx`).

### 4.4 Stock / Inventory — `src/pages/Inventory/index.tsx`
* **Inputs:** Add Phone (`Used` / `Brand New` + IMEI), Add Product (Accessories/Parts), Edit details, Adjust Stock (`+`/`-` + Reason), Tab/Low-Stock filters.
* **Process:** Phone සහ Accessory inventory වෙන්ව පවත්වා ගනී; සෑම අතින් කරන stock වෙනස් කිරීමක්ම Audit Log එකේ සටහන් කරයි.
* **Outputs:** Phone/Accessory tables, Low Stock warning badges, Stock History log, **Code128 Barcode Label** print.

### 4.5 Customers, Dual Credit & Reload Dealers — `src/pages/Customers/index.tsx`
* **Inputs:** Customer Add/Edit, Collect Payment (`Goods` / `Reload` / `Auto-Split`), Give Credit/Reload + Due Date, Manual Adjustment (Admin), Dealer Reload Purchase/Payment.
* **Process:** Goods Credit සහ Reload Credit වෙනම ගණනය කර `credit_balance` එක Ledger එක සමඟ 100% sync කරයි (`customerCredit.ts` & `healCustomerBalances`).
* **Outputs:** Distinct `[Goods | Reload]` credit breakdown, Overdue filter alerts, **WhatsApp Credit Reminder**, Dealer Float status (`Shop Owes Dealer` / `Dealer Float Available`).

### 4.6 Invoices History — `src/pages/Invoices/index.tsx`
* **Inputs:** Search query (Invoice No / Customer / Phone / IMEI), Date/Payment filters, Admin-only Void or Delete click + ConfirmDialog.
* **Process:**
  * **Void (Admin Only):** Invoice `voided = true` කර Stock නැවත එකතු කරයි.
  * **Delete (Admin Only):** Invoice සම්පූර්ණයෙන්ම ඉවත් කර, Stock restore කර, අදාළ `creditTransactions` ඉවත් කර Customer balance නිවැරදි කරයි.
* **Outputs:** Filtered invoice table, Reprint modal (A4 / 80mm / PDF / WhatsApp).

### 4.7 Cash Drawer Closing (Z-Report) — `src/components/common/CashDrawerModal.tsx`
* **Inputs:** Selected Date, Opening Float, Actual Counted Cash (හෝ Denomination counts), Next Day Float, Notes, Past Archive selection.
* **Process:**
  * `Total Cash In = Opening + Cash Sales + Cash Repairs + Credit Recoveries`
  * `Total Cash Out = Cash Expenses + Tech Commissions + Supplier Payouts`
  * `Expected In Drawer = Total Cash In - Total Cash Out`
  * Close කළ පසු දත්ත `drawerClosings` හි ස්ථිරව Save කර, **"දත්ත Save කර ශුන්‍ය (0) කරන්න"** මඟින් ඊළඟ දිනය සඳහා Live terminal අගයන් `0` බවට Reset කරයි.
* **Outputs:** Balanced/Over/Short status, **Z-Report Print Preview**, **Owner WhatsApp Z-Report**, Past Closed Day Archives dropdown.

### 4.8 Suppliers, Expenses, Bank Deposits, Salaries & Profit
* **Suppliers (`src/pages/Suppliers/index.tsx`):** Stock-In bills & Supplier Payments -> Supplier Credit balance & Payment history.
* **Expenses & Bank Deposits (`src/pages/Expenses/index.tsx`):** Daily/Fixed expenses + Mobile Sync (`AHESH-EXP:...`) + Admin **Bank Deposits** modal (`BankDepositModal.tsx`) + Employee Salaries.
* **Profit Engine (`src/pages/Profit/index.tsx`):** Daily, Monthly, Custom Date Range inputs -> Double-count නොවී COGS, Repair Parts, Commissions සහ Expenses අඩු කර Net Profit පෙන්වයි -> **CSV Export** සහ **Print Report**.

### 4.9 Shop Settings, Backups & User Manual — `src/pages/Settings/index.tsx`
* **Inputs:** Store Info, 3 T&C Templates, 3 WhatsApp Templates, User Management, Backup/Restore `.json` file, User Manual actions.
* **Outputs:** Updated shop branding across all invoices, Manual JSON Backup file download, **DevLogic Labs Official Sinhala/English User Manual PDF** (`src/lib/userManualGenerator.ts`).

---

## 5. Printing System & Windows 11 Fix (`electron/main.ts`)

* **Windows 11 Fix:** Electron හි මතුවන *"This app doesn't support print preview"* දෝෂය වැළැක්වීම සඳහා `PreferLegacyPrintDialog` registry flag සහ **`print:html`** IPC handler මඟින් Microsoft Edge (`msedge.exe`) හෝ Google Chrome (`chrome.exe`) `--app` mode හරහා Standalone Live Print Preview විවෘත කරයි.
* **PDF Export:** `print:save-pdf` IPC handler මඟින් ඕනෑම HTML බිලක් හෝ User Manual එකක් සෘජුවම A4 PDF ලෙස Save කරයි.

---

> **© DevLogic Labs** — All Rights Reserved. System Maintenance & Support: `+94 72 327 0863`
