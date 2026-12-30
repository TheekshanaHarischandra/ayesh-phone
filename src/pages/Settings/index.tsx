import React, { useState, useRef, useCallback } from 'react';
import { useShop } from '../../context/ShopContext';
import { useAuth } from '../../context/AuthContext';
import { dataStore } from '../../lib/dataStore';
import { Profile, UserRole, CommissionType } from '../../types/database';
import { 
  Settings, Save, Download, Upload, ShieldCheck, 
  MessageSquare, Printer, Database, Users, Check, AlertCircle, ExternalLink,
  BookOpen, Lock, FileText
} from 'lucide-react';
import { Modal } from '../../components/common/Modal';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { useToast } from '../../components/common/Toast';
import { SHOP_LOGO_DATA_URL } from '../../assets/logoBase64';
import devlogiclabsLogo from '../../assets/devlogiclabs.png';

import { hashPassword } from '../../lib/crypto';
import { generateUserManualHtml } from '../../lib/userManualGenerator';
import {
  getSavedDatabaseConfig,
  saveDatabaseConfig,
  testDatabaseConnection,
  isLiveSupabaseConfigured,
  supabase,
} from '../../lib/supabase';
import { signInWithSupabase, signOutFromSupabase } from '../../services/authService';
import { hydrateStoreFromSupabase } from '../../services/supabaseSync';

