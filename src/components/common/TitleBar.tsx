import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useShop } from '../../context/ShopContext';
import { 
  Minus, Square, Copy, X, User, ShieldCheck, Wrench, 
  Smartphone, Wifi, WifiOff, LogOut, Globe, MapPin 
} from 'lucide-react';

export const TitleBar: React.FC = () => {
  const { user, role, logout } = useAuth();
  const { settings } = useShop();
  const [time, setTime] = useState<string>('');
  const [isMaximized, setIsMaximized] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTime(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // Live Internet Connectivity Listener
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (window.electronAPI?.isMaximized) {
      window.electronAPI.isMaximized().then(setIsMaximized);
    }
    if (window.electronAPI?.onMaximizedChange) {
      const cleanup = window.electronAPI.onMaximizedChange((max) => {
        setIsMaximized(max);
      });
      return cleanup;
    }
  }, []);

  const handleMinimize = () => window.electronAPI?.minimize();
  const handleMaximize = () => {
    window.electronAPI?.maximize();
    setIsMaximized(prev => !prev);
  };
  const handleClose = () => window.electronAPI?.close();

  const getShopBrandingIcon = () => {
    if (role === 'owner') {
      return (
        <div className="w-7 h-7 rounded-lg bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shadow-sm" title="Logged in as Admin (Owner)">
          <ShieldCheck className="w-4 h-4" />
        </div>
      );
    }
    if (role === 'technician') {
      return (
        <div className="w-7 h-7 rounded-lg bg-purple-500/20 border border-purple-500/40 flex items-center justify-center text-purple-400 shadow-sm" title="Logged in as Technician">
          <Wrench className="w-4 h-4" />
        </div>
      );
    }
    if (role === 'staff') {
      return (
        <div className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shadow-sm" title="Logged in as Staff (Cashier)">
          <User className="w-4 h-4" />
        </div>
      );
    }
    return (
      <div className="w-7 h-7 rounded-lg bg-brand-600/30 border border-brand-500/40 flex items-center justify-center text-brand-400 shadow-sm">
        <Smartphone className="w-4 h-4" />
      </div>
    );
  };

  const getRoleBadge = () => {
    if (!user) return null;
    if (role === 'owner') {
      return (
        <span className="flex items-center gap-1 bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[11px] px-2.5 py-0.5 rounded-full font-bold">
          <ShieldCheck className="w-3.5 h-3.5 text-amber-400" /> Admin
        </span>
      );
    }
    if (role === 'technician') {
      return (
        <span className="flex items-center gap-1 bg-purple-500/20 text-purple-300 border border-purple-500/40 text-[11px] px-2.5 py-0.5 rounded-full font-bold">
          <Wrench className="w-3.5 h-3.5 text-purple-400" /> Technician
        </span>
      );
    }
    return (
      <span className="flex items-center gap-1 bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[11px] px-2.5 py-0.5 rounded-full font-bold">
        <User className="w-3.5 h-3.5 text-emerald-400" /> Staff (Cashier)
      </span>
    );
  };

  const noDragStyle = { WebkitAppRegion: 'no-drag' } as React.CSSProperties;
  const dragStyle = { WebkitAppRegion: 'drag' } as React.CSSProperties;

  return (
    <header 
      style={dragStyle}
      className="h-12 bg-slate-950 text-slate-200 flex items-center justify-between px-4 select-none border-b border-slate-800 z-50 shrink-0"
    >
      {/* Left: Shop Name & Location Branding with Role-Specific Dynamic Icon */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          {getShopBrandingIcon()}
          <div className="flex items-baseline gap-2">
            <span className="font-black text-sm tracking-wide text-white uppercase font-sans">
              Ahesh Mobile
            </span>
            <span className="flex items-center gap-1 text-[10px] font-bold text-brand-400 bg-brand-950/80 border border-brand-800/60 px-2 py-0.5 rounded-full uppercase tracking-wider">
              <MapPin className="w-2.5 h-2.5" /> Nochchiyagama
            </span>
          </div>
        </div>

        <div className="h-4 w-px bg-slate-800 hidden sm:block" />

        {/* Live Internet Connectivity Badge */}
        <div className="hidden md:flex items-center" style={noDragStyle}>
          {isOnline ? (
            <span className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-400 bg-emerald-950/60 border border-emerald-800/60 px-2.5 py-0.5 rounded-full shadow-xs">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <Wifi className="w-3 h-3" />
              <span>Internet Online</span>
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-[11px] font-bold text-rose-400 bg-rose-950/60 border border-rose-800/60 px-2.5 py-0.5 rounded-full shadow-xs">
              <span className="w-2 h-2 rounded-full bg-rose-400" />
              <WifiOff className="w-3 h-3" />
              <span>No Internet (Local Mode)</span>
            </span>
          )}
        </div>
      </div>

      {/* Center: Live Clock */}
      <div className="hidden lg:block text-xs text-slate-400 font-mono font-bold tracking-widest">
        {time}
      </div>

      {/* Right: Active Role, Session & Window Controls */}
      <div className="flex items-center gap-3" style={noDragStyle}>
        {user && (
          <div className="flex items-center gap-2" style={noDragStyle}>
            {getRoleBadge()}
            <span className="text-xs text-slate-300 font-semibold max-w-[130px] truncate hidden sm:inline" title={user.full_name}>
              {user.full_name?.trim().split(' ')[0] || user.full_name}
            </span>
            <button
              onClick={logout}
              className="flex items-center gap-1 px-2 py-1 bg-slate-900 hover:bg-rose-950/50 hover:text-rose-400 border border-slate-800 text-slate-400 rounded-lg transition-colors text-xs font-semibold cursor-pointer"
              title="Sign Out / Switch Role"
              style={noDragStyle}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        )}

        {/* Electron Window Controls */}
        {window.electronAPI && (
          <div className="flex items-center border-l border-slate-800 pl-2 gap-0.5" style={noDragStyle}>
            <button
              onClick={handleMinimize}
              className="p-1.5 hover:bg-slate-800 rounded-md text-slate-400 hover:text-white transition-colors cursor-pointer"
              title="Minimize"
              style={noDragStyle}
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              onClick={handleMaximize}
              className="p-1.5 hover:bg-slate-800 rounded-md text-slate-400 hover:text-white transition-colors cursor-pointer"
              title={isMaximized ? "Restore" : "Maximize"}
              style={noDragStyle}
            >
              {isMaximized ? <Copy className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={handleClose}
              className="p-1.5 hover:bg-rose-600 rounded-md text-slate-400 hover:text-white transition-colors cursor-pointer"
              title="Close Application"
              style={noDragStyle}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
