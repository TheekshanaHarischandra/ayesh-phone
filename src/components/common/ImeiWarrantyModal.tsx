import React, { useState } from 'react';
import { useShop } from '../../context/ShopContext';
import { dataStore } from '../../lib/dataStore';
import { Invoice, Repair, Product } from '../../types/database';
import { 
  X, ShieldCheck, Search, Smartphone, Calendar, User, 
  Clock, CheckCircle, AlertTriangle, Wrench, Printer, Plus
} from 'lucide-react';

interface ImeiWarrantyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenRepairIntake?: (prefill: { imei: string; phoneModel: string; customerName: string; customerPhone: string }) => void;
}

// Luhn algorithm validator for 15-digit IMEI
function isValidLuhnIMEI(imei: string): boolean {
  const clean = imei.trim();
  if (!/^\d{15}$/.test(clean)) return false;
  let sum = 0;
  for (let i = 0; i < 15; i++) {
    let d = parseInt(clean[i], 10);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

export const ImeiWarrantyModal: React.FC<ImeiWarrantyModalProps> = ({
  isOpen,
  onClose,
  onOpenRepairIntake
}) => {
  const { settings, currency } = useShop();
  const [query, setQuery] = useState('');
  const [searchedImei, setSearchedImei] = useState('');

  if (!isOpen) return null;

  const cleanQuery = query.trim().replace(/[^a-zA-Z0-9]/g, '');
  const isValidLuhn = isValidLuhnIMEI(cleanQuery);

  // Search in Invoices
  const matchingInvoices = cleanQuery.length >= 8 ? dataStore.invoices.filter((inv) => {
    if (inv.imei && inv.imei.replace(/[^a-zA-Z0-9]/g, '').includes(cleanQuery)) return true;
    if (inv.items && inv.items.some((it) => it.imei && it.imei.replace(/[^a-zA-Z0-9]/g, '').includes(cleanQuery))) return true;
    return false;
  }) : [];

  // Search in Repairs
  const matchingRepairs = cleanQuery.length >= 8 ? dataStore.repairs.filter((rep) => {
    return rep.imei && rep.imei.replace(/[^a-zA-Z0-9]/g, '').includes(cleanQuery);
  }) : [];

  // Search in Products
  const matchingProduct = cleanQuery.length >= 8 ? dataStore.products.find((p) => {
    return p.imei && p.imei.replace(/[^a-zA-Z0-9]/g, '').includes(cleanQuery);
  }) : null;

  // Calculate warranty days remaining
  const calculateWarrantyRemaining = (startDateStr: string, totalDays: number) => {
    const start = new Date(startDateStr);
    const now = new Date();
    const diffTime = now.getTime() - start.getTime();
    const elapsedDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    const remaining = totalDays - elapsedDays;
    
    const expiry = new Date(start);
    expiry.setDate(expiry.getDate() + totalDays);
    const expiryStr = expiry.toLocaleDateString();

    return {
      totalDays,
      elapsedDays,
      remaining,
      expiryStr,
      isActive: remaining > 0,
    };
  };

  const handlePrint = async () => {
    if (!cleanQuery) return;
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8"/>
        <title>IMEI Verification - ${cleanQuery}</title>
        <style>
          @page { size: A4 portrait; margin: 15mm; }
          * { box-sizing: border-box; }
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a; margin: 0; padding: 24px; background: #fff; }
          .card { max-width: 650px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 12px; padding: 24px; }
          .header { text-align: center; border-bottom: 2px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 16px; }
          .title { font-size: 20px; font-weight: 900; text-transform: uppercase; margin: 0; }
          .subtitle { font-size: 12px; color: #64748b; margin-top: 4px; }
          .imei-badge { display: inline-block; font-size: 16px; font-family: monospace; font-weight: 800; background: #0f172a; color: #38bdf8; padding: 6px 14px; border-radius: 8px; margin: 12px 0; }
          .section { margin-top: 16px; }
          .section-title { font-size: 12px; font-weight: 800; text-transform: uppercase; color: #475569; margin-bottom: 8px; border-bottom: 1px solid #f1f5f9; padding-bottom: 4px; }
          .row { display: flex; justify-content: space-between; font-size: 12px; padding: 5px 0; border-bottom: 1px dashed #f1f5f9; }
          .label { color: #64748b; }
          .val { font-weight: 700; color: #0f172a; }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="header">
            <h1 class="title">Ahesh Mobile</h1>
            <div class="subtitle">IMEI Verification & Warranty History Report</div>
            <div class="imei-badge">IMEI: ${cleanQuery}</div>
          </div>
          <div class="section">
            <div class="section-title">Sales / Origin Records (${matchingInvoices.length})</div>
            ${matchingInvoices.length > 0 ? matchingInvoices.map(inv => `
              <div class="row"><span class="label">Invoice No:</span><span class="val">${inv.invoice_number}</span></div>
              <div class="row"><span class="label">Date:</span><span class="val">${new Date(inv.created_at).toLocaleDateString()}</span></div>
              <div class="row"><span class="label">Customer:</span><span class="val">${inv.customer_name || 'Walk-in'} (${inv.customer_phone || '-'})</span></div>
              <div class="row"><span class="label">Model:</span><span class="val">${inv.phone_model || '-'}</span></div>
            `).join('<div style="height:8px"></div>') : '<div style="font-size:12px;color:#94a3b8;padding:8px 0;">No sales invoice found for this IMEI.</div>'}
          </div>
          <div class="section">
            <div class="section-title">Service / Repair History (${matchingRepairs.length})</div>
            ${matchingRepairs.length > 0 ? matchingRepairs.map(rep => `
              <div class="row"><span class="label">Job No:</span><span class="val">${rep.job_number} (${rep.phone_model})</span></div>
              <div class="row"><span class="label">Status:</span><span class="val">${rep.status}</span></div>
              <div class="row"><span class="label">Problem:</span><span class="val">${rep.problem_description}</span></div>
              <div class="row"><span class="label">Work Done:</span><span class="val">${rep.work_done || '-'}</span></div>
            `).join('<div style="height:8px"></div>') : '<div style="font-size:12px;color:#94a3b8;padding:8px 0;">No repair service records found for this IMEI.</div>'}
          </div>
          <div style="margin-top: 30px; text-align: center; font-size: 10px; color: #94a3b8; border-top: 1px solid #f1f5f9; padding-top: 8px;">
            Generated on ${new Date().toLocaleString()} • Ahesh Mobile POS & Repair Management
          </div>
        </div>
      </body>
      </html>
    `;

    if (window.electronAPI?.printHtml) {
      await window.electronAPI.printHtml({
        html,
        openInBrowser: true,
        defaultName: `IMEI_${cleanQuery}_${Date.now()}`,
      });
    } else {
      window.print();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl border border-slate-200 flex flex-col max-h-[92vh] overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-emerald-600 rounded-xl text-white">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold flex items-center gap-2">
                <span>Instant IMEI Warranty & History Checker</span>
                <span className="text-[11px] bg-emerald-500/30 text-emerald-300 font-mono px-2 py-0.5 rounded-full border border-emerald-400/30">
                  Verification Engine
                </span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Verify phone purchase origin, checking warranty status, and past repair service history.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {/* Search Bar with Luhn Indicator */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1.5 uppercase">
              Scan or Type 15-Digit IMEI Number
            </label>
            <div className="relative">
              <Search className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. 352940182746193 (Use Barcode Scanner or type IMEI)"
                className="w-full pl-11 pr-28 py-3 bg-slate-50 border-2 border-slate-300 rounded-xl text-sm font-mono font-bold text-slate-900 focus:outline-none focus:border-brand-500 focus:bg-white transition-all shadow-inner"
              />
              <div className="absolute right-3 top-1/2 -translate-y-1/2">
                {cleanQuery.length === 15 ? (
                  isValidLuhn ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full border border-emerald-300">
                      ✓ Valid IMEI
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-rose-100 text-rose-800 px-2 py-0.5 rounded-full border border-rose-300">
                      Invalid Checksum
                    </span>
                  )
                ) : cleanQuery.length > 0 ? (
                  <span className="text-[10px] text-slate-400 font-mono">
                    {cleanQuery.length}/15 digits
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          {/* Quick Shortcuts: Sample IMEIs from database */}
          {cleanQuery.length < 8 && (
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div className="text-[11px] font-bold text-slate-500 uppercase mb-2">Click to Quick Test Sample Device:</div>
              <div className="flex flex-wrap gap-2">
                {[
                  { name: 'iPhone 13 (Sold + Repaired)', imei: '352940182746193' },
                  { name: 'Samsung S22 (Active Repair)', imei: '357281940192837' },
                  { name: 'Redmi Note 12', imei: '864920194820192' },
                ].map((s) => (
                  <button
                    key={s.imei}
                    onClick={() => setQuery(s.imei)}
                    className="px-2.5 py-1.5 bg-white hover:bg-brand-50 border border-slate-200 hover:border-brand-300 rounded-lg text-xs font-medium text-slate-700 flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  >
                    <Smartphone className="w-3.5 h-3.5 text-brand-600" />
                    <span>{s.name}</span>
                    <span className="font-mono text-[10px] text-slate-400">({s.imei})</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Search Results Display */}
          {cleanQuery.length >= 8 && (
            <div className="space-y-4">
              
              {/* 1. Phone Sale Verification (Invoices) */}
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between text-xs font-bold uppercase">
                  <span className="flex items-center gap-1.5">
                    <Smartphone className="w-4 h-4 text-brand-400" />
                    <span>Shop Sale Record (Invoices)</span>
                  </span>
                  <span className="text-[11px] font-normal text-slate-300">
                    {matchingInvoices.length > 0 ? '✓ Sold by Ahesh Mobile' : 'No sale record found'}
                  </span>
                </div>

                {matchingInvoices.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-400 italic">
                    This IMEI was not sold through this POS system (could be a walk-in customer device from another shop).
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {matchingInvoices.map((inv) => {
                      const itemWithImei = inv.items?.find((it) => it.imei?.replace(/[^a-zA-Z0-9]/g, '').includes(cleanQuery));
                      const model = itemWithImei?.phone_model || inv.phone_model || itemWithImei?.description || 'Mobile Phone';
                      const warrantyDays = inv.invoice_type === 'new_iphone' ? 365 : 30; // 1 year Apple or 1 month checking
                      const wStatus = calculateWarrantyRemaining(inv.created_at, warrantyDays);

                      return (
                        <div key={inv.id} className="p-4 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <h4 className="font-black text-sm text-slate-900">{model}</h4>
                              <div className="text-xs text-slate-500 mt-0.5">
                                Customer: <span className="font-bold text-slate-700">{inv.customer_name || 'Walk-in Customer'}</span> ({inv.customer_phone || 'No phone'})
                              </div>
                            </div>
                            <div className="sm:text-right">
                              <span className="font-mono font-bold text-xs bg-slate-100 text-slate-800 px-2 py-0.5 rounded border border-slate-200">
                                {inv.invoice_number}
                              </span>
                              <div className="text-[11px] text-slate-400 mt-0.5">
                                Sold on: {new Date(inv.created_at).toLocaleDateString()}
                              </div>
                            </div>
                          </div>

                          {/* Warranty Status Banner */}
                          <div className={`p-3 rounded-xl border flex items-center justify-between ${
                            wStatus.isActive
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                              : 'bg-rose-50 border-rose-300 text-rose-900'
                          }`}>
                            <div className="flex items-center gap-2">
                              {wStatus.isActive ? (
                                <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                              ) : (
                                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
                              )}
                              <div>
                                <div className="text-xs font-bold uppercase tracking-wider">
                                  {wStatus.isActive ? `Active Warranty (${wStatus.remaining} Days Remaining)` : `Warranty Expired (${Math.abs(wStatus.remaining)} Days Ago)`}
                                </div>
                                <div className="text-[11px] opacity-80">
                                  {inv.warranty_period || `${warrantyDays} Days Warranty`} • Valid until {wStatus.expiryStr}
                                </div>
                              </div>
                            </div>
                            <span className={`text-xs font-black font-mono px-2 py-0.5 rounded-full ${
                              wStatus.isActive ? 'bg-emerald-200 text-emerald-950' : 'bg-rose-200 text-rose-950'
                            }`}>
                              {wStatus.isActive ? 'VALID' : 'EXPIRED'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 2. Repair Service History */}
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between text-xs font-bold uppercase">
                  <span className="flex items-center gap-1.5">
                    <Wrench className="w-4 h-4 text-purple-400" />
                    <span>Past Repair History ({matchingRepairs.length} records)</span>
                  </span>
                  <span className="text-[11px] font-normal text-slate-300">
                    Service Warranty Records
                  </span>
                </div>

                {matchingRepairs.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-400 italic">
                    No previous repair job recorded for this IMEI.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                    {matchingRepairs.map((rep) => {
                      const repWarranty = calculateWarrantyRemaining(
                        rep.delivered_date || rep.created_at || new Date().toISOString(),
                        rep.warranty_days || 30
                      );

                      return (
                        <div key={rep.id} className="p-3.5 space-y-2 hover:bg-slate-50 transition-colors">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-xs bg-purple-100 text-purple-800 px-2 py-0.5 rounded border border-purple-200">
                                {rep.job_number}
                              </span>
                              <span className="font-bold text-xs text-slate-800">{rep.phone_model}</span>
                            </div>
                            <span className="text-[11px] font-bold text-slate-500 uppercase">
                              Status: <span className="text-slate-800">{rep.status}</span>
                            </span>
                          </div>

                          <div className="text-xs text-slate-600">
                            <div><span className="font-medium text-slate-500">Problem:</span> {rep.problem_description}</div>
                            {rep.work_done && (
                              <div className="text-emerald-700 font-semibold mt-0.5">
                                ✓ Work Done: {rep.work_done}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-100">
                            <span className="text-slate-500">
                              Technician: <span className="font-bold text-slate-700">{rep.technician_name ? rep.technician_name.split(' ')[0] : 'Unassigned'}</span>
                            </span>
                            <span className={`font-bold ${repWarranty.isActive ? 'text-emerald-700' : 'text-slate-400'}`}>
                              Service Warranty: {repWarranty.isActive ? `Active (${repWarranty.remaining}d left)` : 'Expired'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Quick Action: Intake device if walk-in customer */}
              {onOpenRepairIntake && (
                <div className="p-3 bg-brand-50 rounded-xl border border-brand-200 flex items-center justify-between">
                  <div className="text-xs text-brand-900">
                    <span className="font-bold">Need to book this device for repair?</span>
                    <div className="text-[11px] text-brand-700 mt-0.5">
                      Click below to prefill this IMEI and customer into the New Repair Intake form.
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      const firstInv = matchingInvoices[0];
                      const firstRep = matchingRepairs[0];
                      onOpenRepairIntake({
                        imei: cleanQuery,
                        phoneModel: firstInv?.phone_model || firstRep?.phone_model || '',
                        customerName: firstInv?.customer_name || firstRep?.customer_name || '',
                        customerPhone: firstInv?.customer_phone || firstRep?.customer_phone || '',
                      });
                      onClose();
                    }}
                    className="px-3 py-1.5 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm shrink-0 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Intake Device</span>
                  </button>
                </div>
              )}

            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
          <button
            onClick={handlePrint}
            disabled={cleanQuery.length < 8}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl text-xs font-bold text-slate-700 transition-colors cursor-pointer disabled:opacity-40"
          >
            <Printer className="w-4 h-4 text-slate-600" />
            <span>Print Verification Slip</span>
          </button>

          <button
            onClick={onClose}
            className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>

      </div>
    </div>
  );
};
