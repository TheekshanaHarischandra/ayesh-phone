import React, { useState, useMemo } from 'react';
import { useShop } from '../../context/ShopContext';
import { useAuth } from '../../context/AuthContext';
import { dataStore } from '../../lib/dataStore';
import { Repair, Profile } from '../../types/database';
import { 
  X, Briefcase, CheckCircle, DollarSign, Calendar, 
  Printer, User, Wrench, ShieldCheck, CheckSquare, Square,
  RotateCcw, History, AlertTriangle, Save, Check, Filter
} from 'lucide-react';

interface TechnicianPayoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTechnicianId?: string;
}

type TabType = 'all' | 'delivered' | 'completed' | 'in_progress' | 'history';

export const TechnicianPayoutModal: React.FC<TechnicianPayoutModalProps> = ({
  isOpen,
  onClose,
  defaultTechnicianId
}) => {
  const { settings, currency } = useShop();
  const { user, isOwner } = useAuth();
  
  const technicians = useMemo(() => {
    return dataStore.profiles.filter((p) => p.role === 'technician' || p.role === 'owner');
  }, [dataStore.profiles]);

  const [selectedTechId, setSelectedTechId] = useState<string>(
    defaultTechnicianId || technicians[0]?.id || ''
  );
  const [activeTab, setActiveTab] = useState<TabType>('all');
  const [selectedJobIds, setSelectedJobIds] = useState<string[]>([]);
  const [customCommissions, setCustomCommissions] = useState<Record<string, number>>({});
  const [savedJobIds, setSavedJobIds] = useState<Record<string, boolean>>({});
  const [payoutNotes, setPayoutNotes] = useState<string>('');
  const [showSlip, setShowSlip] = useState<boolean>(false);
  const [confirmingSettle, setConfirmingSettle] = useState<boolean>(false);
  const [noticeMessage, setNoticeMessage] = useState<string>('');
  const [lastPayoutSummary, setLastPayoutSummary] = useState<{
    techName: string;
    totalAmount: number;
    count: number;
    date: string;
    jobs: Repair[];
  } | null>(null);

  const selectedTech = useMemo(() => {
    return technicians.find((t) => t.id === selectedTechId) || technicians[0];
  }, [technicians, selectedTechId]);

  // Find all repairs assigned to this technician
  const techRepairs = useMemo(() => {
    if (!selectedTech) return [];
    return dataStore.repairs.filter((r) => r.technician_id === selectedTech.id);
  }, [dataStore.repairs, selectedTech]);

  // Filtered lists by status
  const deliveredJobs = useMemo(() => {
    return techRepairs.filter((r) => r.status === 'delivered' && !r.technician_commission_paid);
  }, [techRepairs]);

  const completedJobs = useMemo(() => {
    return techRepairs.filter((r) => r.status === 'completed' && !r.technician_commission_paid);
  }, [techRepairs]);

  const inProgressJobs = useMemo(() => {
    return techRepairs.filter((r) => 
      r.status !== 'completed' && r.status !== 'delivered' && 
      !r.technician_commission_paid
    );
  }, [techRepairs]);

  // All active unsettled jobs
  const allActiveJobs = useMemo(() => {
    return techRepairs.filter((r) => !r.technician_commission_paid);
  }, [techRepairs]);

  // Eligible jobs for month-end payout settlement (completed + delivered)
  const eligibleSettleJobs = useMemo(() => {
    return techRepairs.filter((r) => 
      (r.status === 'completed' || r.status === 'delivered') && !r.technician_commission_paid
    );
  }, [techRepairs]);

  // Paid jobs history
  const paidJobs = useMemo(() => {
    return techRepairs.filter((r) => r.technician_commission_paid);
  }, [techRepairs]);

  // Displayed jobs according to active tab
  const displayedJobs = useMemo(() => {
    switch (activeTab) {
      case 'delivered':
        return deliveredJobs;
      case 'completed':
        return completedJobs;
      case 'in_progress':
        return inProgressJobs;
      case 'history':
        return paidJobs;
      case 'all':
      default:
        return allActiveJobs;
    }
  }, [activeTab, deliveredJobs, completedJobs, inProgressJobs, paidJobs, allActiveJobs]);

  // Calculate commission for a repair
  const getCommissionForRepair = (r: Repair): number => {
    if (typeof customCommissions[r.id] === 'number') {
      return customCommissions[r.id];
    }
    if (typeof r.technician_commission === 'number') {
      return r.technician_commission;
    }
    return 0;
  };

  const handleCommissionInputChange = (jobId: string, val: string) => {
    const num = parseFloat(val);
    setCustomCommissions((prev) => ({
      ...prev,
      [jobId]: isNaN(num) ? 0 : num,
    }));
  };

  // Admin updates commission for an individual job
  const handleUpdateJobCommission = (job: Repair) => {
    if (!isOwner) return;
    const newCommission = customCommissions[job.id] !== undefined
      ? customCommissions[job.id]
      : (job.technician_commission || 0);

    dataStore.updateRepair(job.id, { technician_commission: newCommission });
    setSavedJobIds((prev) => ({ ...prev, [job.id]: true }));
    setNoticeMessage(`✅ Commission for Job ${job.job_number} updated to ${currency} ${newCommission.toLocaleString()}`);

    setTimeout(() => {
      setSavedJobIds((prev) => ({ ...prev, [job.id]: false }));
    }, 2500);
    setTimeout(() => setNoticeMessage(''), 4000);
  };

  // Admin batch updates all altered commissions
  const handleBatchUpdateCommissions = () => {
    if (!isOwner) return;
    const alteredJobIds = Object.keys(customCommissions);
    if (alteredJobIds.length === 0) return;

    alteredJobIds.forEach((id) => {
      dataStore.updateRepair(id, { technician_commission: customCommissions[id] });
    });

    setNoticeMessage(`✅ All ${alteredJobIds.length} job commission updates saved successfully!`);
    setTimeout(() => setNoticeMessage(''), 4000);
  };

  // Reset selected jobs when technician changes
  React.useEffect(() => {
    if (eligibleSettleJobs.length > 0) {
      setSelectedJobIds(eligibleSettleJobs.map((j) => j.id));
    } else {
      setSelectedJobIds([]);
    }
  }, [selectedTechId, eligibleSettleJobs.length]);

  if (!isOpen) return null;

  const toggleSelectJob = (id: string) => {
    setSelectedJobIds((prev) => 
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllEligible = () => {
    if (selectedJobIds.length === eligibleSettleJobs.length) {
      setSelectedJobIds([]);
    } else {
      setSelectedJobIds(eligibleSettleJobs.map((j) => j.id));
    }
  };

  const selectedTotalCommission = eligibleSettleJobs
    .filter((j) => selectedJobIds.includes(j.id))
    .reduce((sum, j) => sum + getCommissionForRepair(j), 0);

  const handlePromptSettle = () => {
    if (!isOwner || !selectedTech || selectedJobIds.length === 0) return;
    setConfirmingSettle(true);
  };

  const handleExecuteSettle = () => {
    if (!isOwner || !selectedTech || selectedJobIds.length === 0) return;
    setConfirmingSettle(false);
    
    const settlingJobs = eligibleSettleJobs.filter((j) => selectedJobIds.includes(j.id));
    const result = dataStore.settleTechnicianCommission(
      selectedTech.id,
      selectedJobIds,
      payoutNotes,
      customCommissions
    );

    setSelectedJobIds([]);
    setCustomCommissions({});
    setPayoutNotes('');
    setNoticeMessage(`🎉 Successfully settled ${result.count} repair jobs (${currency} ${result.totalAmount.toLocaleString()}) for ${result.techName}! Permanent payout expense recorded.`);
    setTimeout(() => setNoticeMessage(''), 5000);

    setLastPayoutSummary({
      techName: result.techName,
      totalAmount: result.totalAmount,
      count: result.count,
      date: new Date().toLocaleDateString(),
      jobs: settlingJobs,
    });
    setShowSlip(true);
  };

  const handlePrintSlip = async () => {
    if (!lastPayoutSummary) return;

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8"/>
        <title>Technician Payout Voucher - ${lastPayoutSummary.techName}</title>
        <style>
          @page { size: A4 portrait; margin: 15mm; }
          * { box-sizing: border-box; }
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a; margin: 0; padding: 24px; background: #fff; }
          .voucher-box { max-width: 650px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 12px; padding: 24px; }
          .header { text-align: center; border-bottom: 2px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 16px; }
          .shop-title { font-size: 22px; font-weight: 900; text-transform: uppercase; margin: 0; color: #1e293b; letter-spacing: 0.5px; }
          .shop-sub { font-size: 12px; color: #64748b; margin-top: 4px; }
          .badge { display: inline-block; margin-top: 10px; padding: 4px 14px; background: #f3e8ff; color: #6b21a8; font-weight: 800; font-size: 11px; border-radius: 20px; text-transform: uppercase; letter-spacing: 0.5px; }
          .meta-row { display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 16px; padding-bottom: 12px; border-bottom: 1px solid #f1f5f9; }
          .meta-label { color: #64748b; font-size: 11px; }
          .meta-value { font-weight: 700; color: #0f172a; margin-top: 2px; }
          table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 8px; }
          th { background: #f8fafc; text-align: left; padding: 8px 10px; font-size: 10px; text-transform: uppercase; color: #64748b; border-bottom: 2px solid #e2e8f0; }
          td { padding: 8px 10px; border-bottom: 1px solid #f1f5f9; }
          .job-no { font-family: monospace; font-weight: 700; color: #7e22ce; }
          .text-right { text-align: right; }
          .total-box { margin-top: 20px; padding: 14px 18px; background: #faf5ff; border: 1px solid #e9d5ff; border-radius: 10px; display: flex; justify-content: space-between; align-items: center; font-size: 15px; font-weight: 800; color: #581c87; }
          .total-val { font-size: 20px; font-family: monospace; }
          .signatures { display: flex; justify-content: space-between; margin-top: 50px; font-size: 11px; color: #64748b; text-align: center; }
          .sign-line { border-top: 1px solid #94a3b8; width: 220px; padding-top: 6px; }
        </style>
      </head>
      <body>
        <div class="voucher-box">
          <div class="header">
            <h1 class="shop-title">${settings.shop_name}</h1>
            <div class="shop-sub">${settings.shop_address} • Tel: ${settings.phone}</div>
            <div class="badge">Technician Commission Payout Voucher</div>
          </div>
          <div class="meta-row">
            <div>
              <div class="meta-label">Technician Name:</div>
              <div class="meta-value">${lastPayoutSummary.techName}</div>
            </div>
            <div class="text-right">
              <div class="meta-label">Payout Date:</div>
              <div class="meta-value">${lastPayoutSummary.date}</div>
            </div>
          </div>
          <div>
            <div style="font-size: 11px; font-weight: bold; text-transform: uppercase; color: #475569; margin-bottom: 4px;">
              Settled Repair Jobs (${lastPayoutSummary.count}):
            </div>
            <table>
              <thead>
                <tr>
                  <th>Job No</th>
                  <th>Device / Model</th>
                  <th class="text-right">Job Fee</th>
                  <th class="text-right">Commission</th>
                </tr>
              </thead>
              <tbody>
                ${lastPayoutSummary.jobs.map((job) => `
                  <tr>
                    <td class="job-no">${job.job_number}</td>
                    <td>${job.phone_model}</td>
                    <td class="text-right">${currency} ${(job.actual_price || job.estimated_price).toLocaleString()}</td>
                    <td class="text-right" style="font-weight: 700;">${currency} ${getCommissionForRepair(job).toLocaleString()}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          <div class="total-box">
            <span>Total Commission Paid:</span>
            <span class="total-val">${currency} ${lastPayoutSummary.totalAmount.toLocaleString()}</span>
          </div>
          <div class="signatures">
            <div class="sign-line">Technician Signature (${lastPayoutSummary.techName})</div>
            <div class="sign-line">Authorized Signatory (Owner / Manager)</div>
          </div>
        </div>
      </body>
      </html>
    `;

    if (window.electronAPI?.printHtml) {
      await window.electronAPI.printHtml({
        html,
        openInBrowser: true,
        defaultName: `Payout_${lastPayoutSummary.techName.replace(/[^a-zA-Z0-9_\-]/g, '_')}_${Date.now()}`,
      });
    } else {
      window.print();
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'delivered':
        return <span className="bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold px-2 py-0.5 rounded-full text-[10px]">Delivered</span>;
      case 'completed':
        return <span className="bg-blue-100 text-blue-800 border border-blue-300 font-bold px-2 py-0.5 rounded-full text-[10px]">Completed</span>;
      case 'in_progress':
        return <span className="bg-amber-100 text-amber-800 border border-amber-300 font-bold px-2 py-0.5 rounded-full text-[10px]">In Progress</span>;
      default:
        return <span className="bg-slate-100 text-slate-700 border border-slate-300 font-bold px-2 py-0.5 rounded-full text-[10px] capitalize">{status}</span>;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white w-full max-w-5xl rounded-2xl shadow-2xl border border-slate-200 flex flex-col max-h-[94vh] overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-purple-600 rounded-xl text-white">
              <Briefcase className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold flex items-center gap-2">
                <span>Technician Repair Jobs & Commission Payouts</span>
                <span className="text-[11px] bg-purple-500/30 text-purple-300 font-mono px-2 py-0.5 rounded-full border border-purple-400/30">
                  {isOwner ? 'Admin Full Access' : 'Technician View'}
                </span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                {isOwner 
                  ? 'Categorized repairs breakdown: Completed, Delivered & In-Progress with Admin commission editor and payout voucher.'
                  : 'Review all repairs and earned commissions allocated by the Admin.'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* If showing printable slip */}
        {showSlip && lastPayoutSummary ? (
          <div className="p-6 overflow-y-auto flex-1 space-y-5">
            <div className="p-6 bg-white border border-slate-300 rounded-2xl shadow-sm max-w-2xl mx-auto font-sans">
              {/* Slip Header */}
              <div className="text-center pb-4 border-b border-slate-200">
                <h2 className="text-xl font-black text-slate-900 uppercase tracking-wider">{settings.shop_name}</h2>
                <p className="text-xs text-slate-500 mt-0.5">{settings.shop_address} • Tel: {settings.phone}</p>
                <div className="inline-block mt-2 px-3 py-1 bg-purple-100 text-purple-900 font-bold text-xs rounded-full uppercase tracking-wider">
                  Technician Commission Payout Voucher
                </div>
              </div>

              {/* Meta */}
              <div className="grid grid-cols-2 gap-4 py-3 text-xs border-b border-slate-100">
                <div>
                  <span className="text-slate-500">Technician Name:</span>
                  <div className="font-bold text-slate-800 text-sm mt-0.5">{lastPayoutSummary.techName}</div>
                </div>
                <div className="text-right">
                  <span className="text-slate-500">Payout Date:</span>
                  <div className="font-mono font-bold text-slate-800 mt-0.5">{lastPayoutSummary.date}</div>
                </div>
              </div>

              {/* Jobs Table */}
              <div className="py-3">
                <div className="text-xs font-bold text-slate-700 uppercase mb-2">Settled Repair Jobs ({lastPayoutSummary.count}):</div>
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] text-slate-500 uppercase font-bold text-left">
                    <tr>
                      <th className="py-1.5 px-2">Job No</th>
                      <th className="py-1.5 px-2">Device / Model</th>
                      <th className="py-1.5 px-2 text-right">Job Fee</th>
                      <th className="py-1.5 px-2 text-right">Commission</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {lastPayoutSummary.jobs.map((job) => (
                      <tr key={job.id}>
                        <td className="py-1.5 px-2 font-mono font-bold text-purple-700">{job.job_number}</td>
                        <td className="py-1.5 px-2 font-medium text-slate-800">{job.phone_model}</td>
                        <td className="py-1.5 px-2 text-right font-mono">{currency} {(job.actual_price || job.estimated_price).toLocaleString()}</td>
                        <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900">
                          {currency} {getCommissionForRepair(job).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Total Box */}
              <div className="p-3 bg-purple-50 rounded-xl border border-purple-200 flex justify-between items-center text-sm font-bold text-purple-950 mt-2">
                <span>Total Commission Paid:</span>
                <span className="text-lg font-black font-mono">
                  {currency} {lastPayoutSummary.totalAmount.toLocaleString()}
                </span>
              </div>

              {/* Signatures */}
              <div className="grid grid-cols-2 gap-8 pt-8 text-xs text-center text-slate-500">
                <div className="border-t border-slate-300 pt-1.5">
                  Technician Signature ({lastPayoutSummary.techName})
                </div>
                <div className="border-t border-slate-300 pt-1.5">
                  Authorized Signatory (Owner / Manager)
                </div>
              </div>
            </div>

            <div className="flex justify-center gap-3">
              <button
                onClick={handlePrintSlip}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Printer className="w-4 h-4" />
                <span>Print Payment Slip</span>
              </button>
              <button
                onClick={() => setShowSlip(false)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl text-xs font-bold cursor-pointer"
              >
                Back to Repairs List
              </button>
            </div>
          </div>
        ) : (
          /* Normal Management View */
          <div className="p-5 overflow-y-auto space-y-4 flex-1">
            {/* Technician Select Tabs */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {technicians.map((tech) => (
                <button
                  key={tech.id}
                  onClick={() => setSelectedTechId(tech.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all shrink-0 cursor-pointer ${
                    selectedTechId === tech.id
                      ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  <span>{tech.full_name}</span>
                </button>
              ))}
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="bg-emerald-50 p-3.5 rounded-xl border border-emerald-200">
                <div className="text-[10px] font-bold text-emerald-700 uppercase">Delivered Jobs</div>
                <div className="text-xl font-black text-emerald-950 font-mono mt-0.5">
                  {deliveredJobs.length} Jobs
                </div>
                <div className="text-[11px] text-emerald-700 mt-0.5 font-medium">
                  {currency} {deliveredJobs.reduce((sum, j) => sum + getCommissionForRepair(j), 0).toLocaleString()} commission
                </div>
              </div>

              <div className="bg-blue-50 p-3.5 rounded-xl border border-blue-200">
                <div className="text-[10px] font-bold text-blue-700 uppercase">Completed (Ready)</div>
                <div className="text-xl font-black text-blue-950 font-mono mt-0.5">
                  {completedJobs.length} Jobs
                </div>
                <div className="text-[11px] text-blue-700 mt-0.5 font-medium">
                  {currency} {completedJobs.reduce((sum, j) => sum + getCommissionForRepair(j), 0).toLocaleString()} commission
                </div>
              </div>

              <div className="bg-amber-50 p-3.5 rounded-xl border border-amber-200">
                <div className="text-[10px] font-bold text-amber-700 uppercase">In Progress</div>
                <div className="text-xl font-black text-amber-950 font-mono mt-0.5">
                  {inProgressJobs.length} Jobs
                </div>
                <div className="text-[11px] text-amber-700 mt-0.5 font-medium">
                  Under technician repair
                </div>
              </div>

              <div className="bg-purple-50 p-3.5 rounded-xl border border-purple-200">
                <div className="text-[10px] font-bold text-purple-700 uppercase">Total Settled History</div>
                <div className="text-xl font-black text-purple-950 font-mono mt-0.5">
                  {paidJobs.length} Jobs
                </div>
                <div className="text-[11px] text-purple-700 mt-0.5 font-medium">
                  {currency} {paidJobs.reduce((sum, j) => sum + (j.technician_commission || 0), 0).toLocaleString()} paid
                </div>
              </div>
            </div>

            {/* Notice Message Toast */}
            {noticeMessage && (
              <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl text-xs font-bold flex items-center justify-between animate-in fade-in">
                <span>{noticeMessage}</span>
                <button type="button" onClick={() => setNoticeMessage('')} className="text-emerald-700 hover:text-emerald-900 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Categorized Filter Tabs (Complete, Delivered, In-Progress, History) */}
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setActiveTab('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'all'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <span>All Active Repairs ({allActiveJobs.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('delivered')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'delivered'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  }`}
                >
                  <CheckCircle className="w-3.5 h-3.5" />
                  <span>Delivered ({deliveredJobs.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('completed')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'completed'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                  }`}
                >
                  <Briefcase className="w-3.5 h-3.5" />
                  <span>Completed ({completedJobs.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('in_progress')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'in_progress'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                  }`}
                >
                  <Wrench className="w-3.5 h-3.5" />
                  <span>In Progress ({inProgressJobs.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('history')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'history'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'bg-purple-50 text-purple-700 hover:bg-purple-100'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Settled History ({paidJobs.length})</span>
                </button>
              </div>

              {/* Batch Save Button for Owner */}
              {isOwner && activeTab !== 'history' && Object.keys(customCommissions).length > 0 && (
                <button
                  type="button"
                  onClick={handleBatchUpdateCommissions}
                  className="px-3 py-1.5 bg-purple-700 hover:bg-purple-600 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save All Changes</span>
                </button>
              )}
            </div>

            {/* Jobs List / Table */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
              {/* Table Subheader with Selection for Settle */}
              {isOwner && (activeTab === 'all' || activeTab === 'completed' || activeTab === 'delivered') && (
                <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={toggleSelectAllEligible}
                      disabled={eligibleSettleJobs.length === 0}
                      className="p-1 text-slate-600 hover:text-purple-600 disabled:opacity-40 cursor-pointer"
                      title={selectedJobIds.length === eligibleSettleJobs.length ? "Deselect All" : "Select All Completed/Delivered for Settlement"}
                    >
                      {selectedJobIds.length > 0 && selectedJobIds.length === eligibleSettleJobs.length ? (
                        <CheckSquare className="w-4 h-4 text-purple-600" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                    <span className="font-bold text-slate-700">
                      Select for Month-End Payout ({selectedJobIds.length} of {eligibleSettleJobs.length} eligible selected)
                    </span>
                  </div>
                  <span className="font-mono font-black text-purple-800">
                    Selected Total: {currency} {selectedTotalCommission.toLocaleString()}
                  </span>
                </div>
              )}

              {displayedJobs.length === 0 ? (
                <div className="p-10 text-center text-slate-400 text-xs">
                  <Wrench className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="font-bold text-slate-600">No repairs found in this category.</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">No {activeTab.replace('_', ' ')} repairs recorded for {selectedTech?.full_name}.</p>
                </div>
              ) : (
                <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 text-xs">
                  {displayedJobs.map((job) => {
                    const isEligible = (job.status === 'completed' || job.status === 'delivered') && !job.technician_commission_paid;
                    const isSelected = selectedJobIds.includes(job.id);
                    const comm = getCommissionForRepair(job);
                    const isSaved = !!savedJobIds[job.id];
                    const repairFee = job.actual_price || job.estimated_price || 0;
                    const partsCost = (job.parts_used || []).reduce((sum, p) => sum + ((p.cost_price || 0) * (p.quantity || 1)), 0);

                    return (
                      <div
                        key={job.id}
                        className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                          isSelected ? 'bg-purple-50/50' : 'hover:bg-slate-50'
                        }`}
                      >
                        {/* Job Left: Checkbox (Owner), Job No, Model, Customer, Problem */}
                        <div className="flex items-start gap-3 min-w-0">
                          {isOwner && isEligible && (
                            <button
                              type="button"
                              onClick={() => toggleSelectJob(job.id)}
                              className="mt-0.5 text-purple-600 cursor-pointer"
                            >
                              {isSelected ? (
                                <CheckSquare className="w-4 h-4 text-purple-600" />
                              ) : (
                                <Square className="w-4 h-4 text-slate-400" />
                              )}
                            </button>
                          )}

                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono font-bold text-purple-700 bg-purple-100 px-2 py-0.5 rounded text-[11px]">
                                {job.job_number}
                              </span>
                              <span className="font-bold text-slate-900 text-sm">
                                {job.phone_model}
                              </span>
                              {getStatusBadge(job.status)}
                              {job.technician_commission_paid && (
                                <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                                  <Check className="w-3 h-3" /> Settled
                                </span>
                              )}
                            </div>

                            <div className="text-[11px] text-slate-500">
                              Customer: <strong className="text-slate-700">{job.customer_name || 'Walk-in'}</strong>
                              {job.customer_phone ? ` (${job.customer_phone})` : ''} • Issue: <span className="text-slate-600">{job.problem_description}</span>
                            </div>

                            <div className="text-[10px] text-slate-400 flex items-center gap-3">
                              <span>Fee: <strong className="text-slate-700 font-mono">{currency} {repairFee.toLocaleString()}</strong></span>
                              {partsCost > 0 && <span>Parts: <span className="font-mono text-slate-600">{currency} {partsCost.toLocaleString()}</span></span>}
                              {job.received_date && <span>Received: {job.received_date}</span>}
                              {job.completed_date && <span>Completed: {new Date(job.completed_date).toLocaleDateString()}</span>}
                            </div>
                          </div>
                        </div>

                        {/* Job Right: Commission Editor (Owner Only) OR Read-Only Figure (Staff / Tech) */}
                        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                          {isOwner && !job.technician_commission_paid ? (
                            /* ADMIN OWNER EDIT & UPDATE OPTION */
                            <div className="flex items-center gap-2">
                              <div className="text-right">
                                <label className="text-[10px] font-bold text-purple-700 block">
                                  Commission ({currency})
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  step="50"
                                  value={customCommissions[job.id] !== undefined ? customCommissions[job.id] : comm}
                                  onChange={(e) => handleCommissionInputChange(job.id, e.target.value)}
                                  className="w-24 px-2 py-1 bg-white border border-purple-300 rounded-lg font-mono font-bold text-xs text-purple-900 text-right focus:outline-none focus:ring-2 focus:ring-purple-500 shadow-2xs"
                                  placeholder="0"
                                  title="Enter commission amount for this repair job"
                                />
                              </div>

                              <button
                                type="button"
                                onClick={() => handleUpdateJobCommission(job)}
                                className={`mt-3.5 px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition-all cursor-pointer ${
                                  isSaved
                                    ? 'bg-emerald-600 text-white shadow-sm'
                                    : 'bg-purple-600 hover:bg-purple-500 text-white active:scale-95 shadow-sm'
                                }`}
                                title="Update commission for this repair"
                              >
                                {isSaved ? (
                                  <>
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Saved</span>
                                  </>
                                ) : (
                                  <>
                                    <Save className="w-3.5 h-3.5" />
                                    <span>Update</span>
                                  </>
                                )}
                              </button>
                            </div>
                          ) : (
                            /* STRICTLY READ-ONLY VIEW FOR STAFF AND TECHNICIANS */
                            <div className="text-right">
                              <span className="text-[10px] font-bold text-slate-500 block uppercase">
                                Commission
                              </span>
                              <div className="font-mono font-black text-sm text-purple-900 bg-purple-50 px-3 py-1 rounded-lg border border-purple-200 inline-block">
                                {currency} {comm.toLocaleString()}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Payout Reference Note (Owner Settle Mode) */}
            {isOwner && activeTab !== 'history' && eligibleSettleJobs.length > 0 && (
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Payout Reference / Note (Optional)
                </label>
                <input
                  type="text"
                  value={payoutNotes}
                  onChange={(e) => setPayoutNotes(e.target.value)}
                  placeholder="e.g. Month-end commission payout cash settlement"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>
            )}
          </div>
        )}

        {/* Footer Actions */}
        {!showSlip && (
          <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
            <div className="text-xs text-slate-500 font-medium">
              {isOwner 
                ? 'Admin can assign commission to each repair and settle completed jobs to generate payment vouchers.'
                : 'Technician commission records are strictly maintained and verified by Admin.'}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Close
              </button>
              {isOwner && activeTab !== 'history' && (
                <button
                  type="button"
                  onClick={handlePromptSettle}
                  disabled={selectedJobIds.length === 0}
                  className={`px-5 py-2 rounded-xl text-xs font-black shadow-md transition-all flex items-center gap-1.5 ${
                    selectedJobIds.length > 0
                      ? 'bg-purple-600 hover:bg-purple-500 text-white cursor-pointer active:scale-98 shadow-purple-600/30'
                      : 'bg-slate-300 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <CheckCircle className="w-4 h-4" />
                  <span>Settle & Pay ({currency} {selectedTotalCommission.toLocaleString()})</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Month-End Confirmation Modal to prevent accidental clicks */}
        {confirmingSettle && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 text-slate-800 animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center gap-3 text-purple-700">
                <div className="p-2.5 bg-purple-100 rounded-xl">
                  <AlertTriangle className="w-6 h-6 text-purple-700" />
                </div>
                <div>
                  <h4 className="text-base font-bold text-slate-900">Confirm Month-End Settlement</h4>
                  <p className="text-xs text-slate-500">Technician Payout Confirmation</p>
                </div>
              </div>

              <div className="my-4 p-3.5 bg-purple-50 rounded-xl border border-purple-100 text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-600">Technician:</span>
                  <strong className="text-purple-950">{selectedTech?.full_name}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Selected Jobs Count:</span>
                  <strong className="text-purple-950">{selectedJobIds.length} repair jobs</strong>
                </div>
                <div className="flex justify-between border-t border-purple-200/60 pt-1.5">
                  <span className="text-slate-700 font-bold">Total Payout Amount:</span>
                  <strong className="text-purple-950 text-sm font-black font-mono">{currency} {selectedTotalCommission.toLocaleString()}</strong>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 mb-5 leading-relaxed">
                This will mark these jobs as settled, record an expense in the shop accounts, and generate a printable payout voucher.
              </p>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmingSettle(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleExecuteSettle}
                  className="px-5 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-black shadow-md shadow-purple-600/30 transition-all cursor-pointer"
                >
                  Yes, Confirm & Pay
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
