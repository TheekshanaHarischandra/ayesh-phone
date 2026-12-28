import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useShop } from '../../context/ShopContext';
import { dataStore } from '../../lib/dataStore';
import { Profile, UserRole, CommissionType } from '../../types/database';
import { 
  Users, UserPlus, Search, Phone, Mail, MapPin, 
  ShieldCheck, Wrench, User, Calendar, CreditCard, 
  Trash2, CheckCircle2, AlertCircle, X, Briefcase, Edit3
} from 'lucide-react';
import { Modal } from '../../components/common/Modal';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { TechnicianPayoutModal } from '../../components/common/TechnicianPayoutModal';
import { useToast } from '../../components/common/Toast';

import { hashPassword } from '../../lib/crypto';

export const EmployeesPage: React.FC = () => {
  const { isOwner } = useAuth();
  const { currency } = useShop();
  const { addToast } = useToast();

  const [profiles, setProfiles] = useState<Profile[]>(dataStore.profiles);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'staff' | 'technician'>('all');

  // Add Employee Modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [empRole, setEmpRole] = useState<'staff' | 'technician'>('staff');
  const [empName, setEmpName] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empPhone, setEmpPhone] = useState('');
  const [empPassword, setEmpPassword] = useState('');
  const [empSalary, setEmpSalary] = useState('');
  const [empCommType, setEmpCommType] = useState<CommissionType>('percentage');
  const [empCommRate, setEmpCommRate] = useState('15');

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<Profile | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showPayoutModal, setShowPayoutModal] = useState(false);
  const [selectedPayoutTechId, setSelectedPayoutTechId] = useState<string | undefined>(undefined);

  // Edit Salary & Profile state
  const [editingEmployee, setEditingEmployee] = useState<Profile | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editSalary, setEditSalary] = useState('');
  const [editCommType, setEditCommType] = useState<CommissionType>('percentage');
  const [editCommRate, setEditCommRate] = useState('15');

  const handleOpenEdit = (emp: Profile) => {
    setEditingEmployee(emp);
    setEditName(emp.full_name);
    setEditPhone(emp.phone || '');
    setEditSalary(emp.base_salary ? emp.base_salary.toString() : '');
    setEditCommType(emp.commission_type || 'percentage');
    setEditCommRate(emp.commission_rate !== undefined ? emp.commission_rate.toString() : '15');
    setShowEditModal(true);
  };

  const handleSaveEditEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEmployee) return;
    dataStore.updateProfile(editingEmployee.id, {
      full_name: editName.trim() || editingEmployee.full_name,
      phone: editPhone.trim() || undefined,
      base_salary: editSalary ? parseFloat(editSalary) : undefined,
      commission_type: editingEmployee.role === 'technician' ? editCommType : undefined,
      commission_rate: editingEmployee.role === 'technician' ? parseFloat(editCommRate) || 0 : undefined,
    });
    addToast(`Salary and rules for "${editingEmployee.full_name}" updated successfully.`, 'success');
    setShowEditModal(false);
    setEditingEmployee(null);
  };

  useEffect(() => {
    const update = () => {
      setProfiles([...dataStore.profiles]);
    };
    update();
    const unsub = dataStore.subscribe(update);
    return unsub;
  }, []);

  // Filter employees
  const filteredEmployees = profiles.filter((p) => {
    // Exclude owner if showing staff/technicians, or include all
    const matchesRole = roleFilter === 'all' 
      ? true 
      : p.role === roleFilter;

    const q = searchQuery.trim().toLowerCase();
    const matchesSearch = !q ||
      p.full_name.toLowerCase().includes(q) ||
      (p.email && p.email.toLowerCase().includes(q)) ||
      (p.phone && p.phone.includes(q));

    return matchesRole && matchesSearch;
  });

  const staffCount = profiles.filter((p) => p.role === 'staff').length;
  const techCount = profiles.filter((p) => p.role === 'technician').length;

  const handleRegisterEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empName.trim()) {
      addToast('Please enter employee name.', 'error');
      return;
    }

    const email = empEmail.trim() || `${empName.toLowerCase().replace(/[^a-z0-9]/g, '')}@ahesh.lk`;
    const passwordHash = await hashPassword(empPassword.trim() || '1234');

    dataStore.createEmployee({
      role: empRole,
      full_name: empName.trim(),
      email,
      phone: empPhone.trim() || undefined,
      commission_type: empRole === 'technician' ? empCommType : undefined,
      commission_rate: empRole === 'technician' ? parseFloat(empCommRate) || 0 : undefined,
      base_salary: parseFloat(empSalary) || undefined,
      password_hash: passwordHash,
    });

    // Reset & close
    setEmpName('');
    setEmpEmail('');
    setEmpPhone('');
    setEmpPassword('');
    setEmpSalary('');
    setEmpRole('staff');
    setEmpCommType('percentage');
    setEmpCommRate('15');
    setShowAddModal(false);
    addToast('Employee registered successfully!', 'success');
  };

  const handleDeleteEmployee = (emp: Profile) => {
    if (!isOwner) return;
    if (emp.role === 'owner') {
      addToast('The Owner / Admin account cannot be deleted.', 'error');
      return;
    }
    setDeleteTarget(emp);
    setShowDeleteConfirm(true);
  };

  const handleDeleteConfirm = useCallback(() => {
    if (!deleteTarget) return;
    dataStore.deleteEmployee(deleteTarget.id);
    addToast(`Employee "${deleteTarget.full_name}" removed.`, 'success');
    setShowDeleteConfirm(false);
    setDeleteTarget(null);
  }, [deleteTarget, addToast]);

  const getRoleBadge = (role: UserRole) => {
    switch (role) {
      case 'owner':
        return (
          <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-800 text-[11px] font-bold px-2 py-0.5 rounded-full border border-amber-300">
            <ShieldCheck className="w-3 h-3 text-amber-600" /> Owner / Admin
          </span>
        );
      case 'technician':
        return (
          <span className="inline-flex items-center gap-1 bg-purple-100 text-purple-800 text-[11px] font-bold px-2 py-0.5 rounded-full border border-purple-300">
            <Wrench className="w-3 h-3 text-purple-600" /> Technician
          </span>
        );
      case 'staff':
      default:
        return (
          <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-800 text-[11px] font-bold px-2 py-0.5 rounded-full border border-emerald-300">
            <User className="w-3 h-3 text-emerald-600" /> Staff Member
          </span>
        );
    }
  };

  return (
    <div className="flex-1 flex flex-col p-6 overflow-hidden bg-slate-100 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-black text-slate-800 flex items-center gap-2.5">
            <Users className="w-6 h-6 text-brand-600" />
            <span>Employees</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Register and manage shop personnel: Staff members and Technicians.
          </p>
        </div>

        {isOwner && (
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-brand-600 hover:bg-brand-500 text-white rounded-xl text-xs font-bold shadow-md shadow-brand-600/30 transition-all active:scale-95"
          >
            <UserPlus className="w-4 h-4 stroke-[2.5]" />
            <span>+ Add Employee</span>
          </button>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-3 gap-4">
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase text-slate-400">Total Personnel</div>
            <div className="text-2xl font-black text-slate-900 mt-0.5">{profiles.length}</div>
            <div className="text-[10px] text-slate-400">Registered on shop system</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase text-emerald-600">Staff Members</div>
            <div className="text-2xl font-black text-emerald-700 mt-0.5">{staffCount}</div>
            <div className="text-[10px] text-slate-400">Cashiers & Sales desk</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <User className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase text-purple-600">Repair Technicians</div>
            <div className="text-2xl font-black text-purple-700 mt-0.5">{techCount}</div>
            <div className="text-[10px] text-slate-400">Hardware & Screen specialists</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
            <Wrench className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        {/* Role Tabs */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold">
          <button
            onClick={() => setRoleFilter('all')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              roleFilter === 'all'
                ? 'bg-white text-slate-900 font-bold shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Personnel ({profiles.length})
          </button>
          <button
            onClick={() => setRoleFilter('staff')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              roleFilter === 'staff'
                ? 'bg-white text-emerald-700 font-bold shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Staff Only ({staffCount})
          </button>
          <button
            onClick={() => setRoleFilter('technician')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              roleFilter === 'technician'
                ? 'bg-white text-purple-700 font-bold shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Technicians Only ({techCount})
          </button>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search by Name or Phone Number..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-500 w-64"
          />
        </div>
      </div>

      {/* Employees Table (Clean Minimalist View Without Unnecessary Personal Data) */}
      <div className="flex-1 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
        <div className="overflow-y-auto flex-1">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 text-slate-600 font-bold uppercase text-[10px] tracking-wider sticky top-0 border-b border-slate-200 z-10">
              <tr>
                <th className="py-3 px-4">Employee Name</th>
                <th className="py-3 px-4">Category / Role</th>
                <th className="py-3 px-4">Phone Number</th>
                <th className="py-3 px-4">Commission / Salary Rule</th>
                <th className="py-3 px-4 text-center">Status</th>
                {isOwner && <th className="py-3 px-4 text-center">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredEmployees.length === 0 ? (
                <tr>
                  <td colSpan={isOwner ? 6 : 5} className="py-12 text-center text-slate-400">
                    <Users className="w-8 h-8 mx-auto mb-2 opacity-40" />
                    <div className="font-semibold text-sm">No employees found</div>
                    <div className="text-xs text-slate-400 mt-1">
                      Click "+ Add Employee" above to register new staff or technicians.
                    </div>
                  </td>
                </tr>
              ) : (
                filteredEmployees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/80 transition-colors">
                    {/* Name */}
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900 text-xs">
                        {emp.full_name}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        ID: {emp.id}
                      </div>
                    </td>

                    {/* Category */}
                    <td className="py-3.5 px-4">
                      {getRoleBadge(emp.role)}
                    </td>

                    {/* Phone */}
                    <td className="py-3.5 px-4 text-slate-700 font-medium">
                      {emp.phone || '—'}
                    </td>

                    {/* Compensation (Salary / Technician Manual Payout / Owner Profit) */}
                    <td className="py-3.5 px-4 font-semibold text-purple-700">
                      {emp.role === 'owner' ? (
                        <span className="text-slate-400 font-semibold italic text-xs">
                          Owner (Profit Share)
                        </span>
                      ) : emp.role === 'technician' ? (() => {
                        const techCompletedJobs = dataStore.repairs.filter((r) => 
                          (r.status === 'completed' || r.status === 'delivered') && 
                          (r.technician_name === emp.full_name || (r as any).technician_id === emp.id)
                        );
                        const totalCompletedComm = techCompletedJobs.reduce((sum, r) => sum + (r.technician_commission || 0), 0);
                        return (
                          <div className="flex flex-col">
                            <span className="text-purple-900 font-bold font-mono text-xs">
                              {currency} {totalCompletedComm.toLocaleString()}
                            </span>
                            <span className="text-[10px] text-purple-600 font-medium">
                              From {techCompletedJobs.length} completed jobs
                            </span>
                          </div>
                        );
                      })() : (
                        <span className="text-slate-700 font-medium">
                          {emp.base_salary ? `${currency} ${emp.base_salary.toLocaleString()} / mo` : 'Staff Cashier'}
                        </span>
                      )}
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-4 text-center">
                      <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold px-2 py-0.5 rounded-full">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Active
                      </span>
                    </td>

                    {/* Action (Delete / Payout) */}
                    {isOwner && (
                      <td className="py-3.5 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => handleOpenEdit(emp)}
                            className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
                            title="Edit Salary or Commission Rule"
                          >
                            <Edit3 className="w-3 h-3 text-amber-600" />
                            <span>Edit Salary</span>
                          </button>
                          {emp.role === 'technician' && (
                            <button
                              onClick={() => {
                                setSelectedPayoutTechId(emp.id);
                                setShowPayoutModal(true);
                              }}
                              className="px-2 py-1 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
                              title="Settle commissions & view slip"
                            >
                              <Briefcase className="w-3 h-3 text-purple-600" />
                              <span>Payout</span>
                            </button>
                          )}
                          {emp.role !== 'owner' ? (
                            <button
                              onClick={() => handleDeleteEmployee(emp)}
                              className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 hover:text-rose-700 border border-rose-200 rounded-lg transition-colors cursor-pointer"
                              title={`Delete employee ${emp.full_name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400 font-semibold italic">Admin</span>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500 font-medium">
          <div>
            Showing <strong className="text-slate-800">{filteredEmployees.length}</strong> employee(s)
          </div>
          <div className="text-[11px] text-slate-400">
            Registered personnel automatically appear in role switchers and repair technician assignments.
          </div>
        </div>
      </div>

      {/* REGISTER EMPLOYEE MODAL */}
      <Modal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        title="Register New Employee"
        subtitle="Add a new Staff member or Repair Technician to the shop system"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleRegisterEmployee} className="space-y-4">
          {/* Category Selector */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Select Category / Role *
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setEmpRole('staff')}
                className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                  empRole === 'staff'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-md shadow-emerald-600/30'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <User className="w-4 h-4" />
                <span>Staff Member (Cashier)</span>
              </button>

              <button
                type="button"
                onClick={() => setEmpRole('technician')}
                className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                  empRole === 'technician'
                    ? 'bg-purple-600 text-white border-purple-600 shadow-md shadow-purple-600/30'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Wrench className="w-4 h-4" />
                <span>Repair Technician</span>
              </button>
            </div>
          </div>

          {/* Full Name & Phone Number */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Employee Full Name *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Samantha Kumara"
                value={empName}
                onChange={(e) => setEmpName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Contact Phone Number
              </label>
              <input
                type="text"
                placeholder="e.g. 0771234567"
                value={empPhone}
                onChange={(e) => setEmpPhone(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          {/* Password / PIN & Base Salary */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Password / PIN *
              </label>
              <input
                type="password"
                required
                placeholder="e.g. 1234 or secure PIN"
                value={empPassword}
                onChange={(e) => setEmpPassword(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
              <span className="text-[10px] text-slate-400 mt-0.5 block">Used for employee login screen</span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Base Monthly Salary ({currency}) {empRole === 'technician' ? '(Optional Baseline)' : ''}
              </label>
              <input
                type="number"
                min="0"
                step="500"
                placeholder={empRole === 'technician' ? 'Leave empty or enter baseline' : 'e.g. 45000'}
                value={empSalary}
                onChange={(e) => setEmpSalary(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
              <span className="text-[10px] text-slate-400 mt-0.5 block">
                {empRole === 'technician' ? 'Technicians earn primarily via manual per-repair payouts' : 'Stored default for monthly staff payroll'}
              </span>
            </div>
          </div>

          {/* Technician Manual Commission Note */}
          {empRole === 'technician' && (
            <div className="p-3 bg-purple-50 rounded-xl border border-purple-200 text-xs text-purple-900 font-medium leading-relaxed">
              🔧 <strong>Manual Technician Payouts:</strong> No automatic commission formula is enforced. Admin allocates and pays custom amounts per repair job in the Payouts modal.
            </div>
          )}

          {/* Form Actions */}
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowAddModal(false)}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-xs font-bold shadow-md shadow-brand-600/30 transition-all active:scale-95"
            >
              Register Employee
            </button>
          </div>
        </form>
      </Modal>

      {/* EDIT EMPLOYEE SALARY / COMMISSION MODAL */}
      <Modal
        isOpen={showEditModal}
        onClose={() => {
          setShowEditModal(false);
          setEditingEmployee(null);
        }}
        title={`Edit Compensation & Profile: ${editingEmployee?.full_name}`}
        subtitle="Admin control to update employee salary, technician commission rates & contact details"
      >
        <form onSubmit={handleSaveEditEmployee} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Phone Number
              </label>
              <input
                type="tel"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          {/* Base Salary (Staff only; not required for Owner or Technician) */}
          {editingEmployee?.role === 'owner' ? (
            <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 font-semibold leading-relaxed">
              👑 <strong>Shop Owner / Admin:</strong> Compensated via shop net profit share. No employee salary record is needed.
            </div>
          ) : editingEmployee?.role === 'technician' ? (
            <div className="p-3 bg-purple-50 rounded-xl border border-purple-200 text-xs text-purple-900 font-medium leading-relaxed">
              🔧 <strong>Manual Technician Payouts:</strong> No automatic formula is enforced. Admin allocates and pays custom amounts per repair job in the Payouts modal.
            </div>
          ) : (
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Monthly Base Salary ({currency})
              </label>
              <input
                type="number"
                min="0"
                placeholder="e.g. 45000"
                value={editSalary}
                onChange={(e) => setEditSalary(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-brand-500"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Fixed monthly baseline salary paid to staff cashier.
              </p>
            </div>
          )}

          {/* Form Actions */}
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => {
                setShowEditModal(false);
                setEditingEmployee(null);
              }}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-xs font-bold shadow-md shadow-brand-600/30 transition-all active:scale-95 cursor-pointer"
            >
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete employee confirm */}
      <ConfirmDialog
        isOpen={showDeleteConfirm}
        onCancel={() => { setShowDeleteConfirm(false); setDeleteTarget(null); }}
        onConfirm={handleDeleteConfirm}
        variant="danger"
        title="Remove Employee?"
        message={`Are you sure you want to permanently remove "${deleteTarget?.full_name}" (${deleteTarget?.role?.toUpperCase()}) from the system? This cannot be undone.`}
        confirmLabel="Yes, Remove"
      />
      {/* Technician Payout Modal */}
      <TechnicianPayoutModal
        isOpen={showPayoutModal}
        onClose={() => {
          setShowPayoutModal(false);
          setSelectedPayoutTechId(undefined);
        }}
        defaultTechnicianId={selectedPayoutTechId}
      />
    </div>
  );
};
