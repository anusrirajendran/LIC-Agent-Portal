import React, { useEffect, useState } from 'react';
import { Eye, Pencil, Plus, Search, Trash2, Users, X } from 'lucide-react';
import {
  GENDER_OPTIONS,
  type ClientPayload,
  type ClientRecord,
  type Gender,
  type PolicyRecord,
} from '../shared/types.ts';
import { api, ApiRequestError } from '../lib/api.ts';
import { EMAIL_REGEX, formatCurrency, formatDate, isValidPhone } from '../lib/format.ts';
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

interface ClientsViewProps {
  clients: ClientRecord[];
  loading: boolean;
  openCreateSignal: number;
  onRefresh: () => Promise<void>;
  onToast: (tone: 'success' | 'error' | 'info', text: string) => void;
  onViewClientPolicies: (clientName: string) => void;
}

const EMPTY_CLIENT: ClientPayload = {
  name: '',
  dob: '',
  gender: 'Male',
  email: '',
  phone: '',
  address: '',
  occupation: '',
  nominee_name: '',
};

export function ClientsView({
  clients,
  loading,
  openCreateSignal,
  onRefresh,
  onToast,
  onViewClientPolicies,
}: ClientsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<ClientRecord | null>(null);
  const [form, setForm] = useState<ClientPayload>(EMPTY_CLIENT);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const [viewingClient, setViewingClient] = useState<ClientRecord | null>(null);
  const [clientPolicies, setClientPolicies] = useState<PolicyRecord[]>([]);
  const [loadingPolicies, setLoadingPolicies] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ClientRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const openAddModal = () => {
    setEditingClient(null);
    setForm(EMPTY_CLIENT);
    setErrors({});
    setModalOpen(true);
  };

  useEffect(() => {
    if (openCreateSignal > 0) {
      openAddModal();
    }
  }, [openCreateSignal]);

  const openEditModal = (client: ClientRecord) => {
    setEditingClient(client);
    setForm({
      name: client.name,
      dob: client.dob,
      gender: client.gender,
      email: client.email,
      phone: client.phone,
      address: client.address,
      occupation: client.occupation,
      nominee_name: client.nominee_name,
    });
    setErrors({});
    setModalOpen(true);
  };

  const openViewModal = async (client: ClientRecord) => {
    setViewingClient(client);
    setClientPolicies([]);
    setLoadingPolicies(true);
    try {
      const policies = await api.getPolicies({ client_id: client.id });
      setClientPolicies(policies);
    } catch {
      onToast('error', 'Unable to load linked policies for this client.');
    } finally {
      setLoadingPolicies(false);
    }
  };

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (!form.name.trim()) next.name = 'Please enter the client name.';
    if (!form.dob) next.dob = 'Please enter the date of birth.';
    else if (form.dob > new Date().toISOString().slice(0, 10)) {
      next.dob = 'Date of birth cannot be in the future.';
    }
    if (!form.email.trim()) next.email = 'Please enter the email address.';
    else if (!EMAIL_REGEX.test(form.email.trim())) next.email = 'Please enter a valid email.';
    if (!form.phone.trim()) next.phone = 'Please enter the phone number.';
    else if (!isValidPhone(form.phone)) next.phone = 'Please enter a valid phone number.';
    if (!form.address.trim()) next.address = 'Please enter the residential address.';
    if (!form.occupation.trim()) next.occupation = 'Please enter the occupation.';
    if (!form.nominee_name.trim()) next.nominee_name = 'Please enter the nominee name.';

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    try {
      if (editingClient) {
        await api.updateClient(editingClient.id, form);
        onToast('success', 'Client details updated successfully.');
      } else {
        await api.createClient(form);
        onToast('success', 'Client added successfully.');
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
      await api.deleteClient(deleteTarget.id);
      onToast('success', 'Record deleted successfully.');
      setDeleteTarget(null);
      if (viewingClient?.id === deleteTarget.id) setViewingClient(null);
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

  const filteredClients = clients.filter((c) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      c.client_code.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Client Management
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Maintain customer profiles, contact information, and nominee details.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg text-white bg-[#0b57a4] hover:bg-[#08427d] dark:bg-blue-600 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Client
        </button>
      </div>

      {/* Main Table Panel */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by client name or phone..."
              aria-label="Search clients by name or phone number"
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
          <p className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap font-mono tabular-nums">
            Showing {filteredClients.length} of {clients.length} clients
          </p>
        </div>

        {loading && clients.length === 0 ? (
          <TableSkeleton rows={6} columns={6} />
        ) : filteredClients.length === 0 ? (
          <EmptyState
            icon={<Users className="w-5 h-5" />}
            title={searchQuery ? 'No matching clients found' : 'No clients added yet'}
            description={
              searchQuery
                ? 'Try searching with a different client name, phone number, or client ID.'
                : 'Add your first LIC client profile to start creating policies and tracking premiums.'
            }
            actionLabel={searchQuery ? undefined : 'Add First Client'}
            onAction={searchQuery ? undefined : openAddModal}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="px-4 py-3 whitespace-nowrap">Client ID</th>
                  <th className="px-4 py-3 whitespace-nowrap">Client Name</th>
                  <th className="px-4 py-3 whitespace-nowrap">Phone Number</th>
                  <th className="px-4 py-3 whitespace-nowrap hidden md:table-cell">Occupation</th>
                  <th className="px-4 py-3 whitespace-nowrap hidden lg:table-cell">Nominee</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Policies</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {filteredClients.map((client) => (
                  <tr
                    key={client.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="px-4 py-3 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {client.client_code}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => openViewModal(client)}
                        className="font-medium text-slate-900 dark:text-slate-100 hover:text-[#0b57a4] dark:hover:text-blue-400 text-left whitespace-nowrap"
                      >
                        {client.name}
                      </button>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                        {client.email}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {client.phone}
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300 hidden md:table-cell whitespace-nowrap">
                      {client.occupation}
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300 hidden lg:table-cell whitespace-nowrap">
                      {client.nominee_name}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {client.policy_count}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openViewModal(client)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#0b57a4] hover:bg-blue-50 dark:text-slate-400 dark:hover:text-blue-400 dark:hover:bg-blue-950/60 transition-colors"
                          title="View Details"
                          aria-label={`View details for ${client.name}`}
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(client)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#0b57a4] hover:bg-blue-50 dark:text-slate-400 dark:hover:text-blue-400 dark:hover:bg-blue-950/60 transition-colors"
                          title="Edit"
                          aria-label={`Edit ${client.name}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(client)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:text-slate-400 dark:hover:text-red-400 dark:hover:bg-red-950/60 transition-colors"
                          title="Delete"
                          aria-label={`Delete ${client.name}`}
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

      {/* Add / Edit Client Modal */}
      <Modal
        open={modalOpen}
        title={editingClient ? `Edit Client · ${editingClient.client_code}` : 'Add New Client'}
        subtitle="Enter the policyholder's personal, contact, and nominee information."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Client Name" htmlFor="client-name" required error={errors.name}>
              <input
                id="client-name"
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Rajeshwari Nair"
                className={inputClass(Boolean(errors.name))}
              />
            </FormField>

            <FormField label="Date of Birth" htmlFor="client-dob" required error={errors.dob}>
              <input
                id="client-dob"
                type="date"
                value={form.dob}
                onChange={(e) => setForm({ ...form, dob: e.target.value })}
                className={inputClass(Boolean(errors.dob))}
              />
            </FormField>

            <FormField label="Gender" htmlFor="client-gender" required error={errors.gender}>
              <select
                id="client-gender"
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value as Gender })}
                className={inputClass(Boolean(errors.gender))}
              >
                {GENDER_OPTIONS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Phone Number" htmlFor="client-phone" required error={errors.phone}>
              <input
                id="client-phone"
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="e.g. 9845123401"
                className={inputClass(Boolean(errors.phone))}
              />
            </FormField>

            <FormField label="Email Address" htmlFor="client-email" required error={errors.email}>
              <input
                id="client-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="e.g. client@example.com"
                className={inputClass(Boolean(errors.email))}
              />
            </FormField>

            <FormField label="Occupation" htmlFor="client-occupation" required error={errors.occupation}>
              <input
                id="client-occupation"
                type="text"
                value={form.occupation}
                onChange={(e) => setForm({ ...form, occupation: e.target.value })}
                placeholder="e.g. Chartered Accountant"
                className={inputClass(Boolean(errors.occupation))}
              />
            </FormField>
          </div>

          <FormField label="Nominee Name" htmlFor="client-nominee" required error={errors.nominee_name}>
            <input
              id="client-nominee"
              type="text"
              value={form.nominee_name}
              onChange={(e) => setForm({ ...form, nominee_name: e.target.value })}
              placeholder="e.g. Vishwanath Nair"
              className={inputClass(Boolean(errors.nominee_name))}
            />
          </FormField>

          <FormField label="Address" htmlFor="client-address" required error={errors.address}>
            <textarea
              id="client-address"
              rows={2}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="Street address, area, city"
              className={inputClass(Boolean(errors.address))}
            />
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
              {submitting ? 'Saving...' : editingClient ? 'Update Client' : 'Save Client'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Client Details Modal */}
      <Modal
        open={Boolean(viewingClient)}
        title={viewingClient?.name ?? 'Client Details'}
        subtitle={viewingClient ? `Client ID: ${viewingClient.client_code}` : undefined}
        onClose={() => setViewingClient(null)}
      >
        {viewingClient && (
          <div className="space-y-6">
            <dl>
              <DetailRow label="Client ID" value={viewingClient.client_code} mono />
              <DetailRow label="Full Name" value={viewingClient.name} />
              <DetailRow label="Date of Birth" value={formatDate(viewingClient.dob)} mono />
              <DetailRow label="Gender" value={viewingClient.gender} />
              <DetailRow label="Email" value={viewingClient.email} />
              <DetailRow label="Phone Number" value={viewingClient.phone} mono />
              <DetailRow label="Occupation" value={viewingClient.occupation} />
              <DetailRow label="Nominee Name" value={viewingClient.nominee_name} />
              <DetailRow label="Address" value={viewingClient.address} />
            </dl>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Linked Policies ({clientPolicies.length})
                </h3>
                {clientPolicies.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const name = viewingClient.name;
                      setViewingClient(null);
                      onViewClientPolicies(name);
                    }}
                    className="text-xs font-medium text-[#0b57a4] dark:text-blue-400 hover:underline"
                  >
                    Open in Policies
                  </button>
                )}
              </div>
              {loadingPolicies ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">Loading policies...</p>
              ) : clientPolicies.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No insurance policies linked to this client yet.
                </p>
              ) : (
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                        <th className="px-3 py-2">Policy Number</th>
                        <th className="px-3 py-2">Plan</th>
                        <th className="px-3 py-2 text-right">Premium</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {clientPolicies.map((p) => (
                        <tr key={p.id}>
                          <td className="px-3 py-2 font-mono text-slate-700 dark:text-slate-300">
                            {p.policy_number}
                          </td>
                          <td className="px-3 py-2 text-slate-900 dark:text-slate-100 font-medium">
                            {p.policy_name}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                            {formatCurrency(p.premium_amount)}
                          </td>
                          <td className="px-3 py-2">
                            <StatusText status={p.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  const target = viewingClient;
                  setViewingClient(null);
                  openEditModal(target);
                }}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
              >
                Edit Client
              </button>
              <button
                type="button"
                onClick={() => setViewingClient(null)}
                className="px-4 py-2 text-sm font-medium rounded-lg text-white bg-[#0b57a4] hover:bg-[#08427d] dark:bg-blue-600 dark:hover:bg-blue-500 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Confirmation Popup */}
      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        title="Delete Client"
        message="Are you sure you want to delete this record?"
        detail={
          deleteTarget
            ? deleteTarget.policy_count > 0
              ? `Deleting ${deleteTarget.name} (${deleteTarget.client_code}) will also remove ${deleteTarget.policy_count} linked ${deleteTarget.policy_count === 1 ? 'policy' : 'policies'} along with related premium and commission records.`
              : `This will permanently remove ${deleteTarget.name} (${deleteTarget.client_code}) from your client directory.`
            : undefined
        }
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
