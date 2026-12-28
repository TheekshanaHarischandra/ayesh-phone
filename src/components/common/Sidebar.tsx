import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useShop } from '../../context/ShopContext';
import devlogiclabsLogo from '../../assets/devlogiclabs.png';
import { Sparkles, ExternalLink } from 'lucide-react';
import { visibleMenus } from './menus';

export type NavTab =
  | 'dashboard'
  | 'employees'
  | 'pos'
  | 'repairs'
  | 'inventory'
  | 'customers'
  | 'suppliers'
  | 'invoices'
  | 'expenses'
  | 'profit'
  | 'settings';

interface SidebarProps {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  onOpenPredictionModal: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  onOpenPredictionModal
}) => {
  const { role, isOwner } = useAuth();
  const {
    settings,
    lowStockCount,
    customerCreditAlertsCount,
    supplierCreditAlertsCount,
    pendingRepairsCount
  } = useShop();

  // Track POS Held Bills dynamically from localStorage & custom event
  const [heldBillsCount, setHeldBillsCount] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('ayesh_pos_held_bills');
      if (raw) {
        const list = JSON.parse(raw);
        return Array.isArray(list) ? list.length : 0;
      }
    } catch {}
    return 0;
  });

  useEffect(() => {
    const updateCount = () => {
      try {
        const raw = localStorage.getItem('ayesh_pos_held_bills');
        if (raw) {
          const list = JSON.parse(raw);
          setHeldBillsCount(Array.isArray(list) ? list.length : 0);
          return;
        }
      } catch {}
      setHeldBillsCount(0);
    };

    window.addEventListener('pos_held_bills_changed', updateCount);
    window.addEventListener('storage', updateCount);
    const interval = setInterval(updateCount, 2000);
    return () => {
      window.removeEventListener('pos_held_bills_changed', updateCount);
      window.removeEventListener('storage', updateCount);
      clearInterval(interval);
    };
  }, []);

  const badges: Partial<Record<NavTab, { text: string | number; color: string }>> = {};
  if (heldBillsCount > 0) badges.pos = { text: `${heldBillsCount} Held`, color: 'bg-amber-500' };
  if (pendingRepairsCount > 0) badges.repairs = { text: pendingRepairsCount, color: 'bg-amber-500' };
  if (lowStockCount > 0) badges.inventory = { text: lowStockCount, color: 'bg-rose-500' };
  if (customerCreditAlertsCount > 0) badges.customers = { text: customerCreditAlertsCount, color: 'bg-amber-500' };
  if (isOwner && supplierCreditAlertsCount > 0) badges.suppliers = { text: supplierCreditAlertsCount, color: 'bg-indigo-500' };

  return (
    <aside className="w-64 bg-slate-900 text-slate-300 flex flex-col justify-between border-r border-slate-800 select-none">
      {/* Navigation Links (Positioned right at the top) */}
      <nav className="p-3 space-y-1.5 overflow-y-auto flex-1">
        {visibleMenus(role).map((menu) => {
          const Icon = menu.icon;
          const isActive = menu.tabs.some((t) => t.id === activeTab);
          const badge = menu.tabs.map((t) => badges[t.id]).find(Boolean);
          return (
            <button
              key={menu.label}
              onClick={() => { if (!isActive) setActiveTab(menu.tabs[0].id); }}
              className={`w-full flex items-center justify-between px-3 py-3 rounded-xl text-left transition-all font-medium ${isActive
                  ? 'bg-brand-600 text-white shadow-lg shadow-brand-600/30 font-semibold'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
            >
              <div className="flex items-center gap-3">
                <Icon className={`w-5 h-5 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                <div>
                  <div className="text-sm leading-tight">{menu.label}</div>
                  <div className={`text-[11px] leading-tight mt-0.5 ${isActive ? 'text-blue-100' : 'text-slate-400'}`}>
                    {menu.sublabel}
                  </div>
                </div>
              </div>
              {badge && (
                <span className={`text-[11px] px-2 py-0.5 rounded-full font-bold text-white shadow-sm ${badge.color}`}>
                  {badge.text}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer Area: Stock Prediction & DevLogicLabs */}
      <div className="p-3 border-t border-slate-800 space-y-2 bg-slate-950/60">
        <button
          onClick={onOpenPredictionModal}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-800/50 hover:bg-slate-800 border border-slate-700/40 text-slate-300 hover:text-white transition-all group"
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-400 group-hover:scale-110 transition-transform" />
          <div className="text-left flex-1">
            <div className="text-[11px] font-semibold flex items-center justify-between">
              <span>Stock Prediction</span>
              <span className="text-[9px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-1 rounded font-normal">
                Soon
              </span>
            </div>
          </div>
        </button>

        {/* DevLogicLabs Credits & Maintenance Card */}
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
          className="p-2.5 rounded-xl bg-gradient-to-br from-slate-900 to-slate-800/90 border border-slate-700/60 hover:border-orange-500/60 transition-all cursor-pointer group shadow-sm"
          title="Click to visit DevLogicLabs portfolio (https://pasindu-portfolio-zeta.vercel.app/)"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-950 p-0.5 flex items-center justify-center shrink-0 border border-slate-700 group-hover:scale-105 transition-transform overflow-hidden">
              <img 
                src={devlogiclabsLogo} 
                alt="DevLogicLabs Logo" 
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[9.5px] uppercase tracking-wider text-slate-400 font-bold leading-tight">
                Built & Maintained by
              </div>
              <div className="text-xs font-black text-white group-hover:text-orange-400 transition-colors flex items-center gap-1">
                <span>DevLogicLabs</span>
                <ExternalLink className="w-3 h-3 text-orange-400 shrink-0" />
              </div>
            </div>
          </div>
          <div className="mt-1.5 pt-1.5 border-t border-slate-800 flex items-center justify-between text-[10px]">
            <span className="text-slate-400">Hotline / Maint:</span>
            <a 
              href="tel:+94723270863"
              onClick={(e) => e.stopPropagation()}
              className="font-mono font-bold text-orange-300 hover:text-orange-200"
            >
              +94 72 327 0863
            </a>
          </div>
        </div>
      </div>
    </aside>
  );
};

