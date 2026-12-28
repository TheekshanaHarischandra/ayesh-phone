import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Invoice } from '../../types/database';
import { useShop } from '../../context/ShopContext';
import { useAuth } from '../../context/AuthContext';
import { dataStore } from '../../lib/dataStore';
import { Printer, Share2, X, Loader2, ZoomIn, ZoomOut, RotateCcw, Download, CheckCircle2 } from 'lucide-react';
import { openWhatsAppChat } from '../../lib/whatsapp';
import { APPLE_LOGO_DATA_URL } from '../../lib/appleLogo';

interface PrintInvoiceModalProps {
  invoice: Invoice | null;
  isOpen: boolean;
  onClose: () => void;
}

// Calculate immediate fit scale based on window dimensions to eliminate any top banner cut-off
const calculateInitialFit = (): number => {
  if (typeof window === 'undefined') return 0.58;
  const modalH = window.innerHeight * 0.92;
  const availH = modalH - 58 - 28;
  const availW = Math.min(window.innerWidth * 0.95, 1024) - 32;
  const scaleH = availH / 1123;
  const scaleW = availW / 794;
  const fit = Math.min(scaleH, scaleW);
  return Math.max(0.35, Math.min(Math.round(fit * 100) / 100, 0.85));
};

export const PrintInvoiceModal: React.FC<PrintInvoiceModalProps> = ({
  invoice,
  isOpen,
  onClose,
}) => {
  const { settings, currency } = useShop();
  const { user } = useAuth();
  const [printLayout, setPrintLayout] = useState<'a4' | 'thermal'>('a4');
  const [previewScale, setPreviewScale] = useState<number>(calculateInitialFit);
  const [isPrinting, setIsPrinting] = useState<boolean>(false);
  const [isSavingPdf, setIsSavingPdf] = useState<boolean>(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const thermalIframeRef = useRef<HTMLIFrameElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Auto-fit invoice preview to screen height & width without vertical scrolling
  const calculateFitScale = () => {
    if (!containerRef.current) return calculateInitialFit();
    const padding = 16;
    const availH = containerRef.current.clientHeight - padding;
    const availW = containerRef.current.clientWidth - padding;
    if (availH <= 100 || availW <= 100) return calculateInitialFit();
    const a4W = 794;
    const a4H = 1123;
    const scaleH = availH / a4H;
    const scaleW = availW / a4W;
    const fit = Math.min(scaleH, scaleW);
    return Math.max(0.35, Math.min(Math.round(fit * 100) / 100, 0.85));
  };

  useEffect(() => {
    if (!isOpen) return;
    const updateScale = () => {
      const fit = calculateFitScale();
      setPreviewScale(fit);
    };
    updateScale();
    const timer = setTimeout(updateScale, 40);
    window.addEventListener('resize', updateScale);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', updateScale);
    };
  }, [isOpen, printLayout]);

  // Handle Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !invoice) return null;

  // Format Customer Name and Date for file saving as requested:
  // "invoice eka save weddi customer name eka saha date eka eka use karanna"
  const rawCustomer = invoice.customer_name?.trim() || 'Customer';
  const cleanCustomer = rawCustomer.replace(/[^a-zA-Z0-9_\u0D80-\u0DFF\-]/g, '_').replace(/_+/g, '_');
  const invDate = invoice.created_at ? new Date(invoice.created_at) : new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const dateFormatted = `${invDate.getFullYear()}-${pad(invDate.getMonth() + 1)}-${pad(invDate.getDate())}`;
  const cleanInvNo = (invoice.invoice_number || 'INV').replace(/[^a-zA-Z0-9_\-]/g, '_');
  const defaultPdfFilename = `Invoice_${cleanCustomer}_${dateFormatted}_${cleanInvNo}.pdf`;

  const billerName = invoice.created_by_name || user?.full_name || 'Staff';

  const formatDate = (dateStr?: string) => {
    try {
      const d = dateStr ? new Date(dateStr) : new Date();
      return d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    } catch {
      return dateStr || '';
    }
  };

  const formatMoney = (num: number) => {
    return Number(num || 0).toLocaleString('en-LK', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const formatAmountWithCurrency = (num: number) => {
    return `${currency} ${formatMoney(num)}`;
  };

  // Repair info resolution
  const repairId = (invoice as any).repair_id;
  const repair = repairId 
    ? dataStore.repairs.find((r) => r.id === repairId) 
    : (invoice.invoice_type === 'repair' 
        ? dataStore.repairs.find((r) => (r.phone_model && r.phone_model === invoice.phone_model) || (r.customer_name && r.customer_name === invoice.customer_name))
        : undefined);
  const isRepairInvoice = invoice.invoice_type === 'repair' || !!repair;
  const isPhoneInvoice = invoice.invoice_type === 'used_iphone' || invoice.invoice_type === 'new_iphone';
  // IMEI is mandatory on Used/New Phones and Repair bills; suppressed on Standard bills
  const showImei = isPhoneInvoice || isRepairInvoice;

  // Build items list
  const itemsToDisplay = invoice.items && invoice.items.length > 0
    ? invoice.items.map((it, idx) => ({
      name: it.description,
      qty: it.quantity,
      price: it.unit_price,
      total: it.total_price,
      imei: showImei ? (it.imei || (idx === 0 ? invoice.imei : undefined)) : undefined,
      warranty: it.warranty_period || (idx === 0 ? invoice.warranty_period : undefined),
    }))
    : [{
      name: invoice.phone_model || 'Mobile Device / Service',
      qty: 1,
      price: invoice.total_amount,
      total: invoice.total_amount,
      imei: showImei ? invoice.imei : undefined,
      warranty: invoice.warranty_period,
    }];

  // Financial calculations
  const totalAmount = invoice.total_amount;
  const amountPaid = invoice.amount_paid !== undefined ? invoice.amount_paid : (invoice.payment_method === 'credit' ? 0 : totalAmount);
  const isCredit = invoice.payment_method === 'credit' || (invoice.credit_amount !== undefined && invoice.credit_amount > 0);
  const balanceDue = isCredit
    ? (invoice.credit_amount || Math.max(0, totalAmount - amountPaid))
    : Math.max(0, totalAmount - amountPaid);
  const changeDue = invoice.change_due || (amountPaid > totalAmount ? amountPaid - totalAmount : 0);

  // Status calculation
  const paymentStatus = balanceDue <= 0 ? 'Paid' : amountPaid > 0 ? 'Partially paid' : 'Unpaid';

  // Resolve terms based on invoice type
  const resolveTerms = (): string[] => {
    if (invoice.terms_conditions && invoice.terms_conditions.trim()) {
      return invoice.terms_conditions.split(/\r?\n/).filter((l) => l.trim().length > 0);
    }
    let rawTc = '';
    if (invoice.invoice_type === 'new_iphone' && settings.new_iphone_tc) {
      rawTc = settings.new_iphone_tc;
    } else if (invoice.invoice_type === 'repair' && settings.repair_tc) {
      rawTc = settings.repair_tc;
    } else if (settings.used_iphone_tc) {
      rawTc = settings.used_iphone_tc;
    }

    if (rawTc.trim()) {
      return rawTc.split(/\r?\n/).filter((l) => l.trim().length > 0);
    }

    return [
      'Warranty covers manufacturing defects only. Not valid for physical, water or software damage.',
      'Please bring this invoice for any warranty claim. Enquiries: 077-5519411 / 071-5519411.',
      'Repaired items not collected within 30 days are not our responsibility.',
    ];
  };

  const termsList = resolveTerms();

  const repairDetails = isRepairInvoice ? {
    job_number: repair?.job_number,
    device: repair?.phone_model || invoice.phone_model || 'Mobile Device',
    imei: repair?.imei || invoice.imei || undefined,
    technician: repair?.technician_name || invoice.created_by_name || 'Technician',
    received: repair?.received_date || formatDate(invoice.created_at),
    delivered: repair?.delivered_date || formatDate(invoice.created_at),
    issue: repair?.problem_description || invoice.notes || 'Device Repair & Service',
  } : null;

  // Escape HTML helper
  const esc = (s?: string | number | null) => {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[c] || c));
  };

  // Generate pure HTML string using the user's template
  const generatePrintHtml = (isA4: boolean): string => {
    const shopName = settings.shop_name || 'Ahesh Mobile';
    const shopBranch = settings.shop_address?.split(',')[1]?.trim() || 'NOCHCHIYAGAMA';
    const shopTagline = 'YOUR TRUSTED APPLE PARTNER';
    const shopAddress = settings.shop_address || 'Puththalam Road, Nochchiyagama';
    const shopPhones = [settings.phone || '077-5519411', settings.phone_secondary || '071-5519411'].filter(Boolean);
    const shopEmail = settings.email || 'aheshnirasha.2315@gmail.com';
    const shopWebsite = settings.website || 'www.aheshmobile.lk';
    const shopThanks = settings.invoice_footer || 'THANKS FOR YOUR BUSINESS!';

    if (isA4) {
      const itemsHtml = itemsToDisplay.map((item, idx) => {
        const notesParts = [
          item.imei ? `IMEI: ${esc(item.imei)}` : '',
          item.warranty ? `Warranty: ${esc(item.warranty)}` : '',
        ].filter(Boolean);
        const notes = notesParts.join(' &middot; ');

        return `<tr>
          <td>${idx + 1}</td>
          <td>${esc(item.name)}${notes ? `<span class="sub">${notes}</span>` : ''}</td>
          <td class="num">${esc(item.qty)}</td>
          <td class="num">${formatMoney(item.price)}</td>
          <td class="num">${formatMoney(item.total)}</td>
        </tr>`;
      }).join('');

      const contactHtml = `${esc(shopAddress)}<br>Tel: ${shopPhones.map(esc).join(' &nbsp;|&nbsp; ')}<br>${[shopEmail, shopWebsite].filter(Boolean).map(esc).join(' &nbsp;|&nbsp; ')}`;

      const repairHtml = repairDetails ? `
        <div class="repair" id="repair">
          <h3>Repair details ${repairDetails.job_number ? `(Job #${esc(repairDetails.job_number)})` : ''}</h3>
          <div class="grid">
            <div><span class="lbl">Device:</span> <span>${esc(repairDetails.device)}</span></div>
            <div><span class="lbl">IMEI:</span> <span>${esc(repairDetails.imei || '—')}</span></div>
            <div><span class="lbl">Technician:</span> <span>${esc(repairDetails.technician)}</span></div>
            <div><span class="lbl">Received:</span> <span>${esc(repairDetails.received)}</span></div>
            <div><span class="lbl">Delivered:</span> <span>${esc(repairDetails.delivered)}</span></div>
            <div style="grid-column:1 / -1"><span class="lbl">Issue:</span> <span>${esc(repairDetails.issue)}</span></div>
          </div>
        </div>
      ` : `<div class="repair" id="repair" hidden></div>`;

      const discountHtml = invoice.discount > 0 ? `
        <div id="discountRow"><span>Discount</span><span>- ${formatMoney(invoice.discount)}</span></div>
      ` : `<div id="discountRow" hidden></div>`;

      const tradeInHtml = (invoice.exchange_device_valuation && invoice.exchange_device_valuation > 0) ? `
        <div id="tradeInRow"><span>Trade-In (${esc(invoice.exchange_device_model || 'Exchange')}):</span><span>- ${formatMoney(invoice.exchange_device_valuation)}</span></div>
      ` : '';

      const termsHtml = termsList.length > 0 ? `
        <div class="terms" id="terms">
          <strong>Terms &amp; Conditions</strong>
          <div id="termsBody">
            ${termsList.map((t) => `<div>&bull; ${esc(t)}</div>`).join('')}
          </div>
        </div>
      ` : `<div class="terms" id="terms" hidden></div>`;

      return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(`Invoice_${cleanCustomer}_${dateFormatted}_${cleanInvNo}`)}</title>
<style>
  :root { --ink:#1a1a1a; --muted:#666; --line:#d9d9d9; }
  * { box-sizing:border-box; }
  html, body { margin:0; padding:0; background:#fff; font-family:"Segoe UI", Arial, sans-serif; font-size:14px; color:var(--ink); height:100%; overflow:hidden; }
  
  .invoice {
    width:100%;
    max-width:794px;
    height:100%;
    min-height:100%;
    margin:0 auto;
    background:#fff;
    border:none;
    display:flex;
    flex-direction:column;
    justify-content:space-between;
    box-shadow:none;
  }

  .top {
    display:flex;
    justify-content:space-between;
    align-items:center;
    gap:16px;
    background:#000;
    color:#fff;
    padding:16px 32px;
    -webkit-print-color-adjust:exact;
    print-color-adjust:exact;
    flex-shrink:0;
  }
  .brand { display:flex; align-items:center; gap:16px; }
  .brand img { display:block; height:54px; width:auto; }
  .brand .name { font-size:26px; font-weight:700; line-height:1.1; letter-spacing:-.3px; color:#fff; }
  .brand .branch { font-size:12px; letter-spacing:.38em; text-transform:uppercase; margin-top:3px; font-weight:400; color:#cbd5e1; }
  .brand .tag { font-size:8.5px; letter-spacing:.32em; text-transform:uppercase; margin-top:4px; font-weight:300; color:#94a3b8; }
  .meta { text-align:right; flex-shrink:0; }
  .meta h2 { margin:0 0 4px; font-size:20px; letter-spacing:1px; color:#fff; }
  .meta p { margin:0; font-size:13px; line-height:1.6; color:#e2e8f0; }

  .inner {
    padding:20px 32px 24px;
    flex:1;
    display:flex;
    flex-direction:column;
    justify-content:space-between;
  }

  .main-content {
    flex:0 0 auto;
  }

  .contact { text-align:center; font-size:12.5px; line-height:1.7; padding-bottom:12px; border-bottom:1px solid var(--line); margin:0 0 14px 0; color:#334155; }

  .info { display:flex; justify-content:space-between; gap:16px; margin:14px 0; }
  .info h3 { margin:0 0 4px; font-size:12px; color:var(--muted); font-weight:600; text-transform:uppercase; }
  .info p { margin:0; line-height:1.5; font-size:13.5px; }

  table { width:100%; border-collapse:collapse; margin-top:8px; }
  th { text-align:left; background:#f1f1f1; font-weight:600; padding:8px; border-top:1px solid var(--ink); border-bottom:1px solid var(--ink); font-size:13px; }
  td { padding:8px; border-bottom:1px solid var(--line); vertical-align:top; font-size:13.5px; }
  .num { text-align:right; white-space:nowrap; }
  .sub { display:block; color:var(--muted); font-size:11.5px; margin-top:2px; }

  .repair { margin-top:14px; padding:10px 12px; border:1px dashed #aaa; background:#fafafa; }
  .repair h3 { margin:0 0 6px; font-size:13px; font-weight:bold; }
  .repair .grid { display:grid; grid-template-columns:1fr 1fr; gap:4px 24px; font-size:12.5px; }
  .repair .lbl { color:var(--muted); }

  .totals { margin:14px 0 0 auto; width:300px; font-size:13.5px; }
  .totals div { display:flex; justify-content:space-between; padding:3.5px 0; }
  .totals .grand { border-top:2px solid var(--ink); margin-top:4px; padding-top:6px; font-size:15px; font-weight:700; }
  .totals .balance { font-weight:700; }

  /* Fixed Bottom Footer Group (Terms, Signatures, Thanks bar) */
  .footer-bottom-group {
    margin-top:auto;
    padding-top:8px;
    flex-shrink:0;
  }

  .terms {
    margin-top:4px;
    padding-top:6px;
    border-top:1px solid var(--line);
    color:var(--muted);
    font-size:11px;
    line-height:1.45;
  }
  .terms strong { color:var(--ink); font-size:11.5px; display:block; margin-bottom:3px; }
  
  .sign { display:flex; justify-content:space-between; margin-top:46px; padding-bottom:4px; }
  .sign div { width:220px; border-top:1px solid var(--ink); padding-top:5px; text-align:center; font-size:11.5px; color:#333; font-weight:500; }

  .bottom {
    background:#000;
    color:#fff;
    text-align:center;
    font-weight:600;
    letter-spacing:1px;
    padding:14px 32px;
    -webkit-print-color-adjust:exact;
    print-color-adjust:exact;
    flex-shrink:0;
  }

  @media print {
    @page { size:A4 portrait; margin:8mm; }
    html, body { background:#fff; margin:0; padding:0; height:100%; }
    .invoice {
      border:none;
      max-width:none;
      width:100%;
      min-height:280mm;
      height:280mm;
      margin:0;
      box-shadow:none;
      display:flex;
      flex-direction:column;
      justify-content:space-between;
    }
    .top { padding:10px 24px; }
    .brand img { height:46px; }
    .brand .name { font-size:22px; }
    .inner {
      padding:12px 24px 16px;
      flex:1;
      display:flex;
      flex-direction:column;
      justify-content:space-between;
    }
    .contact { padding-bottom:8px; margin-bottom:8px; }
    .info { margin:8px 0; }
    td, th { padding:5px 8px; }
    .repair { margin-top:8px; }
    .totals { margin-top:8px; }
    .footer-bottom-group { margin-top:auto; padding-top:6px; }
    .terms { margin-top:4px; padding-top:4px; font-size:10px; line-height:1.4; }
    .sign { margin-top:40px; padding-bottom:3px; }
    .sign div { width:200px; border-top:1px solid var(--ink); padding-top:4px; font-size:11px; }
    .bottom { padding:10px 24px; }
    .totals, .repair, .sign, tr { break-inside:avoid; }
  }
</style>
</head>
<body>

<div class="invoice">
  <div class="top">
    <div class="brand">
      <img src="${APPLE_LOGO_DATA_URL}" onerror="this.onerror=null;this.src='/apple-logo.png'" alt="Apple" class="apple-logo" style="height:48px; width:auto; display:block; flex-shrink:0;" />
      <div>
        <div class="name">${esc(shopName)}</div>
        <div class="branch">${esc(shopBranch)}</div>
        <div class="tag">${esc(shopTagline)}</div>
      </div>
    </div>
    <div class="meta">
      <h2>INVOICE</h2>
      <p>Invoice No: <span>${esc(invoice.invoice_number)}</span><br>
         Date: <span>${esc(formatDate(invoice.created_at))}</span><br>
         Cashier: <span>${esc(billerName)}</span></p>
    </div>
  </div>

  <div class="inner">
    <div class="main-content">
      <p class="contact" id="contact">${contactHtml}</p>

      <div class="info">
        <div>
          <h3>Bill to</h3>
          <p><strong>${esc(invoice.customer_name || 'Walk-in Customer')}</strong><br><span>${esc(invoice.customer_phone || '')}</span></p>
        </div>
        <div>
          <h3>Payment</h3>
          <p>Method: <span>${esc(invoice.payment_method ? invoice.payment_method.toUpperCase() : 'CASH')}</span><br>Status: <span>${esc(paymentStatus)}</span></p>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th style="width:34px">#</th>
            <th>Item</th>
            <th class="num">Qty</th>
            <th class="num">Unit Price</th>
            <th class="num">Amount</th>
          </tr>
        </thead>
        <tbody id="items">
          ${itemsHtml}
        </tbody>
      </table>

      ${repairHtml}

      <div class="totals">
        <div><span>Subtotal</span><span>${formatMoney(invoice.subtotal)}</span></div>
        ${discountHtml}
        ${tradeInHtml}
        <div class="grand"><span>Total (${esc(currency)})</span><span>${formatMoney(totalAmount)}</span></div>
        <div><span>Paid</span><span>${formatMoney(amountPaid)}</span></div>
        <div class="balance"><span>Balance due</span><span>${formatMoney(balanceDue)}</span></div>
      </div>
    </div>

    <div class="footer-bottom-group">
      ${termsHtml}

      <div class="sign">
        <div>Customer Signature &amp; Date</div>
        <div>Authorized Signature &amp; Seal</div>
      </div>
    </div>
  </div>

  <div class="bottom" id="thanks">${esc(shopThanks)}</div>
</div>

</body>
</html>`;
    } else {
      // 80mm Thermal Receipt Layout HTML
      const itemsThermalHtml = itemsToDisplay.map((item) => `
        <div style="margin-bottom: 6px;">
          <div style="font-weight: bold; font-size: 11px;">${esc(item.name)}</div>
          ${item.imei ? `<div style="font-size: 10px; color: #444;">IMEI: ${esc(item.imei)}</div>` : ''}
          <div style="display: flex; justify-content: space-between; font-size: 10px;">
            <span>${item.qty} x ${formatAmountWithCurrency(item.price)}</span>
            <span style="font-weight: bold;">${formatAmountWithCurrency(item.total)}</span>
          </div>
        </div>
      `).join('');

      return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Receipt - ${esc(invoice.invoice_number)}</title>
  <style>
    @page { margin: 0; size: 80mm auto; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { margin: 0; padding: 10px 14px; font-family: 'Courier New', Courier, monospace; font-size: 11px; color: #000000; width: 76mm; background: #ffffff; }
    .text-center { text-align: center; }
    .border-b { border-bottom: 1px dashed #000000; padding-bottom: 8px; margin-bottom: 8px; }
    .row { display: flex; justify-content: space-between; margin-bottom: 3px; font-size: 11px; }
    .bold { font-weight: bold; }
  </style>
</head>
<body>
  <div class="text-center border-b">
    <div class="bold" style="font-size: 14px; text-transform: uppercase;">${esc(shopName)}</div>
    <div style="font-size: 10px; margin-top: 2px;">${esc(shopAddress)}</div>
    <div style="font-size: 10px;">Tel: ${shopPhones.map(esc).join(' / ')}</div>
    <div style="margin-top: 4px; font-weight: bold; font-size: 11px; border: 1px solid #000; display: inline-block; padding: 1px 6px;">
      OFFICIAL SALES RECEIPT
    </div>
  </div>

  <div class="border-b">
    <div class="row"><span>INV NO:</span><span class="bold">${esc(invoice.invoice_number)}</span></div>
    <div class="row"><span>DATE:</span><span>${new Date(invoice.created_at).toLocaleString()}</span></div>
    <div class="row"><span>BILLED BY:</span><span>${esc(billerName)}</span></div>
    ${invoice.customer_name ? `<div class="row"><span>CUSTOMER:</span><span class="bold">${esc(invoice.customer_name)}</span></div>` : ''}
    ${invoice.customer_phone ? `<div class="row"><span>PHONE:</span><span>${esc(invoice.customer_phone)}</span></div>` : ''}
  </div>

  ${repairDetails ? `
  <div class="border-b" style="font-size: 10px;">
    <div class="bold" style="margin-bottom: 2px;">REPAIR DETAILS:</div>
    <div class="row"><span>DEVICE:</span><span class="bold">${esc(repairDetails.device)}</span></div>
    ${repairDetails.imei ? `<div class="row"><span>IMEI:</span><span class="bold">${esc(repairDetails.imei)}</span></div>` : ''}
    <div class="row"><span>ISSUE:</span><span>${esc(repairDetails.issue)}</span></div>
  </div>
  ` : ''}

  <div class="border-b">
    <div class="bold" style="margin-bottom: 6px; font-size: 10px;">ITEMS:</div>
    ${itemsThermalHtml}
  </div>

  <div class="border-b">
    <div class="row"><span>Subtotal:</span><span>${formatAmountWithCurrency(invoice.subtotal)}</span></div>
    ${invoice.discount > 0 ? `<div class="row"><span>Discount:</span><span>-${formatAmountWithCurrency(invoice.discount)}</span></div>` : ''}
    ${(invoice.exchange_device_valuation && invoice.exchange_device_valuation > 0) ? `<div class="row"><span>Trade-In (${esc(invoice.exchange_device_model || 'Exchange')}):</span><span>-${formatAmountWithCurrency(invoice.exchange_device_valuation)}</span></div>` : ''}
    <div class="row bold" style="font-size: 13px; border-top: 1px solid #000; padding-top: 4px;">
      <span>TOTAL:</span><span>${formatAmountWithCurrency(totalAmount)}</span>
    </div>
    <div class="row" style="margin-top: 4px;"><span>Pay Mode:</span><span class="bold" style="text-transform: uppercase;">${esc(invoice.payment_method)}</span></div>
    <div class="row"><span>Paid:</span><span class="bold">${formatAmountWithCurrency(amountPaid)}</span></div>
    ${balanceDue > 0 ? `<div class="row bold" style="color: #000; border-top: 1px solid #000; padding-top: 3px;"><span>CREDIT DUE:</span><span>${formatAmountWithCurrency(balanceDue)}</span></div>` : ''}
    ${changeDue > 0 ? `<div class="row"><span>Change:</span><span>${formatAmountWithCurrency(changeDue)}</span></div>` : ''}
  </div>

  <div class="text-center" style="font-size: 10px; margin-top: 6px;">
    <div class="bold">${esc(shopThanks)}</div>
    <div style="font-size: 9px; color: #444; margin-top: 2px;">${esc(shopWebsite)}</div>
  </div>
</body>
</html>`;
    }
  };

  // Pre-generate HTML for both A4 and 80mm thermal receipts
  const a4Html = generatePrintHtml(true);
  const thermalHtml = generatePrintHtml(false);

  // Print via isolated iframe to preserve the main application window and CSS styles
  const printViaIframe = (html: string): Promise<boolean> => {
    return new Promise((resolve) => {
      try {
        const iframe = document.createElement('iframe');
        iframe.setAttribute('style', 'position:fixed;left:-9999px;top:-9999px;width:320px;height:600px;border:0;visibility:hidden;pointer-events:none;');
        document.body.appendChild(iframe);

        const frameDoc = iframe.contentDocument || iframe.contentWindow?.document;
        if (!frameDoc || !iframe.contentWindow) {
          try { document.body.removeChild(iframe); } catch {}
          return resolve(false);
        }

        frameDoc.open();
        frameDoc.write(html);
        frameDoc.close();

        setTimeout(() => {
          try {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
            resolve(true);
          } catch (err) {
            console.warn('Iframe print call error:', err);
            resolve(false);
          } finally {
            setTimeout(() => {
              try {
                if (document.body.contains(iframe)) {
                  document.body.removeChild(iframe);
                }
              } catch {}
            }, 3000);
          }
        }, 300);
      } catch (err) {
        console.warn('printViaIframe exception:', err);
        resolve(false);
      }
    });
  };

  // Save Invoice directly as PDF with Customer Name and Date
  const handleSavePdf = async () => {
    if (isSavingPdf) return;
    setIsSavingPdf(true);
    setSaveNotice(null);

    try {
      if (window.electronAPI?.saveInvoicePdf) {
        const res = await window.electronAPI.saveInvoicePdf({
          html: a4Html,
          defaultName: defaultPdfFilename,
        });
        if (res.success) {
          const savedBase = res.path ? res.path.split(/[\\/]/).pop() : defaultPdfFilename;
          setSaveNotice(`Saved as: ${savedBase}`);
          setTimeout(() => setSaveNotice(null), 5000);
        } else if (res.error && !res.error.toLowerCase().includes('cancel')) {
          setSaveNotice(`⚠️ ${res.error}`);
          setTimeout(() => setSaveNotice(null), 4000);
        }
      } else {
        // Web browser mode fallback: set title and trigger print/save as PDF
        const prevTitle = document.title;
        document.title = defaultPdfFilename.replace('.pdf', '');
        window.print();
        setTimeout(() => {
          document.title = prevTitle;
        }, 1500);
      }
    } catch (err: any) {
      console.error('Save PDF error:', err);
      setSaveNotice('⚠️ Failed to save PDF');
      setTimeout(() => setSaveNotice(null), 3000);
    } finally {
      setIsSavingPdf(false);
    }
  };

  // Print execution: Launches live visual print in default browser or direct in-DOM print
  const executePrint = async (mode: 'preview' | 'direct' = 'preview') => {
    if (isPrinting) return;
    setIsPrinting(true);

    const unfreezeTimer = setTimeout(() => {
      setIsPrinting(false);
    }, 2500);

    try {
      const isA4 = printLayout === 'a4';
      const html = isA4 ? a4Html : thermalHtml;
      let printed = false;

      // In Electron: Open directly in Chrome/Edge via shell.openPath with pre-configured customer title
      if (mode === 'preview' && window.electronAPI?.printHtml) {
        try {
          printed = await window.electronAPI.printHtml({
            html,
            openInBrowser: true,
            defaultName: defaultPdfFilename.replace('.pdf', ''),
          });
        } catch (ipcErr) {
          console.warn('electronAPI.printHtml openInBrowser error, falling back to direct iframe:', ipcErr);
        }
      }

      // Direct System Print or fallback for non-Electron / thermal receipt
      if (!printed) {
        const targetIframe = isA4 ? iframeRef.current : thermalIframeRef.current;
        if (targetIframe?.contentWindow) {
          try {
            targetIframe.contentWindow.focus();
            targetIframe.contentWindow.print();
            printed = true;
          } catch (iframeErr) {
            console.warn('Target iframe print call error:', iframeErr);
          }
        }
      }

      // Fallback 1: Dynamic iframe injection
      if (!printed) {
        try {
          const success = await printViaIframe(html);
          if (success) printed = true;
        } catch (err) {
          console.warn('printViaIframe fallback error:', err);
        }
      }

      // Fallback 2: Direct browser print
      if (!printed) {
        window.print();
      }
    } catch (err) {
      console.error('Print execution failed:', err);
      window.print();
    } finally {
      clearTimeout(unfreezeTimer);
      setIsPrinting(false);
    }
  };

  const handleWhatsAppSend = () => {
    if (!invoice.customer_phone) return;
    const shopName = settings.shop_name || 'Ahesh Mobile';
    const msg = `🧾 *${shopName}* - Official Sales Receipt\nInvoice No: ${invoice.invoice_number}\nDate: ${new Date(invoice.created_at).toLocaleDateString()}\nCustomer: ${invoice.customer_name || 'Valued Customer'}\nTotal Amount: ${currency} ${invoice.total_amount.toLocaleString()}\nPayment Method: ${invoice.payment_method.toUpperCase()}\n\nThank you for choosing ${shopName}!`;
    openWhatsAppChat(invoice.customer_phone, msg);
  };

  // Screen preview of the Thermal document
  const renderThermalPreview = () => (
    <div
      className="w-[80mm] bg-white text-black p-4 font-mono text-xs shadow-2xl rounded-sm shrink-0"
      style={{ fontFamily: "'Courier New', Courier, monospace" }}
    >
      <div className="text-center pb-2 border-b border-dashed border-black">
        <h1 className="font-bold text-sm tracking-wide uppercase">
          {settings.shop_name || 'Ahesh Mobile'}
        </h1>
        <p className="text-[10px] text-gray-700 mt-0.5">
          {settings.shop_address || 'Puththalam Road, Nochchiyagama'}
        </p>
        <p className="text-[10px] text-gray-700">
          Tel: {settings.phone || '077-5519411'} {settings.phone_secondary ? `/ ${settings.phone_secondary}` : ''}
        </p>
        <div className="mt-2 text-[10px] font-bold border border-black inline-block px-1.5 py-0.5">
          OFFICIAL SALES RECEIPT
        </div>
      </div>

      <div className="py-2 border-b border-dashed border-black space-y-0.5 text-[10px]">
        <div className="flex justify-between">
          <span>INV NO:</span>
          <span className="font-bold">{invoice.invoice_number}</span>
        </div>
        <div className="flex justify-between">
          <span>DATE:</span>
          <span>{formatDate(invoice.created_at)}</span>
        </div>
        <div className="flex justify-between">
          <span>BILLED BY:</span>
          <span>{billerName}</span>
        </div>
        {invoice.customer_name && (
          <div className="flex justify-between">
            <span>CUSTOMER:</span>
            <span className="font-bold">{invoice.customer_name}</span>
          </div>
        )}
        {invoice.customer_phone && (
          <div className="flex justify-between">
            <span>PHONE:</span>
            <span>{invoice.customer_phone}</span>
          </div>
        )}
        {repairDetails && (
          <div className="pt-1 mt-1 border-t border-dashed border-black/40 text-[10px]">
            <div className="font-bold">REPAIR DETAILS {repairDetails.job_number ? `(JOB #${repairDetails.job_number})` : ''}:</div>
            <div className="flex justify-between"><span>Device:</span><span className="font-bold">{repairDetails.device}</span></div>
            {repairDetails.imei && <div className="flex justify-between"><span>IMEI:</span><span>{repairDetails.imei}</span></div>}
            <div className="flex justify-between"><span>Issue:</span><span>{repairDetails.issue}</span></div>
          </div>
        )}
      </div>

      <div className="py-2 border-b border-dashed border-black space-y-1.5">
        <div className="font-bold text-[10px]">ITEMS:</div>
        {itemsToDisplay.map((item, idx) => (
          <div key={idx} className="text-[10px]">
            <div className="font-bold">{item.name}</div>
            {item.imei && <div className="text-[9px] text-gray-600">IMEI: {item.imei}</div>}
            <div className="flex justify-between text-gray-800">
              <span>{item.qty} x ${formatAmountWithCurrency(item.price)}</span>
              <span className="font-bold">{formatAmountWithCurrency(item.total)}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="py-2 border-b border-dashed border-black space-y-0.5 text-[11px]">
        <div className="flex justify-between">
          <span>Subtotal:</span>
          <span>{formatAmountWithCurrency(invoice.subtotal)}</span>
        </div>
        {invoice.discount > 0 && (
          <div className="flex justify-between">
            <span>Discount:</span>
            <span>-{formatAmountWithCurrency(invoice.discount)}</span>
          </div>
        )}
        {(invoice.exchange_device_valuation && invoice.exchange_device_valuation > 0) && (
          <div className="flex justify-between">
            <span>Trade-In ({invoice.exchange_device_model || 'Device'}):</span>
            <span>-{formatAmountWithCurrency(invoice.exchange_device_valuation)}</span>
          </div>
        )}
        <div className="flex justify-between font-bold text-xs pt-1 border-t border-black">
          <span>TOTAL:</span>
          <span>{formatAmountWithCurrency(totalAmount)}</span>
        </div>
        <div className="flex justify-between text-[10px] pt-1">
          <span>Pay Mode:</span>
          <span className="font-bold uppercase">{invoice.payment_method}</span>
        </div>
        <div className="flex justify-between text-[10px]">
          <span>Paid:</span>
          <span className="font-bold">{formatAmountWithCurrency(amountPaid)}</span>
        </div>
        {balanceDue > 0 && (
          <div className="flex justify-between text-[10px] font-bold border-t border-black pt-0.5">
            <span>CREDIT DUE:</span>
            <span>{formatAmountWithCurrency(balanceDue)}</span>
          </div>
        )}
        {changeDue > 0 && (
          <div className="flex justify-between text-[10px]">
            <span>Change:</span>
            <span>{formatAmountWithCurrency(changeDue)}</span>
          </div>
        )}
      </div>

      <div className="text-center pt-2 text-[10px]">
        <p className="font-bold">{settings.invoice_footer || 'THANKS FOR YOUR BUSINESS!'}</p>
        <p className="text-[8px] text-gray-600 mt-0.5">{settings.website || 'www.aheshmobile.lk'}</p>
      </div>
    </div>
  );

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-2 sm:p-4 bg-slate-950/85 animate-in fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl max-w-5xl w-full h-[92vh] max-h-[92vh] flex flex-col min-h-0 overflow-hidden text-slate-100 modal-animate">
        {/* Simplified, Clean Top Controls Toolbar */}
        <div className="flex-none flex items-center justify-between px-5 py-3 border-b border-slate-800 bg-slate-950 select-none">
          {/* Left: Invoice Title & Format Toggle */}
          <div className="flex items-center gap-3">
            <h3 className="font-bold text-sm sm:text-base text-white flex items-center gap-2">
              <Printer className="w-4 h-4 sm:w-5 sm:h-5 text-brand-400" />
              <span className="hidden sm:inline">Invoice:</span>
              <span className="font-mono text-brand-400 text-xs sm:text-sm">{invoice.invoice_number}</span>
            </h3>

            {/* Zoom Controls for A4 Preview */}
            {printLayout === 'a4' && (
              <div className="flex items-center gap-1 bg-slate-800 px-2 py-1 rounded-lg border border-slate-700 text-xs text-slate-300">
                <button
                  type="button"
                  onClick={() => setPreviewScale((s) => Math.max(0.5, Math.round((s - 0.1) * 10) / 10))}
                  className="p-1 hover:bg-slate-700 rounded text-slate-300 hover:text-white transition-colors cursor-pointer"
                  title="Zoom Out (-)"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="w-12 text-center font-mono font-bold text-[11px] text-white">
                  {Math.round(previewScale * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewScale((s) => Math.min(1.5, Math.round((s + 0.1) * 10) / 10))}
                  className="p-1 hover:bg-slate-700 rounded text-slate-300 hover:text-white transition-colors cursor-pointer"
                  title="Zoom In (+)"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewScale(calculateFitScale())}
                  className="px-1.5 py-0.5 hover:bg-slate-700 rounded text-slate-300 hover:text-white transition-colors cursor-pointer text-[10px] font-bold ml-0.5"
                  title="Fit to Screen"
                >
                  Fit
                </button>
              </div>
            )}

            {/* Layout Switcher */}
            <div className="flex items-center bg-slate-800 p-0.5 rounded-lg border border-slate-700">
              <button
                type="button"
                onClick={() => setPrintLayout('a4')}
                className={`px-3 py-1 rounded text-xs font-semibold transition-all cursor-pointer ${
                  printLayout === 'a4'
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                A4 Official
              </button>
              <button
                type="button"
                onClick={() => setPrintLayout('thermal')}
                className={`px-3 py-1 rounded text-xs font-semibold transition-all cursor-pointer ${
                  printLayout === 'thermal'
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                80mm Thermal
              </button>
            </div>
          </div>

          {/* Right Controls: Status Notification, WhatsApp, Save as PDF, Print Invoice, Close */}
          <div className="flex items-center gap-2 sm:gap-3">
            {saveNotice && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 rounded-xl text-xs font-bold animate-in fade-in">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="truncate max-w-[220px]">{saveNotice}</span>
              </div>
            )}

            {invoice.customer_phone && (
              <button
                type="button"
                onClick={handleWhatsAppSend}
                className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 text-xs font-semibold transition-colors cursor-pointer"
                title="Send bill details via WhatsApp"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </button>
            )}

            {/* Dedicated Save as PDF Button with Customer Name and Date */}
            <button
              type="button"
              disabled={isSavingPdf || isPrinting}
              onClick={handleSavePdf}
              className="flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold shadow-md shadow-indigo-600/30 transition-all active:scale-95 cursor-pointer"
              title={`Save invoice as PDF (${defaultPdfFilename})`}
            >
              {isSavingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin text-white" /> : <Download className="w-3.5 h-3.5" />}
              <span>Save as PDF</span>
            </button>

            {/* Primary Print Button */}
            <button
              type="button"
              disabled={isPrinting || isSavingPdf}
              onClick={() => executePrint('preview')}
              className="flex items-center gap-2 px-4 sm:px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black shadow-lg shadow-emerald-600/30 transition-all active:scale-95 cursor-pointer"
              title="Print Invoice with live preview"
            >
              {isPrinting ? <Loader2 className="w-4 h-4 animate-spin text-white" /> : <Printer className="w-4 h-4" />}
              <span>Print Invoice</span>
            </button>

            {/* Close Button */}
            <div className="border-l border-slate-800 pl-2">
              <button
                type="button"
                onClick={onClose}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-colors text-xs font-bold cursor-pointer"
                title="Close Window (Esc)"
              >
                <X className="w-4 h-4" />
                <span>Close</span>
              </button>
            </div>
          </div>
        </div>

        {/* Paper Preview Area - 100% Fit to Display Screen with ZERO vertical scroll */}
        <div 
          ref={containerRef}
          className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-2 sm:p-3 bg-slate-950/70 flex flex-col items-center select-none"
        >
          {printLayout === 'a4' ? (
            <div
              className="shadow-2xl rounded-lg overflow-hidden border border-slate-700 bg-white shrink-0 my-auto transition-all duration-100"
              style={{
                width: `${Math.round(794 * previewScale)}px`,
                height: `${Math.round(1123 * previewScale)}px`,
                position: 'relative',
              }}
            >
              <iframe
                ref={iframeRef}
                srcDoc={a4Html}
                title={`Invoice ${invoice.invoice_number}`}
                className="bg-white border-0 pointer-events-auto"
                style={{
                  width: '794px',
                  height: '1123px',
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  transform: `scale(${previewScale})`,
                  transformOrigin: '0 0',
                  display: 'block',
                }}
              />
            </div>
          ) : (
            <div className="overflow-y-auto max-h-full my-auto">
              {renderThermalPreview()}
            </div>
          )}

          {/* Dedicated offscreen iframe for instant 80mm thermal receipt printing */}
          <iframe
            ref={thermalIframeRef}
            srcDoc={thermalHtml}
            title={`Receipt ${invoice.invoice_number}`}
            style={{
              position: 'fixed',
              left: '-9999px',
              top: '-9999px',
              width: '80mm',
              height: '300mm',
              border: 0,
              visibility: 'hidden',
              pointerEvents: 'none',
            }}
          />
        </div>
      </div>
    </div>,
    document.body
  );
};