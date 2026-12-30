import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useShop } from '../../context/ShopContext';
import { isLiveSupabaseConfigured } from '../../lib/supabase';
import { 
  Smartphone, ShieldCheck, User, Wrench, Lock, 
  Eye, EyeOff, LogIn, AlertCircle, CheckCircle2, ChevronRight 
} from 'lucide-react';

type RoleType = 'owner' | 'staff' | 'technician';

interface RoleOption {
  id: RoleType;
  title: string;
  roleLabel: string;
  defaultEmail: string;
  defaultUsername: string;
  defaultPassword: string;
  description: string;
  icon: React.ReactNode;
  accentColor: string;
  borderActive: string;
  bgActive: string;
  badge: string;
}

const ROLES: RoleOption[] = [
  {
    id: 'owner',
    title: 'Admin / Owner',
    roleLabel: 'Full Control',
    defaultEmail: 'owner@aheshphones.com',
    defaultUsername: 'Ahesh mobile',
    defaultPassword: 'Ahesh2315@',
    description: 'Dashboard, Profit/Loss, Expenses, Settings & User Access',
    icon: <ShieldCheck className="w-8 h-8 text-amber-400" />,
    accentColor: 'text-amber-400',
    borderActive: 'border-amber-500 shadow-amber-500/20 ring-2 ring-amber-500/40',
    bgActive: 'bg-amber-500/10',
    badge: 'Owner Access',
  },
  {
    id: 'staff',
    title: 'Staff / Cashier',
    roleLabel: 'POS & Sales',
    defaultEmail: 'cashier@aheshphones.com',
    defaultUsername: 'Ahesh mobile',
    defaultPassword: 'Ahesh1234',
    description: 'Daily Sales, Invoicing, Stock Search & Repair Intake',
    icon: <User className="w-8 h-8 text-emerald-400" />,
    accentColor: 'text-emerald-400',
    borderActive: 'border-emerald-500 shadow-emerald-500/20 ring-2 ring-emerald-500/40',
    bgActive: 'bg-emerald-500/10',
    badge: 'Single Shop Password',
  },
  {
    id: 'technician',
    title: 'Technician',
    roleLabel: 'Repair Workshop',
    defaultEmail: 'tech@aheshphones.com',
    defaultUsername: 'Ahesh mobile',
    defaultPassword: 'Gihan1234',
    description: 'Assigned Repair Jobs, Parts Logging & Service Status',
    icon: <Wrench className="w-8 h-8 text-purple-400" />,
    accentColor: 'text-purple-400',
    borderActive: 'border-purple-500 shadow-purple-500/20 ring-2 ring-purple-500/40',
    bgActive: 'bg-purple-500/10',
    badge: 'Technician Login',
  },
];

