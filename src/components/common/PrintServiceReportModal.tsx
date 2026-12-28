import React, { useState } from 'react';
import { Repair } from '../../types/database';
import { useShop } from '../../context/ShopContext';
import { useAuth } from '../../context/AuthContext';
import { Printer, Share2, Wrench, CheckCircle, Download, Loader2, CheckCircle2, X, ShieldCheck } from 'lucide-react';
import { openWhatsAppChat, buildTemplateMessage } from '../../lib/whatsapp';

interface PrintServiceReportModalProps {
  repair: Repair | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdateRepair?: (id: string, updates: Partial<Repair>) => void;
}

// Generate pure, self-contained A4 printable HTML for the Service Report & Warranty Certificate
export const generateServiceReportHtml = (
  repair: Repair,
  settings: ReturnType<typeof useShop>['settings'],
  currency: string
): string => {
  const shopName = settings.shop_name || 'Ahesh Mobile';
  const shopAddress = settings.shop_address || 'Puththalam Road, Nochchiyagama';
  const shopHotline = settings.phone || '077-5519411';
  const shopWhatsapp = settings.whatsapp_number || settings.phone_secondary || '071-5519411';
  const shopWarrantyTc = settings.repair_tc || 'Warranty covers replaced hardware parts against manufacturing defects only.\nPhysical damage, display lines/cracks, water ingress or unauthorized tampering void warranty.\nPlease produce this official service certificate for warranty claims.';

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

  const partsRowsHtml = repair.parts_used && repair.parts_used.length > 0
    ? repair.parts_used.map((part, idx) => `
      <tr>
        <td style="padding: 6px 10px; border-bottom: 1px solid #e2e8f0; color: #64748b; width: 35px;">${idx + 1}</td>
        <td style="padding: 6px 10px; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #1e293b;">${esc(part.part_name)}</td>
        <td style="padding: 6px 10px; border-bottom: 1px solid #e2e8f0; text-align: center; color: #334155;">${part.quantity}</td>
        <td style="padding: 6px 10px; border-bottom: 1px solid #e2e8f0; text-align: right; font-weight: 700; color: #0f172a;">${formatMoney(part.sell_price)}</td>
      </tr>
    `).join('')
    : `<tr><td colspan="4" style="padding: 10px; text-align: center; color: #64748b; font-style: italic; border-bottom: 1px solid #e2e8f0;">Standard device service / component-level repair (no modular parts billed separately)</td></tr>`;

  const totalCost = repair.actual_price || repair.estimated_price;
  const advance = repair.advance_paid || 0;
  const balance = Math.max(0, totalCost - advance);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Service_Report_${esc(repair.job_number)}_${esc(repair.customer_name)}</title>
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
      min-height: calc(297mm - 28mm);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .content-body {
      flex: 1 0 auto;
    }
    .fixed-bottom-footer {
      flex-shrink: 0;
      margin-top: auto;
      padding-top: 10px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 14px;
      margin-bottom: 18px;
    }
    .brand-title {
      font-size: 24px;
      font-weight: 900;
      letter-spacing: -0.5px;
      color: #0f172a;
      margin: 0;
    }
    .brand-subtitle {
      font-size: 12px;
      color: #475569;
      margin: 2px 0 0 0;
    }
    .badge-doc {
      display: inline-block;
      background: #0f172a;
      color: #ffffff;
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      padding: 4px 10px;
      border-radius: 4px;
    }
    .job-pill {
      margin-top: 6px;
      font-family: monospace;
      font-size: 13px;
      font-weight: 800;
      color: #0f172a;
    }
    .grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
      margin-bottom: 16px;
    }
    .card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 12px 14px;
    }
    .card-title {
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      color: #64748b;
      letter-spacing: 0.5px;
      margin-bottom: 8px;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 4px;
    }
    .row {
      display: flex;
      justify-content: space-between;
      margin-bottom: 4px;
      font-size: 12px;
    }
    .row .lbl { color: #64748b; }
    .row .val { font-weight: 700; color: #0f172a; }
    .imei-box {
      font-family: monospace;
      font-weight: 800;
      background: #ede9fe;
      color: #5b21b6;
      padding: 2px 6px;
      border-radius: 4px;
      border: 1px solid #ddd6fe;
    }
    .section-title {
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      color: #334155;
      margin: 14px 0 6px 0;
      letter-spacing: 0.5px;
    }
    .content-box {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 10px 12px;
      font-size: 12px;
      margin-bottom: 12px;
    }
    .table-parts {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
      margin-top: 6px;
      margin-bottom: 14px;
    }
    .table-parts th {
      background: #f1f5f9;
      padding: 6px 10px;
      font-weight: 800;
      color: #334155;
      border-bottom: 2px solid #cbd5e1;
      text-transform: uppercase;
      font-size: 10px;
    }
    .financials {
      display: flex;
      justify-content: flex-end;
      margin: 14px 0;
    }
    .financials-card {
      width: 280px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 12px 14px;
    }
    .terms-box {
      border-top: 1px dashed #94a3b8;
      padding-top: 10px;
      margin-top: 14px;
      font-size: 11px;
      color: #475569;
      line-height: 1.5;
    }
    .signatures {
      display: flex;
      justify-content: space-between;
      margin-top: 40px;
      padding-top: 12px;
    }
    .sign-col {
      width: 220px;
      text-align: center;
      border-top: 1px solid #0f172a;
      padding-top: 6px;
      font-size: 11px;
      font-weight: 700;
      color: #334155;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="content-body">
    <!-- Header -->
    <div class="header">
      <div>
        <h1 class="brand-title">${esc(shopName)}</h1>
        <p class="brand-subtitle">${esc(shopAddress)}</p>
        <p class="brand-subtitle">Tel / Hotline: <strong>${esc(shopHotline)}</strong> &nbsp;|&nbsp; WhatsApp: <strong>${esc(shopWhatsapp)}</strong></p>
      </div>
      <div style="text-align: right;">
        <div class="badge-doc">Service Report &amp; Warranty</div>
        <div class="job-pill">JOB #${esc(repair.job_number)}</div>
        <div style="font-size: 11px; color: #64748b; margin-top: 2px;">Status: <strong>${esc(repair.status.toUpperCase())}</strong></div>
      </div>
    </div>

    <!-- Customer & Device Info Grid -->
    <div class="grid-2">
      <div class="card">
        <div class="card-title">Customer Information</div>
        <div class="row"><span class="lbl">Customer Name:</span><span class="val">${esc(repair.customer_name)}</span></div>
        <div class="row"><span class="lbl">Phone Number:</span><span class="val">${esc(repair.customer_phone)}</span></div>
        <div class="row"><span class="lbl">Intake Date:</span><span class="val">${formatDate(repair.received_date)}</span></div>
        ${repair.completed_date ? `<div class="row"><span class="lbl">Completed:</span><span class="val">${formatDate(repair.completed_date)}</span></div>` : ''}
        ${repair.delivered_date ? `<div class="row"><span class="lbl">Delivered:</span><span class="val">${formatDate(repair.delivered_date)}</span></div>` : ''}
      </div>

      <div class="card">
        <div class="card-title">Device &amp; Technician Specifications</div>
        <div class="row"><span class="lbl">Device Model:</span><span class="val">${esc(repair.phone_model)}</span></div>
        <div class="row"><span class="lbl">IMEI / Serial No:</span><span class="val"><span class="imei-box">${esc(repair.imei || 'NOT PROVIDED')}</span></span></div>
        <div class="row"><span class="lbl">Technician:</span><span class="val">${esc(repair.technician_name || 'In-House Specialist')}</span></div>
        <div class="row"><span class="lbl">Warranty Period:</span><span class="val" style="color: #047857;">${repair.warranty_days || 30} Days Warranty</span></div>
      </div>
    </div>

    <!-- Reported Problem -->
    <div class="section-title">Reported Fault / Customer Issue:</div>
    <div class="content-box" style="background: #fffbeb; border-color: #fde68a;">
      ${esc(repair.problem_description || 'Device brought in for inspection & service.')}
    </div>

    <!-- Work Done & Diagnostic Resolution -->
    <div class="section-title">Technician Findings &amp; Service Performed:</div>
    <div class="content-box" style="background: #f0fdf4; border-color: #bbf7d0;">
      ${esc(repair.work_done || 'Full hardware inspection and repair carried out to company standard specifications.')}
    </div>

    <!-- Parts Replaced -->
    <div class="section-title">Replaced Hardware Components &amp; Spare Parts:</div>
    <table class="table-parts">
      <thead>
        <tr>
          <th>#</th>
          <th>Component Description</th>
          <th style="text-align: center;">Qty</th>
          <th style="text-align: right;">Amount (${esc(currency)})</th>
        </tr>
      </thead>
      <tbody>
        ${partsRowsHtml}
      </tbody>
    </table>

    <!-- Financial Summary -->
    <div class="financials">
      <div class="financials-card">
        <div class="row"><span class="lbl">Total Repair Cost:</span><span class="val">${currency} ${formatMoney(totalCost)}</span></div>
        ${advance > 0 ? `<div class="row" style="color: #047857;"><span class="lbl">Advance Deposit Paid:</span><span class="val">- ${currency} ${formatMoney(advance)}</span></div>` : ''}
        <div class="row" style="border-top: 2px solid #0f172a; padding-top: 6px; margin-top: 6px; font-size: 14px;">
          <span><strong>Final Balance Paid:</strong></span>
          <span style="color: #0f172a;"><strong>${currency} ${formatMoney(balance <= 0 ? totalCost : balance)}</strong></span>
        </div>
      </div>
    </div>
    </div><!-- End content-body -->

    <!-- Pinned Fixed Bottom Footer -->
    <div class="fixed-bottom-footer">
      <!-- Terms & Conditions -->
      <div class="terms-box">
        <strong>Service &amp; Warranty Policy:</strong><br>
        ${esc(shopWarrantyTc).replace(/\n/g, '<br>')}
      </div>

      <!-- Signatures -->
      <div class="signatures">
        <div class="sign-col">Customer Signature &amp; Acceptance</div>
        <div class="sign-col">Authorized Technician &amp; Shop Seal</div>
      </div>
    </div>
  </div>
</body>
</html>`;
};

export const PrintServiceReportModal: React.FC<PrintServiceReportModalProps> = ({
  repair,
  isOpen,
  onClose,
}) => {
  const { settings, currency } = useShop();
  const [isPrinting, setIsPrinting] = useState(false);
  const [isSavingPdf, setIsSavingPdf] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  if (!isOpen || !repair) return null;

  const rawCustomer = repair.customer_name?.trim() || 'Customer';
  const cleanCustomer = rawCustomer.replace(/[^a-zA-Z0-9_\u0D80-\u0DFF\-]/g, '_').replace(/_+/g, '_');
  const cleanJobNo = (repair.job_number || 'JOB').replace(/[^a-zA-Z0-9_\-]/g, '_');
  const defaultPdfFilename = `ServiceReport_${cleanCustomer}_${cleanJobNo}.pdf`;

  // Print execution: Isolated HTML printing for zero Electron dialog glitches
  const handlePrint = async () => {
    if (isPrinting) return;
    setIsPrinting(true);
    const html = generateServiceReportHtml(repair, settings, currency);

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
        iframe.style.width = '794px';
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
      console.error('Print service report error:', err);
    } finally {
      setTimeout(() => setIsPrinting(false), 2000);
    }
  };

  // Direct Save as PDF
  const handleSavePdf = async () => {
    if (isSavingPdf) return;
    setIsSavingPdf(true);
    setSaveNotice(null);
    const html = generateServiceReportHtml(repair, settings, currency);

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

  const handleSendReadyWhatsApp = () => {
    const text = buildTemplateMessage(settings.whatsapp_template_repair_ready, {
      customer_name: repair.customer_name,
      phone_model: repair.phone_model,
      imei: repair.imei,
      amount: `${currency} ${(repair.actual_price || repair.estimated_price).toLocaleString()}`,
      shop_name: settings.shop_name,
    });
    openWhatsAppChat(repair.customer_phone, text);
  };

  const handleSendDeliveredWhatsApp = () => {
    const text = buildTemplateMessage(settings.whatsapp_template_repair_delivered, {
      customer_name: repair.customer_name,
      phone_model: repair.phone_model,
      imei: repair.imei,
      shop_name: settings.shop_name,
    });
    openWhatsAppChat(repair.customer_phone, text);
  };

  const totalCost = repair.actual_price || repair.estimated_price;
  const advance = repair.advance_paid || 0;
  const balance = Math.max(0, totalCost - advance);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in select-none">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl max-w-4xl w-full max-h-[94vh] flex flex-col overflow-hidden text-slate-100">
        
        {/* Top Control Bar */}
        <div className="flex flex-wrap items-center justify-between px-5 py-3 border-b border-slate-800 bg-slate-950 gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
              <Wrench className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base text-white tracking-tight leading-tight truncate">
                Service Report &amp; Warranty Certificate
              </h3>
              <div className="text-[11px] text-slate-400 font-mono mt-0.5 flex items-center gap-2">
                <span>Job Reference:</span>
                <span className="bg-slate-800 text-amber-300 px-2 py-0.5 rounded font-bold border border-slate-700">
                  {repair.job_number}
                </span>
                <span className="uppercase text-[10px] font-black bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded border border-emerald-500/30">
                  {repair.status}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {saveNotice && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 rounded-xl text-xs font-bold animate-in fade-in">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>{saveNotice}</span>
              </div>
            )}

            {repair.customer_phone && (
              <div className="hidden sm:flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSendReadyWhatsApp}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 text-xs font-semibold cursor-pointer transition-colors"
                  title="Send ready notification"
                >
                  <Share2 className="w-3 h-3" />
                  <span>WA Ready</span>
                </button>

                <button
                  type="button"
                  onClick={handleSendDeliveredWhatsApp}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-600/20 hover:bg-teal-600/30 text-teal-300 border border-teal-500/30 text-xs font-semibold cursor-pointer transition-colors"
                  title="Send thank you & warranty text"
                >
                  <CheckCircle className="w-3 h-3" />
                  <span>WA Thanks</span>
                </button>
              </div>
            )}

            {/* Save as PDF Button */}
            <button
              type="button"
              disabled={isSavingPdf || isPrinting}
              onClick={handleSavePdf}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold shadow-md shadow-indigo-600/30 transition-all cursor-pointer active:scale-95"
              title={`Save Certificate as PDF (${defaultPdfFilename})`}
            >
              {isSavingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span>Save PDF</span>
            </button>

            {/* Primary Print Button */}
            <button
              type="button"
              disabled={isPrinting || isSavingPdf}
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black shadow-lg shadow-emerald-600/30 transition-all cursor-pointer active:scale-95"
              title="Print Official Service Report with live preview"
            >
              {isPrinting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Printer className="w-3.5 h-3.5" />}
              <span>Print Report</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-xs font-bold cursor-pointer transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              <span>Close</span>
            </button>
          </div>
        </div>

        {/* Paper Preview Area */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 bg-slate-950/70 flex justify-center">
          <div
            id="service-report-printable"
            className="w-[210mm] min-h-[297mm] bg-white text-slate-900 p-8 sm:p-10 text-xs shadow-2xl rounded-sm print:shadow-none print:w-full print:p-0 print:m-0 flex flex-col justify-between"
            style={{ width: '210mm', minHeight: '297mm' }}
          >
            {/* Header */}
            <div className="flex justify-between items-start border-b-2 border-slate-900 pb-4 gap-6">
              <div className="flex-1 min-w-0">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900">
                  {settings.shop_name || 'Ahesh Mobile'}
                </h1>
                <p className="text-slate-600 text-xs mt-0.5">{settings.shop_address || 'Puththalam Road, Nochchiyagama'}</p>
                <p className="text-slate-600 text-xs">
                  Hotline: <span className="font-semibold text-slate-900">{settings.phone || '077-5519411'}</span> | WhatsApp: {settings.whatsapp_number || '071-5519411'}
                </p>
              </div>

              <div className="text-right shrink-0">
                <div className="inline-block bg-slate-900 text-white text-[11px] font-bold px-3 py-1 uppercase tracking-wider rounded">
                  OFFICIAL SERVICE REPORT &amp; WARRANTY
                </div>
                <div className="mt-2 text-xs">
                  <span className="text-slate-500">Job No: </span>
                  <span className="font-bold text-slate-900 text-sm font-mono">{repair.job_number}</span>
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Status: <span className="font-bold uppercase text-slate-800">{repair.status}</span>
                </div>
              </div>
            </div>

            {/* Device & Customer Information */}
            <div className="grid grid-cols-2 gap-4 my-5 bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs">
              <div>
                <h4 className="font-bold text-slate-500 uppercase tracking-wider mb-2 text-[10px]">Customer Details</h4>
                <div className="space-y-1">
                  <div>
                    <span className="text-slate-500">Name: </span>
                    <span className="font-bold text-slate-900">{repair.customer_name}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Contact Number: </span>
                    <span className="font-semibold text-slate-800">{repair.customer_phone}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Received Date: </span>
                    <span className="text-slate-800">{new Date(repair.received_date).toLocaleDateString()}</span>
                  </div>
                  {repair.completed_date && (
                    <div>
                      <span className="text-slate-500">Completed Date: </span>
                      <span className="text-slate-800">{new Date(repair.completed_date).toLocaleDateString()}</span>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <h4 className="font-bold text-slate-500 uppercase tracking-wider mb-2 text-[10px]">Device Identification</h4>
                <div className="space-y-1">
                  <div>
                    <span className="text-slate-500">Phone Model: </span>
                    <span className="font-bold text-slate-900">{repair.phone_model}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">IMEI / Serial No: </span>
                    <span className="font-mono font-bold text-indigo-900 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">
                      {repair.imei || 'Not provided'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">Technician: </span>
                    <span className="font-semibold text-slate-800">{repair.technician_name || 'Assigned Staff'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Warranty Given: </span>
                    <span className="font-bold text-emerald-700">{repair.warranty_days || 30} Days Service Warranty</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Reported Problem */}
            <div className="mb-4 p-3 rounded-xl border border-slate-200 bg-white">
              <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-700 mb-1">
                Reported Problem / Customer Complaint:
              </h4>
              <p className="text-xs text-slate-800 font-medium bg-amber-50/60 p-2 rounded border border-amber-200/60">
                {repair.problem_description || 'Device brought in for inspection & service.'}
              </p>
            </div>

            {/* Work Completed */}
            <div className="mb-4 p-3 rounded-xl border border-slate-200 bg-white">
              <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-700 mb-1">
                Technician Work Done &amp; Solution:
              </h4>
              <p className="text-xs text-slate-800 leading-relaxed bg-emerald-50/50 p-2 rounded border border-emerald-200/60 whitespace-pre-line">
                {repair.work_done || 'Full hardware inspection and repair carried out to company standard specifications.'}
              </p>
            </div>

            {/* Parts Replaced Table */}
            <div className="mb-4">
              <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Replaced Hardware Components &amp; Spare Parts:
              </h4>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b-2 border-slate-300 text-slate-600 font-bold bg-slate-50">
                    <th className="py-1.5 px-3">#</th>
                    <th className="py-1.5 px-3">Part Description</th>
                    <th className="py-1.5 px-3 text-center">Qty</th>
                    <th className="py-1.5 px-3 text-right">Price ({currency})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {repair.parts_used && repair.parts_used.length > 0 ? (
                    repair.parts_used.map((part, idx) => (
                      <tr key={idx}>
                        <td className="py-1.5 px-3 text-slate-500">{idx + 1}</td>
                        <td className="py-1.5 px-3 font-semibold text-slate-800">{part.part_name}</td>
                        <td className="py-1.5 px-3 text-center">{part.quantity}</td>
                        <td className="py-1.5 px-3 text-right font-medium">
                          {part.sell_price.toLocaleString()}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4} className="py-2 px-3 text-slate-500 italic">
                        Standard repair service / component level rework (no modular parts billed separately)
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Financial Summary */}
            <div className="flex justify-end my-4">
              <div className="w-64 space-y-1 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div className="flex justify-between text-slate-600">
                  <span>Total Repair Cost:</span>
                  <span>{currency} {totalCost.toLocaleString()}</span>
                </div>
                {advance > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Advance Deposit Paid:</span>
                    <span className="text-emerald-700 font-bold">-{currency} {advance.toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-extrabold text-slate-900 border-t-2 border-slate-900 pt-1.5 mt-1">
                  <span>Final Total Paid:</span>
                  <span>{currency} {(balance <= 0 ? totalCost : balance).toLocaleString()}</span>
                </div>
              </div>
            </div>

            {/* Pinned Fixed Bottom Section: Service & Warranty Policy & Signatures */}
            <div className="mt-auto pt-6">
              {/* Repair Warranty Terms */}
              <div className="pt-3 border-t border-slate-200 text-xs">
                <h5 className="font-bold uppercase tracking-wider text-slate-800 mb-1 text-[10px]">
                  Service &amp; Warranty Policy:
                </h5>
                <p className="text-[11px] text-slate-600 whitespace-pre-line leading-relaxed">
                  {settings.repair_tc}
                </p>
              </div>

              {/* Signatures */}
              <div className="flex justify-between items-end mt-10 pt-4 text-xs text-slate-600">
                <div className="text-center w-48 border-t border-slate-400 pt-2 font-bold">
                  Customer Signature &amp; Acceptance
                </div>
                <div className="text-center w-48 border-t border-slate-400 pt-2 font-bold">
                  Authorized Technician / Shop Seal
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
