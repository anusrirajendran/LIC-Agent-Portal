import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Mail,
  Phone,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AdminProfile, AdminProfilePayload, DashboardSummary } from '../shared/types.ts';
import { api, ApiRequestError } from '../lib/api.ts';
import { EMAIL_REGEX, formatCurrency, isValidPhone } from '../lib/format.ts';
import { FormField, inputClass } from './ui/Primitives.tsx';

const DEFAULT_AVATAR_URL = '/src/assets/images/avatar_lic_agent_1797917519962.jpg';

interface AdminViewProps {
  profile: AdminProfile | null;
  dashboard: DashboardSummary | null;
  loading: boolean;
  onProfileUpdated: (updated: AdminProfile) => void;
  onToast: (tone: 'success' | 'error' | 'info', text: string) => void;
}

interface AdminFormState {
  full_name: string;
  role_title: string;
  agent_code: string;
  branch_name: string;
  branch_code: string;
  division: string;
  email: string;
  phone: string;
  office_address: string;
  license_number: string;
  default_commission_rate: string;
  avatar_url: string;
}

function toFormState(profile: AdminProfile): AdminFormState {
  return {
    full_name: profile.full_name,
    role_title: profile.role_title,
    agent_code: profile.agent_code,
    branch_name: profile.branch_name,
    branch_code: profile.branch_code,
    division: profile.division,
    email: profile.email,
    phone: profile.phone,
    office_address: profile.office_address,
    license_number: profile.license_number,
    default_commission_rate: String(profile.default_commission_rate),
    avatar_url: profile.avatar_url ?? '',
  };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AdminView({
  profile,
  dashboard,
  loading,
  onProfileUpdated,
  onToast,
}: AdminViewProps) {
  const [form, setForm] = useState<AdminFormState>(() =>
    profile
      ? toFormState(profile)
      : {
          full_name: '',
          role_title: '',
          agent_code: '',
          branch_name: '',
          branch_code: '',
          division: '',
          email: '',
          phone: '',
          office_address: '',
          license_number: '',
          default_commission_rate: '20',
          avatar_url: '',
        }
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (profile) {
      setForm(toFormState(profile));
      setAvatarLoadFailed(false);
      setErrors({});
    }
  }, [profile]);

  const isDirty = profile
    ? JSON.stringify(form) !== JSON.stringify(toFormState(profile))
    : false;

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      onToast('error', 'Please upload a PNG, JPG, or WebP image.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      onToast('error', 'Image must be smaller than 4 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        onToast('error', 'Unable to read the selected image.');
        return;
      }

      // Downscale cleanly in-browser so SQLite row stays compact and fast
      const img = new Image();
      img.onload = () => {
        const maxDim = 480;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          onToast('error', 'Unable to process the selected image.');
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/webp', 0.88);
        setForm((prev) => ({ ...prev, avatar_url: compressed }));
        setAvatarLoadFailed(false);
        setErrors((prev) => {
          const next = { ...prev };
          delete next.avatar_url;
          return next;
        });
      };
      img.onerror = () => onToast('error', 'Selected file is not a valid image.');
      img.src = result;
    };
    reader.onerror = () => onToast('error', 'Unable to read the selected image.');
    reader.readAsDataURL(file);
  };

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    const rate = Number(form.default_commission_rate);

    if (!form.full_name.trim()) next.full_name = 'Please enter the admin name.';
    if (!form.role_title.trim()) next.role_title = 'Please enter the role title.';
    if (!form.agent_code.trim()) next.agent_code = 'Please enter the LIC agent code.';
    if (!form.license_number.trim()) next.license_number = 'Please enter the license number.';
    if (!form.branch_name.trim()) next.branch_name = 'Please enter the branch name.';
    if (!form.branch_code.trim()) next.branch_code = 'Please enter the branch code.';
    if (!form.division.trim()) next.division = 'Please enter the division name.';
    if (!form.email.trim()) next.email = 'Please enter the email address.';
    else if (!EMAIL_REGEX.test(form.email.trim())) next.email = 'Please enter a valid email.';
    if (!form.phone.trim()) next.phone = 'Please enter the phone number.';
    else if (!isValidPhone(form.phone)) next.phone = 'Please enter a valid phone number.';
    if (!form.office_address.trim()) next.office_address = 'Please enter the office address.';
    if (!form.default_commission_rate || !Number.isFinite(rate) || rate <= 0 || rate > 100) {
      next.default_commission_rate = 'Commission percentage must be between 0.01 and 100.';
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    const payload: AdminProfilePayload = {
      full_name: form.full_name.trim(),
      role_title: form.role_title.trim(),
      agent_code: form.agent_code.trim().toUpperCase(),
      branch_name: form.branch_name.trim(),
      branch_code: form.branch_code.trim(),
      division: form.division.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      office_address: form.office_address.trim(),
      license_number: form.license_number.trim().toUpperCase(),
      default_commission_rate: Number(form.default_commission_rate),
      avatar_url: form.avatar_url.trim() || null,
    };

    setSaving(true);
    try {
      const updated = await api.updateAdminProfile(payload);
      onProfileUpdated(updated);
      setForm(toFormState(updated));
      onToast('success', 'Admin profile updated successfully.');
    } catch (err) {
      if (err instanceof ApiRequestError) {
        if (Object.keys(err.fieldErrors).length > 0) setErrors(err.fieldErrors);
        onToast('error', err.message);
      } else {
        onToast('error', 'Unable to update admin profile. Please try again.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    if (!profile) return;
    setForm(toFormState(profile));
    setAvatarLoadFailed(false);
    setErrors({});
  };

  if (loading && !profile) {
    return (
      <div className="space-y-5">
        <div className="h-8 w-56 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 h-72 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
          <div className="lg:col-span-8 h-96 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Admin Profile
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Update advisor credentials, branch details, profile photo, and default commission rate.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Live Profile Summary Card & Portfolio Snapshot */}
        <div className="lg:col-span-4 space-y-5">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex flex-col items-center text-center">
              {form.avatar_url && !avatarLoadFailed ? (
                <img
                  src={form.avatar_url}
                  alt={form.full_name || 'Admin profile photo'}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarLoadFailed(true)}
                  className="w-24 h-24 rounded-full object-cover object-top border border-slate-200 dark:border-slate-700"
                />
              ) : (
                <div className="w-24 h-24 rounded-full bg-[#0b57a4] dark:bg-blue-600 text-white text-2xl font-semibold flex items-center justify-center">
                  {getInitials(form.full_name || 'Admin')}
                </div>
              )}

              <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-slate-100">
                {form.full_name || 'Unnamed Admin'}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                {form.role_title || 'LIC Advisor'}
              </p>
              <p className="text-xs font-mono tabular-nums text-[#0b57a4] dark:text-blue-400 mt-1">
                {form.agent_code || '—'} · {form.license_number || '—'}
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleAvatarUpload}
              />

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload Photo
                </button>
                {form.avatar_url && (
                  <button
                    type="button"
                    onClick={() => {
                      setForm((prev) => ({ ...prev, avatar_url: '' }));
                      setAvatarLoadFailed(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
                {form.avatar_url !== DEFAULT_AVATAR_URL && (
                  <button
                    type="button"
                    onClick={() => {
                      setForm((prev) => ({ ...prev, avatar_url: DEFAULT_AVATAR_URL }));
                      setAvatarLoadFailed(false);
                    }}
                    className="text-xs font-medium text-[#0b57a4] dark:text-blue-400 hover:underline px-2 py-1 whitespace-nowrap"
                  >
                    Restore default
                  </button>
                )}
              </div>
              {errors.avatar_url && (
                <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">
                  {errors.avatar_url}
                </p>
              )}
            </div>

            <dl className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 space-y-3 text-sm">
              <div className="flex items-start gap-2.5 text-slate-600 dark:text-slate-300">
                <Building2 className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                    {form.branch_name || '—'} ({form.branch_code || '—'})
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {form.division || '—'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-300">
                <Mail className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                <span className="truncate">{form.email || '—'}</span>
              </div>
              <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-300">
                <Phone className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                <span className="font-mono tabular-nums">{form.phone || '—'}</span>
              </div>
            </dl>
          </section>

          {dashboard && (
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="flex items-center gap-2 mb-3.5">
                <ShieldCheck className="w-4 h-4 text-[#0b57a4] dark:text-blue-400" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Portal Summary
                </h3>
              </div>
              <dl className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                <div className="py-2 flex items-center justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">Clients Managed</dt>
                  <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {dashboard.total_clients}
                  </dd>
                </div>
                <div className="py-2 flex items-center justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">Active Policies</dt>
                  <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {dashboard.active_policies} / {dashboard.total_policies}
                  </dd>
                </div>
                <div className="py-2 flex items-center justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">Pending &amp; Overdue</dt>
                  <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {dashboard.pending_premiums_count + dashboard.overdue_premiums_count}
                  </dd>
                </div>
                <div className="py-2 flex items-center justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">Commission Earned</dt>
                  <dd className="font-mono tabular-nums font-semibold text-[#0b57a4] dark:text-blue-400">
                    {formatCurrency(dashboard.total_commission_earned)}
                  </dd>
                </div>
              </dl>
            </section>
          )}
        </div>

        {/* Right Column: Editable Admin Profile Form */}
        <section className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Advisor &amp; Branch Information
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Changes to your name, photo, and default commission rate apply across the portal immediately.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-6" noValidate>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
                Personal &amp; Advisor Details
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField label="Full Name" htmlFor="admin-name" required error={errors.full_name}>
                  <input
                    id="admin-name"
                    type="text"
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    placeholder="e.g. Vikram Menon"
                    className={inputClass(Boolean(errors.full_name))}
                  />
                </FormField>

                <FormField label="Role Title" htmlFor="admin-role" required error={errors.role_title}>
                  <input
                    id="admin-role"
                    type="text"
                    value={form.role_title}
                    onChange={(e) => setForm({ ...form, role_title: e.target.value })}
                    placeholder="e.g. Senior LIC Advisor"
                    className={inputClass(Boolean(errors.role_title))}
                  />
                </FormField>

                <FormField label="LIC Agent Code" htmlFor="admin-code" required error={errors.agent_code}>
                  <input
                    id="admin-code"
                    type="text"
                    value={form.agent_code}
                    onChange={(e) => setForm({ ...form, agent_code: e.target.value })}
                    placeholder="e.g. LIC-AGT-482910"
                    className={`${inputClass(Boolean(errors.agent_code))} font-mono`}
                  />
                </FormField>

                <FormField label="License Number" htmlFor="admin-license" required error={errors.license_number}>
                  <input
                    id="admin-license"
                    type="text"
                    value={form.license_number}
                    onChange={(e) => setForm({ ...form, license_number: e.target.value })}
                    placeholder="e.g. IRDAI-8842105"
                    className={`${inputClass(Boolean(errors.license_number))} font-mono`}
                  />
                </FormField>

                <FormField label="Email Address" htmlFor="admin-email" required error={errors.email}>
                  <input
                    id="admin-email"
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="e.g. advisor@example.com"
                    className={inputClass(Boolean(errors.email))}
                  />
                </FormField>

                <FormField label="Phone Number" htmlFor="admin-phone" required error={errors.phone}>
                  <input
                    id="admin-phone"
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="e.g. 9845001122"
                    className={`${inputClass(Boolean(errors.phone))} font-mono tabular-nums`}
                  />
                </FormField>
              </div>
            </div>

            <div className="pt-5 border-t border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
                Branch &amp; Commission Defaults
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField label="Branch Name" htmlFor="admin-branch-name" required error={errors.branch_name}>
                  <input
                    id="admin-branch-name"
                    type="text"
                    value={form.branch_name}
                    onChange={(e) => setForm({ ...form, branch_name: e.target.value })}
                    placeholder="e.g. Indiranagar Branch"
                    className={inputClass(Boolean(errors.branch_name))}
                  />
                </FormField>

                <FormField label="Branch Code" htmlFor="admin-branch-code" required error={errors.branch_code}>
                  <input
                    id="admin-branch-code"
                    type="text"
                    value={form.branch_code}
                    onChange={(e) => setForm({ ...form, branch_code: e.target.value })}
                    placeholder="e.g. 714"
                    className={`${inputClass(Boolean(errors.branch_code))} font-mono`}
                  />
                </FormField>

                <FormField label="Division" htmlFor="admin-division" required error={errors.division}>
                  <input
                    id="admin-division"
                    type="text"
                    value={form.division}
                    onChange={(e) => setForm({ ...form, division: e.target.value })}
                    placeholder="e.g. Bengaluru Division I"
                    className={inputClass(Boolean(errors.division))}
                  />
                </FormField>

                <FormField
                  label="Default Commission Rate (%)"
                  htmlFor="admin-comm-rate"
                  required
                  error={errors.default_commission_rate}
                  hint="Pre-fills new commission records"
                >
                  <input
                    id="admin-comm-rate"
                    type="number"
                    min={0.01}
                    max={100}
                    step="0.01"
                    value={form.default_commission_rate}
                    onChange={(e) => setForm({ ...form, default_commission_rate: e.target.value })}
                    className={`${inputClass(Boolean(errors.default_commission_rate))} font-mono tabular-nums`}
                  />
                </FormField>
              </div>

              <div className="mt-4">
                <FormField label="Office Address" htmlFor="admin-address" required error={errors.office_address}>
                  <textarea
                    id="admin-address"
                    rows={2}
                    value={form.office_address}
                    onChange={(e) => setForm({ ...form, office_address: e.target.value })}
                    placeholder="Branch or advisor office address"
                    className={inputClass(Boolean(errors.office_address))}
                  />
                </FormField>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={handleReset}
                disabled={saving || !isDirty}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                Reset Changes
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg text-white bg-[#0b57a4] hover:bg-[#08427d] dark:bg-blue-600 dark:hover:bg-blue-500 transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
