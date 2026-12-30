import { ShoppingCart, Wrench, Package, Users, Wallet, Settings } from 'lucide-react';
import type { UserRole } from '../../types/database';
import type { NavTab } from './Sidebar';

const ALL: UserRole[] = ['owner', 'staff', 'technician'];
const SALES: UserRole[] = ['owner', 'staff'];
const OWNER: UserRole[] = ['owner'];

/** The six main menus. Each holds one or more screens. */
export const MENUS: { label: string; sublabel: string; icon: typeof Wallet; tabs: { id: NavTab; label: string; roles: UserRole[] }[] }[] = [
  { label: 'Selling', sublabel: 'Bills & Invoices', icon: ShoppingCart, tabs: [
    { id: 'pos', label: 'New Bill', roles: SALES },
    { id: 'invoices', label: 'Invoice History', roles: SALES },
  ] },
  { label: 'Repairs', sublabel: 'Intake & Jobs', icon: Wrench, tabs: [
    { id: 'repairs', label: 'Repairs', roles: ALL },
  ] },
  { label: 'Stock', sublabel: 'Items & Suppliers', icon: Package, tabs: [
    { id: 'inventory', label: 'Inventory', roles: SALES },
    { id: 'suppliers', label: 'Suppliers & Stock In', roles: OWNER },
  ] },
  { label: 'Customers', sublabel: 'Credit & Reloads', icon: Users, tabs: [
    { id: 'customers', label: 'Customers & Credit', roles: SALES },
  ] },
  { label: 'Accounts', sublabel: 'Dashboard, Expenses, Profit', icon: Wallet, tabs: [
    { id: 'dashboard', label: 'Dashboard', roles: OWNER },
    { id: 'expenses', label: 'Expenses & Salaries', roles: OWNER },
    { id: 'profit', label: 'Profit Report', roles: OWNER },
  ] },
  { label: 'Settings', sublabel: 'Shop, Employees, Backup', icon: Settings, tabs: [
    { id: 'settings', label: 'Shop Settings', roles: OWNER },
    { id: 'employees', label: 'Employees', roles: OWNER },
  ] },
];

export const visibleMenus = (role: UserRole) =>
  MENUS.map((m) => ({ ...m, tabs: m.tabs.filter((t) => t.roles.includes(role)) })).filter((m) => m.tabs.length > 0);

export const getDefaultTabForRole = (role: UserRole): NavTab => {
  if (role === 'owner') return 'dashboard';
  if (role === 'technician') return 'repairs';
  return 'pos';
};

export const canAccessTab = (role: UserRole, tab: NavTab): boolean =>
  MENUS.some((m) => m.tabs.some((t) => t.id === tab && t.roles.includes(role)));
