import React, { useEffect, useState } from 'react';
import { Eye, IndianRupee, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import {
  COMMISSION_STATUS_OPTIONS,
  type CommissionPayload,
  type CommissionRecord,
  type CommissionStatus,
  type PolicyRecord,
} from '../shared/types.ts';
import { api, ApiRequestError } from '../lib/api.ts';
import { calculateCommission, formatCurrency, formatDate, getTodayISO } from '../lib/format.ts';
import {
  ConfirmDeleteDialog,
  DetailRow,
  EmptyState,
  FormField,
  inputClass,
  Modal,
  StatusText,
  TableSkeleton,
} from './ui/Primitives.tsx';

interface CommissionsViewProps {
  commissions: CommissionRecord[];
  policies: PolicyRecord[];
  loading: boolean;
  defaultAgentName?: string;
  defaultCommissionRate?: number;
  onRefresh: () => Promise<void>;
  onToast: (tone: 'success' | 'error' | 'info', text: string) => void;
}

interface CommissionFormState {
  agent_name: string;
  policy_id: string;
  premium_amount: string;
  commission_percentage: string;
  commission_date: string;
  status: CommissionStatus;
}

const DEFAULT_AGENT_NAME = 'Vikram Menon';

export function CommissionsView({
  commissions,
  policies,
  loading,
  defaultAgentName = DEFAULT_AGENT_NAME,
  defaultCommissionRate = 20,
  onRefresh,
  onToast,
}: CommissionsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCommission, setEditingCommission] = useState<CommissionRecord | null>(null);
  const [form, setForm] = useState<CommissionFormState>({
    agent_name: DEFAULT_AGENT_NAME,
    policy_id: '',
    premium_amount: '',
    commission_percentage: '20',
    commission_date: getTodayISO(),
    status: 'Pending',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const [viewingCommission, setViewingCommission] = useState<CommissionRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CommissionRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const liveCommissionAmount = calculateCommission(
    Number(form.premium_amount),
    Number(form.commission_percentage)
  );

  const openAddModal = () => {
    if (policies.length === 0) {
      onToast('info', 'Please create a policy before adding a commission record.');
      return;
    }
    const first = policies[0];
    setEditingCommission(null);
    setForm({
      agent_name: defaultAgentName || DEFAULT_AGENT_NAME,
      policy_id: String(first.id),
      premium_amount: String(first.premium_amount),
      commission_percentage: String(defaultCommissionRate > 0 ? defaultCommissionRate : 20),
      commission_date: getTodayISO(),
      status: 'Pending',
    });
    setErrors({});
    setModalOpen(true);
  };

  const openEditModal = (cm: CommissionRecord) => {
    setEditingCommission(cm);
    setForm({
      agent_name: cm.agent_name,
      policy_id: String(cm.policy_id),
      premium_amount: String(cm.premium_amount),
      commission_percentage: String(cm.commission_percentage),
      commission_date: cm.commission_date,
      status: cm.status,
    });
    setErrors({});
    setModalOpen(true);
  };

  useEffect(() => {
    // Keep client-side policy lookup synchronized cleanly
    if (modalOpen && !editingCommission && !form.policy_id && policies.length > 0) {
      setForm((prev) => ({
        ...prev,
        policy_id: String(policies[0].id),
        premium_amount: String(policies[0].premium_amount),
      }));
    }
  }, [modalOpen, editingCommission, form.policy_id, policies]);

  const handlePolicySelect = (policyId: string) => {
    const selected = policies.find((p) => String(p.id) === policyId);
    setForm((prev) => ({
      ...prev,
      policy_id: policyId,
      premium_amount: selected ? String(selected.premium_amount) : prev.premium_amount,
    }));
  };

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    const prem = Number(form.premium_amount);
    const pct = Number(form.commission_percentage);

    if (!form.agent_name.trim()) next.agent_name = 'Please enter the agent name.';
    if (!form.policy_id) next.policy_id = 'Please select a policy.';
    if (!form.premium_amount || !Number.isFinite(prem) || prem <= 0) {
      next.premium_amount = 'Please enter a valid premium amount.';
    }
    if (!form.commission_percentage || !Number.isFinite(pct) || pct <= 0 || pct > 100) {
      next.commission_percentage = 'Commission percentage must be between 0.01 and 100.';
    }
    if (!form.commission_date) next.commission_date = 'Please enter a valid commission date.';

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    const payload: CommissionPayload = {
      agent_name: form.agent_name.trim(),
      policy_id: Number(form.policy_id),
      premium_amount: Number(form.premium_amount),
      commission_percentage: Number(form.commission_percentage),
      commission_date: form.commission_date,
      status: form.status,
    };

    setSubmitting(true);
    try {
      if (editingCommission) {
        await api.updateCommission(editingCommission.id, payload);
        onToast('success', 'Commission details updated successfully.');
      } else {
        await api.createCommission(payload);
        onToast('success', 'Commission record added successfully.');
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      if (err instanceof ApiRequestError) {
        if (Object.keys(err.fieldErrors).length > 0) setErrors(err.fieldErrors);
        onToast('error', err.message);
      } else {
        onToast('error', 'Unable to save the record. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteCommission(deleteTarget.id);
      onToast('success', 'Record deleted successfully.');
      setDeleteTarget(null);
      if (viewingCommission?.id === deleteTarget.id) setViewingCommission(null);
      await onRefresh();
    } catch (err) {
      onToast(
        'error',
        err instanceof ApiRequestError ? err.message : 'Unable to delete the record. Please try again.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const totalPaid = commissions
    .filter((c) => c.status === 'Paid')
    .reduce((s, c) => s + c.commission_amount, 0);
  const totalApproved = commissions
    .filter((c) => c.status === 'Approved')
    .reduce((s, c) => s + c.commission_amount, 0);
  const totalPending = commissions
    .filter((c) => c.status === 'Pending')
    .reduce((s, c) => s + c.commission_amount, 0);
  const totalEarned = totalPaid + totalApproved;

  const filteredCommissions = commissions.filter((cm) => {
    const matchesStatus = statusFilter === 'All' || cm.status === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      cm.client_name.toLowerCase().includes(q) ||
      cm.policy_number.toLowerCase().includes(q) ||
      cm.agent_name.toLowerCase().includes(q) ||
      cm.commission_code.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const selectedPolicyObj = policies.find((p) => String(p.id) === form.policy_id);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Commission Management
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Track agent commission rates, auto-calculated payouts, and settlement statuses.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg text-white bg-[#0b57a4] hover:bg-[#08427d] dark:bg-blue-600 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Commission
        </button>
      </div>

      {/* Commission Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Earned</div>
          <div className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-[#0b57a4] dark:text-blue-400">
            {formatCurrency(totalEarned)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">Approved + Paid</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400">Paid Out</div>
          <div className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(totalPaid)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Approved</div>
          <div className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(totalApproved)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-medium text-amber-700 dark:text-amber-400">Pending Approval</div>
          <div className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(totalPending)}
          </div>
        </div>
      </div>

      {/* Main Table Panel */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative w-full lg:max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by policy no. or client..."
              aria-label="Search commissions by policy number or client name"
              className="w-full pl-9 pr-8 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 overflow-x-auto max-w-full">
            {['All', ...COMMISSION_STATUS_OPTIONS].map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === status
                    ? 'bg-white dark:bg-slate-900 text-[#0b57a4] dark:text-blue-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {loading && commissions.length === 0 ? (
          <TableSkeleton rows={6} columns={7} />
        ) : filteredCommissions.length === 0 ? (
          <EmptyState
            icon={<IndianRupee className="w-5 h-5" />}
            title={
              searchQuery || statusFilter !== 'All'
                ? 'No matching commission records'
                : 'No commission records yet'
            }
            description={
              searchQuery || statusFilter !== 'All'
                ? 'Try adjusting your search query or commission status filter.'
                : 'Add your first commission record to automatically compute policy earnings.'
            }
            actionLabel={searchQuery || statusFilter !== 'All' ? undefined : 'Add First Commission'}
            onAction={searchQuery || statusFilter !== 'All' ? undefined : openAddModal}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="px-4 py-3 whitespace-nowrap">Commission ID</th>
                  <th className="px-4 py-3 whitespace-nowrap">Policy / Client</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap hidden md:table-cell">Premium</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Rate (%)</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Commission</th>
                  <th className="px-4 py-3 whitespace-nowrap hidden lg:table-cell">Date</th>
                  <th className="px-4 py-3 whitespace-nowrap">Status</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {filteredCommissions.map((cm) => (
                  <tr
                    key={cm.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {cm.commission_code}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {cm.agent_name}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {cm.client_name}
                      </div>
                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {cm.policy_number}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 hidden md:table-cell whitespace-nowrap">
                      {formatCurrency(cm.premium_amount)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {cm.commission_percentage}%
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatCurrency(cm.commission_amount)}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400 hidden lg:table-cell whitespace-nowrap">
                      {formatDate(cm.commission_date)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusText status={cm.status} />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setViewingCommission(cm)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#0b57a4] hover:bg-blue-50 dark:text-slate-400 dark:hover:text-blue-400 dark:hover:bg-blue-950/60 transition-colors"
                          title="View Details"
                          aria-label={`View commission ${cm.commission_code}`}
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(cm)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#0b57a4] hover:bg-blue-50 dark:text-slate-400 dark:hover:text-blue-400 dark:hover:bg-blue-950/60 transition-colors"
                          title="Edit"
                          aria-label={`Edit commission ${cm.commission_code}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(cm)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:text-slate-400 dark:hover:text-red-400 dark:hover:bg-red-950/60 transition-colors"
                          title="Delete"
                          aria-label={`Delete commission ${cm.commission_code}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Commission Modal */}
      <Modal
        open={modalOpen}
        title={
          editingCommission ? `Edit Commission · ${editingCommission.commission_code}` : 'Add Commission Record'
        }
        subtitle="Commission amount is calculated automatically from premium amount and percentage."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Agent Name" htmlFor="comm-agent" required error={errors.agent_name}>
              <input
                id="comm-agent"
                type="text"
                value={form.agent_name}
                onChange={(e) => setForm({ ...form, agent_name: e.target.value })}
                placeholder="e.g. Vikram Menon"
                className={inputClass(Boolean(errors.agent_name))}
              />
            </FormField>

            <FormField label="Policy Number" htmlFor="comm-policy" required error={errors.policy_id}>
              <select
                id="comm-policy"
                value={form.policy_id}
                onChange={(e) => handlePolicySelect(e.target.value)}
                className={inputClass(Boolean(errors.policy_id))}
              >
                <option value="">Select policy...</option>
                {policies.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.policy_number} — {p.client_name}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          {selectedPolicyObj && (
            <div className="px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 text-xs flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600 dark:text-slate-300">
              <span>
                Client: <strong className="text-slate-900 dark:text-slate-100">{selectedPolicyObj.client_name}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Policy: <strong className="text-slate-900 dark:text-slate-100">{selectedPolicyObj.policy_name}</strong>
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              label="Premium Amount (₹)"
              htmlFor="comm-premium"
              required
              error={errors.premium_amount}
            >
              <input
                id="comm-premium"
                type="number"
                min={1}
                step="0.01"
                value={form.premium_amount}
                onChange={(e) => setForm({ ...form, premium_amount: e.target.value })}
                placeholder="e.g. 48500"
                className={`${inputClass(Boolean(errors.premium_amount))} font-mono tabular-nums`}
              />
            </FormField>

            <FormField
              label="Commission Percentage (%)"
              htmlFor="comm-pct"
              required
              error={errors.commission_percentage}
              hint="Valid range: 0.01% to 100%"
            >
              <input
                id="comm-pct"
                type="number"
                min={0.01}
                max={100}
                step="0.01"
                value={form.commission_percentage}
                onChange={(e) => setForm({ ...form, commission_percentage: e.target.value })}
                placeholder="e.g. 20"
                className={`${inputClass(Boolean(errors.commission_percentage))} font-mono tabular-nums`}
              />
            </FormField>
          </div>

          {/* Live Auto-Calculated Commission Readout */}
          <div className="rounded-lg border border-blue-200 dark:border-blue-900/70 bg-blue-50/70 dark:bg-blue-950/30 px-4 py-3 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#0b57a4] dark:text-blue-300">
                Auto-Calculated Commission Amount
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                {formatCurrency(Number(form.premium_amount) || 0)} × {Number(form.commission_percentage) || 0}%
              </p>
            </div>
            <p className="text-xl font-semibold font-mono tabular-nums text-[#0b57a4] dark:text-blue-300">
              {formatCurrency(liveCommissionAmount)}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Commission Date" htmlFor="comm-date" required error={errors.commission_date}>
              <input
                id="comm-date"
                type="date"
                value={form.commission_date}
                onChange={(e) => setForm({ ...form, commission_date: e.target.value })}
                className={inputClass(Boolean(errors.commission_date))}
              />
            </FormField>

            <FormField label="Commission Status" htmlFor="comm-status" required error={errors.status}>
              <select
                id="comm-status"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as CommissionStatus })}
                className={inputClass(Boolean(errors.status))}
              >
                {COMMISSION_STATUS_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium rounded-lg text-white bg-[#0b57a4] hover:bg-[#08427d] dark:bg-blue-600 dark:hover:bg-blue-500 transition-colors disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editingCommission ? 'Update Commission' : 'Save Commission'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Commission Details Modal */}
      <Modal
        open={Boolean(viewingCommission)}
        title={
          viewingCommission ? `Commission · ${viewingCommission.commission_code}` : 'Commission Details'
        }
        subtitle={viewingCommission?.policy_number}
        onClose={() => setViewingCommission(null)}
        maxWidth="max-w-lg"
      >
        {viewingCommission && (
          <div className="space-y-5">
            <dl>
              <DetailRow label="Commission ID" value={viewingCommission.commission_code} mono />
              <DetailRow label="Agent Name" value={viewingCommission.agent_name} />
              <DetailRow label="Policy Number" value={viewingCommission.policy_number} mono />
              <DetailRow label="Client Name" value={viewingCommission.client_name} />
              <DetailRow
                label="Premium Amount"
                value={formatCurrency(viewingCommission.premium_amount)}
                mono
              />
              <DetailRow
                label="Commission Percentage"
                value={`${viewingCommission.commission_percentage}%`}
                mono
              />
              <DetailRow
                label="Commission Amount"
                value={formatCurrency(viewingCommission.commission_amount)}
                mono
              />
              <DetailRow
                label="Commission Date"
                value={formatDate(viewingCommission.commission_date)}
                mono
              />
              <DetailRow
                label="Commission Status"
                value={<StatusText status={viewingCommission.status} />}
              />
            </dl>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  const target = viewingCommission;
                  setViewingCommission(null);
                  openEditModal(target);
                }}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
              >
                Edit Record
              </button>
              <button
                type="button"
                onClick={() => setViewingCommission(null)}
                className="px-4 py-2 text-sm font-medium rounded-lg text-white bg-[#0b57a4] hover:bg-[#08427d] dark:bg-blue-600 dark:hover:bg-blue-500 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        title="Delete Commission Record"
        message="Are you sure you want to delete this record?"
        detail={
          deleteTarget
            ? `This will permanently delete commission ${deleteTarget.commission_code} (${formatCurrency(deleteTarget.commission_amount)}) for ${deleteTarget.client_name}.`
            : undefined
        }
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
