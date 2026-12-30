import React, { useState, useEffect } from 'react';
import { TitleBar } from './components/common/TitleBar';
import { Sidebar, NavTab } from './components/common/Sidebar';
import { useAuth } from './context/AuthContext';
import { LoginPage } from './pages/Login';
import { SellingPage } from './pages/Selling';
import { RepairsPage } from './pages/Repairs';
import { InventoryPage } from './pages/Inventory';
import { CustomersPage } from './pages/Customers';
import { SuppliersPage } from './pages/Suppliers';
import { InvoicesPage } from './pages/Invoices';
import { ExpensesPage } from './pages/Expenses';
import { ProfitPage } from './pages/Profit';
import { DashboardPage } from './pages/Dashboard';
import { EmployeesPage } from './pages/Employees';
import { SettingsPage } from './pages/Settings';
import { PredictionPlaceholder } from './pages/PredictionPlaceholder';
import { AdminWebPortal } from './pages/AdminWebPortal';
import { visibleMenus, canAccessTab, getDefaultTabForRole } from './components/common/menus';
import { ErrorBoundary } from './components/common/ErrorBoundary';

export const App: React.FC = () => {
  const { user, loading, role } = useAuth();
  const [activeTab, setActiveTab] = useState<NavTab>(() => getDefaultTabForRole(role));
  const [showPredictionModal, setShowPredictionModal] = useState(false);

  // Check if opened as Mobile Admin Web Portal (via ?portal=admin or #portal)
  const isPortalMode = typeof window !== 'undefined' && (
    window.location.search.includes('portal=admin') ||
    window.location.hash.includes('portal')
  );

  if (isPortalMode) {
    return (
      <ErrorBoundary moduleName="AdminWebPortal">
        <AdminWebPortal />
      </ErrorBoundary>
    );
  }

  // If authenticated user or role changes, route to appropriate landing tab
  useEffect(() => {
    if (user) {
      setActiveTab(getDefaultTabForRole(user.role));
    }
  }, [user?.id, user?.role]);

  // Guard against role-restricted tabs using single source of truth
  useEffect(() => {
    if (user && !canAccessTab(user.role, activeTab)) {
      setActiveTab(getDefaultTabForRole(user.role));
    }
  }, [user, activeTab]);

  // Support direct programmatic cross-tab navigation (e.g. from Repairs -> POS Deliver)
  useEffect(() => {
    const handleSwitchTab = (e: any) => {
      const targetTab = e.detail?.tab as NavTab | undefined;
      if (targetTab && (!user || canAccessTab(user.role, targetTab))) {
        setActiveTab(targetTab);
      }
    };
    window.addEventListener('pos:switch-tab', handleSwitchTab);
    return () => window.removeEventListener('pos:switch-tab', handleSwitchTab);
  }, [user]);

  if (loading) {
    return (
      <div className="flex flex-col h-screen w-screen overflow-hidden bg-slate-950 font-sans text-slate-200">
        <TitleBar />
        <div className="flex-1 flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 border-2 border-brand-500/30 border-t-brand-400 rounded-full animate-spin" />
          <p className="text-sm font-semibold text-slate-400">Verifying session...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex flex-col h-screen w-screen overflow-hidden bg-slate-900 font-sans">
        <TitleBar />
        <ErrorBoundary moduleName="Login">
          <LoginPage />
        </ErrorBoundary>
      </div>
    );
  }

  const renderActiveModule = () => {
    const safeTab = canAccessTab(user.role, activeTab) ? activeTab : getDefaultTabForRole(user.role);
    switch (safeTab) {
      case 'dashboard':
        return <DashboardPage />;
      case 'employees':
        return <EmployeesPage />;
      case 'pos':
        return <SellingPage />;
      case 'repairs':
        return <RepairsPage />;
      case 'inventory':
        return <InventoryPage />;
      case 'customers':
        return <CustomersPage />;
      case 'suppliers':
        return <SuppliersPage />;
      case 'invoices':
        return <InvoicesPage />;
      case 'expenses':
        return <ExpensesPage />;
      case 'profit':
        return <ProfitPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <SellingPage />;
    }
  };

  const subTabs = visibleMenus(user.role).find((m) => m.tabs.some((t) => t.id === activeTab))?.tabs || [];

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-slate-900 font-sans">
      {/* Electron TitleBar */}
      <TitleBar />

      {/* Main Workspace */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Sidebar */}
        <Sidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          onOpenPredictionModal={() => setShowPredictionModal(true)}
        />

        {/* Content View */}
        <main className="flex-1 flex flex-col overflow-hidden bg-slate-100">
          {subTabs.length > 1 && (
            <div className="flex gap-1 px-4 pt-2 bg-white border-b border-slate-200 shrink-0">
              {subTabs.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  className={`px-4 py-2 text-sm font-bold border-b-2 ${activeTab === t.id
                    ? 'border-brand-600 text-brand-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}
          <ErrorBoundary key={activeTab} moduleName={activeTab}>
            {renderActiveModule()}
          </ErrorBoundary>
        </main>
      </div>

      {/* AI Prediction Placeholder Modal */}
      <PredictionPlaceholder
        isOpen={showPredictionModal}
        onClose={() => setShowPredictionModal(false)}
      />
    </div>
  );
};

