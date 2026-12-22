import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  IndianRupee,
  RefreshCw,
  Users,
} from 'lucide-react';
import type { DashboardSummary } from '../shared/types.ts';
import { formatCurrency, formatDate } from '../lib/format.ts';
import { StatusText } from './ui/Primitives.tsx';

export type NavSection = 'dashboard' | 'clients' | 'policies' | 'premiums' | 'commissions' | 'admin';

interface DashboardViewProps {
  data: DashboardSummary | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onNavigate: (section: NavSection, presetFilter?: string) => void;
  onQuickAddClient: () => void;
  onQuickAddPolicy: () => void;
  onQuickAddPremium: () => void;
  onQuickMarkPaid: (premiumId: number) => void;
}

export function DashboardView({
  data,
  loading,
  error,
  onRetry,
  onNavigate,
  onQuickAddClient,
  onQuickAddPolicy,
  onQuickAddPremium,
  onQuickMarkPaid,
}: DashboardViewProps) {
  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-28 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 animate-pulse"
            >
              <div className="h-3.5 w-24 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-8 w-20 rounded bg-slate-200 dark:bg-slate-800 mt-3" />
              <div className="h-3 w-32 rounded bg-slate-100 dark:bg-slate-800/60 mt-2" />
            </div>
          ))}
        </div>
        <div className="h-72 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 p-8 text-center">
        <AlertTriangle className="w-8 h-8 text-red-600 dark:text-red-400 mx-auto mb-3" />
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Unable to load dashboard
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg text-white bg-[#0b57a4] hover:bg-[#08427d] dark:bg-blue-600 dark:hover:bg-blue-500 transition-colors"
        >
          <RefreshCw className="w-4 h-4" />
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  const totalPendingAndOverdue = data.pending_premiums_count + data.overdue_premiums_count;
  const totalAttentionAmount = data.pending_premiums_amount + data.overdue_premiums_amount;
  const policyTotal = Math.max(data.total_policies, 1);
  const commissionGross = Math.max(
    data.paid_commission_amount + data.approved_commission_amount + data.pending_commission_amount,
    1
  );

  return (
    <div className="space-y-6">
      {/* Compact quick actions strip */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Dashboard
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Portfolio overview across clients, policies, premiums, and agent commissions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onQuickAddClient}
            className="px-3.5 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            Add Client
          </button>
          <button
            type="button"
            onClick={onQuickAddPolicy}
            className="px-3.5 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            Create Policy
          </button>
          <button
            type="button"
            onClick={onQuickAddPremium}
            className="px-3.5 py-2 text-sm font-medium rounded-lg text-white bg-[#0b57a4] hover:bg-[#08427d] dark:bg-blue-600 dark:hover:bg-blue-500 transition-colors whitespace-nowrap"
          >
            Record Payment
          </button>
        </div>
      </div>

      {/* 5 Required KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('clients')}
          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-[#0b57a4]/40 dark:hover:border-blue-500/50 transition-colors group"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">Total Clients</span>
            <Users className="w-4 h-4 text-[#0b57a4] dark:text-blue-400" />
          </div>
          <p className="mt-2.5 text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {data.total_clients}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 group-hover:text-[#0b57a4] dark:group-hover:text-blue-400 transition-colors">
            View client directory
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('policies')}
          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-[#0b57a4]/40 dark:hover:border-blue-500/50 transition-colors group"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">Total Policies</span>
            <FileText className="w-4 h-4 text-[#0b57a4] dark:text-blue-400" />
          </div>
          <p className="mt-2.5 text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {data.total_policies}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 group-hover:text-[#0b57a4] dark:group-hover:text-blue-400 transition-colors">
            Across all plan types
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('policies', 'Active')}
          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-emerald-400/60 dark:hover:border-emerald-600/60 transition-colors group"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">Active Policies</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2.5 text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {data.active_policies}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {data.total_policies > 0
              ? `${Math.round((data.active_policies / data.total_policies) * 100)}% of portfolio active`
              : 'No policies yet'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('premiums', 'Attention')}
          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-amber-400/70 dark:hover:border-amber-500/60 transition-colors group"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">Pending Premiums</span>
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-2.5 text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {totalPendingAndOverdue}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
            {formatCurrency(totalAttentionAmount)}
            {data.overdue_premiums_count > 0 && (
              <span className="font-sans text-red-600 dark:text-red-400 font-medium">
                {' '}· {data.overdue_premiums_count} overdue
              </span>
            )}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('commissions')}
          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-[#0b57a4]/40 dark:hover:border-blue-500/50 transition-colors group"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">Total Commission Earned</span>
            <IndianRupee className="w-4 h-4 text-[#0b57a4] dark:text-blue-400" />
          </div>
          <p className="mt-2.5 text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums truncate">
            {formatCurrency(data.total_commission_earned)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
            {formatCurrency(data.pending_commission_amount)} pending
          </p>
        </button>
      </div>

      {/* Main Split: Actionable Premiums + Portfolio Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Pending &amp; Overdue Premiums
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Follow up on upcoming and past-due installments.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('premiums', 'Attention')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0b57a4] dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
            >
              View all
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {data.attention_premiums.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-12 px-6 text-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mb-2" />
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                All premiums are up to date
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                There are no pending or overdue installments requiring attention.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto flex-1">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="px-5 py-3">Client / Policy</th>
                    <th className="px-4 py-3">Due Date</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {data.attention_premiums.map((pr) => (
                    <tr
                      key={pr.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="px-5 py-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {pr.client_name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono whitespace-nowrap">
                          {pr.policy_number}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatDate(pr.due_date)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatCurrency(pr.amount)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusText status={pr.status} />
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onQuickMarkPaid(pr.id)}
                          className="text-xs font-medium text-[#0b57a4] dark:text-blue-400 hover:underline whitespace-nowrap"
                        >
                          Mark Paid
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Policy Status Breakdown
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Distribution across {data.total_policies} total policies.
            </p>
            <div className="mt-4 space-y-3.5">
              {data.policy_status_breakdown.map((item) => {
                const pct = data.total_policies > 0 ? Math.round((item.count / policyTotal) * 100) : 0;
                const barColor =
                  item.status === 'Active'
                    ? 'bg-emerald-600 dark:bg-emerald-500'
                    : item.status === 'Pending'
                      ? 'bg-amber-500 dark:bg-amber-400'
                      : item.status === 'Expired'
                        ? 'bg-slate-500 dark:bg-slate-400'
                        : 'bg-red-500 dark:bg-red-400';
                return (
                  <div key={item.status} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {item.status}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {item.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor} transition-all duration-300`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-5 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Commission Summary
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('commissions')}
                className="text-xs font-medium text-[#0b57a4] dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                Manage
              </button>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
              <div
                className="h-full bg-[#0b57a4] dark:bg-blue-500"
                style={{ width: `${(data.paid_commission_amount / commissionGross) * 100}%` }}
                title="Paid"
              />
              <div
                className="h-full bg-emerald-500 dark:bg-emerald-400"
                style={{ width: `${(data.approved_commission_amount / commissionGross) * 100}%` }}
                title="Approved"
              />
              <div
                className="h-full bg-amber-400 dark:bg-amber-300"
                style={{ width: `${(data.pending_commission_amount / commissionGross) * 100}%` }}
                title="Pending"
              />
            </div>
            <dl className="mt-3.5 grid grid-cols-3 gap-3 text-xs">
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Paid</dt>
                <dd className="mt-0.5 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {formatCurrency(data.paid_commission_amount)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Approved</dt>
                <dd className="mt-0.5 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {formatCurrency(data.approved_commission_amount)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Pending</dt>
                <dd className="mt-0.5 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {formatCurrency(data.pending_commission_amount)}
                </dd>
              </div>
            </dl>
          </div>
        </section>
      </div>

      {/* Bottom Split: Recent Policies + Recent Commissions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Recent Policies
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('policies')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0b57a4] dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              Manage Policies
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {data.recent_policies.length === 0 ? (
            <p className="px-5 py-8 text-sm text-slate-500 dark:text-slate-400 text-center">
              No policies added yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="px-5 py-2.5">Policy</th>
                    <th className="px-4 py-2.5">Client</th>
                    <th className="px-4 py-2.5 text-right">Sum Assured</th>
                    <th className="px-5 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {data.recent_policies.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-5 py-2.5">
                        <div className="font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {p.policy_name}
                        </div>
                        <div className="text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {p.policy_number}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {p.client_name}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatCurrency(p.sum_assured)}
                      </td>
                      <td className="px-5 py-2.5">
                        <StatusText status={p.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Recent Commissions
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('commissions')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0b57a4] dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              Manage Commissions
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {data.recent_commissions.length === 0 ? (
            <p className="px-5 py-8 text-sm text-slate-500 dark:text-slate-400 text-center">
              No commission records added yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="px-5 py-2.5">Policy / Client</th>
                    <th className="px-4 py-2.5 text-right">Rate</th>
                    <th className="px-4 py-2.5 text-right">Commission</th>
                    <th className="px-5 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {data.recent_commissions.map((cm) => (
                    <tr key={cm.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-5 py-2.5">
                        <div className="font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {cm.client_name}
                        </div>
                        <div className="text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {cm.policy_number}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {cm.commission_percentage}%
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatCurrency(cm.commission_amount)}
                      </td>
                      <td className="px-5 py-2.5">
                        <StatusText status={cm.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