export const SettingsPage: React.FC = () => {
  const { settings, updateSettings, currency } = useShop();
  const { user, allProfiles } = useAuth();
  const { addToast } = useToast();

  const [activeTab, setActiveTab] = useState<'general' | 'tc' | 'whatsapp' | 'users' | 'database' | 'backup' | 'manual'>('general');
  const [isExportingManual, setIsExportingManual] = useState(false);

  // Database Connection (Owner Only)
  const savedDb = getSavedDatabaseConfig();
  const [dbUrl, setDbUrl] = useState(savedDb.url);
  const [dbAnonKey, setDbAnonKey] = useState(savedDb.anonKey);
  const [showDbKey, setShowDbKey] = useState(false);
  const [dbLastConnectedAt, setDbLastConnectedAt] = useState<string | undefined>(savedDb.lastConnectedAt);
  const [dbStatus, setDbStatus] = useState<'connected' | 'not_configured' | 'error'>(
    isLiveSupabaseConfigured ? 'connected' : 'not_configured'
  );
  const [dbStatusMsg, setDbStatusMsg] = useState<string>(
    isLiveSupabaseConfigured
      ? 'Supabase connection configured and active.'
      : 'Supabase connection is not configured yet.'
  );
  const [dbTesting, setDbTesting] = useState(false);

  // Supabase Cloud Auth Session (Owner configures once; persisted by Supabase client)
  const [sbEmail, setSbEmail] = useState('aheshmobile592@gmail.com');
  const [sbPassword, setSbPassword] = useState('');
  const [showSbPassword, setShowSbPassword] = useState(false);
  const [sbAuthUserEmail, setSbAuthUserEmail] = useState<string | null>(null);
  const [sbAuthLoading, setSbAuthLoading] = useState(false);

  React.useEffect(() => {
    if (activeTab === 'database' && supabase) {
      supabase.auth.getSession().then(({ data }) => {
        setSbAuthUserEmail(data.session?.user?.email || null);
      });
    }
  }, [activeTab]);

  // Form states
  const [shopName, setShopName] = useState(settings.shop_name);
  const [shopAddress, setShopAddress] = useState(settings.shop_address);
  const [phone, setPhone] = useState(settings.phone);
  const [whatsappNumber, setWhatsappNumber] = useState(settings.whatsapp_number);
  const [email, setEmail] = useState(settings.email || '');
  const [currencySymbol, setCurrencySymbol] = useState(settings.currency_symbol);
  const [invoiceFooter, setInvoiceFooter] = useState(settings.invoice_footer);

  // T&Cs
  const [usedIphoneTc, setUsedIphoneTc] = useState(settings.used_iphone_tc);
  const [newIphoneTc, setNewIphoneTc] = useState(settings.new_iphone_tc);
  const [repairTc, setRepairTc] = useState(settings.repair_tc);

  // WhatsApp Templates
  const [waRepairReady, setWaRepairReady] = useState(settings.whatsapp_template_repair_ready);
  const [waRepairDelivered, setWaRepairDelivered] = useState(settings.whatsapp_template_repair_delivered);
  const [waCreditReminder, setWaCreditReminder] = useState(settings.whatsapp_template_credit_reminder);

  // User Management
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPhone, setNewUserPhone] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserSalary, setNewUserSalary] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('staff');
  const [newUserCommType, setNewUserCommType] = useState<CommissionType>('percentage');
  const [newUserCommRate, setNewUserCommRate] = useState('15');

  // Save banner
  const [savedBanner, setSavedBanner] = useState(false);
  const restoreFileInputRef = useRef<HTMLInputElement>(null);

  // Restore backup confirm
  const [restoreContent, setRestoreContent] = useState<string | null>(null);
  const [showRestoreConfirm, setShowRestoreConfirm] = useState(false);
  const [storageInfo, setStorageInfo] = useState<{ exists: boolean; sizeBytes: number; backupCount: number; dbPath: string; lastModified?: string } | null>(null);

  React.useEffect(() => {
    if (activeTab === 'backup' && window.electronAPI?.getDiskStorageInfo) {
      window.electronAPI.getDiskStorageInfo().then(setStorageInfo);
    }
  }, [activeTab]);

  const handleForceDiskSave = async () => {
    dataStore.saveToDiskNow();
    if (window.electronAPI?.getDiskStorageInfo) {
      const info = await window.electronAPI.getDiskStorageInfo();
      setStorageInfo(info);
    }
    addToast('Local disk snapshot synchronized successfully!', 'success');
  };

  const handleSaveGeneral = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      shop_name: shopName,
      shop_address: shopAddress,
      phone,
      whatsapp_number: whatsappNumber,
      email,
      currency_symbol: currencySymbol,
      invoice_footer: invoiceFooter,
    });
    showSuccess();
  };

  const handleSaveTc = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      used_iphone_tc: usedIphoneTc,
      new_iphone_tc: newIphoneTc,
      repair_tc: repairTc,
    });
    showSuccess();
  };

  const handleSaveWhatsApp = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      whatsapp_template_repair_ready: waRepairReady,
      whatsapp_template_repair_delivered: waRepairDelivered,
      whatsapp_template_credit_reminder: waCreditReminder,
    });
    showSuccess();
  };

  const showSuccess = () => {
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 3000);
  };

  // Backup & Restore
  const handleBackupNow = async () => {
    const backupJson = dataStore.exportFullBackup();
    const fileName = `ahesh_phones_backup_${new Date().toISOString().split('T')[0]}.json`;

    if (window.electronAPI) {
      const res = await window.electronAPI.saveBackupFile(backupJson, fileName);
      if (res.success) {
        addToast(`Backup saved to: ${res.path}`, 'success');
      } else {
        addToast('Backup failed. Try downloading instead.', 'error');
      }
    } else {
      // Browser download fallback
      const blob = new Blob([backupJson], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
      addToast('Backup downloaded.', 'success');
    }
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        setRestoreContent(content);
        setShowRestoreConfirm(true);
      }
    };
    reader.readAsText(file);
    // Reset input so same file can be re-selected
    e.target.value = '';
  };

  const handleRestoreConfirm = useCallback(() => {
    if (!restoreContent) return;
    const ok = dataStore.restoreBackup(restoreContent);
    if (ok) {
      addToast('Backup restored successfully! Reloading...', 'success');
      setTimeout(() => window.location.reload(), 1500);
    } else {
      addToast('Failed to parse or restore backup file.', 'error');
    }
    setShowRestoreConfirm(false);
    setRestoreContent(null);
  }, [restoreContent, addToast]);

  // User Manual PDF Export & Preview
  const handleDownloadManualPdf = async () => {
    if (isExportingManual) return;
    setIsExportingManual(true);
    try {
      const html = generateUserManualHtml(settings);
      const fileName = `DevLogic_Labs_${(settings.shop_name || 'Ahesh_Mobile').replace(/[^a-zA-Z0-9]/g, '_')}_User_Manual.pdf`;
      if (window.electronAPI?.saveInvoicePdf) {
        const res = await window.electronAPI.saveInvoicePdf({
          html,
          defaultName: fileName,
        });
        if (res.success) {
          addToast(`User Manual PDF saved successfully!`, 'success');
        } else if (res.error && !res.error.toLowerCase().includes('cancel')) {
          addToast(res.error, 'error');
        }
      } else if (window.electronAPI?.printHtml) {
        await window.electronAPI.printHtml({
          html,
          openInBrowser: true,
          defaultName: fileName.replace('.pdf', ''),
        });
      } else {
        const win = window.open('', '_blank');
        if (win) {
          win.document.write(html);
          win.document.close();
          setTimeout(() => win.print(), 400);
        }
      }
    } catch (err) {
      console.error('Manual PDF export error:', err);
      addToast('Failed to export User Manual PDF.', 'error');
    } finally {
      setIsExportingManual(false);
    }
  };

  const handlePreviewManual = async () => {
    const html = generateUserManualHtml(settings);
    if (window.electronAPI?.printHtml) {
      await window.electronAPI.printHtml({
        html,
        openInBrowser: true,
        defaultName: 'DevLogic_Labs_POS_User_Manual',
      });
    } else {
      const win = window.open('', '_blank');
      if (win) {
        win.document.write(html);
        win.document.close();
      }
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const passwordHash = await hashPassword(newUserPassword.trim() || '1234');
    dataStore.createEmployee({
      email: newUserEmail.trim(),
      full_name: newUserName.trim(),
      role: newUserRole,
      phone: newUserPhone.trim() || undefined,
      commission_type: newUserRole === 'technician' ? newUserCommType : undefined,
      commission_rate: newUserRole === 'technician' ? parseFloat(newUserCommRate) || 0 : undefined,
      base_salary: parseFloat(newUserSalary) || undefined,
      password_hash: passwordHash,
    });

    setShowAddUserModal(false);
    setNewUserName('');
    setNewUserEmail('');
    setNewUserPhone('');
    setNewUserPassword('');
    setNewUserSalary('');
    showSuccess();
  };

  return (
    <div className="flex-1 flex flex-col p-6 overflow-y-auto bg-slate-100 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between pb-5 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-black text-slate-800 flex items-center gap-2.5">
            <Settings className="w-6 h-6 text-brand-600" />
            <span>Shop Settings, Terms & Data Backup (Owner Only)</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Store identity, 3 customizable Terms & Conditions templates, WhatsApp messaging & database backups
          </p>
        </div>

        {savedBanner && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 text-white rounded-xl text-xs font-bold animate-in fade-in shadow">
            <Check className="w-4 h-4 stroke-[2.5]" />
            <span>Settings Saved Successfully!</span>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'general', label: 'Store Information', icon: Settings },
          { id: 'tc', label: 'Invoice Terms & Conditions (3 Types)', icon: Printer },
          { id: 'whatsapp', label: 'WhatsApp Message Templates', icon: MessageSquare },
          { id: 'users', label: 'User & Technician Management', icon: Users },
          { id: 'database', label: 'Database Connection', icon: Database },
          { id: 'backup', label: 'Database Backup & Restore', icon: Download },
          { id: 'manual', label: 'User Manual (PDF)', icon: BookOpen },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                isActive
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'bg-white text-slate-600 hover:bg-slate-50 border border-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: STORE INFORMATION */}
      {activeTab === 'general' && (
        <form onSubmit={handleSaveGeneral} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm max-w-2xl space-y-4">
          {/* Active Brand Logo Preview */}
          <div className="p-4 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Official Shop Logo & Branding
              </div>
              <div className="text-xs text-slate-300 mt-0.5">
                Printed on official A4 sales receipts and displayed in system header
              </div>
            </div>
            <img 
              src={SHOP_LOGO_DATA_URL} 
              alt="Ahesh Mobile Nochchiyagama" 
              className="h-12 object-contain"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Shop Name *
              </label>
              <input
                type="text"
                required
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Currency Symbol *
              </label>
              <input
                type="text"
                required
                value={currencySymbol}
                onChange={(e) => setCurrencySymbol(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Store Address *
            </label>
            <input
              type="text"
              required
              value={shopAddress}
              onChange={(e) => setShopAddress(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Phone Hotline *
              </label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                WhatsApp Number *
              </label>
              <input
                type="text"
                required
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Receipt Footer Note
            </label>
            <input
              type="text"
              value={invoiceFooter}
              onChange={(e) => setInvoiceFooter(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="flex justify-end pt-3">
            <button
              type="submit"
              className="flex items-center gap-1.5 px-5 py-2.5 bg-brand-600 hover:bg-brand-500 text-white rounded-xl text-xs font-bold shadow-md shadow-brand-600/30"
            >
              <Save className="w-4 h-4" />
              <span>Save Store Information</span>
            </button>
          </div>
        </form>
      )}

      {/* TAB 2: INVOICE TERMS & CONDITIONS */}
      {activeTab === 'tc' && (
        <form onSubmit={handleSaveTc} className="space-y-5 max-w-3xl">
          {/* Used iPhone T&C */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-900 uppercase">
                1. Used iPhone Sale Terms & Conditions
              </label>
              <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded">
                Type 1 Invoice
              </span>
            </div>
            <textarea
              rows={4}
              value={usedIphoneTc}
              onChange={(e) => setUsedIphoneTc(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono leading-relaxed focus:ring-2 focus:ring-brand-500"
            />
          </div>

          {/* Brand New iPhone T&C */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-900 uppercase">
                2. Brand New iPhone Sale Terms & Conditions
              </label>
              <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded">
                Type 2 Invoice
              </span>
            </div>
            <textarea
              rows={4}
              value={newIphoneTc}
              onChange={(e) => setNewIphoneTc(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono leading-relaxed focus:ring-2 focus:ring-brand-500"
            />
          </div>

          {/* Repair Invoice T&C */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-900 uppercase">
                3. Repair Invoice & Service Warranty Terms
              </label>
              <span className="text-[10px] bg-purple-100 text-purple-800 font-bold px-2 py-0.5 rounded">
                Type 3 Invoice
              </span>
            </div>
            <textarea
              rows={4}
              value={repairTc}
              onChange={(e) => setRepairTc(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono leading-relaxed focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="flex items-center gap-1.5 px-5 py-2.5 bg-brand-600 hover:bg-brand-500 text-white rounded-xl text-xs font-bold shadow-md shadow-brand-600/30"
            >
              <Save className="w-4 h-4" />
              <span>Save All Terms & Conditions</span>
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: WHATSAPP MESSAGE TEMPLATES */}
      {activeTab === 'whatsapp' && (
        <form onSubmit={handleSaveWhatsApp} className="space-y-5 max-w-3xl">
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-900">
            <div className="font-bold mb-1">WhatsApp Click-to-Chat (wa.me) Configuration</div>
            <p>
              Available Dynamic Variables: <code className="bg-white px-1.5 py-0.5 rounded border border-emerald-300">{'{customer_name}'}</code>, <code className="bg-white px-1.5 py-0.5 rounded border border-emerald-300">{'{phone_model}'}</code>, <code className="bg-white px-1.5 py-0.5 rounded border border-emerald-300">{'{imei}'}</code>, <code className="bg-white px-1.5 py-0.5 rounded border border-emerald-300">{'{amount}'}</code>, <code className="bg-white px-1.5 py-0.5 rounded border border-emerald-300">{'{due_date}'}</code>, <code className="bg-white px-1.5 py-0.5 rounded border border-emerald-300">{'{shop_name}'}</code>.
            </p>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2">
            <label className="text-xs font-bold text-slate-900 uppercase">
              Repair Ready Notification Template
            </label>
            <textarea
              rows={3}
              value={waRepairReady}
              onChange={(e) => setWaRepairReady(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs leading-relaxed focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2">
            <label className="text-xs font-bold text-slate-900 uppercase">
              Repair Delivered / Thank You Template
            </label>
            <textarea
              rows={3}
              value={waRepairDelivered}
              onChange={(e) => setWaRepairDelivered(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs leading-relaxed focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2">
            <label className="text-xs font-bold text-slate-900 uppercase">
              Customer Credit Due Reminder Template
            </label>
            <textarea
              rows={3}
              value={waCreditReminder}
              onChange={(e) => setWaCreditReminder(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs leading-relaxed focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="flex items-center gap-1.5 px-5 py-2.5 bg-brand-600 hover:bg-brand-500 text-white rounded-xl text-xs font-bold shadow-md shadow-brand-600/30"
            >
              <Save className="w-4 h-4" />
              <span>Save WhatsApp Templates</span>
            </button>
          </div>
        </form>
      )}

      {/* TAB 4: USERS & TECHNICIANS */}
      {activeTab === 'users' && (
        <div className="space-y-4 max-w-3xl">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-800 text-sm">Staff & Technician Profiles</h3>
            <button
              onClick={() => setShowAddUserModal(true)}
              className="px-3.5 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-xl text-xs font-bold shadow transition-all"
            >
              + Add User
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold">
                <tr>
                  <th className="py-2.5 px-4">Name</th>
                  <th className="py-2.5 px-4">Email</th>
                  <th className="py-2.5 px-4">Role</th>
                  <th className="py-2.5 px-4">Phone</th>
                  <th className="py-2.5 px-4">Commission</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {allProfiles.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4 font-bold text-slate-900">{p.full_name}</td>
                    <td className="py-3 px-4 text-slate-600">{p.email}</td>
                    <td className="py-3 px-4">
                      <span className="uppercase text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                        {p.role}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-500">{p.phone || '—'}</td>
                    <td className="py-3 px-4">
                      {p.role === 'technician' ? (
                        <span className="font-bold text-purple-700">
                          {p.commission_type === 'percentage'
                            ? `${p.commission_rate}%`
                            : `${currency} ${p.commission_rate}`}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: DATABASE CONNECTION */}
      {activeTab === 'database' && (
        <div className="max-w-2xl space-y-5">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                  <Database className="w-4 h-4 text-brand-600" />
                  <span>Database Connection (Supabase)</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configure once by Owner. Shared automatically across Owner, Staff, and Technician logins.
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                  dbStatus === 'connected'
                    ? 'bg-emerald-100 text-emerald-700'
                    : dbStatus === 'error'
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {dbStatus === 'connected'
                  ? '● Connected'
                  : dbStatus === 'error'
                  ? '● Connection Error'
                  : '○ Not Configured'}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
              <div className="font-semibold">{dbStatusMsg}</div>
              {dbLastConnectedAt && (
                <div className="text-[11px] text-slate-500">
                  Last successful connection: {new Date(dbLastConnectedAt).toLocaleString()}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Supabase Project URL
              </label>
              <input
                type="url"
                value={dbUrl}
                onChange={(e) => setDbUrl(e.target.value)}
                placeholder="https://your-project.supabase.co"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Supabase Publishable API Key
              </label>
              <div className="flex gap-2">
                <input
                  type={showDbKey ? 'text' : 'password'}
                  value={dbAnonKey}
                  onChange={(e) => setDbAnonKey(e.target.value)}
                  placeholder="sb_publishable_..."
                  className="flex-1 px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:border-brand-500"
                />
                <button
                  type="button"
                  onClick={() => setShowDbKey((v) => !v)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  {showDbKey ? 'Hide' : 'Show'}
                </button>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Never enter a secret or service-role key here. Only use the public Publishable API Key.
              </p>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={dbTesting}
                onClick={async () => {
                  setDbTesting(true);
                  const res = await testDatabaseConnection(dbUrl, dbAnonKey);
                  setDbTesting(false);
                  if (res.ok) {
                    setDbStatus('connected');
                    setDbStatusMsg(res.message);
                    setDbLastConnectedAt(res.testedAt);
                    addToast(res.message, 'success');
                  } else {
                    setDbStatus('error');
                    setDbStatusMsg(res.message);
                    addToast(res.message, 'error');
                  }
                }}
                className="flex items-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition-all disabled:opacity-50"
              >
                <span>{dbTesting ? 'Testing...' : 'Test Connection'}</span>
              </button>

              <button
                type="button"
                disabled={dbTesting}
                onClick={async () => {
                  setDbTesting(true);
                  const res = await testDatabaseConnection(dbUrl, dbAnonKey);
                  setDbTesting(false);
                  const connectedAt = res.ok ? res.testedAt : dbLastConnectedAt;
                  const savedOk = saveDatabaseConfig({
                    url: dbUrl,
                    anonKey: dbAnonKey,
                    lastConnectedAt: connectedAt,
                  });
                  if (res.ok && savedOk) {
                    setDbStatus('connected');
                    setDbStatusMsg(res.message);
                    setDbLastConnectedAt(res.testedAt);
                    addToast('Database connection saved and persisted!', 'success');
                    showSuccess();
                  } else {
                    setDbStatus(savedOk ? 'error' : 'not_configured');
                    setDbStatusMsg(res.message);
                    addToast(res.message, 'error');
                  }
                }}
                className="flex items-center gap-2 px-5 py-2.5 bg-brand-600 hover:bg-brand-500 text-white rounded-xl text-xs font-bold shadow-md shadow-brand-600/30 transition-all disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>Save Connection</span>
              </button>
            </div>
          </div>

          {/* Supabase Cloud Account Login (Persisted Session for RLS Writes) */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-brand-600" />
                  <span>Supabase Cloud Account Login</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Sign in once to authorize database writes (sales, stock, repairs). Persists across restarts.
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                  sbAuthUserEmail
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-amber-100 text-amber-700'
                }`}
              >
                {sbAuthUserEmail ? '● Signed In' : '○ Not Signed In'}
              </span>
            </div>

            {sbAuthUserEmail ? (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-emerald-900">
                  <div className="font-bold">Authenticated Supabase Session Active</div>
                  <div className="text-emerald-700 font-mono mt-0.5">{sbAuthUserEmail}</div>
                </div>
                <button
                  type="button"
                  disabled={sbAuthLoading}
                  onClick={async () => {
                    setSbAuthLoading(true);
                    await signOutFromSupabase();
                    setSbAuthUserEmail(null);
                    setSbAuthLoading(false);
                    addToast('Signed out of Supabase cloud session.', 'success');
                  }}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition-all disabled:opacity-50"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Supabase Account Email
                  </label>
                  <input
                    type="email"
                    value={sbEmail}
                    onChange={(e) => setSbEmail(e.target.value)}
                    placeholder="aheshmobile592@gmail.com"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:border-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Supabase Account Password
                  </label>
                  <div className="flex gap-2">
                    <input
                      type={showSbPassword ? 'text' : 'password'}
                      value={sbPassword}
                      onChange={(e) => setSbPassword(e.target.value)}
                      placeholder="Enter Supabase password"
                      className="flex-1 px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:border-brand-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSbPassword((v) => !v)}
                      className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                    >
                      {showSbPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>

                <div className="pt-1">
                  <button
                    type="button"
                    disabled={sbAuthLoading || !isLiveSupabaseConfigured}
                    onClick={async () => {
                      if (!sbEmail.trim() || !sbPassword) {
                        addToast('Please enter both Supabase email and password.', 'error');
                        return;
                      }
                      setSbAuthLoading(true);
                      const { profile, error } = await signInWithSupabase(sbEmail.trim(), sbPassword);
                      if (!profile) {
                        setSbAuthLoading(false);
                        addToast(error || 'Supabase sign-in failed.', 'error');
                        return;
                      }
                      setSbAuthUserEmail(profile.email);
                      setSbPassword('');
                      await hydrateStoreFromSupabase(user?.role || profile.role);
                      setSbAuthLoading(false);
                      addToast(`Connected to Supabase as ${profile.email}!`, 'success');
                      showSuccess();
                    }}
                    className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/30 transition-all disabled:opacity-50"
                  >
                    <Lock className="w-4 h-4" />
                    <span>{sbAuthLoading ? 'Signing In...' : 'Sign In & Save Session'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: DATABASE BACKUP & RESTORE */}
      {activeTab === 'backup' && (
        <div className="space-y-5 max-w-2xl">
          {/* Live System Storage & Crash Protection Engine Card */}
          <div className="p-5 bg-gradient-to-br from-slate-900 to-slate-800 text-white rounded-2xl shadow-lg border border-slate-700 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-700/80">
              <div className="flex items-center gap-2.5">
                <div className="w-3 h-3 rounded-full bg-emerald-400 animate-pulse" />
                <h4 className="font-bold text-sm text-white">System Health & Crash Protection Engine</h4>
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-2 py-0.5 rounded-full">
                Active & Protecting
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-slate-800/80 rounded-xl border border-slate-700">
                <div className="text-slate-400 text-[11px] font-medium">Local Disk Persistent Mirror</div>
                <div className="font-bold text-slate-100 mt-1 flex items-center gap-1.5">
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>Unlimited (No 5MB Quota Limit)</span>
                </div>
                <div className="text-[10px] text-slate-400 mt-1 truncate" title={storageInfo?.dbPath || 'Windows AppData'}>
                  {storageInfo?.exists ? `Active (${((storageInfo?.sizeBytes || 0) / 1024).toFixed(1)} KB)` : 'Local Snapshot Ready'}
                </div>
              </div>

              <div className="p-3 bg-slate-800/80 rounded-xl border border-slate-700">
                <div className="text-slate-400 text-[11px] font-medium">Automatic Daily Backups</div>
                <div className="font-bold text-slate-100 mt-1 flex items-center gap-1.5">
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>Daily Auto-Rotation Active</span>
                </div>
                <div className="text-[10px] text-slate-400 mt-1">
                  {storageInfo?.backupCount ? `${storageInfo.backupCount} daily backups saved on disk` : 'Runs automatically on shop close'}
                </div>
              </div>

              <div className="p-3 bg-slate-800/80 rounded-xl border border-slate-700">
                <div className="text-slate-400 text-[11px] font-medium">Barcode Scanner Engine</div>
                <div className="font-bold text-slate-100 mt-1 flex items-center gap-1.5">
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>O(1) Instant Memory Hash Map (0ms)</span>
                </div>
                <div className="text-[10px] text-slate-400 mt-1">
                  Instant cart intake with zero lag
                </div>
              </div>

              <div className="p-3 bg-slate-800/80 rounded-xl border border-slate-700">
                <div className="text-slate-400 text-[11px] font-medium">Multi-Instance & GPU Guard</div>
                <div className="font-bold text-slate-100 mt-1 flex items-center gap-1.5">
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>Single-Instance Lock Active</span>
                </div>
                <div className="text-[10px] text-slate-400 mt-1">
                  Prevents duplicate windows & corruption
                </div>
              </div>
            </div>

            <div className="pt-1 flex items-center justify-between">
              <span className="text-[11px] text-slate-400">
                {storageInfo?.lastModified ? `Last Synced: ${new Date(storageInfo.lastModified).toLocaleTimeString()}` : 'Realtime Auto-Sync'}
              </span>
              <button
                type="button"
                onClick={handleForceDiskSave}
                className="px-3.5 py-1.5 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-xs font-bold transition-all shadow-sm"
              >
                Sync Snapshot to Disk Now
              </button>
            </div>
          </div>

          <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-brand-50 text-brand-600 rounded-xl">
                <Database className="w-6 h-6" />
              </div>
              <div>
                <h4 className="font-bold text-slate-900 text-sm">Manual Database Snapshot (JSON)</h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Creates a complete export of products, invoices, repairs, customers, expenses, and settings for offsite transfer.
                </p>
              </div>
            </div>

            <div className="pt-2 flex items-center gap-3">
              <button
                onClick={handleBackupNow}
                className="flex items-center gap-2 px-5 py-2.5 bg-brand-600 hover:bg-brand-500 text-white rounded-xl text-xs font-bold shadow-md shadow-brand-600/30 transition-all"
              >
                <Download className="w-4 h-4 stroke-[2.5]" />
                <span>Backup Now (Save File)</span>
              </button>

              <button
                onClick={() => restoreFileInputRef.current?.click()}
                className="flex items-center gap-2 px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold shadow transition-all"
              >
                <Upload className="w-4 h-4 stroke-[2.5]" />
                <span>Restore From File...</span>
              </button>

              <input
                ref={restoreFileInputRef}
                type="file"
                accept=".json"
                onChange={handleRestoreFile}
                className="hidden"
              />
            </div>
          </div>

          <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-xs text-slate-600 space-y-2">
            <div className="font-bold text-slate-900 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 text-brand-600" />
              <span>Crash Recovery & New PC Installation Instructions:</span>
            </div>
            <ol className="list-decimal list-inside space-y-1 text-[11px] leading-relaxed">
              <li>When connected to Supabase, all tables sync continuously in the cloud in real-time.</li>
              <li>If a PC crashes, simply install the app on the new computer and log in with your credentials.</li>
              <li>If running in offline or standalone mode, click "Restore From File" above and select your latest exported backup JSON file to restore 100% of your records immediately!</li>
            </ol>
          </div>

          {/* DevLogicLabs Development & Maintenance Card */}
          <div 
            onClick={(e) => {
              e.preventDefault();
              const url = 'https://pasindu-portfolio-zeta.vercel.app/';
              if (window.electronAPI?.openExternal) {
                window.electronAPI.openExternal(url);
              } else {
                window.open(url, '_blank', 'noopener,noreferrer');
              }
            }}
            className="p-4 bg-gradient-to-r from-slate-900 via-slate-850 to-slate-800 text-white rounded-2xl border border-slate-700 hover:border-orange-500/60 transition-all cursor-pointer shadow-md group"
            title="Click to visit DevLogicLabs portfolio (https://pasindu-portfolio-zeta.vercel.app/)"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-slate-950 p-1 flex items-center justify-center shrink-0 border border-slate-700 group-hover:scale-105 transition-transform overflow-hidden shadow-inner">
                  <img 
                    src={devlogiclabsLogo} 
                    alt="DevLogicLabs" 
                    className="w-full h-full object-contain"
                  />
                </div>
                <div>
                  <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                    Software Development & System Maintenance
                  </div>
                  <div className="text-sm font-black text-white group-hover:text-orange-400 transition-colors flex items-center gap-1.5 mt-0.5">
                    <span>Engineered & Maintained by DevLogicLabs</span>
                    <ExternalLink className="w-3.5 h-3.5 text-orange-400" />
                  </div>
                </div>
              </div>
              <div className="text-left sm:text-right border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-750">
                <div className="text-[10px] text-slate-400 font-medium">Hotline & Maintenance Support</div>
                <a 
                  href="tel:+94723270863"
                  onClick={(e) => e.stopPropagation()}
                  className="font-mono font-bold text-xs text-orange-300 hover:text-orange-200 block mt-0.5"
                >
                  +94 72 327 0863
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: OFFICIAL USER MANUAL (PDF) */}
      {activeTab === 'manual' && (
        <div className="max-w-4xl space-y-5">
          {/* Header & Download Card */}
          <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 text-white p-6 rounded-2xl border border-slate-700 shadow-lg">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-slate-950 p-1.5 flex items-center justify-center shrink-0 border border-slate-700 shadow-inner">
                  <img
                    src={devlogiclabsLogo}
                    alt="DevLogic Labs"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-orange-400">
                    DevLogic Labs • Official User Manual
                  </div>
                  <h3 className="text-lg font-black text-white mt-0.5">
                    Complete POS and Repair System Manual
                  </h3>
                  <p className="text-xs text-slate-300 mt-1 max-w-xl leading-relaxed">
                    Covers what every button does, how this POS differs from others, security, and daily work.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={handlePreviewManual}
                  className="flex items-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-sky-400" />
                  <span>View / Print Manual</span>
                </button>
                <button
                  type="button"
                  disabled={isExportingManual}
                  onClick={handleDownloadManualPdf}
                  className="flex items-center gap-2 px-5 py-2.5 bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white rounded-xl text-xs font-black shadow-lg shadow-orange-600/30 transition-all cursor-pointer active:scale-95"
                >
                  <Download className="w-4 h-4 stroke-[2.5]" />
                  <span>{isExportingManual ? 'Generating PDF...' : 'Download User Manual (PDF)'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Ownership, Copyright & Maintenance Box */}
          <div className="bg-amber-50 border border-amber-300 rounded-2xl p-5 space-y-2">
            <div className="flex items-center gap-2 text-amber-950 font-black text-sm">
              <Lock className="w-4 h-4 text-amber-700 shrink-0" />
              <span>Copyright &amp; Maintenance Notice</span>
            </div>
            <p className="text-xs text-amber-900 leading-relaxed">
              <strong>Ownership:</strong> This POS and Repair system, including source code and user manual, is the property of <strong>DevLogic Labs</strong>. Maintenance and updates are provided only by <strong>DevLogic Labs</strong> (+94 72 327 0863). Copying, distribution or resale without written permission is prohibited.
            </p>
          </div>

          {/* Quick Reference Preview Grid inside Settings */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2.5">
              <div className="flex items-center gap-2 font-black text-sm text-slate-800">
                <FileText className="w-4 h-4 text-brand-600" />
                <span>12 sections inside the PDF manual</span>
              </div>
              <ul className="text-xs text-slate-600 space-y-1.5 list-disc list-inside leading-relaxed">
                <li><strong>1. Key differences:</strong> Used/New phone and IMEI separation, Repair Job ID process, goods and reload credit, offline safety.</li>
                <li><strong>2. Security:</strong> Owner / Staff / Technician roles, SHA-256 passwords, Admin-only invoice delete, daily backups.</li>
                <li><strong>3–4. Navigation &amp; Selling POS:</strong> Every POS button (4 invoice types, phone/IMEI search, trade-in, hold bill, credit and due date).</li>
                <li><strong>5–8. Repairs, Inventory, Credit &amp; Invoices:</strong> Job sheet, barcode labels, credit collection, dealer float, invoice delete.</li>
                <li><strong>9–12. Z-Report, Accounts, Profit &amp; Settings:</strong> Drawer reset, bank deposits, mobile expense sync, profit calculation and backup restore.</li>
              </ul>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2.5">
              <div className="flex items-center gap-2 font-black text-sm text-slate-800">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Security Highlights</span>
              </div>
              <ul className="text-xs text-slate-600 space-y-1.5 list-disc list-inside leading-relaxed">
                <li><strong>Admin-only money control:</strong> Invoice delete/void, drawer close, credit adjustment and profit/expenses are for the Admin.</li>
                <li><strong>Technician limit:</strong> Technicians see only repair job sheets, with no money or sales data.</li>
                <li><strong>Power-cut safety:</strong> Atomic disk save (<code>ahesh_pos_database.json</code>) and daily automatic backups.</li>
                <li><strong>Audit trail:</strong> Bills and drawer closings record the person and time.</li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* ADD USER MODAL */}
      <Modal
        isOpen={showAddUserModal}
        onClose={() => setShowAddUserModal(false)}
        title="Add User / Staff Profile"
        subtitle="Create staff or technician accounts"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Full Name *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Sajith Silva"
              value={newUserName}
              onChange={(e) => setNewUserName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Login Email *
            </label>
            <input
              type="email"
              required
              placeholder="sajith@aheshphones.com"
              value={newUserEmail}
              onChange={(e) => setNewUserEmail(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Role *
              </label>
              <select
                value={newUserRole}
                onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-brand-500"
              >
                <option value="staff">Staff (Cashier)</option>
                <option value="technician">Technician</option>
                <option value="owner">Owner / Admin</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Phone Number
              </label>
              <input
                type="text"
                placeholder="0771234567"
                value={newUserPhone}
                onChange={(e) => setNewUserPhone(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Password / PIN *
              </label>
              <input
                type="password"
                required
                placeholder="e.g. 1234 or PIN"
                value={newUserPassword}
                onChange={(e) => setNewUserPassword(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500"
              />
              <span className="text-[10px] text-slate-400 mt-0.5 block">Used for login</span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Base Monthly Salary ({currencySymbol})
              </label>
              <input
                type="number"
                min="0"
                step="500"
                placeholder="e.g. 45000"
                value={newUserSalary}
                onChange={(e) => setNewUserSalary(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-brand-500"
              />
              <span className="text-[10px] text-slate-400 mt-0.5 block">Default for payroll</span>
            </div>
          </div>

          {newUserRole === 'technician' && (
            <div className="p-3 bg-purple-50 rounded-xl border border-purple-200 space-y-2">
              <div className="text-xs font-bold text-purple-900">
                Technician Commission Rule
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newUserCommType}
                  onChange={(e) => setNewUserCommType(e.target.value as CommissionType)}
                  className="px-2 py-1.5 bg-white border border-purple-300 rounded text-xs"
                >
                  <option value="percentage">Percentage (%)</option>
                  <option value="fixed">Fixed (Rs. per job)</option>
                </select>

                <input
                  type="number"
                  placeholder="Rate (e.g. 15% or 500)"
                  value={newUserCommRate}
                  onChange={(e) => setNewUserCommRate(e.target.value)}
                  className="px-2 py-1.5 bg-white border border-purple-300 rounded text-xs font-bold"
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowAddUserModal(false)}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-xs font-bold shadow-md shadow-brand-600/30"
            >
              Create Account
            </button>
          </div>
        </form>
      </Modal>

      {/* Restore backup confirm */}
      <ConfirmDialog
        isOpen={showRestoreConfirm}
        onCancel={() => { setShowRestoreConfirm(false); setRestoreContent(null); }}
        onConfirm={handleRestoreConfirm}
        variant="danger"
        title="Restore Backup?"
        message="Restoring will replace ALL current records with this backup file. This cannot be undone. Are you sure?"
        confirmLabel="Yes, Restore"
      />
    </div>
  );
};