export const LoginPage: React.FC = () => {
  const { loginWithEmail } = useAuth();
  const { settings } = useShop();

  const defaultRoleOption = ROLES.find((r) => r.id === 'staff') || ROLES[1];
  const [selectedRole, setSelectedRole] = useState<RoleType>('staff');
  const [username, setUsername] = useState(defaultRoleOption.defaultUsername);
  const [password, setPassword] = useState(defaultRoleOption.defaultPassword);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeRoleOption = ROLES.find((r) => r.id === selectedRole) || ROLES[1];

  const handleRoleSelect = (roleId: RoleType) => {
    const chosen = ROLES.find((r) => r.id === roleId) || ROLES[1];
    setSelectedRole(roleId);
    setError(null);
    setUsername(chosen.defaultUsername);
    setPassword(chosen.defaultPassword);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUsername = username.trim().toLowerCase();
    if (!cleanUsername) {
      setError('Please enter your Username.');
      return;
    }
    if (!password) {
      setError('Please enter your Password or PIN.');
      return;
    }
    const validUsernames = [
      activeRoleOption.defaultUsername.toLowerCase(),
      (settings.shop_name || '').trim().toLowerCase(),
      activeRoleOption.defaultEmail.toLowerCase(),
    ].filter(Boolean);
    if (!validUsernames.includes(cleanUsername)) {
      setError('Incorrect Username or Password. Please try again.');
      return;
    }
    setError(null);
    setLoading(true);

    try {
      const targetEmail = activeRoleOption.defaultEmail;
      const ok = await loginWithEmail(targetEmail, password);
      if (!ok) {
        setError('Incorrect PIN or Password. Please try again.');
      }
    } catch (err: any) {
      setError(err?.message || 'Login failed. Please check credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col justify-center items-center p-4 sm:p-6 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-slate-100 select-none overflow-y-auto min-h-screen">
      <div className="w-full max-w-xl bg-slate-900/95 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-xl relative">
        {/* Glow accents */}
        <div className="absolute -top-12 -left-12 w-32 h-32 bg-brand-500/10 rounded-full blur-2xl pointer-events-none" />
        <div className="absolute -bottom-12 -right-12 w-32 h-32 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />

        {/* Branding */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-brand-600/20 border border-brand-500/40 text-brand-400 mb-2 shadow-lg shadow-brand-500/10">
            <Smartphone className="w-8 h-8" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            {settings.shop_name || 'Ahesh Mobile'}
          </h1>
          <p className="text-xs text-slate-400 mt-1 font-semibold">
            {settings.shop_address || 'Puththalam Road, Nochchiyagama'} • POS & Workshop
          </p>
          <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-bold bg-slate-800/80 text-slate-300 border border-slate-700">
            {isLiveSupabaseConfigured ? (
              <span className="text-emerald-400">● Live Cloud Sync Ready</span>
            ) : (
              <span className="text-sky-400">● Local Store Active (Offline Fast Mode)</span>
            )}
          </div>
        </div>

        {/* Role Selection (3 Big Tiles - No Email/Username Required) */}
        <div className="mb-6">
          <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 text-center">
            Select Your Role to Login
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {ROLES.map((r) => {
              const isSelected = selectedRole === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => handleRoleSelect(r.id)}
                  className={`flex flex-col items-center p-3.5 rounded-2xl border text-center transition-all cursor-pointer relative ${
                    isSelected
                      ? `${r.bgActive} ${r.borderActive} shadow-lg`
                      : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-white'
                  }`}
                >
                  <div className="mb-2">{r.icon}</div>
                  <span className={`text-sm font-black ${isSelected ? 'text-white' : 'text-slate-300'}`}>
                    {r.title}
                  </span>
                  <span className="text-[10px] font-medium text-slate-500 mt-0.5">
                    {r.roleLabel}
                  </span>
                  <span className="text-[9px] font-bold mt-2 px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                    {r.badge}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Role Description */}
        <div className="mb-5 p-3 rounded-xl bg-slate-950/50 border border-slate-800/80 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className={`font-black uppercase tracking-wider text-[11px] ${activeRoleOption.accentColor}`}>
              Selected Role: {activeRoleOption.title}
            </span>
          </div>
          <span className="text-slate-400 text-[11px]">
            {activeRoleOption.description}
          </span>
        </div>

        {/* Error notification */}
        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Form: Username & Password / PIN */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-slate-400" />
                <span>Username / Shop Name</span>
              </label>
            </div>

            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Ahesh mobile"
              required
              className="w-full bg-slate-950 border-2 border-slate-800 rounded-xl px-4 py-3 text-base text-white text-center font-semibold placeholder-slate-600 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30 transition-all"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-slate-400" />
                <span>Enter Password / PIN</span>
              </label>
            </div>

            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••"
                required
                autoFocus
                className="w-full bg-slate-950 border-2 border-slate-800 rounded-xl px-4 py-3 text-base text-white text-center tracking-widest font-mono placeholder-slate-600 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30 transition-all font-bold"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors p-1"
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="pt-1">
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 px-4 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-black text-xs uppercase tracking-wider transition-all shadow-lg shadow-brand-600/30 flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-50"
            >
              {loading ? (
                <span className="inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <span>Sign In to POS</span>
                  <ChevronRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </form>

        <div className="mt-6 pt-4 border-t border-slate-800/80 text-center text-xs text-slate-500 flex items-center justify-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
          <span>Strict Role Isolation: Staff & Tech have zero access to Admin financials</span>
        </div>
      </div>
    </div>
  );
};
