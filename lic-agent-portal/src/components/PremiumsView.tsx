import React, { useEffect, useState } from 'react';
import { CheckCircle2, CreditCard, Eye, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import {
  PAYMENT_MODE_OPTIONS,
  PAYMENT_STATUS_OPTIONS,
  type PaymentMode,
  type PaymentStatus,
  type PolicyRecord,
  type PremiumPayload,
  type PremiumRecord,
} from '../shared/types.ts';
import { api, ApiRequestError } from '../lib/api.ts';
import { formatCurrency, formatDate, getTodayISO } from '../lib/format.ts';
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

interface PremiumsViewProps {
  premiums: PremiumRecord[];
  policies: PolicyRecord[];
  loading: boolean;
  initialStatus?: string;
  openCreateSignal: number;
  markPaidIdSignal: { id: number; nonce: number } | null;
  onRefresh: () => Promise<void>;
  onToast: (tone: 'success' | 'error' | 'info', text: string) => void;
}

interface PremiumFormState {
  policy_id: string;
  amount: string;
  due_date: string;
  payment_date: string;
  payment_mode: PaymentMode;
  status: PaymentStatus;
}

const FILTER_TABS = ['All', 'Attention', 'Overdue', 'Pending', 'Paid'] as const;

export function PremiumsView({
  premiums,
  policies,
  loading,
  initialStatus = 'All',
  openCreateSignal,
  markPaidIdSignal,
  onRefresh,
  onToast,
}: PremiumsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>(initialStatus || 'All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPremium, setEditingPremium] = useState<PremiumRecord | null>(null);
  const [form, setForm] = useState<PremiumFormState>({
    policy_id: '',
    amount: '',
    due_date: getTodayISO(),
    payment_date: getTodayISO(),
    payment_mode: 'UPI',
    status: 'Paid',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const [viewingPremium, setViewingPremium] = useState<PremiumRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PremiumRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (initialStatus !== undefined) setStatusFilter(initialStatus || 'All');
  }, [initialStatus]);

  const openAddModal = () => {
    if (policies.length === 0) {
      onToast('info', 'Please create a policy before recording a premium payment.');
      return;
    }
    const first = policies[0];
    setEditingPremium(null);
    setForm({
      policy_id: String(first.id),
      amount: String(first.premium_amount),
      due_date: getTodayISO(),
      payment_date: getTodayISO(),
      payment_mode: 'UPI',
      status: 'Paid',
    });
    setErrors({});
    setModalOpen(true);
  };

  useEffect(() => {
    if (openCreateSignal > 0) {
      openAddModal();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCreateSignal]);

  const openEditModal = (pr: PremiumRecord, markAsPaid = false) => {
    setEditingPremium(pr);
    setForm({
      policy_id: String(pr.policy_id),
      amount: String(pr.amount),
      due_date: pr.due_date,
      payment_date: markAsPaid ? getTodayISO() : pr.payment_date || '',
      payment_mode: pr.payment_mode || 'UPI',
      status: markAsPaid ? 'Paid' : pr.status,
    });
    setErrors({});
    setModalOpen(true);
  };

  useEffect(() => {
    if (!markPaidIdSignal) return;
    const match = premiums.find((p) => p.id === markPaidIdSignal.id);
    if (match) {
      openEditModal(match, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markPaidIdSignal]);

  const handlePolicySelect = (policyId: string) => {
    const selected = policies.find((p) => String(p.id) === policyId);
    setForm((prev) => ({
      ...prev,
      policy_id: policyId,
      amount: selected ? String(selected.premium_amount) : prev.amount,
    }));
  };

  const handleStatusChange = (nextStatus: PaymentStatus) => {
    setForm((prev) => ({
      ...prev,
      status: nextStatus,
      payment_date: nextStatus === 'Paid' ? prev.payment_date || getTodayISO() : '',
    }));
  };

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    const amt = Number(form.amount);
    if (!form.policy_id) next.policy_id = 'Please select a policy.';
    if (!form.amount || !Number.isFinite(amt) || amt <= 0) {
      next.amount = 'Please enter a valid premium amount.';
    }
    if (!form.due_date) next.due_date = 'Please enter a valid due date.';
    if (form.status === 'Paid') {
      if (!form.payment_date) next.payment_date = 'Please enter the payment date.';
      if (!form.payment_mode) next.payment_mode = 'Please select a payment mode.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    const payload: PremiumPayload = {
      policy_id: Number(form.policy_id),
      amount: Number(form.amount),
      due_date: form.due_date,
      payment_date: form.status === 'Paid' ? form.payment_date : form.payment_date || null,
      payment_mode: form.status === 'Paid' ? form.payment_mode : null,
      status: form.status,
    };

    setSubmitting(true);
    try {
      if (editingPremium) {
        await api.updatePremium(editingPremium.id, payload);
        onToast('success', 'Premium payment details updated successfully.');
      } else {
        await api.createPremium(payload);
        onToast('success', 'Premium payment recorded successfully.');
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
      await api.deletePremium(deleteTarget.id);
      onToast('success', 'Record deleted successfully.');
      setDeleteTarget(null);
      if (viewingPremium?.id === deleteTarget.id) setViewingPremium(null);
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

  const overdueRows = premiums.filter((p) => p.status === 'Overdue');
  const pendingRows = premiums.filter((p) => p.status === 'Pending');
  const paidRows = premiums.filter((p) => p.status === 'Paid');

  const overdueTotal = overdueRows.reduce((s, p) => s + p.amount, 0);
  const pendingTotal = pendingRows.reduce((s, p) => s + p.amount, 0);
  const paidTotal = paidRows.reduce((s, p) => s + p.amount, 0);

  const filteredPremiums = premiums.filter((pr) => {
    const matchesStatus =
      statusFilter === 'All'
        ? true
        : statusFilter === 'Attention'
          ? pr.status === 'Pending' || pr.status === 'Overdue'
          : pr.status === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      pr.client_name.toLowerCase().includes(q) ||
      pr.policy_number.toLowerCase().includes(q) ||
      pr.status.toLowerCase().includes(q) ||
      pr.premium_code.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const selectedPolicyObj = policies.find((p) => String(p.id) === form.policy_id);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Premium Tracking
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Monitor client installments, record payments, and follow up on overdue dues.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg text-white bg-[#0b57a4] hover:bg-[#08427d] dark:bg-blue-600 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Record Payment
        </button>
      </div>

      {/* Clear summary strip for Overdue / Pending / Paid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => setStatusFilter('Overdue')}
          className={`text-left rounded-xl border p-4 transition-colors ${
            statusFilter === 'Overdue'
              ? 'border-red-400 dark:border-red-600 bg-red-50/40 dark:bg-red-950/25'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-red-300 dark:hover:border-red-800'
          }`}
        >
          <div className="text-xs font-medium text-red-700 dark:text-red-400">Overdue Premiums</div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatCurrency(overdueTotal)}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {overdueRows.length} {overdueRows.length === 1 ? 'record' : 'records'}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('Pending')}
          className={`text-left rounded-xl border p-4 transition-colors ${
            statusFilter === 'Pending'
              ? 'border-amber-400 dark:border-amber-600 bg-amber-50/40 dark:bg-amber-950/25'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-300 dark:hover:border-amber-800'
          }`}
        >
          <div className="text-xs font-medium text-amber-700 dark:text-amber-400">Pending Premiums</div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatCurrency(pendingTotal)}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {pendingRows.length} {pendingRows.length === 1 ? 'record' : 'records'}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('Paid')}
          className={`text-left rounded-xl border p-4 transition-colors ${
            statusFilter === 'Paid'
              ? 'border-emerald-400 dark:border-emerald-600 bg-emerald-50/40 dark:bg-emerald-950/25'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-300 dark:hover:border-emerald-800'
          }`}
        >
          <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400">Collected (Paid)</div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatCurrency(paidTotal)}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {paidRows.length} {paidRows.length === 1 ? 'record' : 'records'}
            </span>
          </div>
        </button>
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
              placeholder="Search client, policy no., or status..."
              aria-label="Search premiums by client name, policy number, or status"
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
            {FILTER_TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === tab
                    ? 'bg-white dark:bg-slate-900 text-[#0b57a4] dark:text-blue-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab === 'Attention' ? 'Pending & Overdue' : tab}
              </button>
            ))}
          </div>
        </div>

        {loading && premiums.length === 0 ? (
          <TableSkeleton rows={6} columns={7} />
        ) : filteredPremiums.length === 0 ? (
          <EmptyState
            icon={<CreditCard className="w-5 h-5" />}
            title={searchQuery || statusFilter !== 'All' ? 'No matching premium records' : 'No premium records yet'}
            description={
              searchQuery || statusFilter !== 'All'
                ? 'Try clearing your search or selecting another payment status tab.'
                : 'Record your first client premium installment to track due dates and payments.'
            }
            actionLabel={searchQuery || statusFilter !== 'All' ? undefined : 'Record First Payment'}
            onAction={searchQuery || statusFilter !== 'All' ? undefined : openAddModal}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="px-4 py-3 whitespace-nowrap">Premium ID</th>
                  <th className="px-4 py-3 whitespace-nowrap">Policy / Client</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Amount</th>
                  <th className="px-4 py-3 whitespace-nowrap">Due Date</th>
                  <th className="px-4 py-3 whitespace-nowrap hidden md:table-cell">Payment Date</th>
                  <th className="px-4 py-3 whitespace-nowrap hidden lg:table-cell">Mode</th>
                  <th className="px-4 py-3 whitespace-nowrap">Status</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {filteredPremiums.map((pr) => (
                  <tr
                    key={pr.id}
                    className={`transition-colors ${
                      pr.status === 'Overdue'
                        ? 'bg-red-50/45 dark:bg-red-950/15 hover:bg-red-50/80 dark:hover:bg-red-950/25'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="px-4 py-3 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {pr.premium_code}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {pr.client_name}
                      </div>
                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {pr.policy_number}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatCurrency(pr.amount)}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatDate(pr.due_date)}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400 hidden md:table-cell whitespace-nowrap">
                      {formatDate(pr.payment_date)}
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300 hidden lg:table-cell whitespace-nowrap">
                      {pr.payment_mode || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusText status={pr.status} />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1">
                        {pr.status !== 'Paid' && (
                          <button
                            type="button"
                            onClick={() => openEditModal(pr, true)}
                            className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/60 transition-colors"
                            title="Mark as Paid"
                            aria-label={`Mark ${pr.premium_code} as paid`}
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setViewingPremium(pr)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#0b57a4] hover:bg-blue-50 dark:text-slate-400 dark:hover:text-blue-400 dark:hover:bg-blue-950/60 transition-colors"
                          title="View Details"
                          aria-label={`View premium ${pr.premium_code}`}
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(pr)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#0b57a4] hover:bg-blue-50 dark:text-slate-400 dark:hover:text-blue-400 dark:hover:bg-blue-950/60 transition-colors"
                          title="Edit"
                          aria-label={`Edit premium ${pr.premium_code}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(pr)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:text-slate-400 dark:hover:text-red-400 dark:hover:bg-red-950/60 transition-colors"
                          title="Delete"
                          aria-label={`Delete premium ${pr.premium_code}`}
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

      {/* Add / Edit Premium Modal */}
      <Modal
        open={modalOpen}
        title={editingPremium ? `Update Premium · ${editingPremium.premium_code}` : 'Record Premium Payment'}
        subtitle="Select a policy to auto-fill client and installment details."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <FormField label="Policy Number" htmlFor="premium-policy" required error={errors.policy_id}>
            <select
              id="premium-policy"
              value={form.policy_id}
              onChange={(e) => handlePolicySelect(e.target.value)}
              className={inputClass(Boolean(errors.policy_id))}
            >
              <option value="">Select policy...</option>
              {policies.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.policy_number} — {p.client_name} ({p.policy_name})
                </option>
              ))}
            </select>
          </FormField>

          {selectedPolicyObj && (
            <div className="px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 text-xs flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600 dark:text-slate-300">
              <span>
                Client: <strong className="text-slate-900 dark:text-slate-100">{selectedPolicyObj.client_name}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Plan: <strong className="text-slate-900 dark:text-slate-100">{selectedPolicyObj.policy_name}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Schedule: <strong className="text-slate-900 dark:text-slate-100">{selectedPolicyObj.payment_frequency}</strong>
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Premium Amount (₹)" htmlFor="premium-amount" required error={errors.amount}>
              <input
                id="premium-amount"
                type="number"
                min={1}
                step="0.01"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                placeholder="e.g. 24800"
                className={`${inputClass(Boolean(errors.amount))} font-mono tabular-nums`}
              />
            </FormField>

            <FormField label="Payment Status" htmlFor="premium-status" required error={errors.status}>
              <select
                id="premium-status"
                value={form.status}
                onChange={(e) => handleStatusChange(e.target.value as PaymentStatus)}
                className={inputClass(Boolean(errors.status))}
              >
                {PAYMENT_STATUS_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Due Date" htmlFor="premium-due" required error={errors.due_date}>
              <input
                id="premium-due"
                type="date"
                value={form.due_date}
                onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                className={inputClass(Boolean(errors.due_date))}
              />
            </FormField>

            <FormField
              label="Payment Date"
              htmlFor="premium-paid-date"
              required={form.status === 'Paid'}
              error={errors.payment_date}
            >
              <input
                id="premium-paid-date"
                type="date"
                value={form.payment_date}
                disabled={form.status !== 'Paid'}
                onChange={(e) => setForm({ ...form, payment_date: e.target.value })}
                className={`${inputClass(Boolean(errors.payment_date))} disabled:opacity-50`}
              />
            </FormField>
          </div>

          <FormField
            label="Payment Mode"
            htmlFor="premium-mode"
            required={form.status === 'Paid'}
            error={errors.payment_mode}
          >
            <select
              id="premium-mode"
              value={form.payment_mode}
              disabled={form.status !== 'Paid'}
              onChange={(e) => setForm({ ...form, payment_mode: e.target.value as PaymentMode })}
              className={`${inputClass(Boolean(errors.payment_mode))} disabled:opacity-50`}
            >
              {PAYMENT_MODE_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </FormField>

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
              {submitting ? 'Saving...' : editingPremium ? 'Update Payment' : 'Save Payment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Premium Details */}
      <Modal
        open={Boolean(viewingPremium)}
        title={viewingPremium ? `Premium Record · ${viewingPremium.premium_code}` : 'Premium Details'}
        subtitle={viewingPremium?.policy_number}
        onClose={() => setViewingPremium(null)}
        maxWidth="max-w-lg"
      >
        {viewingPremium && (
          <div className="space-y-5">
            <dl>
              <DetailRow label="Premium ID" value={viewingPremium.premium_code} mono />
              <DetailRow label="Policy Number" value={viewingPremium.policy_number} mono />
              <DetailRow label="Policy Name" value={viewingPremium.policy_name} />
              <DetailRow label="Client Name" value={viewingPremium.client_name} />
              <DetailRow label="Premium Amount" value={formatCurrency(viewingPremium.amount)} mono />
              <DetailRow label="Due Date" value={formatDate(viewingPremium.due_date)} mono />
              <DetailRow label="Payment Date" value={formatDate(viewingPremium.payment_date)} mono />
              <DetailRow label="Payment Mode" value={viewingPremium.payment_mode || '—'} />
              <DetailRow label="Payment Status" value={<StatusText status={viewingPremium.status} />} />
            </dl>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              {viewingPremium.status !== 'Paid' && (
                <button
                  type="button"
                  onClick={() => {
                    const target = viewingPremium;
                    setViewingPremium(null);
                    openEditModal(target, true);
                  }}
                  className="px-4 py-2 text-sm font-medium rounded-lg text-white bg-emerald-600 hover:bg-emerald-700 transition-colors"
                >
                  Mark as Paid
                </button>
              )}
              <button
                type="button"
                onClick={() => setViewingPremium(null)}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        title="Delete Premium Record"
        message="Are you sure you want to delete this record?"
        detail={
          deleteTarget
            ? `This will permanently delete premium record ${deleteTarget.premium_code} (${formatCurrency(deleteTarget.amount)}) for ${deleteTarget.client_name}.`
            : undefined
        }
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
