import { PrintRepairIntakeModal } from '../../components/common/PrintRepairIntakeModal';
import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useShop } from '../../context/ShopContext';
import { dataStore } from '../../lib/dataStore';
import { todayLocal } from '../../lib/dates';
import { Repair, RepairStatus, Product, Profile } from '../../types/database';
import { 
  Wrench, Search, Plus, Filter, Smartphone, CheckCircle, 
  Clock, CheckCircle2, Truck, AlertCircle, Share2, 
  Printer, User, Tag, Calendar, ShieldCheck, Briefcase,
  Eye, EyeOff, AlertTriangle, Trash2, PackageCheck, Banknote,
  CreditCard, X, Lock, FileText, ChevronRight
} from 'lucide-react';
import { Modal } from '../../components/common/Modal';
import { PrintServiceReportModal } from '../../components/common/PrintServiceReportModal';
import { TechnicianPayoutModal } from '../../components/common/TechnicianPayoutModal';
import { ImeiWarrantyModal } from '../../components/common/ImeiWarrantyModal';
import { openWhatsAppChat, buildTemplateMessage } from '../../lib/whatsapp';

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

export const RepairsPage: React.FC = () => {
  const { user, role, isOwner, isTechnician } = useAuth();
  const { settings, currency } = useShop();

  const [repairs, setRepairs] = useState<Repair[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [technicians, setTechnicians] = useState<Profile[]>([]);

  // Search & Filter
  const [searchImeiQuery, setSearchImeiQuery] = useState('');
  const [selectedRepairIndex, setSelectedRepairIndex] = useState(0);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [revealedPasscodes, setRevealedPasscodes] = useState<Record<string, boolean>>({});

  // Intake Modal
  const [showIntakeModal, setShowIntakeModal] = useState(false);
  const [intakeCustomerName, setIntakeCustomerName] = useState('');
  const [intakeCustomerPhone, setIntakeCustomerPhone] = useState('');
  const [intakePhoneModel, setIntakePhoneModel] = useState('');
  const [intakeImei, setIntakeImei] = useState('');
  const [intakePasscode, setIntakePasscode] = useState('');
  const [intakeProblem, setIntakeProblem] = useState('');
  const [intakeEstimatedPrice, setIntakeEstimatedPrice] = useState('');
  const [intakeAdvancePaid, setIntakeAdvancePaid] = useState('');
  const [intakeTechnicianId, setIntakeTechnicianId] = useState('');
  const [intakeWarrantyDays, setIntakeWarrantyDays] = useState('30');
  const [intakeExpectedDelivery, setIntakeExpectedDelivery] = useState('');
  const [intakeError, setIntakeError] = useState('');

  // Job Sheet (Update Repair) Modal
  const [selectedRepair, setSelectedRepair] = useState<Repair | null>(null);
  const [showJobSheetModal, setShowJobSheetModal] = useState(false);
  const [jobStatus, setJobStatus] = useState<RepairStatus>('received');
  const [jobWorkDone, setJobWorkDone] = useState('');
  const [jobTechNotes, setJobTechNotes] = useState('');
  const [jobActualPrice, setJobActualPrice] = useState('');
  const [jobAdvancePaid, setJobAdvancePaid] = useState('');
  const [jobTechId, setJobTechId] = useState('');
  const [jobImei, setJobImei] = useState('');
  const [isPriceUnlocked, setIsPriceUnlocked] = useState(false);
  const [adminApprovalModalOpen, setAdminApprovalModalOpen] = useState(false);
  const [adminPinInput, setAdminPinInput] = useState('');
  const [adminPinError, setAdminPinError] = useState('');

  // Staff Quick Customer Status Lookup
  const [customerLookupQuery, setCustomerLookupQuery] = useState('');

  // Searchable Parts Picker
  const [partSearch, setPartSearch] = useState('');
  const [selectedPartIndex, setSelectedPartIndex] = useState(0);
  const [selectedPartId, setSelectedPartId] = useState('');
  const [partQty, setPartQty] = useState('1');
  const [partError, setPartError] = useState('');

  // Deliver with Balance Settlement Modal
  const [showDeliverModal, setShowDeliverModal] = useState(false);
  const [deliverRepair, setDeliverRepair] = useState<Repair | null>(null);
  const [deliverCollectAmount, setDeliverCollectAmount] = useState('');
  const [deliverPayMethod, setDeliverPayMethod] = useState<'cash' | 'card' | 'credit'>('cash');

  // Print Service Report & Final Warranty
  const [reportRepair, setReportRepair] = useState<Repair | null>(null);
  const [showReportModal, setShowReportModal] = useState(false);

  const [showPayoutModal, setShowPayoutModal] = useState(false);
  const [intakeSlipRepair, setIntakeSlipRepair] = useState<Repair | null>(null);
  const [showWarrantyModal, setShowWarrantyModal] = useState(false);

  const handleDeliverInPOS = (repair: Repair) => {
    // Switch to Selling / POS tab and immediately load this repair job
    window.dispatchEvent(new CustomEvent('pos:switch-tab', { detail: { tab: 'pos' } }));
    setTimeout(() => {
      window.dispatchEvent(new CustomEvent('pos:select-repair-job', { detail: { repairId: repair.id } }));
    }, 60);
  };

  const todayStr = todayLocal();

  useEffect(() => {
    const update = () => {
      let list = dataStore.repairs;
      if (isTechnician && user) {
        list = list.filter((r) => r.technician_id === user.id);
        // Technicians see jobs in FIFO order (oldest received first to work systematically)
        list = [...list].sort((a, b) => new Date(a.received_date).getTime() - new Date(b.received_date).getTime());
      } else {
        list = [...list].sort((a, b) => new Date(b.received_date).getTime() - new Date(a.received_date).getTime());
      }
      setRepairs([...list]);
      setProducts(dataStore.getProducts(role));
      setTechnicians(dataStore.profiles.filter((p) => p.role === 'technician' || p.role === 'owner'));

      // If selectedRepair is currently open, refresh it
      if (selectedRepair) {
        const fresh = dataStore.repairs.find(r => r.id === selectedRepair.id);
        if (fresh) setSelectedRepair({ ...fresh });
      }
    };
    update();
    const unsub = dataStore.subscribe(update);
    return unsub;
  }, [user, role, isTechnician, selectedRepair?.id]);

  // IMEI validation checks: Optional if device is dead / has no power
  const isImeiFilled = intakeImei.trim().length > 0;
  const isImeiValid = !isImeiFilled || isValidLuhnIMEI(intakeImei.trim());

  // Check if an open repair already exists for this IMEI (only if IMEI is provided and not N/A)
  const openRepairForImei = isImeiFilled && intakeImei.trim().length >= 10 && !intakeImei.trim().toLowerCase().includes('n/a')
    ? dataStore.repairs.find(
        (r) =>
          r.imei &&
          r.imei.toLowerCase() === intakeImei.trim().toLowerCase() &&
          r.status !== 'delivered' &&
          r.status !== 'cancelled'
      )
    : null;

  // Customer status lookup result for shop staff (Matching IMEI, Phone, Job No, Name)
  const customerLookupResults = customerLookupQuery.trim().length >= 2
    ? dataStore.repairs.filter((r) => {
        const qRaw = customerLookupQuery.trim().toLowerCase();
        const qClean = qRaw.replace(/[^a-zA-Z0-9]/g, '');
        const rImei = (r.imei || '').toLowerCase().replace(/[^a-zA-Z0-9]/g, '');
        const rPhone = (r.customer_phone || '').replace(/[^0-9]/g, '');
        const rJob = (r.job_number || '').toLowerCase();
        const rName = (r.customer_name || '').toLowerCase();
        const rModel = (r.phone_model || '').toLowerCase();

        return (
          (qClean.length >= 2 && rImei.includes(qClean)) ||
          (qClean.length >= 2 && rPhone.includes(qClean)) ||
          rJob.includes(qRaw) ||
          rJob.includes(qClean) ||
          rName.includes(qRaw) ||
          rModel.includes(qRaw)
        );
      }).slice(0, 5)
    : [];

  const handleCreateIntake = (e: React.FormEvent) => {
    e.preventDefault();
    setIntakeError('');

    if (!intakeCustomerName.trim() || !intakeCustomerPhone.trim() || !intakePhoneModel.trim() || !intakeProblem.trim()) {
      setIntakeError('Please fill all required repair intake details (Customer Name, Phone, Device Model & Issue).');
      return;
    }

    if (isImeiFilled && !isValidLuhnIMEI(intakeImei.trim())) {
      setIntakeError('Invalid IMEI: If entering IMEI, it must be 15 digits with valid Luhn checksum.');
      return;
    }

    const assignedTech = technicians.find((t) => t.id === intakeTechnicianId);

    const estParsed = parseFloat(intakeEstimatedPrice);
    const estimatedPrice = isNaN(estParsed) ? 0 : Math.max(0, estParsed);

    const advParsed = parseFloat(intakeAdvancePaid);
    const advancePaid = isNaN(advParsed) ? 0 : Math.max(0, advParsed);

    const created = dataStore.createRepair({
      customer_name: intakeCustomerName.trim(),
      customer_phone: intakeCustomerPhone.trim(),
      phone_model: intakePhoneModel.trim(),
      imei: intakeImei.trim() || 'N/A (No Power)',
      passcode: intakePasscode.trim() || 'None',
      problem_description: intakeProblem.trim(),
      estimated_price: estimatedPrice,
      actual_price: estimatedPrice,
      advance_paid: advancePaid,
      status: 'received',
      technician_id: intakeTechnicianId || undefined,
      technician_name: assignedTech?.full_name,
      technician_commission: 0,
      expected_delivery_date: intakeExpectedDelivery || undefined,
      warranty_days: parseInt(intakeWarrantyDays) || 30,
      created_by: user?.id,
    });

    // Reset and close
    setIntakeCustomerName('');
    setIntakeCustomerPhone('');
    setIntakePhoneModel('');
    setIntakeImei('');
    setIntakePasscode('');
    setIntakeProblem('');
    setIntakeEstimatedPrice('');
    setIntakeAdvancePaid('');
    setIntakeTechnicianId('');
    setIntakeExpectedDelivery('');
    setIntakeWarrantyDays('30');
    setIntakeError('');
    setShowIntakeModal(false);
    setIntakeSlipRepair(created);
  };

  const openJobSheet = (repair: Repair) => {
    setSelectedRepair(repair);
    setIsPriceUnlocked(false);
    setAdminPinInput('');
    setAdminPinError('');
    setJobStatus(repair.status);
    setJobWorkDone(repair.work_done || '');
    setJobTechNotes(repair.technician_notes || '');
    setJobActualPrice(repair.actual_price.toString());
    setJobAdvancePaid(repair.advance_paid.toString());
    setJobTechId(repair.technician_id || '');
    setJobImei(repair.imei || '');
    setPartSearch('');
    setSelectedPartId('');
    setPartQty('1');
    setPartError('');
    setShowJobSheetModal(true);
  };

  const handleSaveJobSheet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRepair) return;

    // If changing to delivered and there is a balance due, trigger delivery settlement
    const actParsed = parseFloat(jobActualPrice);
    const finalActual = isNaN(actParsed) ? selectedRepair.actual_price : Math.max(0, actParsed);
    const advParsed = parseFloat(jobAdvancePaid);
    const finalAdvance = isNaN(advParsed) ? selectedRepair.advance_paid : Math.max(0, advParsed);
    const balanceDue = finalActual - finalAdvance;

    if (jobStatus === 'delivered' && selectedRepair.status !== 'delivered' && balanceDue > 0) {
      setShowJobSheetModal(false);
      setDeliverRepair({
        ...selectedRepair,
        actual_price: finalActual,
        advance_paid: finalAdvance,
        status: jobStatus,
        work_done: jobWorkDone,
        technician_notes: jobTechNotes,
        technician_id: isTechnician ? selectedRepair.technician_id : jobTechId,
      });
      setDeliverCollectAmount(balanceDue.toFixed(2));
      setShowDeliverModal(true);
      return;
    }

    const effectiveTechId = isTechnician ? selectedRepair.technician_id : jobTechId;
    const assignedTech = technicians.find((t) => t.id === effectiveTechId);

    dataStore.updateRepair(selectedRepair.id, {
      imei: jobImei.trim() || selectedRepair.imei || 'N/A (No Power)',
      status: jobStatus,
      work_done: jobWorkDone,
      technician_notes: jobTechNotes,
      actual_price: finalActual,
      advance_paid: finalAdvance,
      technician_id: effectiveTechId || undefined,
      technician_name: isTechnician 
        ? selectedRepair.technician_name 
        : (assignedTech?.full_name || (effectiveTechId ? selectedRepair.technician_name : undefined)),
    });

    setShowJobSheetModal(false);
  };

  const handleConfirmDeliverySettlement = () => {
    if (!deliverRepair) return;
    const collected = parseFloat(deliverCollectAmount) || 0;
    dataStore.deliverRepair(deliverRepair.id, {
      advance_paid: deliverRepair.advance_paid,
      actual_price: deliverRepair.actual_price,
      work_done: deliverRepair.work_done,
      technician_notes: deliverRepair.technician_notes,
      technician_id: deliverRepair.technician_id,
      technician_name: deliverRepair.technician_name,
    }, collected, deliverPayMethod);

    setShowDeliverModal(false);
    setDeliverRepair(null);
  };

  // Add spare part with stock validation
  const handleAddPart = () => {
    setPartError('');
    if (!selectedRepair || !selectedPartId) return;
    const prod = products.find((p) => p.id === selectedPartId);
    if (!prod) return;

    const qty = parseInt(partQty, 10) || 0;
    if (qty < 1) {
      setPartError('Quantity must be at least 1.');
      return;
    }
    if (qty > prod.quantity) {
      setPartError(`Cannot add ${qty} units. Only ${prod.quantity} available in stock.`);
      return;
    }

    dataStore.addPartToRepair(selectedRepair.id, {
      product_id: prod.id,
      part_name: prod.name,
      quantity: qty,
      cost_price: prod.cost_price,
      sell_price: prod.sell_price * qty,
    });

    // Update actual price of repair to reflect added part
    const newPrice = (selectedRepair.actual_price || 0) + prod.sell_price * qty;
    setJobActualPrice(newPrice.toString());
    dataStore.updateRepair(selectedRepair.id, { actual_price: newPrice });

    // Refresh selectedRepair state
    const updated = dataStore.repairs.find(r => r.id === selectedRepair.id);
    if (updated) setSelectedRepair({ ...updated });

    setSelectedPartId('');
    setPartQty('1');
    setPartSearch('');
  };

  // Remove spare part and restore stock
  const handleRemovePart = (partId: string) => {
    if (!selectedRepair) return;
    dataStore.removePartFromRepair(selectedRepair.id, partId);
    const updated = dataStore.repairs.find(r => r.id === selectedRepair.id);
    if (updated) {
      setSelectedRepair({ ...updated });
      setJobActualPrice(updated.actual_price.toString());
    }
  };

  const handleSendReadyWhatsApp = (repair: Repair) => {
    const text = buildTemplateMessage(settings.whatsapp_template_repair_ready, {
      customer_name: repair.customer_name,
      phone_model: repair.phone_model,
      imei: repair.imei,
      amount: `${currency} ${(repair.actual_price || repair.estimated_price).toLocaleString()}`,
      shop_name: settings.shop_name,
    });
    openWhatsAppChat(repair.customer_phone, text);
  };

  const handleSendDeliveredWhatsApp = (repair: Repair) => {
    const text = buildTemplateMessage(settings.whatsapp_template_repair_delivered, {
      customer_name: repair.customer_name,
      phone_model: repair.phone_model,
      imei: repair.imei,
      shop_name: settings.shop_name,
    });
    openWhatsAppChat(repair.customer_phone, text);
  };

  // Filter repair parts: items with category 'part' or non-phones
  const availableParts = products.filter(
    (p) =>
      p.is_active &&
      (p.category_name?.toLowerCase().includes('part') || !p.is_phone) &&
      (partSearch.trim() === '' ||
        p.name.toLowerCase().includes(partSearch.toLowerCase()) ||
        p.code.toLowerCase().includes(partSearch.toLowerCase()))
  );

  // Filter repairs for main table
  const filteredRepairs = repairs.filter((r) => {
    const matchesSearch =
      r.imei.toLowerCase().includes(searchImeiQuery.toLowerCase()) ||
      r.job_number.toLowerCase().includes(searchImeiQuery.toLowerCase()) ||
      r.customer_name.toLowerCase().includes(searchImeiQuery.toLowerCase()) ||
      r.customer_phone.includes(searchImeiQuery) ||
      r.phone_model.toLowerCase().includes(searchImeiQuery.toLowerCase());

    if (statusFilter === 'all') return matchesSearch;
    if (statusFilter === 'unrepairable_cancelled') {
      return matchesSearch && (r.status === 'unrepairable' || r.status === 'cancelled');
    }
    return matchesSearch && r.status === statusFilter;
  });

  // Pagination: show 30 at a time, Load More
  const [repairsVisible, setRepairsVisible] = React.useState(30);
  const paginatedRepairs = filteredRepairs.slice(0, repairsVisible);
  // Reset visible count when filters change
  React.useEffect(() => { setRepairsVisible(30); }, [searchImeiQuery, statusFilter]);

  const getStatusBadge = (status: RepairStatus) => {
    switch (status) {
      case 'received':
        return (
          <span className="flex items-center gap-1 bg-amber-100 text-amber-800 text-[11px] font-bold px-2 py-0.5 rounded-full border border-amber-300">
            <Clock className="w-3 h-3" /> Received
          </span>
        );
      case 'in_progress':
        return (
          <span className="flex items-center gap-1 bg-blue-100 text-blue-800 text-[11px] font-bold px-2 py-0.5 rounded-full border border-blue-300">
            <Wrench className="w-3 h-3 animate-spin" /> In Progress
          </span>
        );
      case 'waiting_parts':
        return (
          <span className="flex items-center gap-1 bg-purple-100 text-purple-800 text-[11px] font-bold px-2 py-0.5 rounded-full border border-purple-300">
            <PackageCheck className="w-3 h-3" /> Waiting Parts
          </span>
        );
      case 'completed':
        return (
          <span className="flex items-center gap-1 bg-emerald-100 text-emerald-800 text-[11px] font-bold px-2 py-0.5 rounded-full border border-emerald-300">
            <CheckCircle className="w-3 h-3" /> Completed
          </span>
        );
      case 'delivered':
        return (
          <span className="flex items-center gap-1 bg-slate-100 text-slate-800 text-[11px] font-bold px-2 py-0.5 rounded-full border border-slate-300">
            <CheckCircle2 className="w-3 h-3 text-slate-600" /> Delivered
          </span>
        );
      case 'unrepairable':
        return (
          <span className="flex items-center gap-1 bg-rose-100 text-rose-800 text-[11px] font-bold px-2 py-0.5 rounded-full border border-rose-300">
            <AlertTriangle className="w-3 h-3" /> Unrepairable
          </span>
        );
      case 'cancelled':
        return (
          <span className="flex items-center gap-1 bg-slate-200 text-slate-700 text-[11px] font-bold px-2 py-0.5 rounded-full border border-slate-300">
            <X className="w-3 h-3" /> Cancelled
          </span>
        );
    }
  };

  return (
    <div className="flex-1 flex flex-col p-4 sm:p-5 overflow-hidden bg-slate-100">
      {/* Top Header Bar */}
      <div className="flex items-center justify-between pb-5 border-b border-slate-200 shrink-0">
        <div>
          <h2 className="text-xl font-black text-slate-800 flex items-center gap-2.5">
            <Wrench className="w-6 h-6 text-brand-600" />
            <span>Repair Management System</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            IMEI-centric phone repairs, technician tracking, parts auto-deduction & service warranties
          </p>
        </div>

        {/* Top Header Actions */}
        <div className="flex items-center gap-2">
          {/* Warranty Checker Button */}
          <button
            onClick={() => setShowWarrantyModal(true)}
            className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer active:scale-98"
            title="Check Phone Origin & Warranty"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>IMEI Warranty</span>
          </button>

          {/* Technician Payouts Button */}
          {(isOwner || isTechnician) && (
            <button
              onClick={() => setShowPayoutModal(true)}
              className="flex items-center gap-1.5 px-3 py-2 bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-800 rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer active:scale-98"
              title="Settle Technician Commissions & Print Slips"
            >
              <Briefcase className="w-4 h-4 text-purple-600" />
              <span>Tech Payouts</span>
            </button>
          )}

          {/* Intake Button */}
          {!isTechnician && (
            <button
              onClick={() => {
                setIntakeError('');
                setShowIntakeModal(true);
              }}
              className="flex items-center gap-2 px-3.5 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-xl text-xs font-bold shadow-md shadow-brand-600/30 transition-all active:scale-98 cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>+ New Repair Intake (IMEI)</span>
            </button>
          )}
        </div>
      </div>

      {/* Quick Customer Repair Status Lookup (For Staff when client walks into shop - Hidden for Technicians) */}
      {(!isTechnician || isOwner) && (
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm mt-3 shrink-0">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-brand-600" />
              <span>Customer Walk-in Status Lookup (Check Phone by Number / IMEI)</span>
            </h3>
            <span className="text-[11px] text-slate-500 font-medium">
              Quick status answer for customers visiting the counter
            </span>
          </div>

          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Enter customer phone number, 15-digit IMEI, or job number..."
                value={customerLookupQuery}
                onChange={(e) => setCustomerLookupQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500 font-semibold bg-slate-50/50"
              />
            </div>
            {customerLookupQuery && (
              <button
                type="button"
                onClick={() => setCustomerLookupQuery('')}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {/* Display Status Cards in bounded scrollable area so it NEVER pushes or overlaps tabs */}
          {customerLookupResults.length > 0 ? (
            <div className="mt-2.5 space-y-2 max-h-44 overflow-y-auto pr-1">
              {customerLookupResults.map((result) => {
                const finalPrice = result.actual_price || result.estimated_price;
                const due = finalPrice - (result.advance_paid || 0);

                return (
                  <div 
                    key={result.id} 
                    className="p-3 bg-brand-50/80 rounded-xl border border-brand-200 animate-in fade-in flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-xs text-slate-900 truncate">{result.phone_model}</span>
                        <span className="font-mono text-xs text-brand-700 font-bold bg-white px-2 py-0.5 rounded border border-brand-200">
                          {result.job_number}
                        </span>
                        {getStatusBadge(result.status)}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-1 truncate">
                        Customer: <strong className="text-slate-800">{result.customer_name}</strong> ({result.customer_phone}) · IMEI: <strong className="font-mono text-brand-800 bg-brand-100/60 px-1 py-0.5 rounded">{result.imei}</strong>
                      </div>
                      <div className="mt-1 text-[11px] text-slate-800 font-semibold">
                        Status Info: <span className="font-normal text-slate-600">
                          {result.status === 'received' && '📱 Phone has been registered and is waiting for technician inspection.'}
                          {result.status === 'in_progress' && '🔧 Technician is actively repairing this device right now.'}
                          {result.status === 'waiting_parts' && '⏳ Waiting for spare replacement parts from supplier before finishing.'}
                          {result.status === 'completed' && '✅ Repair is 100% completed and fully tested! Customer can collect device now.'}
                          {result.status === 'delivered' && '📦 Device was already handed over to the customer.'}
                          {result.status === 'unrepairable' && '⚠️ Inspected: Phone cannot be repaired. Device ready for return.'}
                          {result.status === 'cancelled' && '❌ Repair cancelled by customer.'}
                        </span>
                      </div>
                    </div>

                    <div className="sm:text-right shrink-0 bg-white p-2 rounded-xl border border-brand-100">
                      <div className="text-[10px] text-slate-500 font-medium">Payment to Collect:</div>
                      <div className="font-black text-xs text-slate-900">
                        Total: {currency} {finalPrice.toLocaleString()}
                      </div>
                      <div className="text-[10px] text-emerald-700 font-semibold">
                        Adv: {currency} {(result.advance_paid || 0).toLocaleString()}
                      </div>
                      {due > 0 ? (
                        <div className="text-[11px] font-black text-rose-600 mt-0.5">
                          Due: {currency} {due.toLocaleString()}
                        </div>
                      ) : (
                        <div className="text-[11px] font-black text-emerald-700 mt-0.5">
                          ✓ Paid
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : customerLookupQuery.trim().length >= 2 ? (
            <div className="mt-2 text-xs text-slate-400 italic">
              No active repair found matching "{customerLookupQuery}". Please check the IMEI number (15 digits) or phone number.
            </div>
          ) : null}
        </div>
      )}

      {/* TECHNICIANS SUMMARY & WORKLOAD OVERVIEW (Owner & Admin View) */}
      {(!isTechnician || isOwner) && technicians.length > 0 && (
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm mt-3 shrink-0">
          <div className="flex items-center justify-between mb-2.5">
            <div className="flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-purple-600" />
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Technicians & Repairs Aggregate Summary
              </h3>
            </div>
            <button
              onClick={() => setShowPayoutModal(true)}
              className="text-xs text-purple-700 hover:text-purple-900 font-bold flex items-center gap-1 hover:underline cursor-pointer"
            >
              <span>View Settlement Slips & Pay</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {technicians.map((tech) => {
              const techRepairs = repairs.filter((r) => r.technician_id === tech.id);
              const completedRepairs = techRepairs.filter((r) => r.status === 'completed' || r.status === 'delivered');
              const totalRepairRevenue = techRepairs.reduce((sum, r) => sum + (r.actual_price || r.estimated_price || 0), 0);
              
              // Total commission calculation
              const totalCommission = techRepairs.reduce((sum, r) => {
                if (r.technician_commission && r.technician_commission > 0) return sum + r.technician_commission;
                const price = r.actual_price || r.estimated_price || 0;
                if (tech.commission_type === 'percentage') {
                  return sum + Math.round((price * (tech.commission_rate || 15)) / 100);
                } else if (tech.commission_type === 'fixed') {
                  return sum + (tech.commission_rate || 0);
                }
                return sum;
              }, 0);

              const unpaidJobs = completedRepairs.filter((r) => !r.technician_commission_paid);
              const pendingPayout = unpaidJobs.reduce((sum, r) => {
                if (r.technician_commission && r.technician_commission > 0) return sum + r.technician_commission;
                const price = r.actual_price || r.estimated_price || 0;
                if (tech.commission_type === 'percentage') {
                  return sum + Math.round((price * (tech.commission_rate || 15)) / 100);
                }
                return sum + (tech.commission_rate || 0);
              }, 0);

              const isOwnerTech = tech.role === 'owner';
              const payRuleText = isOwnerTech 
                ? 'Shop Owner (100% Direct Shop Revenue)' 
                : 'Manual Admin Allocation per repair job';

              return (
                <div key={tech.id} className="p-3 bg-slate-50 border border-slate-200 rounded-xl hover:border-purple-300 transition-colors">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center font-bold text-xs shrink-0">
                        {tech.full_name.charAt(0)}
                      </div>
                      <div className="truncate">
                        <div className="text-xs font-bold text-slate-800 truncate">{tech.full_name}</div>
                        <div className="text-[10px] text-slate-500 truncate">{payRuleText}</div>
                      </div>
                    </div>
                    {isOwnerTech && (
                      <span className="text-[10px] font-black bg-amber-100 text-amber-800 border border-amber-300 px-1.5 py-0.5 rounded shrink-0">
                        OWNER
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 mt-2.5 pt-2.5 border-t border-slate-200 text-center">
                    <div>
                      <div className="text-[10px] text-slate-400 font-medium">Total Jobs</div>
                      <div className="text-xs font-black text-slate-800 mt-0.5">
                        {techRepairs.length} <span className="text-[10px] font-normal text-slate-400">({completedRepairs.length} done)</span>
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400 font-medium">All Repairs Sum</div>
                      <div className="text-xs font-black text-slate-900 mt-0.5 truncate" title={`LKR ${totalRepairRevenue.toLocaleString()}`}>
                        {currency} {totalRepairRevenue.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-purple-700 font-medium">
                        {isOwnerTech ? 'Retained Revenue' : 'Total Earnings'}
                      </div>
                      <div className="text-xs font-black text-purple-800 mt-0.5 truncate" title={`LKR ${(isOwnerTech ? totalRepairRevenue : totalCommission).toLocaleString()}`}>
                        {currency} {(isOwnerTech ? totalRepairRevenue : totalCommission).toLocaleString()}
                      </div>
                    </div>
                  </div>

                  {!isOwnerTech && pendingPayout > 0 && (
                    <div className="mt-2 flex items-center justify-between bg-purple-50 text-[11px] px-2 py-1 rounded border border-purple-200">
                      <span className="text-purple-700 font-medium">Unpaid Balance:</span>
                      <span className="font-bold text-purple-900 font-mono">
                        {currency} {pendingPayout.toLocaleString()} ({unpaidJobs.length} jobs)
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Search & Filter Controls */}
      <div className="flex items-center justify-between gap-4 my-4 shrink-0">
        {/* IMEI / Phone Search Bar */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search by IMEI (15 digits), Job No, Model, Customer... (Use ↑ ↓ & Enter)"
            value={searchImeiQuery}
            onChange={(e) => {
              setSearchImeiQuery(e.target.value);
              setSelectedRepairIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedRepairIndex((prev) => Math.min(filteredRepairs.length - 1, prev + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedRepairIndex((prev) => Math.max(0, prev - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                if (filteredRepairs.length > 0 && filteredRepairs[selectedRepairIndex]) {
                  openJobSheet(filteredRepairs[selectedRepairIndex]);
                }
              }
            }}
            className="w-full pl-9 pr-4 py-2 bg-white rounded-xl border border-slate-200 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500 shadow-xs"
          />
        </div>

        {/* Status Filter Tabs */}
        <div className="flex items-center bg-white p-1 rounded-xl border border-slate-200 shadow-xs overflow-x-auto">
          {[
            { id: 'all', label: 'All Jobs' },
            { id: 'received', label: 'Received' },
            { id: 'in_progress', label: 'In Progress' },
            { id: 'waiting_parts', label: 'Waiting Parts' },
            { id: 'completed', label: 'Completed' },
            { id: 'delivered', label: 'Delivered' },
            { id: 'unrepairable_cancelled', label: 'Unrepairable / Cancelled' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 ${
                statusFilter === tab.id
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Repairs Table (Fit to Single Screen Without Horizontal Scroll) */}
      <div className="flex-1 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col min-h-0">
        <div className="overflow-y-auto overflow-x-hidden flex-1">
          <table className="w-full table-fixed text-left border-collapse">
            <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500 font-bold z-10">
              <tr>
                <th className={`py-2.5 px-2 ${isTechnician && !isOwner ? 'w-[14%]' : 'w-[10%]'}`}>
                  <span className="inline-flex items-center gap-1">
                    <Wrench className="w-3 h-3 text-purple-600" />
                    <span>Job / IMEI</span>
                  </span>
                </th>
                <th className={`py-2.5 px-2 ${isTechnician && !isOwner ? 'w-[14%]' : 'w-[10%]'}`}>Device Model</th>
                {(!isTechnician || isOwner) && <th className="py-2.5 px-2 w-[10%]">Customer</th>}
                <th className={`py-2.5 px-2 ${isTechnician && !isOwner ? 'w-[18%]' : 'w-[13%]'}`}>Problem</th>
                <th className={`py-2.5 px-2 ${isTechnician && !isOwner ? 'w-[16%]' : 'w-[12%]'}`}>Parts Used (Stock)</th>
                <th className={`py-2.5 px-2 ${isTechnician && !isOwner ? 'w-[12%]' : 'w-[11%]'}`}>Status</th>
                <th className={`py-2.5 px-2 ${isTechnician && !isOwner ? 'w-[12%]' : 'w-[11%]'}`}>Technician</th>
                {(!isTechnician || isOwner) ? (
                  <th className="py-2.5 px-2 text-right w-[10%]">Price / Due</th>
                ) : (
                  <th className="py-2.5 px-2 text-right w-[12%]">My Payout</th>
                )}
                <th className={`py-2.5 px-1.5 text-center ${isTechnician && !isOwner ? 'w-[14%]' : 'w-[13%]'}`}>Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredRepairs.length === 0 ? (
                <tr>
                  <td colSpan={isTechnician && !isOwner ? 8 : 9} className="py-12 text-center text-slate-400">
                    <Wrench className="w-10 h-10 mx-auto text-slate-300 mb-2 stroke-[1.5]" />
                    <p className="font-semibold text-slate-500">No repair jobs matching criteria</p>
                    <p className="text-[11px]">Intake a new repair or change search filters</p>
                  </td>
                </tr>
              ) : (
                paginatedRepairs.map((repair, idx) => {
                  const finalCost = repair.actual_price || repair.estimated_price;
                  const balanceDue = finalCost - (repair.advance_paid || 0);
                  const isHighlighted = searchImeiQuery.trim().length > 0 && idx === selectedRepairIndex;

                  // Extract first name only (e.g. "Nuwan Pradeep" -> "Nuwan")
                  const techRawName = repair.technician_name ? repair.technician_name.replace(/\s*\([^)]*\)/g, '').trim() : '';
                  const techFirstName = techRawName ? techRawName.split(/\s+/)[0] : '';

                  // Calculate technician's amount (commission)
                  let techCommission = repair.technician_commission || 0;
                  if (techCommission <= 0 && repair.technician_id) {
                    const techProfile = dataStore.profiles.find((p) => p.id === repair.technician_id);
                    if (techProfile && finalCost > 0) {
                      if (techProfile.commission_type === 'percentage') {
                        techCommission = Math.round((finalCost * (techProfile.commission_rate || 15)) / 100);
                      } else if (techProfile.commission_type === 'fixed') {
                        techCommission = techProfile.commission_rate || 0;
                      }
                    }
                  }

                  const isOverdue =
                    repair.expected_delivery_date &&
                    repair.expected_delivery_date < todayStr &&
                    repair.status !== 'completed' &&
                    repair.status !== 'delivered' &&
                    repair.status !== 'cancelled' &&
                    repair.status !== 'unrepairable';

                  return (
                    <tr 
                      key={repair.id} 
                      className={`transition-colors ${
                        isHighlighted 
                          ? 'bg-brand-50 border-l-4 border-l-brand-600 font-medium' 
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      {/* Job & IMEI */}
                      <td className="py-2.5 px-2.5">
                        <div className="inline-flex items-center gap-1 bg-slate-100 hover:bg-slate-200 border border-slate-200/90 text-slate-800 px-1.5 py-0.5 rounded font-mono font-bold text-xs truncate max-w-full" title={repair.job_number}>
                          <Wrench className="w-3 h-3 text-purple-600 shrink-0" />
                          <span className="truncate">{repair.job_number}</span>
                        </div>
                        <div className="font-mono text-[10px] text-brand-600 font-semibold truncate mt-1" title={repair.imei}>
                          {repair.imei}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {new Date(repair.received_date).toLocaleDateString()}
                        </div>
                      </td>

                      {/* Phone Model */}
                      <td className="py-2.5 px-2.5">
                        <div className="font-bold text-slate-800 text-xs truncate" title={repair.phone_model}>{repair.phone_model}</div>
                        {repair.passcode && repair.passcode !== 'None' && (
                          <div className="text-[10px] text-slate-500 mt-0.5 flex items-center gap-1">
                            <span>Pass:</span>
                            {(isOwner || (user?.role === 'technician' && repair.technician_id === user?.id)) ? (
                              <span className="inline-flex items-center gap-0.5">
                                <span className="font-mono font-bold text-slate-800 truncate">
                                  {revealedPasscodes[repair.id] ? repair.passcode : '••••'}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setRevealedPasscodes((prev) => ({ ...prev, [repair.id]: !prev[repair.id] }));
                                  }}
                                  className="p-0.5 hover:bg-slate-200 rounded text-slate-400 hover:text-slate-700"
                                  title={revealedPasscodes[repair.id] ? "Hide Passcode" : "Reveal Passcode"}
                                >
                                  {revealedPasscodes[repair.id] ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                                </button>
                              </span>
                            ) : (
                              <span className="font-mono text-slate-400 font-semibold">
                                ••••
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Customer (Hidden for Technicians) */}
                      {(!isTechnician || isOwner) && (
                        <td className="py-2.5 px-2.5">
                          <div className="font-semibold text-slate-800 text-xs truncate" title={repair.customer_name}>{repair.customer_name}</div>
                          <div className="text-[10px] text-slate-500 font-mono mt-0.5 truncate">{repair.customer_phone}</div>
                        </td>
                      )}

                      {/* Problem & Solution */}
                      <td className="py-2.5 px-2.5">
                        <div className="text-slate-800 font-medium text-xs line-clamp-2" title={repair.problem_description}>
                          {repair.problem_description}
                        </div>
                        {repair.work_done && (
                          <div className="text-[10px] text-emerald-700 font-semibold mt-0.5 line-clamp-1 truncate" title={repair.work_done}>
                            ✓ {repair.work_done}
                          </div>
                        )}
                      </td>

                      {/* Parts Used From Inventory (Stock) - Separated! */}
                      <td className="py-2.5 px-2.5">
                        {repair.parts_used && repair.parts_used.length > 0 ? (
                          <div className="flex flex-col gap-1">
                            {repair.parts_used.map((p, pIdx) => (
                              <span 
                                key={pIdx}
                                className="inline-flex items-center gap-1 bg-purple-50 text-purple-700 border border-purple-200/80 text-[10px] font-bold px-1.5 py-0.5 rounded max-w-full"
                                title={`${p.quantity}x ${p.part_name}`}
                              >
                                <span className="font-mono text-purple-900 font-extrabold shrink-0">{p.quantity}x</span>
                                <span className="truncate">{p.part_name}</span>
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[11px] italic">No parts</span>
                        )}
                      </td>

                      {/* Status & Overdue Indicator */}
                      <td className="py-2.5 px-2.5">
                        <div className="flex flex-col gap-0.5 items-start">
                          {getStatusBadge(repair.status)}
                          {isOverdue && (
                            <span className="bg-rose-600 text-white text-[9px] font-black px-1.5 py-0.2 rounded uppercase tracking-wider animate-pulse mt-0.5">
                              OVERDUE
                            </span>
                          )}
                          {repair.expected_delivery_date && (
                            <span className="text-[10px] text-slate-400 mt-0.5">
                              Exp: {repair.expected_delivery_date}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Technician (Short clean first name only - Confidential, per-job payout hidden) */}
                      <td className="py-2.5 px-2">
                        {techFirstName ? (
                          <div className="inline-flex items-center gap-1 bg-purple-50 text-purple-800 border border-purple-200/80 px-2 py-0.5 rounded-md text-xs font-bold truncate max-w-full" title={repair.technician_name}>
                            <User className="w-3 h-3 text-purple-600 shrink-0" />
                            <span className="truncate">{techFirstName}</span>
                          </div>
                        ) : (
                          <span className="text-amber-600 italic font-normal text-[11px]">Unassigned</span>
                        )}
                      </td>

                      {/* Price / Balance for Admin/Staff OR My Payout for Technicians */}
                      {isTechnician && !isOwner ? (
                        <td className="py-2.5 px-2.5 text-right font-mono">
                          {repair.technician_commission && repair.technician_commission > 0 ? (
                            <div>
                              <div className="font-black text-emerald-700 text-xs">
                                {currency} {repair.technician_commission.toLocaleString()}
                              </div>
                              <div className="text-[10px] text-slate-500 font-sans font-medium">
                                {repair.technician_commission_paid ? '✅ Settled' : '⏳ Pending'}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 inline-block font-sans">
                              Pending Allocation
                            </span>
                          )}
                        </td>
                      ) : (
                        <td className="py-2.5 px-2.5 text-right font-mono">
                          <div className="font-black text-slate-900 text-xs">
                            {currency} {finalCost.toLocaleString()}
                          </div>
                          {repair.advance_paid > 0 && (
                            <div className="text-[10px] text-slate-500">
                              Adv: {currency} {repair.advance_paid.toLocaleString()}
                            </div>
                          )}
                          {balanceDue > 0 && repair.status !== 'delivered' && (
                            <div className="text-[10px] text-rose-600 font-bold">
                              Due: {currency} {balanceDue.toLocaleString()}
                            </div>
                          )}
                          {repair.status === 'delivered' && (
                            <div className="text-[10px] text-emerald-700 font-bold">
                              {balanceDue <= 0 ? 'Paid' : `Due: ${currency} ${balanceDue.toLocaleString()}`}
                            </div>
                          )}
                        </td>
                      )}

                      {/* Actions */}
                      <td className="py-2.5 px-1.5 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {isTechnician && !isOwner ? (
                            /* Technicians ONLY see the Job Sheet button */
                            <button
                              onClick={() => openJobSheet(repair)}
                              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-brand-600 text-white rounded-lg text-xs font-black shadow-xs transition-colors whitespace-nowrap cursor-pointer hover:shadow-md"
                              title="Open Job Sheet & Parts"
                            >
                              <Wrench className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                              <span>Job Sheet</span>
                            </button>
                          ) : (
                            <>
                              {/* 1. Official Service Report & Warranty Certificate */}
                              <button
                                onClick={() => {
                                  setReportRepair(repair);
                                  setShowReportModal(true);
                                }}
                                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 rounded-lg text-xs font-bold border border-slate-300 transition-colors cursor-pointer"
                                title="Print Service Report & Warranty Certificate"
                              >
                                <FileText className="w-3.5 h-3.5 text-slate-600" />
                                <span>Report</span>
                              </button>

                              {/* 2. Job Sheet & Parts */}
                              <button
                                onClick={() => openJobSheet(repair)}
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-brand-600 text-white rounded-lg text-xs font-black shadow-xs transition-colors whitespace-nowrap cursor-pointer hover:shadow-md"
                                title="Open Job Sheet & Parts"
                              >
                                <Wrench className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                                <span>Job Sheet</span>
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {/* Load More */}
        {repairsVisible < filteredRepairs.length && (
          <div className="border-t border-slate-100 px-4 py-3 flex items-center justify-center bg-slate-50">
            <button
              onClick={() => setRepairsVisible((v) => v + 30)}
              className="px-5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors shadow-sm"
            >
              Load More ({filteredRepairs.length - repairsVisible} remaining)
            </button>
          </div>
        )}
      </div>

      {/* NEW REPAIR INTAKE MODAL */}
      <Modal
        isOpen={showIntakeModal}
        onClose={() => setShowIntakeModal(false)}
        title="Repair Intake (IMEI Based)"
        subtitle="Record incoming phone for service, assign technician and set estimated cost"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleCreateIntake} className="space-y-4">
          {/* Customer Row */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Customer Name *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Kasun Fernando"
                value={intakeCustomerName}
                onChange={(e) => setIntakeCustomerName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Contact Phone / WhatsApp *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. 0771234567"
                value={intakeCustomerPhone}
                onChange={(e) => setIntakeCustomerPhone(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          {/* Device Model & IMEI */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Phone Model *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. iPhone 13 Pro 128GB"
                value={intakePhoneModel}
                onChange={(e) => setIntakePhoneModel(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs font-bold text-slate-700 uppercase flex items-center gap-1.5">
                  <span>IMEI Number</span>
                  <span className="text-[10px] text-amber-700 bg-amber-50 border border-amber-300 px-1.5 py-0.5 rounded font-normal normal-case">
                    Optional if No Power
                  </span>
                </label>
                {isImeiFilled && (
                  <span className={`text-[11px] font-bold ${isValidLuhnIMEI(intakeImei.trim()) ? 'text-emerald-700' : 'text-rose-600'}`}>
                    {isValidLuhnIMEI(intakeImei.trim()) ? '✓ Valid IMEI' : 'Invalid IMEI checksum'}
                  </span>
                )}
              </div>
              <input
                type="text"
                maxLength={15}
                placeholder="15-digit IMEI (Optional if device is dead / No Power)"
                value={intakeImei}
                onChange={(e) => setIntakeImei(e.target.value.replace(/\D/g, ''))}
                className={`w-full px-3 py-2 border rounded-lg text-xs font-mono font-bold focus:outline-none focus:ring-2 ${
                  isImeiFilled && !isValidLuhnIMEI(intakeImei.trim())
                    ? 'border-rose-400 bg-rose-50 text-rose-800 focus:ring-rose-400'
                    : 'border-slate-300 text-brand-700 focus:ring-brand-500'
                }`}
              />
            </div>
          </div>

          {/* Open Active Repair Warning for same IMEI */}
          {openRepairForImei && (
            <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl text-xs text-rose-900 flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-extrabold">Active Job Already Open!</span>
                <p className="mt-0.5 text-[11px] leading-relaxed">
                  Job <strong>{openRepairForImei.job_number}</strong> ({openRepairForImei.status.toUpperCase()}) is already open for this IMEI. Please verify if this is a repeat job or warranty return.
                </p>
              </div>
            </div>
          )}

          {/* Passcode & Problem */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Passcode / Pattern
              </label>
              <input
                type="text"
                placeholder="e.g. 1234 or None"
                value={intakePasscode}
                onChange={(e) => setIntakePasscode(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div className="col-span-2">
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Problem Reported *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Broken display, touch freeze, water damage, mic not working"
                value={intakeProblem}
                onChange={(e) => setIntakeProblem(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          {/* Financials & Technician (Allowing 0) */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Estimated Price ({currency})
              </label>
              <input
                type="number"
                min="0"
                placeholder="0.00"
                value={intakeEstimatedPrice}
                onChange={(e) => setIntakeEstimatedPrice(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Advance Paid ({currency})
              </label>
              <input
                type="number"
                min="0"
                placeholder="0.00"
                value={intakeAdvancePaid}
                onChange={(e) => setIntakeAdvancePaid(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold text-emerald-700 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Assign Technician
              </label>
              <select
                value={intakeTechnicianId}
                onChange={(e) => setIntakeTechnicianId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                <option value="">Select Technician...</option>
                {technicians.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name} {t.role === 'owner' ? '(Owner - Direct Shop Revenue)' : (t.commission_type === 'percentage' ? `(${t.commission_rate || 15}%)` : `(Rs. ${(t.commission_rate || 0).toLocaleString()})`)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Expected Delivery Date & Warranty */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Expected Delivery Date
              </label>
              <input
                type="date"
                value={intakeExpectedDelivery}
                onChange={(e) => setIntakeExpectedDelivery(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Service Warranty (Days)
              </label>
              <input
                type="number"
                min="0"
                value={intakeWarrantyDays}
                onChange={(e) => setIntakeWarrantyDays(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          {intakeError && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs font-bold text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{intakeError}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowIntakeModal(false)}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-xs font-bold shadow-md shadow-brand-600/30"
            >
              Register Repair & Print Slip
            </button>
          </div>
        </form>
      </Modal>

      {/* TECHNICIAN JOB SHEET & PARTS MODAL */}
      <Modal
        isOpen={showJobSheetModal}
        onClose={() => setShowJobSheetModal(false)}
        title={`Job Sheet: ${selectedRepair?.job_number}`}
        subtitle={`IMEI: ${selectedRepair?.imei} | Device: ${selectedRepair?.phone_model}`}
        maxWidth="max-w-3xl"
      >
        {selectedRepair && (
          <form onSubmit={handleSaveJobSheet} className="space-y-4">
            {/* Prominent Job Reference Banner for Technician */}
            <div className="flex items-center justify-between p-3 bg-purple-50/80 border border-purple-200 rounded-xl">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Wrench className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[10px] font-bold text-purple-700 uppercase tracking-wider">Job Sheet Reference</div>
                  <div className="font-mono font-black text-sm text-slate-900">
                    {selectedRepair.job_number}
                  </div>
                </div>
              </div>
              <div className="text-right">
                {isOwner || isTechnician ? (
                  <div className="flex flex-col items-end gap-1">
                    <label className="text-[10px] uppercase font-bold text-slate-500">
                      Device IMEI (Update once powered on)
                    </label>
                    <input
                      type="text"
                      maxLength={15}
                      value={jobImei}
                      onChange={(e) => setJobImei(e.target.value.replace(/\D/g, ''))}
                      placeholder="Enter IMEI once phone powers on"
                      className="text-xs font-mono font-bold text-slate-800 bg-white px-2.5 py-1 rounded-md border border-purple-300 focus:outline-none focus:ring-1 focus:ring-purple-500 text-right w-48"
                    />
                  </div>
                ) : (
                  <span className="text-[11px] font-mono font-bold text-slate-700 bg-white px-2 py-1 rounded-md border border-purple-200">
                    IMEI: {selectedRepair.imei || 'N/A (No Power)'}
                  </span>
                )}
                <div className="text-[10px] text-slate-500 mt-0.5">{selectedRepair.phone_model}</div>
              </div>
            </div>

            {/* Read-Only Banner for Staff */}
            {!isOwner && !isTechnician && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-2.5 text-xs text-amber-900 font-medium">
                <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  <strong>Staff Read-Only View:</strong> Staff can intake new repairs and view status, but modifying job details, status, or parts is reserved for Admin and the assigned Technician.
                </span>
              </div>
            )}

            {/* Extended Status Flow Stepper */}
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
              <label className="block text-xs font-bold text-slate-700 uppercase mb-2">
                Repair Status Flow
              </label>
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                {([
                  'received',
                  'in_progress',
                  'waiting_parts',
                  'completed',
                  'delivered',
                  'unrepairable',
                  'cancelled'
                ] as RepairStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setJobStatus(st)}
                    disabled={!isOwner && !isTechnician}
                    className={`py-2 px-1 text-center rounded-lg text-[11px] font-bold transition-all ${
                      jobStatus === st
                        ? 'bg-brand-600 text-white shadow-xs'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                    } ${(!isOwner && !isTechnician) ? 'cursor-not-allowed opacity-80' : ''}`}
                  >
                    {st.toUpperCase().replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            {/* Work Done & Tech Notes */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Work Done Description (Customer Facing)
                </label>
                <textarea
                  rows={3}
                  placeholder="e.g. Replaced cracked OLED assembly, transferred TrueTone data, replaced ear speaker dust mesh."
                  value={jobWorkDone}
                  onChange={(e) => setJobWorkDone(e.target.value)}
                  disabled={!isOwner && !isTechnician}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:bg-slate-100 disabled:text-slate-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Technician Internal Notes & Diagnostics
                </label>
                <textarea
                  rows={3}
                  placeholder="e.g. Battery health at 82%, face ID fully tested, charging pull 1.8A stable."
                  value={jobTechNotes}
                  onChange={(e) => setJobTechNotes(e.target.value)}
                  disabled={!isOwner && !isTechnician}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:bg-slate-100 disabled:text-slate-600"
                />
              </div>
            </div>

            {/* Auto-Deduct Repair Parts from Stock with Real-Time Character-by-Character Suggestions */}
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700 uppercase flex items-center gap-1.5">
                  <PackageCheck className="w-4 h-4 text-purple-600" />
                  <span>Parts Used From Inventory (Auto-deducts stock)</span>
                </label>
                <span className="text-[11px] text-slate-500 font-medium">
                  Search part & add with 1 click
                </span>
              </div>

              {/* Autocomplete Search Input */}
              {(isOwner || isTechnician) && (
                <div className="space-y-2 bg-white p-3 rounded-xl border border-slate-200">
                  <div className="relative">
                    <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                      Search Spare Part (Character-by-character autocomplete)
                    </label>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Type part name or code (e.g. OLED Display, Battery, Charging Port)... (Use ↑ ↓ & Enter)"
                        value={partSearch}
                        onChange={(e) => {
                          setPartSearch(e.target.value);
                          setSelectedPartId('');
                          setSelectedPartIndex(0);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            setSelectedPartIndex((prev) => Math.min(availableParts.length - 1, prev + 1));
                          } else if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            setSelectedPartIndex((prev) => Math.max(0, prev - 1));
                          } else if (e.key === 'Enter') {
                            e.preventDefault();
                            if (availableParts.length > 0 && availableParts[selectedPartIndex] && availableParts[selectedPartIndex].quantity > 0) {
                              const p = availableParts[selectedPartIndex];
                              setSelectedPartId(p.id);
                              setPartSearch(p.name);
                            }
                          }
                        }}
                        className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500 font-medium"
                      />
                    </div>

                    {/* Instant character-by-character autocomplete dropdown */}
                    {partSearch.trim().length > 0 && !selectedPartId && (
                      <div className="absolute z-20 top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl max-h-56 overflow-y-auto divide-y divide-slate-100">
                        {availableParts.length === 0 ? (
                          <div className="p-3 text-xs text-slate-400 text-center">
                            No matching parts found in stock
                          </div>
                        ) : (
                          availableParts.map((p, idx) => {
                            const isSelected = idx === selectedPartIndex;
                            return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setSelectedPartId(p.id);
                                setPartSearch(p.name);
                              }}
                              disabled={p.quantity <= 0}
                              className={`w-full text-left p-2.5 flex items-center justify-between transition-colors border-b border-slate-100 last:border-0 ${
                                isSelected
                                  ? 'bg-brand-100 border-l-4 border-l-brand-600'
                                  : p.quantity <= 0
                                  ? 'opacity-40 bg-slate-50 cursor-not-allowed'
                                  : 'hover:bg-brand-50 cursor-pointer'
                              }`}
                            >
                              <div>
                                <span className="font-mono text-[10px] bg-slate-100 text-slate-600 px-1 py-0.5 rounded mr-1.5 font-bold">
                                  {p.code}
                                </span>
                                <span className="text-xs font-bold text-slate-800">{p.name}</span>
                                <span className={`ml-2 text-[10px] font-semibold ${p.quantity <= 0 ? 'text-rose-600' : 'text-slate-500'}`}>
                                  Stock: {p.quantity} {p.unit || 'pcs'}
                                </span>
                              </div>
                              <div className="text-right">
                                <span className="text-xs font-black text-brand-700">
                                  {currency} {p.sell_price.toLocaleString()}
                                </span>
                              </div>
                            </button>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>

                  {/* Selected Part Badge with Qty and Add Button */}
                  {selectedPartId && (
                    <div className="flex items-center gap-3 pt-2 border-t border-slate-100 bg-brand-50/50 p-2.5 rounded-lg">
                      <div className="flex-1 min-w-0">
                        <span className="text-[10px] uppercase font-bold text-brand-700 block">Selected Part:</span>
                        <span className="text-xs font-bold text-slate-900 truncate block">
                          {products.find((p) => p.id === selectedPartId)?.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-600 font-semibold">Qty:</span>
                        <input
                          type="number"
                          min="1"
                          max={products.find((p) => p.id === selectedPartId)?.quantity || 1}
                          value={partQty}
                          onChange={(e) => setPartQty(e.target.value)}
                          className="w-16 px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-bold text-center"
                        />
                        <button
                          type="button"
                          onClick={handleAddPart}
                          className="px-3.5 py-1.5 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-xs font-bold shadow-xs transition-colors"
                        >
                          + Add to Job
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPartId('');
                            setPartSearch('');
                          }}
                          className="p-1 hover:bg-slate-200 rounded text-slate-400 hover:text-slate-700"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {partError && (
                    <p className="text-[11px] font-bold text-rose-600">{partError}</p>
                  )}
                </div>
              )}

              {/* Parts already added with Remove option */}
              {selectedRepair.parts_used && selectedRepair.parts_used.length > 0 && (
                <div className="pt-2 divide-y divide-slate-200 text-xs">
                  {selectedRepair.parts_used.map((part) => (
                    <div key={part.id} className="py-2 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-800">
                          {part.quantity}x {part.part_name}
                        </span>
                        <span className="text-[11px] text-slate-400 font-mono">
                          ({currency} {part.sell_price.toLocaleString()})
                        </span>
                      </div>
                      {(isOwner || isTechnician) && (
                        <button
                          type="button"
                          onClick={() => handleRemovePart(part.id)}
                          className="flex items-center gap-1 text-[11px] text-rose-600 hover:text-rose-800 font-bold px-2 py-0.5 rounded hover:bg-rose-50 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove Part</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Technician Payout Status Display */}
            {isTechnician && !isOwner && selectedRepair && (
              <div className="p-3.5 bg-purple-50 border border-purple-200 rounded-xl flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-purple-950 uppercase tracking-wider">
                    My Payout for this Repair (Admin Allocated)
                  </div>
                  <div className="text-[11px] text-purple-700 mt-0.5">
                    Amount assigned to you by Admin for completing this repair job
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-black text-purple-900 font-mono">
                    {selectedRepair.technician_commission && selectedRepair.technician_commission > 0
                      ? `${currency} ${selectedRepair.technician_commission.toLocaleString()}`
                      : 'Pending Allocation'}
                  </div>
                  <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    selectedRepair.technician_commission_paid
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}>
                    {selectedRepair.technician_commission_paid ? '✅ Paid & Settled' : '⏳ Awaiting Payout'}
                  </span>
                </div>
              </div>
            )}

            {/* Pricing & Advance (Confidential: Admin & Staff Only - Strictly Hidden from Technicians) */}
            {(!isTechnician || isOwner) ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700 uppercase">
                      Actual Final Price ({currency})
                    </label>
                  </div>
                  <input
                    type="number"
                    min="0"
                    value={jobActualPrice}
                    onChange={(e) => setJobActualPrice(e.target.value)}
                    disabled={!isOwner}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:bg-slate-100 disabled:text-slate-500"
                  />
                  {!isOwner && (
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Price alteration is locked. Set by Admin/Owner only.
                    </span>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Advance Paid ({currency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={jobAdvancePaid}
                    onChange={(e) => setJobAdvancePaid(e.target.value)}
                    disabled={!isOwner}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold text-emerald-700 focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:bg-slate-100 disabled:text-slate-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Assigned Technician
                  </label>
                  {!isOwner ? (
                    <div className="px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700">
                      {selectedRepair.technician_name || 'Unassigned'}
                    </div>
                  ) : (
                    <select
                      value={jobTechId}
                      onChange={(e) => setJobTechId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-500"
                    >
                      <option value="">Select Technician...</option>
                      {technicians.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.full_name} {t.role === 'owner' ? '(Owner)' : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Assigned Technician
                </label>
                <div className="px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700">
                  {selectedRepair.technician_name || 'Assigned to you'}
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-between items-center gap-2 pt-3 border-t border-slate-200">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setReportRepair(selectedRepair);
                    setShowReportModal(true);
                  }}
                  className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold border border-slate-300 cursor-pointer transition-colors"
                  title="Print Official Service Report & Warranty Certificate"
                >
                  <FileText className="w-4 h-4 text-slate-600" />
                  <span>Service Report</span>
                </button>

                {selectedRepair.status !== 'delivered' && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowJobSheetModal(false);
                      handleDeliverInPOS(selectedRepair);
                    }}
                    className="flex items-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-950 rounded-lg text-xs font-bold border border-emerald-300 cursor-pointer transition-colors shadow-xs"
                    title="Open in POS Selling to collect balance payment & mark delivered"
                  >
                    <Truck className="w-4 h-4 text-emerald-600" />
                    <span>Deliver in POS</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowJobSheetModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Close
                </button>
                {(isOwner || isTechnician) && (
                  <button
                    type="submit"
                    className="px-5 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-xs font-bold shadow-md shadow-brand-600/30 cursor-pointer"
                  >
                    Save Job Sheet Changes
                  </button>
                )}
              </div>
            </div>
          </form>
        )}
      </Modal>

      {/* ADMIN PIN APPROVAL MODAL (For Technician Price Modification) */}
      <Modal
        isOpen={adminApprovalModalOpen}
        onClose={() => setAdminApprovalModalOpen(false)}
        title="Admin / Owner Approval Required"
        subtitle="Technician price change authorization"
        maxWidth="max-w-sm"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600">
            Technicians are not authorized to alter repair charges or part prices without Owner/Admin approval. Please enter the Owner PIN to unlock.
          </p>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Admin PIN
            </label>
            <input
              type="password"
              placeholder="Enter Admin PIN (Default: 1234)"
              value={adminPinInput}
              onChange={(e) => setAdminPinInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (adminPinInput === '1234' || adminPinInput === 'admin') {
                    setIsPriceUnlocked(true);
                    setAdminApprovalModalOpen(false);
                  } else {
                    setAdminPinError('Incorrect Admin PIN. (Default demo PIN is 1234)');
                  }
                }
              }}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-center font-mono font-bold text-base focus:outline-none focus:ring-2 focus:ring-brand-500"
              autoFocus
            />
          </div>

          {adminPinError && (
            <p className="text-xs font-bold text-rose-600">{adminPinError}</p>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setAdminApprovalModalOpen(false)}
              className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (adminPinInput === '1234' || adminPinInput === 'admin') {
                  setIsPriceUnlocked(true);
                  setAdminApprovalModalOpen(false);
                } else {
                  setAdminPinError('Incorrect Admin PIN. (Default demo PIN is 1234)');
                }
              }}
              className="px-4 py-1.5 bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold rounded-lg shadow-sm"
            >
              Verify & Unlock
            </button>
          </div>
        </div>
      </Modal>

      {/* DELIVERY SETTLEMENT DIALOG */}
      {showDeliverModal && deliverRepair && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in"
          onClick={(e) => { if (e.target === e.currentTarget) setShowDeliverModal(false); }}
        >
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-md w-full p-6 text-slate-800 modal-animate">
            <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              <span>Deliver Device & Collect Balance</span>
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              Job #{deliverRepair.job_number} ({deliverRepair.phone_model}) has an outstanding balance of{' '}
              <strong className="text-slate-900">
                {currency} {(deliverRepair.actual_price - deliverRepair.advance_paid).toLocaleString()}
              </strong>.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-700 uppercase">Payment Method</label>
                <div className="grid grid-cols-3 gap-2 mt-1">
                  <button
                    type="button"
                    onClick={() => setDeliverPayMethod('cash')}
                    className={`py-2 rounded-xl text-xs font-bold border-2 ${
                      deliverPayMethod === 'cash' ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-200 bg-white'
                    }`}
                  >
                    Cash
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliverPayMethod('card')}
                    className={`py-2 rounded-xl text-xs font-bold border-2 ${
                      deliverPayMethod === 'card' ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-200 bg-white'
                    }`}
                  >
                    Card
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliverPayMethod('credit')}
                    className={`py-2 rounded-xl text-xs font-bold border-2 ${
                      deliverPayMethod === 'credit' ? 'bg-amber-500 border-amber-500 text-white' : 'border-slate-200 bg-white'
                    }`}
                  >
                    Credit
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 uppercase">Amount Collected ({currency})</label>
                <input
                  type="number"
                  value={deliverCollectAmount}
                  onChange={(e) => setDeliverCollectAmount(e.target.value)}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
            </div>

            <div className="mt-6 flex flex-wrap justify-between items-center gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setReportRepair(deliverRepair);
                    setShowReportModal(true);
                  }}
                  className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold border border-slate-300 cursor-pointer"
                  title="Print Service Report & Warranty Certificate"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-600" />
                  <span>Service Report</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (deliverRepair) {
                      setShowDeliverModal(false);
                      handleDeliverInPOS(deliverRepair);
                    }
                  }}
                  className="flex items-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-950 rounded-xl text-xs font-bold border border-emerald-300 cursor-pointer shadow-xs"
                  title="Open in POS Selling to issue official delivery bill"
                >
                  <Truck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Deliver via POS</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowDeliverModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeliverySettlement}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/30 cursor-pointer"
                >
                  Record Payment &amp; Mark Delivered
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PRINT SERVICE REPORT MODAL */}
      <PrintServiceReportModal
        isOpen={showReportModal}
        repair={reportRepair}
        onClose={() => setShowReportModal(false)}
      />

      {/* TECHNICIAN PAYOUTS & SETTLEMENTS MODAL */}
      <PrintRepairIntakeModal
        repair={intakeSlipRepair}
        isOpen={intakeSlipRepair !== null}
        onClose={() => setIntakeSlipRepair(null)}
      />
      <TechnicianPayoutModal
        isOpen={showPayoutModal}
        onClose={() => setShowPayoutModal(false)}
        defaultTechnicianId={isTechnician ? user?.id : undefined}
      />

      {/* INSTANT IMEI WARRANTY LOOKUP MODAL */}
      <ImeiWarrantyModal
        isOpen={showWarrantyModal}
        onClose={() => setShowWarrantyModal(false)}
        onOpenRepairIntake={(prefill) => {
          setIntakeImei(prefill.imei);
          setIntakePhoneModel(prefill.phoneModel);
          setIntakeCustomerName(prefill.customerName);
          setIntakeCustomerPhone(prefill.customerPhone);
          setShowIntakeModal(true);
        }}
      />
    </div>
  );
};
