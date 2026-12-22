import React, { useEffect, useState } from 'react';
import { Eye, FileText, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import {
  PAYMENT_FREQUENCY_OPTIONS,
  POLICY_STATUS_OPTIONS,
  POLICY_TYPE_OPTIONS,
  type ClientRecord,
  type PaymentFrequency,
  type PolicyPayload,
  type PolicyRecord,
  type PolicyStatus,
  type PolicyType,
} from '../shared/types.ts';
import { api, ApiRequestError } from '../lib/api.ts';
import { addYearsToDate, formatCurrency, formatDate, getTodayISO } from '../lib/format.ts';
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

interface PoliciesViewProps {
  policies: PolicyRecord[];
  clients: ClientRecord[];
  loading: boolean;
  initialSearch?: string;
  initialStatus?: string;
  openCreateSignal: number;
  onRefresh: () => Promise<void>;
  onToast: (tone: 'success' | 'error' | 'info', text: string) => void;
}

interface PolicyFormState {
  client_id: string;
  policy_number: string;
  policy_name: string;
  policy_type: PolicyType;
  start_date: string;
  end_date: string;
  term_years: string;
  premium_amount: string;
  sum_assured: string;
  payment_frequency: PaymentFrequency;
  status: PolicyStatus;
}

const makeEmptyPolicy = (defaultClientId = ''): PolicyFormState => {
  const start = getTodayISO();
  return {
    client_id: defaultClientId,
    policy_number: '',
    policy_name: '',
    policy_type: 'Endowment',
    start_date: start,
    end_date: addYearsToDate(start, 20),
    term_years: '20',
    premium_amount: '',
    sum_assured: '',
    payment_frequency: 'Yearly',
    status: 'Active',
  };
};

export function PoliciesView({
  policies,
  clients,
  loading,
  initialSearch = '',
  initialStatus = 'All',
  openCreateSignal,
  onRefresh,
  onToast,
}: PoliciesViewProps) {
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState<string>(initialStatus || 'All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<PolicyRecord | null>(null);
  const [form, setForm] = useState<PolicyFormState>(() => makeEmptyPolicy());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const [viewingPolicy, setViewingPolicy] = useState<PolicyRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PolicyRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (initialSearch !== undefined) setSearchQuery(initialSearch);
  }, [initialSearch]);

  useEffect(() => {
    if (initialStatus !== undefined) setStatusFilter(initialStatus || 'All');
  }, [initialStatus]);

  const openAddModal = () => {
    if (clients.length === 0) {
      onToast('info', 'Please add at least one client before creating a policy.');
      return;
    }
    setEditingPolicy(null);
    setForm(makeEmptyPolicy(String(clients[0].id)));
    setErrors({});
    setModalOpen(true);
  };

  useEffect(() => {
    if (openCreateSignal > 0) {
      openAddModal();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCreateSignal]);

  const openEditModal = (policy: PolicyRecord) => {
    setEditingPolicy(policy);
    setForm({
      client_id: String(policy.client_id),
      policy_number: policy.policy_number,
      policy_name: policy.policy_name,
      policy_type: policy.policy_type,
      start_date: policy.start_date,
      end_date: policy.end_date,
      term_years: String(policy.term_years),
      premium_amount: String(policy.premium_amount),
      sum_assured: String(policy.sum_assured),
      payment_frequency: policy.payment_frequency,
      status: policy.status,
    });
    setErrors({});
    setModalOpen(true);
  };

  const handleStartOrTermChange = (nextStart: string, nextTerm: string) => {
    const years = Number(nextTerm);
    const computedEnd =
      nextStart && Number.isInteger(years) && years > 0 && years <= 100
        ? addYearsToDate(nextStart, years)
        : form.end_date;
    setForm((prev) => ({
      ...prev,
      start_date: nextStart,
      term_years: nextTerm,
      end_date: computedEnd,
    }));
  };

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    const policyNum = form.policy_number.trim().toUpperCase();
    const termNum = Number(form.term_years);
    const premiumNum = Number(form.premium_amount);
    const sumNum = Number(form.sum_assured);

    if (!form.client_id) next.client_id = 'Please select a client.';
    if (!policyNum) {
      next.policy_number = 'Please enter the policy number.';
    } else {
      const duplicate = policies.some(
        (p) =>
          p.policy_number.toUpperCase() === policyNum &&
          (!editingPolicy || p.id !== editingPolicy.id)
      );
      if (duplicate) next.policy_number = 'Policy number already exists.';
    }
    if (!form.policy_name.trim()) next.policy_name = 'Please enter the policy name.';
    if (!form.start_date) next.start_date = 'Please enter the start date.';
    if (!form.end_date) next.end_date = 'Please enter the end date.';
    else if (form.start_date && form.end_date <= form.start_date) {
      next.end_date = 'End date must be after the start date.';
    }
    if (!form.term_years || !Number.isInteger(termNum) || termNum < 1 || termNum > 100) {
      next.term_years = 'Please enter a valid policy term (1–100 years).';
    }
    if (!form.premium_amount || !Number.isFinite(premiumNum) || premiumNum <= 0) {
      next.premium_amount = 'Please enter a valid premium amount.';
    }
    if (!form.sum_assured || !Number.isFinite(sumNum) || sumNum <= 0) {
      next.sum_assured = 'Please enter a valid sum assured amount.';
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    const payload: PolicyPayload = {
      client_id: Number(form.client_id),
      policy_number: form.policy_number.trim().toUpperCase(),
      policy_name: form.policy_name.trim(),
      policy_type: form.policy_type,
      start_date: form.start_date,
      end_date: form.end_date,
      term_years: Number(form.term_years),
      premium_amount: Number(form.premium_amount),
      sum_assured: Number(form.sum_assured),
      payment_frequency: form.payment_frequency,
      status: form.status,
    };

    setSubmitting(true);
    try {
      if (editingPolicy) {
        await api.updatePolicy(editingPolicy.id, payload);
        onToast('success', 'Policy details updated successfully.');
      } else {
        await api.createPolicy(payload);
        onToast('success', 'Policy created successfully.');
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
      await api.deletePolicy(deleteTarget.id);
      onToast('success', 'Record deleted successfully.');
      setDeleteTarget(null);
      if (viewingPolicy?.id === deleteTarget.id) setViewingPolicy(null);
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

  const filteredPolicies = policies.filter((p) => {
    const matchesStatus = statusFilter === 'All' || p.status === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      p.policy_number.toLowerCase().includes(q) ||
      p.client_name.toLowerCase().includes(q) ||
      p.policy_name.toLowerCase().includes(q) ||
      p.policy_code.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Policy Management
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Create, review, update, and track LIC policies linked to clients.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg text-white bg-[#0b57a4] hover:bg-[#08427d] dark:bg-blue-600 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Policy
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {/* Search & Status Filter Toolbar */}
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative w-full lg:max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by policy no. or client..."
              aria-label="Search policies by policy number or client name"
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
            {['All', ...POLICY_STATUS_OPTIONS].map((status) => (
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

        {loading && policies.length === 0 ? (
          <TableSkeleton rows={6} columns={7} />
        ) : filteredPolicies.length === 0 ? (
          <EmptyState
            icon={<FileText className="w-5 h-5" />}
            title={searchQuery || statusFilter !== 'All' ? 'No matching policies found' : 'No policies created yet'}
            description={
              searchQuery || statusFilter !== 'All'
                ? 'Adjust your search query or status filter to view policies.'
                : 'Create your first insurance policy and link it to an existing client.'
            }
            actionLabel={searchQuery || statusFilter !== 'All' ? undefined : 'Create First Policy'}
            onAction={searchQuery || statusFilter !== 'All' ? undefined : openAddModal}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="px-4 py-3 whitespace-nowrap">Policy No.</th>
                  <th className="px-4 py-3 whitespace-nowrap">Plan &amp; Type</th>
                  <th className="px-4 py-3 whitespace-nowrap">Client Name</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Premium</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap hidden md:table-cell">Sum Assured</th>
                  <th className="px-4 py-3 whitespace-nowrap hidden lg:table-cell">Frequency</th>
                  <th className="px-4 py-3 whitespace-nowrap">Status</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {filteredPolicies.map((policy) => (
                  <tr
                    key={policy.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setViewingPolicy(policy)}
                        className="font-mono tabular-nums text-xs font-medium text-[#0b57a4] dark:text-blue-400 hover:underline whitespace-nowrap"
                      >
                        {policy.policy_number}
                      </button>
                      <div className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                        {policy.policy_code}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {policy.policy_name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {policy.policy_type} · {policy.term_years} yrs
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      {policy.client_name}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatCurrency(policy.premium_amount)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 hidden md:table-cell whitespace-nowrap">
                      {formatCurrency(policy.sum_assured)}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300 hidden lg:table-cell whitespace-nowrap">
                      {policy.payment_frequency}
                    </td>
                    <td className="px-4 py-3">
                      <StatusText status={policy.status} />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setViewingPolicy(policy)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#0b57a4] hover:bg-blue-50 dark:text-slate-400 dark:hover:text-blue-400 dark:hover:bg-blue-950/60 transition-colors"
                          title="View Details"
                          aria-label={`View policy ${policy.policy_number}`}
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(policy)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#0b57a4] hover:bg-blue-50 dark:text-slate-400 dark:hover:text-blue-400 dark:hover:bg-blue-950/60 transition-colors"
                          title="Edit"
                          aria-label={`Edit policy ${policy.policy_number}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(policy)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:text-slate-400 dark:hover:text-red-400 dark:hover:bg-red-950/60 transition-colors"
                          title="Delete"
                          aria-label={`Delete policy ${policy.policy_number}`}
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

      {/* Add / Edit Policy Modal */}
      <Modal
        open={modalOpen}
        title={editingPolicy ? `Edit Policy · ${editingPolicy.policy_code}` : 'Create New Policy'}
        subtitle="Link a policy to a client and configure term, premium, and sum assured."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Client" htmlFor="policy-client" required error={errors.client_id}>
              <select
                id="policy-client"
                value={form.client_id}
                onChange={(e) => setForm({ ...form, client_id: e.target.value })}
                className={inputClass(Boolean(errors.client_id))}
              >
                <option value="">Select client...</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.client_code})
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Policy Number" htmlFor="policy-number" required error={errors.policy_number}>
              <input
                id="policy-number"
                type="text"
                value={form.policy_number}
                onChange={(e) => setForm({ ...form, policy_number: e.target.value })}
                placeholder="e.g. LIC-904812399"
                className={`${inputClass(Boolean(errors.policy_number))} font-mono`}
              />
            </FormField>

            <FormField label="Policy Name" htmlFor="policy-name" required error={errors.policy_name}>
              <input
                id="policy-name"
                type="text"
                value={form.policy_name}
                onChange={(e) => setForm({ ...form, policy_name: e.target.value })}
                placeholder="e.g. New Jeevan Anand"
                className={inputClass(Boolean(errors.policy_name))}
              />
            </FormField>

            <FormField label="Policy Type" htmlFor="policy-type" required error={errors.policy_type}>
              <select
                id="policy-type"
                value={form.policy_type}
                onChange={(e) => setForm({ ...form, policy_type: e.target.value as PolicyType })}
                className={inputClass(Boolean(errors.policy_type))}
              >
                {POLICY_TYPE_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Policy Start Date" htmlFor="policy-start" required error={errors.start_date}>
              <input
                id="policy-start"
                type="date"
                value={form.start_date}
                onChange={(e) => handleStartOrTermChange(e.target.value, form.term_years)}
                className={inputClass(Boolean(errors.start_date))}
              />
            </FormField>

            <FormField label="Policy Term (Years)" htmlFor="policy-term" required error={errors.term_years}>
              <input
                id="policy-term"
                type="number"
                min={1}
                max={100}
                step={1}
                value={form.term_years}
                onChange={(e) => handleStartOrTermChange(form.start_date, e.target.value)}
                placeholder="e.g. 20"
                className={`${inputClass(Boolean(errors.term_years))} font-mono tabular-nums`}
              />
            </FormField>

            <FormField label="Policy End Date" htmlFor="policy-end" required error={errors.end_date}>
              <input
                id="policy-end"
                type="date"
                value={form.end_date}
                onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                className={inputClass(Boolean(errors.end_date))}
              />
            </FormField>

            <FormField label="Payment Frequency" htmlFor="policy-freq" required error={errors.payment_frequency}>
              <select
                id="policy-freq"
                value={form.payment_frequency}
                onChange={(e) => setForm({ ...form, payment_frequency: e.target.value as PaymentFrequency })}
                className={inputClass(Boolean(errors.payment_frequency))}
              >
                {PAYMENT_FREQUENCY_OPTIONS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Premium Amount (₹)" htmlFor="policy-premium" required error={errors.premium_amount}>
              <input
                id="policy-premium"
                type="number"
                min={1}
                step="0.01"
                value={form.premium_amount}
                onChange={(e) => setForm({ ...form, premium_amount: e.target.value })}
                placeholder="e.g. 48500"
                className={`${inputClass(Boolean(errors.premium_amount))} font-mono tabular-nums`}
              />
            </FormField>

            <FormField label="Sum Assured (₹)" htmlFor="policy-sum" required error={errors.sum_assured}>
              <input
                id="policy-sum"
                type="number"
                min={1}
                step="0.01"
                value={form.sum_assured}
                onChange={(e) => setForm({ ...form, sum_assured: e.target.value })}
                placeholder="e.g. 1000000"
                className={`${inputClass(Boolean(errors.sum_assured))} font-mono tabular-nums`}
              />
            </FormField>
          </div>

          <FormField label="Policy Status" htmlFor="policy-status" required error={errors.status}>
            <select
              id="policy-status"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as PolicyStatus })}
              className={inputClass(Boolean(errors.status))}
            >
              {POLICY_STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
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
              {submitting ? 'Saving...' : editingPolicy ? 'Update Policy' : 'Save Policy'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Policy Details Modal */}
      <Modal
        open={Boolean(viewingPolicy)}
        title={viewingPolicy?.policy_name ?? 'Policy Details'}
        subtitle={viewingPolicy ? `${viewingPolicy.policy_number} · ${viewingPolicy.policy_code}` : undefined}
        onClose={() => setViewingPolicy(null)}
      >
        {viewingPolicy && (
          <div className="space-y-5">
            <dl>
              <DetailRow label="Policy ID" value={viewingPolicy.policy_code} mono />
              <DetailRow label="Policy Number" value={viewingPolicy.policy_number} mono />
              <DetailRow label="Client Name" value={viewingPolicy.client_name} />
              <DetailRow label="Policy Name" value={viewingPolicy.policy_name} />
              <DetailRow label="Policy Type" value={viewingPolicy.policy_type} />
              <DetailRow label="Start Date" value={formatDate(viewingPolicy.start_date)} mono />
              <DetailRow label="End Date" value={formatDate(viewingPolicy.end_date)} mono />
              <DetailRow label="Policy Term" value={`${viewingPolicy.term_years} years`} mono />
              <DetailRow label="Premium Amount" value={formatCurrency(viewingPolicy.premium_amount)} mono />
              <DetailRow label="Sum Assured" value={formatCurrency(viewingPolicy.sum_assured)} mono />
              <DetailRow label="Payment Frequency" value={viewingPolicy.payment_frequency} />
              <DetailRow label="Policy Status" value={<StatusText status={viewingPolicy.status} />} />
            </dl>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  const target = viewingPolicy;
                  setViewingPolicy(null);
                  openEditModal(target);
                }}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
              >
                Edit Policy
              </button>
              <button
                type="button"
                onClick={() => setViewingPolicy(null)}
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
        title="Delete Policy"
        message="Are you sure you want to delete this record?"
        detail={
          deleteTarget
            ? `Deleting policy ${deleteTarget.policy_number} (${deleteTarget.policy_name}) will also remove its linked premium and commission records.`
            : undefined
        }
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
