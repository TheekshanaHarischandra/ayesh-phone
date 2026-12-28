import React, { useState, useEffect, useRef } from 'react';
import { Repair } from '../../types/database';
import { useShop } from '../../context/ShopContext';
import { useAuth } from '../../context/AuthContext';
import { 
  Printer, Share2, Wrench, Download, CheckCircle2, 
  X, AlertTriangle, Smartphone, Calendar, User, Phone, Shield
} from 'lucide-react';
import { openWhatsAppChat } from '../../lib/whatsapp';

interface PrintRepairIntakeModalProps {
  repair: Repair | null;
  isOpen: boolean;
  onClose: () => void;
  autoPrint?: boolean;
}

// Generate pure, self-contained printable HTML for the Repair Intake Claim Slip (A4 / Half A4)
export const generateIntakeHtml = (
  repair: Repair,
  settings: ReturnType<typeof useShop>['settings'],
  currency: string,
  layout: 'a4' | 'thermal' = 'a4'
): string => {
  const shopName = settings.shop_name || 'Ahesh Mobile';
  const shopAddress = settings.shop_address || 'Puththalam Road, Nochchiyagama';
  const shopHotline = settings.phone || '077-5519411';
  const shopWhatsapp = settings.whatsapp_number || settings.phone_secondary || '071-5519411';

  const esc = (s?: string | number | null) => {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[c] || c));
  };

  const formatDate = (dateStr?: string) => {
    try {
      const d = dateStr ? new Date(dateStr) : new Date();
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
    } catch {
      return dateStr || '';
    }
  };

  const formatMoney = (n: number) => {
    return Number(n || 0).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const estPrice = repair.estimated_price || repair.actual_price || 0;
  const advance = repair.advance_paid || 0;
  const balanceDue = Math.max(0, estPrice - advance);

  if (layout === 'thermal') {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Repair_Ticket_${esc(repair.job_number)}</title>
  <style>
    @page { size: 80mm auto; margin: 3mm 4mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body {
      margin: 0;
      padding: 0;
      font-family: 'Courier New', Courier, monospace;
      font-size: 11px;
      color: #000000;
      background: #ffffff;
      line-height: 1.35;
      width: 72mm;
    }
    .center { text-align: center; }
    .bold { font-weight: bold; }
    .divider { border-top: 1px dashed #000000; margin: 6px 0; }
    .double-divider { border-top: 2px solid #000000; margin: 6px 0; }
    .row { display: flex; justify-content: space-between; margin-bottom: 2px; }
    .box { border: 1.5px solid #000000; padding: 4px; margin: 6px 0; text-align: center; }
    .claim-notice {
      border: 1.5px solid #000000;
      padding: 6px 4px;
      margin: 6px 0;
      text-align: center;
      font-size: 10px;
      font-weight: bold;
    }
  </style>
</head>
<body>
  <div class="center">
    <div style="font-size: 15px; font-weight: bold; letter-spacing: 0.5px;">${esc(shopName)}</div>
    <div style="font-size: 10px;">${esc(shopAddress)}</div>
    <div style="font-size: 10px;">Tel: ${esc(shopHotline)} | WhatsApp: ${esc(shopWhatsapp)}</div>
  </div>

  <div class="double-divider"></div>

  <div class="center">
    <div style="font-size: 12px; font-weight: bold; text-transform: uppercase;">REPAIR INTAKE RECEIPT</div>
    <div style="font-size: 10px;">(Customer Copy)</div>
  </div>

  <div class="box">
    <div style="font-size: 10px; font-weight: bold;">JOB CLAIM NUMBER</div>
    <div style="font-size: 16px; font-weight: 900; letter-spacing: 1px;">${esc(repair.job_number)}</div>
    <div style="font-size: 9.5px;">Date: ${formatDate(repair.received_date || repair.created_at)}</div>
  </div>

  <div class="claim-notice">
    ⚠️ IMPORTANT NOTICE:<br>
    You must bring this receipt when collecting your phone.<br>
    (MUST present this ticket when collecting device)
  </div>

  <div class="divider"></div>

  <div class="row"><span class="bold">Customer:</span><span>${esc(repair.customer_name)}</span></div>
  <div class="row"><span class="bold">Phone:</span><span>${esc(repair.customer_phone)}</span></div>
  <div class="divider"></div>

  <div class="row"><span class="bold">Device:</span><span>${esc(repair.phone_model)}</span></div>
  <div class="row"><span class="bold">IMEI:</span><span>${esc(repair.imei || 'N/A')}</span></div>
  <div class="row"><span class="bold">Passcode:</span><span>${esc(repair.passcode || 'None')}</span></div>
  <div class="divider"></div>

  <div><span class="bold">Reported Fault:</span></div>
  <div style="font-size: 10.5px; padding: 2px 0 4px 0;">${esc(repair.problem_description)}</div>

  <div class="divider"></div>

  <div class="row"><span>Estimated Cost:</span><span class="bold">${currency} ${formatMoney(estPrice)}</span></div>
  <div class="row" style="font-size: 12px;"><span class="bold">Advance Paid:</span><span class="bold" style="border-bottom: 1px solid #000;">${currency} ${formatMoney(advance)}</span></div>
  <div class="row" style="font-size: 12px; font-weight: bold;"><span>Balance Due:</span><span>${currency} ${formatMoney(balanceDue)}</span></div>

  ${repair.expected_delivery_date ? `
    <div class="divider"></div>
    <div class="row"><span class="bold">Ready On:</span><span>${formatDate(repair.expected_delivery_date)}</span></div>
  ` : ''}

  <div class="divider"></div>

  <div style="font-size: 8.5px; text-align: justify; line-height: 1.25; margin-top: 4px;">
    • The shop is not responsible for items not collected within 30 days.<br>
    • Items not collected within 30 days are not shop's responsibility.<br>
    • Replaced parts carry a warranty of ${repair.warranty_days || 30} days upon delivery.
  </div>

  <div style="margin-top: 18px; display: flex; justify-content: space-between; font-size: 9.5px;">
    <div class="center" style="width: 45%; border-top: 1px dotted #000; padding-top: 3px;">Customer Sign</div>
    <div class="center" style="width: 45%; border-top: 1px dotted #000; padding-top: 3px;">Authorized Shop</div>
  </div>

  <div class="center" style="margin-top: 12px; font-size: 9px;">
    *** Thank you for trusting Ahesh Mobile! ***
  </div>
</body>
</html>`;
  }

  // A4 / Half-Page Clean Document Layout
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Repair_Ticket_${esc(repair.job_number)}_${esc(repair.customer_name)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm 14mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body {
      margin: 0;
      padding: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      font-size: 13px;
      color: #0f172a;
      background: #ffffff;
      line-height: 1.45;
    }
    .container {
      width: 100%;
      max-width: 794px;
      margin: 0 auto;
      padding: 10px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 12px;
      margin-bottom: 16px;
    }
    .brand-title {
      font-size: 24px;
      font-weight: 900;
      letter-spacing: -0.5px;
      color: #0f172a;
    }
    .brand-sub {
      font-size: 11px;
      font-weight: 600;
      color: #d97706;
      text-transform: uppercase;
      letter-spacing: 1px;
      margin-top: 1px;
    }
    .job-badge {
      text-align: right;
    }
    .job-number-box {
      display: inline-block;
      background: #fffbeb;
      border: 2px solid #d97706;
      border-radius: 8px;
      padding: 6px 14px;
      text-align: center;
    }
    .job-number-title {
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      color: #b45309;
      letter-spacing: 0.5px;
    }
    .job-number-val {
      font-family: ui-monospace, monospace;
      font-size: 18px;
      font-weight: 900;
      color: #78350f;
      letter-spacing: 1px;
    }
    .claim-alert {
      background: #fef2f2;
      border: 1.5px solid #f87171;
      border-radius: 8px;
      padding: 10px 14px;
      margin-bottom: 16px;
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .claim-alert-icon {
      font-size: 22px;
      line-height: 1;
    }
    .claim-alert-text {
      font-size: 12px;
      font-weight: 700;
      color: #991b1b;
      line-height: 1.4;
    }
    .card-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin-bottom: 16px;
    }
    .card {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 12px 14px;
      background: #f8fafc;
    }
    .card-title {
      font-size: 10.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #475569;
      border-bottom: 1px solid #cbd5e1;
      padding-bottom: 4px;
      margin-bottom: 8px;
    }
    .data-row {
      display: flex;
      justify-content: space-between;
      margin-bottom: 5px;
      font-size: 12px;
    }
    .data-label { color: #64748b; font-weight: 500; }
    .data-val { color: #0f172a; font-weight: 700; text-align: right; }
    .financial-box {
      border: 2px solid #0f172a;
      border-radius: 8px;
      padding: 12px 16px;
      margin-bottom: 16px;
      background: #ffffff;
    }
    .financial-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 5px 0;
      font-size: 13px;
    }
    .financial-row.highlight {
      border-top: 1.5px solid #e2e8f0;
      margin-top: 4px;
      padding-top: 8px;
      font-size: 15px;
      font-weight: 900;
      color: #0f172a;
    }
    .terms {
      font-size: 10.5px;
      color: #475569;
      line-height: 1.4;
      border: 1px dashed #cbd5e1;
      border-radius: 6px;
      padding: 10px 12px;
      margin-bottom: 24px;
      background: #fafafa;
    }
    .signatures {
      display: flex;
      justify-content: space-between;
      margin-top: 30px;
      padding-top: 10px;
    }
    .sig-block {
      width: 42%;
      text-align: center;
      border-top: 1px solid #94a3b8;
      padding-top: 6px;
      font-size: 11px;
      font-weight: 600;
      color: #334155;
    }
  </style>
</head>
<body>
  <div class="container">
    <!-- Header -->
    <div class="header">
      <div>
        <div class="brand-title">${esc(shopName)}</div>
        <div class="brand-sub">Professional Phone Repair &amp; Service Care</div>
        <div style="font-size: 11.5px; color: #475569; margin-top: 4px;">
          ${esc(shopAddress)}<br>
          Hotline: <strong>${esc(shopHotline)}</strong> &nbsp;|&nbsp; WhatsApp: <strong>${esc(shopWhatsapp)}</strong>
        </div>
      </div>
      <div class="job-badge">
        <div class="job-number-box">
          <div class="job-number-title">Job Claim Ticket</div>
          <div class="job-number-val">${esc(repair.job_number)}</div>
        </div>
        <div style="font-size: 11px; color: #64748b; margin-top: 5px;">
          Date: <strong>${formatDate(repair.received_date || repair.created_at)}</strong>
        </div>
      </div>
    </div>

    <!-- Prominent Customer Claim Notice -->
    <div class="claim-alert">
      <div class="claim-alert-icon">⚠️</div>
      <div class="claim-alert-text">
        <strong>IMPORTANT CUSTOMER CLAIM NOTICE:</strong><br>
        You must bring this receipt when collecting your phone. It will be checked and handed over using Job Number (${esc(repair.job_number)}).<br>
        <em>(Please retain and present this original ticket to collect your device.)</em>
      </div>
    </div>

    <!-- Customer & Device Grid -->
    <div class="card-grid">
      <!-- Customer Card -->
      <div class="card">
        <div class="card-title">Customer Information</div>
        <div class="data-row">
          <span class="data-label">Customer Name:</span>
          <span class="data-val">${esc(repair.customer_name)}</span>
        </div>
        <div class="data-row">
          <span class="data-label">Contact Phone:</span>
          <span class="data-val font-mono">${esc(repair.customer_phone)}</span>
        </div>
        <div class="data-row">
          <span class="data-label">Assigned Technician:</span>
          <span class="data-val">${esc(repair.technician_name || 'Chief Technician')}</span>
        </div>
        <div class="data-row">
          <span class="data-label">Expected Ready Date:</span>
          <span class="data-val" style="color: #0369a1;">${repair.expected_delivery_date ? formatDate(repair.expected_delivery_date) : 'Pending Diagnostics'}</span>
        </div>
      </div>

      <!-- Device Card -->
      <div class="card">
        <div class="card-title">Device Specifications</div>
        <div class="data-row">
          <span class="data-label">Phone Model:</span>
          <span class="data-val">${esc(repair.phone_model)}</span>
        </div>
        <div class="data-row">
          <span class="data-label">Device IMEI:</span>
          <span class="data-val font-mono" style="font-size: 11.5px;">${esc(repair.imei || 'N/A')}</span>
        </div>
        <div class="data-row">
          <span class="data-label">Screen Lock / Passcode:</span>
          <span class="data-val font-mono">${esc(repair.passcode || 'None')}</span>
        </div>
        <div class="data-row">
          <span class="data-label">Service Warranty:</span>
          <span class="data-val">${repair.warranty_days || 30} Days (Upon Handover)</span>
        </div>
      </div>
    </div>

    <!-- Reported Fault Card -->
    <div class="card" style="margin-bottom: 16px;">
      <div class="card-title">Reported Fault &amp; Service Scope</div>
      <div style="font-size: 13px; font-weight: 600; color: #1e293b; padding: 4px 0;">
        ${esc(repair.problem_description)}
      </div>
    </div>

    <!-- Financial Breakdown -->
    <div class="financial-box">
      <div style="font-size: 11px; font-weight: 800; text-transform: uppercase; color: #475569; margin-bottom: 6px; letter-spacing: 0.5px;">
        Financial Intake Summary
      </div>
      <div class="financial-row">
        <span>Estimated Repair Cost:</span>
        <span style="font-family: monospace; font-weight: 700;">${currency} ${formatMoney(estPrice)}</span>
      </div>
      <div class="financial-row">
        <span style="font-weight: 700; color: #047857;">Advance Paid at Intake:</span>
        <span style="font-family: monospace; font-weight: 800; color: #047857;">-${currency} ${formatMoney(advance)}</span>
      </div>
      <div class="financial-row highlight">
        <span>Estimated Balance Due on Collection:</span>
        <span style="font-family: monospace; color: #b45309;">${currency} ${formatMoney(balanceDue)}</span>
      </div>
    </div>

    <!-- Terms -->
    <div class="terms">
      <strong>Terms &amp; Conditions:</strong><br>
      1. The original receipt is required to collect the device.<br>
      2. The shop is not responsible for devices not collected within 30 days of repair completion.<br>
      3. Service warranty covers the repaired parts only. Water damage and drop damage are not covered.
    </div>

    <!-- Signatures -->
    <div class="signatures">
      <div class="sig-block">
        Customer Signature<br>
        <span style="font-size: 9.5px; color: #64748b;">(I agree to device intake conditions)</span>
      </div>
      <div class="sig-block">
        Authorized Shop Signature &amp; Stamp<br>
        <span style="font-size: 9.5px; color: #64748b;">(${esc(shopName)})</span>
      </div>
    </div>
  </div>
</body>
</html>`;
};

export const PrintRepairIntakeModal: React.FC<PrintRepairIntakeModalProps> = ({
  repair,
  isOpen,
  onClose,
  autoPrint = false,
}) => {
  const { settings, currency } = useShop();
  const { user } = useAuth();
  const [printLayout, setPrintLayout] = useState<'thermal' | 'a4'>('thermal');
  const [isPrinting, setIsPrinting] = useState<boolean>(false);
  const [isSavingPdf, setIsSavingPdf] = useState<boolean>(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const hasAutoPrintedRef = useRef<boolean>(false);

  useEffect(() => {
    if (isOpen && autoPrint && repair && !hasAutoPrintedRef.current) {
      hasAutoPrintedRef.current = true;
      const t = setTimeout(() => {
        handlePrint();
      }, 500);
      return () => clearTimeout(t);
    }
  }, [isOpen, autoPrint, repair]);

  useEffect(() => {
    if (!isOpen) {
      hasAutoPrintedRef.current = false;
      setSaveNotice(null);
    }
  }, [isOpen]);

  if (!isOpen || !repair) return null;

  const rawCustomer = repair.customer_name?.trim() || 'Customer';
  const cleanCustomer = rawCustomer.replace(/[^a-zA-Z0-9_\u0D80-\u0DFF\-]/g, '_').replace(/_+/g, '_');
  const cleanJobNo = (repair.job_number || 'JOB').replace(/[^a-zA-Z0-9_\-]/g, '_');
  const defaultPdfFilename = `RepairIntake_${cleanCustomer}_${cleanJobNo}.pdf`;

  const estPrice = repair.estimated_price || repair.actual_price || 0;
  const advance = repair.advance_paid || 0;
  const balanceDue = Math.max(0, estPrice - advance);

  const handlePrint = async () => {
    if (isPrinting) return;
    setIsPrinting(true);
    const html = generateIntakeHtml(repair, settings, currency, printLayout);

    try {
      if (window.electronAPI?.printHtml) {
        await window.electronAPI.printHtml({
          html,
          openInBrowser: true,
          defaultName: defaultPdfFilename.replace('.pdf', ''),
        });
      } else {
        // Direct isolated iframe fallback
        const iframe = document.createElement('iframe');
        iframe.style.position = 'fixed';
        iframe.style.left = '-9999px';
        iframe.style.top = '-9999px';
        iframe.style.width = printLayout === 'thermal' ? '80mm' : '794px';
        iframe.style.height = '1123px';
        document.body.appendChild(iframe);
        const doc = iframe.contentDocument || iframe.contentWindow?.document;
        if (doc && iframe.contentWindow) {
          doc.open();
          doc.write(html);
          doc.close();
          setTimeout(() => {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
            setTimeout(() => {
              if (document.body.contains(iframe)) document.body.removeChild(iframe);
            }, 3000);
          }, 350);
        }
      }
    } catch (err) {
      console.error('Print repair intake ticket error:', err);
    } finally {
      setTimeout(() => setIsPrinting(false), 2000);
    }
  };

  const handleSavePdf = async () => {
    if (isSavingPdf) return;
    setIsSavingPdf(true);
    setSaveNotice(null);
    const html = generateIntakeHtml(repair, settings, currency, 'a4');

    try {
      if (window.electronAPI?.saveInvoicePdf) {
        const res = await window.electronAPI.saveInvoicePdf({
          html,
          defaultName: defaultPdfFilename,
        });
        if (res.success) {
          setSaveNotice('✓ PDF Saved to Disk!');
          setTimeout(() => setSaveNotice(null), 3500);
        } else if (res.error && !res.error.includes('cancelled')) {
          setSaveNotice('⚠️ ' + res.error);
          setTimeout(() => setSaveNotice(null), 3500);
        }
      } else {
        handlePrint();
      }
    } catch (err: any) {
      console.error('Save PDF error:', err);
      setSaveNotice('⚠️ Failed to save PDF');
      setTimeout(() => setSaveNotice(null), 3000);
    } finally {
      setIsSavingPdf(false);
    }
  };

  const handleSendWhatsAppClaimTicket = () => {
    const shopName = settings.shop_name || 'Ahesh Mobile';
    const text = 
      `📋 *${shopName} - Repair Intake Claim Ticket*\n` +
      `--------------------------------\n` +
      `🔢 *Job No:* ${repair.job_number}\n` +
      `👤 *Customer:* ${repair.customer_name}\n` +
      `📱 *Device:* ${repair.phone_model}\n` +
      `🔧 *Problem:* ${repair.problem_description}\n` +
      `💵 *Estimated Cost:* ${currency} ${estPrice.toLocaleString()}\n` +
      `✅ *Advance Paid:* ${currency} ${advance.toLocaleString()}\n` +
      `💰 *Estimated Balance Due:* ${currency} ${balanceDue.toLocaleString()}\n` +
      (repair.expected_delivery_date ? `📅 *Expected Ready:* ${repair.expected_delivery_date}\n` : '') +
      `--------------------------------\n` +
      `⚠️ *IMPORTANT:* Please bring this Job Claim Number (${repair.job_number}) or ticket when collecting your repaired device.\n` +
      `Hotline: ${settings.phone || '077-5519411'}\n` +
      `Thank you for trusting ${shopName}!`;

    openWhatsAppChat(repair.customer_phone, text);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in select-none">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[94vh] flex flex-col overflow-hidden text-slate-100">
        
        {/* Top Control Bar */}
        <div className="flex flex-wrap items-center justify-between px-5 py-3 border-b border-slate-800 bg-slate-950 gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
              <Wrench className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base text-white tracking-tight leading-tight truncate">
                Repair Intake Claim Slip
              </h3>
              <div className="text-[11px] text-slate-400 font-mono mt-0.5 flex items-center gap-2">
                <span>Job Number:</span>
                <span className="bg-amber-950/60 text-amber-300 px-2 py-0.5 rounded font-black border border-amber-500/40 font-mono">
                  {repair.job_number}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Layout Toggle */}
            <div className="flex bg-slate-800 p-0.5 rounded-lg border border-slate-700 text-xs">
              <button
                type="button"
                onClick={() => setPrintLayout('thermal')}
                className={`px-2.5 py-1 rounded font-bold transition-all cursor-pointer ${
                  printLayout === 'thermal'
                    ? 'bg-amber-500 text-slate-950 shadow-xs'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Thermal (80mm)
              </button>
              <button
                type="button"
                onClick={() => setPrintLayout('a4')}
                className={`px-2.5 py-1 rounded font-bold transition-all cursor-pointer ${
                  printLayout === 'a4'
                    ? 'bg-amber-500 text-slate-950 shadow-xs'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                A4 Document
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Preview Container */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-slate-950/60 space-y-4">
          {/* Claim Instructions Banner */}
          <div className="p-3 bg-amber-500/15 border-2 border-amber-500/40 rounded-xl text-amber-200 text-xs flex items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
              <div>
                <span className="font-bold text-amber-300 block">Claim ticket to give to the customer:</span>
                <span className="text-[11px] text-amber-200/90 font-medium">
                  The customer must bring this receipt with Job No ({repair.job_number}) to collect the phone. Search this number when delivering from the POS.
                </span>
              </div>
            </div>
            {saveNotice && (
              <span className="px-2 py-1 bg-emerald-500 text-white rounded font-bold text-[11px] animate-in fade-in shrink-0">
                {saveNotice}
              </span>
            )}
          </div>

          {/* Render Visual Slip Preview */}
          {printLayout === 'thermal' ? (
            <div className="max-w-[80mm] mx-auto bg-white text-slate-900 p-4 font-mono text-xs rounded-lg shadow-2xl border border-slate-300">
              <div className="text-center pb-2 border-b border-dashed border-slate-400">
                <div className="font-bold text-sm text-slate-900 uppercase">{settings.shop_name}</div>
                <div className="text-[10px] text-slate-600">{settings.shop_address}</div>
                <div className="text-[10px] text-slate-600">Hotline: {settings.phone}</div>
                <div className="mt-1 font-bold text-[11px] uppercase bg-slate-100 py-0.5 rounded">
                  REPAIR INTAKE RECEIPT
                </div>
              </div>

              <div className="my-2 p-2 border-2 border-slate-900 rounded text-center bg-amber-50/50">
                <div className="text-[9px] font-bold text-slate-500 uppercase">JOB CLAIM NUMBER</div>
                <div className="text-base font-black text-slate-950 tracking-wider">{repair.job_number}</div>
                <div className="text-[9.5px] text-slate-600">Date: {new Date(repair.received_date || repair.created_at || Date.now()).toLocaleDateString()}</div>
              </div>

              <div className="text-[9.5px] font-bold text-center p-1.5 bg-rose-50 border border-rose-300 rounded text-rose-950 my-1.5 leading-snug">
                ⚠️ You must bring this receipt when collecting your phone.
              </div>

              <div className="space-y-1 py-1.5 border-b border-dashed border-slate-300 text-[11px]">
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-600">Customer:</span>
                  <span className="font-bold text-slate-900">{repair.customer_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-600">Phone:</span>
                  <span className="font-mono text-slate-900">{repair.customer_phone}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-600">Device:</span>
                  <span className="font-bold text-slate-900">{repair.phone_model}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-600">IMEI:</span>
                  <span className="font-mono text-slate-900">{repair.imei || 'N/A'}</span>
                </div>
              </div>

              <div className="py-1.5 border-b border-dashed border-slate-300 text-[10.5px]">
                <span className="font-semibold text-slate-600 block">Reported Fault:</span>
                <span className="font-bold text-slate-900">{repair.problem_description}</span>
              </div>

              <div className="py-2 space-y-1 text-xs">
                <div className="flex justify-between text-slate-700">
                  <span>Estimated Cost:</span>
                  <span className="font-mono font-bold">{currency} {estPrice.toLocaleString()}</span>
                </div>
                <div className="flex justify-between font-bold text-emerald-700">
                  <span>Advance Cash Paid:</span>
                  <span className="font-mono font-black">{currency} {advance.toLocaleString()}</span>
                </div>
                <div className="flex justify-between font-bold text-amber-900 pt-1 border-t border-slate-300">
                  <span>Estimated Balance:</span>
                  <span className="font-mono font-black">{currency} {balanceDue.toLocaleString()}</span>
                </div>
              </div>

              <div className="text-center pt-2 border-t border-dashed border-slate-400 text-[9px] text-slate-500">
                *** Thank you for trusting Ahesh Mobile! ***
              </div>
            </div>
          ) : (
            <div className="bg-white text-slate-900 p-6 rounded-xl shadow-2xl border border-slate-200 text-xs max-w-xl mx-auto space-y-3">
              <div className="flex justify-between items-start border-b-2 border-slate-900 pb-3">
                <div>
                  <h4 className="font-black text-base uppercase text-slate-900">{settings.shop_name}</h4>
                  <div className="text-[11px] text-slate-600">{settings.shop_address}</div>
                  <div className="text-[11px] text-slate-600">Hotline: {settings.phone}</div>
                </div>
                <div className="text-right">
                  <span className="inline-block bg-amber-100 border-2 border-amber-500 text-amber-950 font-black font-mono text-sm px-3 py-1 rounded-lg">
                    {repair.job_number}
                  </span>
                  <div className="text-[10px] text-slate-500 mt-1">
                    Date: {new Date(repair.received_date || repair.created_at || Date.now()).toLocaleDateString()}
                  </div>
                </div>
              </div>

              <div className="p-2.5 bg-rose-50 border border-rose-300 rounded-lg text-rose-950 font-bold text-[11px] text-center">
                ⚠️ You must bring this receipt when collecting your phone.
              </div>

              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Customer</span>
                  <span className="font-bold text-slate-900 block">{repair.customer_name}</span>
                  <span className="font-mono text-slate-600">{repair.customer_phone}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Device Details</span>
                  <span className="font-bold text-slate-900 block">{repair.phone_model}</span>
                  <span className="font-mono text-[11px] text-slate-600">IMEI: {repair.imei || 'N/A'}</span>
                </div>
              </div>

              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Reported Issue / Fault</span>
                <span className="font-semibold text-slate-900">{repair.problem_description}</span>
              </div>

              <div className="p-3 bg-amber-50/60 border border-amber-200 rounded-lg space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-600">Estimated Cost:</span>
                  <span className="font-mono font-bold">{currency} {estPrice.toLocaleString()}</span>
                </div>
                <div className="flex justify-between font-bold text-emerald-700">
                  <span>Advance Cash Paid:</span>
                  <span className="font-mono font-black">{currency} {advance.toLocaleString()}</span>
                </div>
                <div className="flex justify-between font-bold text-amber-900 pt-1 border-t border-amber-200">
                  <span>Estimated Balance Due on Collection:</span>
                  <span className="font-mono font-black">{currency} {balanceDue.toLocaleString()}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between p-3.5 bg-slate-950 border-t border-slate-800 gap-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSendWhatsAppClaimTicket}
              className="flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-md shadow-emerald-600/20 active:scale-95"
              title="Send claim ticket details to customer WhatsApp"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>WhatsApp Ticket</span>
            </button>
            <button
              type="button"
              onClick={handleSavePdf}
              disabled={isSavingPdf}
              className="flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold border border-slate-700 transition-all cursor-pointer active:scale-95"
            >
              <Download className="w-3.5 h-3.5 text-blue-400" />
              <span>{isSavingPdf ? 'Saving...' : 'Save as PDF'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={isPrinting}
              className="flex items-center gap-2 px-6 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-black shadow-lg shadow-amber-500/20 transition-all cursor-pointer active:scale-95"
            >
              <Printer className="w-4 h-4" />
              <span>{isPrinting ? 'Printing...' : `Print ${printLayout === 'thermal' ? '80mm Slip' : 'A4 Document'}`}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
