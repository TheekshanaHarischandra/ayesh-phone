import { DEVLOGIC_LOGO_DATA_URL } from '../assets/devlogicLogoBase64';
import { ShopSettings } from '../types/database';

export function generateUserManualHtml(settings: ShopSettings): string {
  const shopName = settings.shop_name || 'Ahesh Mobile';
  const shopAddress = settings.shop_address || 'Puththalam Road, Nochchiyagama';
  const shopPhone = settings.phone || '077-5519411';
  const generatedDate = new Date().toLocaleDateString('en-GB', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Official User Manual - ${shopName} POS &amp; Repair System (DevLogic Labs)</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 13mm 13mm 15mm 13mm;
    }
    * {
      box-sizing: border-box;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #1e293b;
      line-height: 1.62;
      margin: 0;
      padding: 0;
      background: #ffffff;
      font-size: 10pt;
    }
    .page-break {
      page-break-before: always;
    }
    .avoid-break {
      page-break-inside: avoid;
    }
    /* Cover Page */
    .cover {
      border: 2px solid #0f172a;
      border-radius: 14px;
      padding: 24px 28px;
      background: linear-gradient(180deg, #f8fafc 0%, #ffffff 45%);
      margin-bottom: 18px;
    }
    .cover-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #e2e8f0;
      padding-bottom: 16px;
      margin-bottom: 18px;
    }
    .brand-box {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .brand-logo {
      width: 62px;
      height: 62px;
      object-fit: contain;
      background: #0f172a;
      border-radius: 12px;
      padding: 6px;
      border: 1px solid #334155;
    }
    .brand-name {
      font-size: 18pt;
      font-weight: 900;
      color: #0f172a;
      letter-spacing: -0.3px;
      margin: 0;
    }
    .brand-sub {
      font-size: 8.5pt;
      font-weight: 700;
      color: #ea580c;
      text-transform: uppercase;
      letter-spacing: 0.7px;
      margin-top: 2px;
    }
    .doc-badge {
      background: #0f172a;
      color: #f8fafc;
      padding: 6px 14px;
      border-radius: 999px;
      font-size: 8.5pt;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .cover-title {
      font-size: 22pt;
      font-weight: 900;
      color: #0f172a;
      line-height: 1.25;
      margin: 0 0 8px 0;
    }
    .cover-subtitle {
      font-size: 10.5pt;
      color: #475569;
      margin: 0 0 18px 0;
      font-weight: 500;
    }
    .meta-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 10px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 12px 16px;
      font-size: 9.2pt;
      margin-bottom: 16px;
    }
    .meta-item strong {
      display: block;
      font-size: 7.8pt;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #64748b;
    }
    .meta-item span {
      font-weight: 700;
      color: #0f172a;
    }
    /* Legal & Copyright Box */
    .legal-box {
      background: #fff7ed;
      border: 1.5px solid #fdba74;
      border-left: 5px solid #ea580c;
      border-radius: 10px;
      padding: 13px 16px;
      font-size: 8.9pt;
      color: #431407;
    }
    .legal-box h3 {
      margin: 0 0 6px 0;
      font-size: 10pt;
      font-weight: 900;
      color: #9a3412;
      text-transform: uppercase;
    }
    .legal-box p {
      margin: 4px 0;
    }
    /* Section Headings */
    h1.sec-title {
      font-size: 13.5pt;
      font-weight: 900;
      color: #0f172a;
      border-bottom: 2.5px solid #0f172a;
      padding-bottom: 5px;
      margin: 20px 0 10px 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    h1.sec-title .sec-tag {
      font-size: 7.5pt;
      background: #e2e8f0;
      color: #334155;
      padding: 2px 9px;
      border-radius: 999px;
      text-transform: uppercase;
      font-weight: 800;
      white-space: nowrap;
    }
    h2.sub-title {
      font-size: 10.8pt;
      font-weight: 800;
      color: #0f172a;
      margin: 12px 0 6px 0;
      background: #f8fafc;
      border-left: 4px solid #2563eb;
      padding: 5px 10px;
      border-radius: 0 6px 6px 0;
    }
    p {
      margin: 5px 0;
    }
    ul, ol {
      margin: 5px 0 10px 0;
      padding-left: 20px;
    }
    li {
      margin-bottom: 4px;
    }
    /* Tables */
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 8px 0 12px 0;
      font-size: 9pt;
    }
    th {
      background: #0f172a;
      color: #ffffff;
      text-align: left;
      padding: 7px 9px;
      font-size: 8.2pt;
      text-transform: uppercase;
      letter-spacing: 0.3px;
    }
    td {
      border: 1px solid #cbd5e1;
      padding: 6px 9px;
      vertical-align: top;
    }
    tr:nth-child(even) td {
      background: #f8fafc;
    }
    .btn-pill {
      display: inline-block;
      background: #e2e8f0;
      color: #0f172a;
      font-weight: 800;
      font-size: 8.2pt;
      padding: 1px 6px;
      border-radius: 5px;
      border: 1px solid #94a3b8;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    .btn-primary {
      background: #2563eb;
      color: #ffffff;
      border-color: #1d4ed8;
    }
    .btn-danger {
      background: #e11d48;
      color: #ffffff;
      border-color: #be123c;
    }
    .btn-emerald {
      background: #059669;
      color: #ffffff;
      border-color: #047857;
    }
    .callout {
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-left: 4px solid #2563eb;
      border-radius: 8px;
      padding: 9px 13px;
      margin: 10px 0;
      font-size: 9.2pt;
    }
    .callout-warn {
      background: #fef2f2;
      border: 1px solid #fecaca;
      border-left: 4px solid #dc2626;
      border-radius: 8px;
      padding: 9px 13px;
      margin: 10px 0;
      font-size: 9.2pt;
    }
    .footer-sign {
      margin-top: 20px;
      border-top: 2px solid #0f172a;
      padding-top: 10px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 8.3pt;
      color: #475569;
    }
    .toc-box {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 12px 16px;
      margin-bottom: 14px;
    }
    .toc-box h3 {
      margin: 0 0 8px 0;
      font-size: 10.5pt;
      color: #0f172a;
      text-transform: uppercase;
    }
    .toc-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 4px 14px;
      font-size: 9pt;
      font-weight: 600;
    }
  </style>
</head>
<body>

  <!-- COVER & OWNERSHIP -->
  <div class="cover">
    <div class="cover-top">
      <div class="brand-box">
        <img src="${DEVLOGIC_LOGO_DATA_URL}" alt="DevLogic Labs Logo" class="brand-logo" />
        <div>
          <h2 class="brand-name">DevLogic Labs</h2>
          <div class="brand-sub">Software Engineering &amp; Enterprise POS Solutions</div>
        </div>
      </div>
      <div class="doc-badge">Official User Manual v1.0</div>
    </div>

    <h1 class="cover-title">${shopName} — POS &amp; Repair Management System (User Manual)</h1>
    <p class="cover-subtitle">
      A complete guide to every button, feature, daily step and security control in the system.
    </p>

    <div class="meta-grid">
      <div class="meta-item">
        <strong>Licensed Store</strong>
        <span>${shopName} (${shopAddress})</span>
      </div>
      <div class="meta-item">
        <strong>Store Hotline</strong>
        <span>${shopPhone}</span>
      </div>
      <div class="meta-item">
        <strong>Developed &amp; Maintained By</strong>
        <span>DevLogic Labs (+94 72 327 0863)</span>
      </div>
      <div class="meta-item">
        <strong>Generated Date</strong>
        <span>${generatedDate}</span>
      </div>
    </div>

    <div class="legal-box">
      <h3>© Copyright, Ownership &amp; Maintenance Notice</h3>
      <p><strong>1. Exclusive Ownership:</strong> This POS software, its source code, database design, user interface and this user manual are the property of <strong>DevLogic Labs</strong>.</p>
      <p><strong>2. Maintenance &amp; Support:</strong> All maintenance, updates and bug fixes are provided only by <strong>DevLogic Labs</strong>.</p>
      <p><strong>3. No Unauthorized Copying:</strong> Copying, distributing, selling or modifying this software or manual without written permission from <strong>DevLogic Labs</strong> is prohibited.</p>
    </div>
  </div>

  <div class="toc-box avoid-break">
    <h3>Table of Contents</h3>
    <div class="toc-grid">
      <div>1. Why this POS is different</div>
      <div>7. Customers, Dual Credit and Dealers</div>
      <div>2. Security and role access</div>
      <div>8. Invoice History (Admin delete / void)</div>
      <div>3. Top bar and main menu</div>
      <div>9. Dashboard and Cash Drawer (Z-Report)</div>
      <div>4. Selling (POS billing)</div>
      <div>10. Suppliers, Expenses, Bank Deposits and Salaries</div>
      <div>5. Repairs workshop</div>
      <div>11. Profit and Employees</div>
      <div>6. Stock / Inventory</div>
      <div>12. Shop Settings, Backups and Print Preview</div>
    </div>
  </div>

  <!-- SECTION 1: WHY THIS SYSTEM IS DIFFERENT -->
  <h1 class="sec-title">
    <span>1. Why this POS is different from ordinary POS systems</span>
    <span class="sec-tag">Unique Advantages</span>
  </h1>
  <p>Ordinary shop POS systems do not fit a phone shop well. <strong>DevLogic Labs</strong> built this one for a mobile phone shop with a repair workshop:</p>
  <table>
    <thead>
      <tr>
        <th style="width: 26%;">Feature</th>
        <th style="width: 34%;">Ordinary POS</th>
        <th style="width: 40%;">DevLogic Labs Mobile POS</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Phone &amp; IMEI separation</strong></td>
        <td>All goods are mixed; even a cable asks for a serial number.</td>
        <td><strong>Used Phones</strong> and <strong>Brand New Phones</strong> are listed separately. IMEI is asked and printed only on phone and repair bills.</td>
      </tr>
      <tr>
        <td><strong>Repair Job ID process</strong></td>
        <td>No repair tracking or technician job sheet.</td>
        <td><strong>Job ID</strong> &rarr; Intake Slip &rarr; Job Sheet for the technician &rarr; parts deducted from stock &rarr; Job ID search at delivery &rarr; fixed warranty policy.</td>
      </tr>
      <tr>
        <td><strong>Two credit types</strong></td>
        <td>All credit is mixed together.</td>
        <td><strong>Goods Credit</strong> and <strong>Reload Credit</strong> are kept separately, with due date alerts and WhatsApp reminders.</td>
      </tr>
      <tr>
        <td><strong>Reload Dealer Float</strong></td>
        <td>Not available.</td>
        <td>Float and transactions for Dialog, Mobitel, Airtel and Hutch dealers are tracked separately.</td>
      </tr>
      <tr>
        <td><strong>Offline &amp; power-cut safety</strong></td>
        <td>Stops without internet, or loses data in a power cut.</td>
        <td>Works without internet. <strong>Atomic disk write</strong> protects data during power cuts, and a daily automatic backup is made.</td>
      </tr>
      <tr>
        <td><strong>Print preview &amp; PDF</strong></td>
        <td>Blank preview on Windows 11 ("Doesn't support print preview").</td>
        <td>Clear preview through Edge/Chrome, one-click A4 PDF save and 80mm thermal print.</td>
      </tr>
    </tbody>
  </table>

  <!-- SECTION 2: SECURITY -->
  <div class="page-break"></div>
  <h1 class="sec-title">
    <span>2. Security and role access</span>
    <span class="sec-tag">Security &amp; Privacy</span>
  </h1>
  <p>Shop money, profit reports and data are protected in several layers.</p>

  <h2 class="sub-title">2.1 Role-Based Access Control</h2>
  <table>
    <thead>
      <tr>
        <th style="width: 20%;">Role</th>
        <th style="width: 40%;">Can see and do</th>
        <th style="width: 40%;">Hidden for safety</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Owner / Admin</strong></td>
        <td>Full access to every page.</td>
        <td>No limits. Only the Admin can delete or void invoices, close the cash drawer, adjust credit and restore backups.</td>
      </tr>
      <tr>
        <td><strong>Staff / Cashier</strong></td>
        <td>Selling, repair intake and delivery, viewing stock, customers and credit, invoice history (reprint only).</td>
        <td>Profit, expenses, suppliers, employees and settings are hidden. <strong>Invoice Delete and Void buttons are hidden.</strong></td>
      </tr>
      <tr>
        <td><strong>Technician</strong></td>
        <td>Only the repair job sheet (status, work done and parts).</td>
        <td>No selling, prices, invoices, customer credit, profit or other money reports.</td>
      </tr>
    </tbody>
  </table>

  <h2 class="sub-title">2.2 Database and password protection</h2>
  <ul>
    <li><strong>SHA-256 password hashing:</strong> Staff and Admin passwords are saved only as hashes.</li>
    <li><strong>Admin-only invoice delete:</strong> When the Admin deletes an invoice, the stock is returned and the customer's credit account is corrected automatically.</li>
    <li><strong>Atomic disk snapshot:</strong> Each change is written to a temporary file first and then moved to <code>ahesh_pos_database.json</code>, so a sudden power cut does not corrupt it.</li>
    <li><strong>Daily automatic backup:</strong> Saved once a day as <code>backups/ahesh_backup_YYYY-MM-DD.json</code>.</li>
    <li><strong>Audit trail:</strong> Bills, stock changes, repairs and drawer closings record the person and time.</li>
  </ul>

  <!-- SECTION 3: GLOBAL HEADER & SIDEBAR -->
  <h1 class="sec-title">
    <span>3. Top bar and main menu</span>
    <span class="sec-tag">Navigation</span>
  </h1>
  <ul>
    <li><strong>Top bar, left:</strong> Shop name and <strong>Internet Online / No Internet (Local Mode)</strong> status.</li>
    <li><strong>Top bar, middle:</strong> Live clock.</li>
    <li><strong>Top bar, right:</strong> Logged-in role and name, <span class="btn-pill">Logout</span>, and Minimize / Maximize / Close.</li>
    <li><strong>Main menu (6 items):</strong> <strong>Selling</strong> (New Bill, Invoice History), <strong>Repairs</strong>, <strong>Stock</strong> (Inventory, Suppliers &amp; Stock In), <strong>Customers</strong>, <strong>Accounts</strong> (Dashboard, Expenses &amp; Salaries, Profit Report), <strong>Settings</strong> (Shop Settings, Employees). Pages inside a menu are shown as tabs at the top.</li>
    <li><strong>Menu badges:</strong> Show held bills, pending repairs, low stock and credit alerts.</li>
  </ul>

  <!-- SECTION 4: SELLING / POS -->
  <div class="page-break"></div>
  <h1 class="sec-title">
    <span>4. Selling (POS billing)</span>
    <span class="sec-tag">POS Billing</span>
  </h1>
  <p>Choose <strong>Selling</strong> in the menu to make sales bills, sell phones and bill repair deliveries.</p>
  <table>
    <thead>
      <tr>
        <th style="width: 28%;">Button / Area</th>
        <th style="width: 72%;">What it does and how to use it</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><span class="btn-pill">IMEI Checker</span></td>
        <td>Enter an IMEI to see whether the shop sold the phone, remaining warranty days and past repairs. <span class="btn-pill">Print Verification Slip</span> prints the result.</td>
      </tr>
      <tr>
        <td><span class="btn-pill">Cash Drawer</span></td>
        <td>Opens the window for counting cash and closing the drawer (Z-Report).</td>
      </tr>
      <tr>
        <td><span class="btn-pill">Print Invoice</span> (top)</td>
        <td>Opens the last bill again in print preview.</td>
      </tr>
      <tr>
        <td><span class="btn-pill">Held Bills</span></td>
        <td>Brings back a bill that was put on hold.</td>
      </tr>
      <tr>
        <td><strong>Invoice Type Selector</strong></td>
        <td>
          Four bill types:<br/>
          • <strong>Standard:</strong> Cables, chargers, handsfree, reloads and other goods (no IMEI).<br/>
          • <strong>Used Phone:</strong> Search by IMEI or model; used phone warranty terms are printed.<br/>
          • <strong>Brand New Phone:</strong> New phone warranty terms and IMEI are printed.<br/>
          • <strong>Repair Delivery:</strong> Search a finished repair by <strong>Job ID</strong> and bring its details and balance into the bill.
        </td>
      </tr>
      <tr>
        <td><span class="btn-pill">Pick Existing</span> (Customer)</td>
        <td>Selects a saved customer. A yellow alert shows any goods or reload credit they already owe.</td>
      </tr>
      <tr>
        <td><strong>Stock / Phone Search Bar</strong></td>
        <td>Scan a barcode or type a model or IMEI. Choose with <span class="btn-pill">↑</span> <span class="btn-pill">↓</span> and press <span class="btn-pill">Enter</span> to add to the cart.</td>
      </tr>
      <tr>
        <td><strong>Trade-In / Phone Exchange</strong></td>
        <td>Enter the old phone's model, IMEI and value. The value is taken off the bill and the phone is added to stock. Voiding such a bill does not remove that phone from stock; remove it by hand.</td>
      </tr>
      <tr>
        <td><strong>Payment Methods</strong></td>
        <td><span class="btn-pill">Cash</span>, <span class="btn-pill">Card</span> or <span class="btn-pill">Credit</span>. For credit, choose Goods or Reload and the expected due date.</td>
      </tr>
      <tr>
        <td><span class="btn-pill btn-emerald">Complete &amp; Print</span></td>
        <td>Completes the bill, reduces stock and opens the print window (preview, 80mm thermal, Save PDF or WhatsApp).</td>
      </tr>
      <tr>
        <td><span class="btn-pill">Hold Bill</span> / <span class="btn-pill">Clear</span></td>
        <td><strong>Hold Bill</strong> keeps the bill for later. <strong>Clear</strong> empties the cart.</td>
      </tr>
    </tbody>
  </table>

  <!-- SECTION 5: REPAIRS -->
  <h1 class="sec-title">
    <span>5. Repairs workshop (intake and job sheet)</span>
    <span class="sec-tag">Workshop</span>
  </h1>
  <p>For Owner, Staff and Technician (a Technician sees only the job sheet).</p>
  <table>
    <thead>
      <tr>
        <th style="width: 28%;">Button / Feature</th>
        <th style="width: 72%;">Use</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><span class="btn-pill btn-primary">+ New Repair Intake</span></td>
        <td>Takes in a new repair and creates a <strong>Job ID</strong>. IMEI is optional for dead phones. Record the fault, estimate and advance.</td>
      </tr>
      <tr>
        <td><span class="btn-pill">Intake Slip</span></td>
        <td>Prints the receipt given to the customer (80mm/A4). The customer brings the Job ID to collect the phone.</td>
      </tr>
      <tr>
        <td><span class="btn-pill">Job Sheet</span></td>
        <td>Change status (<em>Pending, Diagnosing, Waiting Parts, Ready, Delivered</em>), write <strong>Work Done</strong> and add spare parts from stock.</td>
      </tr>
      <tr>
        <td><span class="btn-pill btn-emerald">Deliver / Settle</span></td>
        <td>Collect the balance (cash, card or credit) and hand over the phone, or send the Job ID to Selling.</td>
      </tr>
      <tr>
        <td><span class="btn-pill">Service Report</span></td>
        <td>Prints the service report and warranty certificate with the IMEI and the <strong>Service &amp; Warranty Policy</strong>.</td>
      </tr>
      <tr>
        <td><span class="btn-pill">Tech Payouts</span> (Admin)</td>
        <td>Calculates and pays technician commission, records it as an expense and prints a voucher.</td>
      </tr>
      <tr>
        <td><span class="btn-pill">WhatsApp</span></td>
        <td>Opens a WhatsApp message to the customer ("Ready for Pickup" or thank you).</td>
      </tr>
    </tbody>
  </table>

  <!-- SECTION 6: INVENTORY -->
  <div class="page-break"></div>
  <h1 class="sec-title">
    <span>6. Stock / Inventory (phones and accessories)</span>
    <span class="sec-tag">Stock Control</span>
  </h1>
  <ul>
    <li><strong>Tabs:</strong> <strong>Phones (Used / Brand New)</strong>, <strong>Accessories &amp; Parts</strong> and <strong>All Stock</strong>. <strong>Low Stock Only</strong> shows items running out.</li>
    <li><span class="btn-pill btn-primary">+ Add Phone</span> / <span class="btn-pill">+ Add Product</span>: For a phone choose <strong>Used</strong> or <strong>Brand New</strong> and enter the <strong>IMEI</strong>. Other goods need no IMEI.</li>
    <li><span class="btn-pill">Adjust Stock</span>: Change quantity with a reason (for example Damaged or Returned); it is kept in history.</li>
    <li><span class="btn-pill">Barcode Label</span>: Prints a Code128 sticker with name, code and price.</li>
    <li><span class="btn-pill">Edit</span> / <span class="btn-pill">Deactivate</span>: Change prices or hide items you no longer sell.</li>
  </ul>

  <!-- SECTION 7: CUSTOMERS & RELOADS -->
  <h1 class="sec-title">
    <span>7. Customers, Dual Credit and Dealers</span>
    <span class="sec-tag">Credit Ledger</span>
  </h1>
  <ul>
    <li><strong>Customers tab:</strong> Shows each customer's <strong>Goods Credit</strong> and <strong>Reload Credit</strong> separately, with <em>Goods / Reload / Overdue</em> filters.</li>
    <li><span class="btn-pill btn-emerald">Collect Payment</span>: Apply a payment to goods credit, reload credit, or split it automatically.</li>
    <li><span class="btn-pill">Add Credit / Reload</span>: Add a goods or reload credit amount by hand with a due date.</li>
    <li><span class="btn-pill">WhatsApp Reminder</span>: Opens a reminder with both balances and the due date.</li>
    <li><strong>Reload Dealers tab:</strong> Tracks reload purchases, remaining float and money owed to each dealer.</li>
  </ul>

  <!-- SECTION 8: INVOICES HISTORY -->
  <h1 class="sec-title">
    <span>8. Invoice History and Admin delete protection</span>
    <span class="sec-tag">Billing Records</span>
  </h1>
  <ul>
    <li>Search old bills by invoice number, customer name, phone number or IMEI, and filter by Today, Last 7 Days, Last 30 Days or All Dates.</li>
    <li><span class="btn-pill">Reprint</span>: Print an old bill again (A4 or 80mm), save a PDF or send by WhatsApp.</li>
    <li><span class="btn-pill">Void</span> (<strong>Admin only</strong>): Cancels a bill and returns the goods to stock.</li>
    <li><span class="btn-pill btn-danger">Delete</span> (<strong>Admin only</strong>): Removes the bill and corrects stock and credit. <em>Staff do not see this button.</em></li>
  </ul>

  <!-- SECTION 9: DASHBOARD & CASH DRAWER -->
  <div class="page-break"></div>
  <h1 class="sec-title">
    <span>9. Dashboard and Cash Drawer closing (Z-Report)</span>
    <span class="sec-tag">Owner Control</span>
  </h1>
  <h2 class="sub-title">9.1 Dashboard (Accounts menu)</h2>
  <p>Shows today's sales, cash received, net profit, money to collect, pending repairs and low stock alerts in one place.</p>

  <h2 class="sub-title">9.2 Closing the cash drawer for the day</h2>
  <ol>
    <li>Press <strong>Cash Drawer</strong> on the Dashboard or Selling screen.</li>
    <li>Money in (<em>Opening Float + Cash Sales + Cash Repairs + Credit Recoveries</em>) and money out (<em>Expenses + Tech Commissions + Supplier Payouts</em>) are calculated automatically.</li>
    <li>Count the cash and enter it (the <strong>Note Denomination Counter</strong> can count notes).</li>
    <li>Press <span class="btn-pill btn-emerald">Save &amp; Close Cash Drawer</span> (<strong>Admin only</strong>) to save the day permanently.</li>
    <li>In the popup, press <strong>"Save and reset to 0"</strong> so the new day starts from zero.</li>
    <li><span class="btn-pill">Print Z-Report</span> prints the report, <span class="btn-pill">WhatsApp to Owner</span> sends it, and <strong>Past Closed Day Archives</strong> shows earlier days.</li>
  </ol>

  <!-- SECTION 10: SUPPLIERS, EXPENSES, BANK DEPOSITS & SALARIES -->
  <h1 class="sec-title">
    <span>10. Suppliers, Expenses, Bank Deposits and Salaries (Admin only)</span>
    <span class="sec-tag">Accounting</span>
  </h1>
  <ul>
    <li><strong>Suppliers &amp; Stock In:</strong> Stock purchases, money owed to suppliers and payments (<span class="btn-pill">Record Payment</span>).</li>
    <li><strong>Expenses &amp; Salaries:</strong> Daily expenses and monthly fixed costs (rent, electricity, water, internet).</li>
    <li><span class="btn-pill">Bank Deposits</span>: Record and check bank deposits from the Expenses page.</li>
    <li><span class="btn-pill">Sync Mobile Expenses</span>: Brings in expenses entered on the phone portal over Wi-Fi, or by pasting an <code>AHESH-EXP:...</code> code.</li>
    <li><strong>Employee salaries:</strong> Salary payments are recorded as expenses.</li>
  </ul>

  <!-- SECTION 11: PROFIT & EMPLOYEES -->
  <h1 class="sec-title">
    <span>11. Profit and Employees (Admin only)</span>
    <span class="sec-tag">Analytics &amp; HR</span>
  </h1>
  <ul>
    <li><strong>Profit Report:</strong> <strong>Daily Audit</strong>, <strong>Monthly Overview</strong> and <strong>Date Range</strong>. Cost of goods, repair parts, commission and expenses are deducted once each. <span class="btn-pill">Export CSV</span> and <span class="btn-pill">Print Report</span> are available.</li>
    <li><strong>Employees:</strong> Add staff and technicians, set passwords and commission (% or fixed), and activate or deactivate accounts.</li>
  </ul>

  <!-- SECTION 12: SETTINGS & BACKUPS -->
  <div class="page-break"></div>
  <h1 class="sec-title">
    <span>12. Shop Settings, Backups and Print Preview (Admin only)</span>
    <span class="sec-tag">Administration</span>
  </h1>
  <table>
    <thead>
      <tr>
        <th style="width: 28%;">Settings tab</th>
        <th style="width: 72%;">What you can set</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Store Information</strong></td>
        <td>Shop name, address, phone numbers, WhatsApp number, email and bill footer.</td>
      </tr>
      <tr>
        <td><strong>Invoice Terms &amp; Conditions</strong></td>
        <td>Separate warranty terms for <em>Used Phone</em>, <em>Brand New Phone</em> and <em>Repair Service</em>.</td>
      </tr>
      <tr>
        <td><strong>WhatsApp Templates</strong></td>
        <td>Messages for repair ready, delivered and credit reminder.</td>
      </tr>
      <tr>
        <td><strong>User &amp; Tech Management</strong></td>
        <td>Login accounts, passwords and technician commission.</td>
      </tr>
      <tr>
        <td><strong>Database Backup &amp; Restore</strong></td>
        <td>See the size saved on disk, <span class="btn-pill">Sync Snapshot</span>, <span class="btn-pill btn-primary">Backup Now</span> (downloads a full <code>.json</code> backup) and <span class="btn-pill">Restore From File</span>.</td>
      </tr>
      <tr>
        <td><strong>User Manual (PDF)</strong></td>
        <td>View, print or download this manual at any time.</td>
      </tr>
    </tbody>
  </table>

  <div class="callout">
    <strong>Print preview:</strong> To avoid the Windows 11 <em>"This app doesn't support print preview"</em> message, pressing Print opens a preview window through Microsoft Edge or Chrome.
  </div>

  <div class="callout-warn">
    <strong>Technical support, maintenance or new features:</strong><br/>
    Contact <strong>DevLogic Labs</strong>:<br/>
    <strong>Hotline / WhatsApp:</strong> +94 72 327 0863 &nbsp;|&nbsp; <strong>Website:</strong> https://pasindu-portfolio-zeta.vercel.app/
  </div>

  <div class="footer-sign">
    <div style="display:flex;align-items:center;gap:10px;">
      <img src="${DEVLOGIC_LOGO_DATA_URL}" alt="DevLogic Labs" style="width:28px;height:28px;object-fit:contain;background:#0f172a;border-radius:6px;padding:3px;" />
      <div>
        <strong style="color:#0f172a;">DevLogic Labs</strong> — Official User Manual<br/>
        All rights reserved. Copying without permission is prohibited.
      </div>
    </div>
    <div style="text-align:right;">
      <strong>${shopName}</strong><br/>
      Generated date: ${generatedDate}
    </div>
  </div>

</body>
</html>`;
}
