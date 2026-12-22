import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CreditCard,
  FileText,
  IndianRupee,
  LayoutDashboard,
  Menu,
  Moon,
  Sun,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminProfile,
  ClientRecord,
  CommissionRecord,
  DashboardSummary,
  PolicyRecord,
  PremiumRecord,
} from './shared/types.ts';
import { api, ApiRequestError } from './lib/api.ts';
import { LicLogo, ToastStack, type ToastMessage, type ToastTone } from './components/ui/Primitives.tsx';
import { DashboardView, type NavSection } from './components/DashboardView.tsx';
import { ClientsView } from './components/ClientsView.tsx';
import { PoliciesView } from './components/PoliciesView.tsx';
import { PremiumsView } from './components/PremiumsView.tsx';
import { CommissionsView } from './components/CommissionsView.tsx';
import { AdminView } from './components/AdminView.tsx';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'clients', label: 'Client Management', icon: Users },
  { id: 'policies', label: 'Policy Management', icon: FileText },
  { id: 'premiums', label: 'Premium Tracking', icon: CreditCard },
  { id: 'commissions', label: 'Commission Management', icon: IndianRupee },
  { id: 'admin', label: 'Admin Profile', icon: UserCog },
];

const THEME_STORAGE_KEY = 'lic_portal_theme';

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage failures
    }
  }, [darkMode]);

  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [policies, setPolicies] = useState<PolicyRecord[]>([]);
  const [premiums, setPremiums] = useState<PremiumRecord[]>([]);
  const [commissions, setCommissions] = useState<CommissionRecord[]>([]);
  const [adminProfile, setAdminProfile] = useState<AdminProfile | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  // Navigation filter presets & quick-action signals
  const [policyPresetSearch, setPolicyPresetSearch] = useState('');
  const [policyPresetStatus, setPolicyPresetStatus] = useState('All');
  const [premiumPresetStatus, setPremiumPresetStatus] = useState('All');

  const [clientCreateSignal, setClientCreateSignal] = useState(0);
  const [policyCreateSignal, setPolicyCreateSignal] = useState(0);
  const [premiumCreateSignal, setPremiumCreateSignal] = useState(0);
  const [markPaidSignal, setMarkPaidSignal] = useState<{ id: number; nonce: number } | null>(null);

  // Toast stack
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastIdRef = useRef(1);

  const addToast = useCallback((tone: ToastTone, text: string) => {
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev.slice(-3), { id, tone, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [dashData, clientData, policyData, premiumData, commissionData, profileData] = await Promise.all([
        api.getDashboard(),
        api.getClients(),
        api.getPolicies(),
        api.getPremiums(),
        api.getCommissions(),
        api.getAdminProfile(),
      ]);
      setDashboard(dashData);
      setClients(clientData);
      setPolicies(policyData);
      setPremiums(premiumData);
      setCommissions(commissionData);
      setAdminProfile(profileData);
      setAvatarFailed(false);
    } catch (err) {
      const message =
        err instanceof ApiRequestError
          ? err.message
          : 'Unable to connect to the server. Please try again.';
      setLoadError(message);
      addToast('error', message);
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const handleNavigate = (section: NavSection, presetFilter?: string) => {
    setActiveSection(section);
    setMobileMenuOpen(false);
    if (section === 'policies') {
      setPolicyPresetSearch('');
      setPolicyPresetStatus(presetFilter || 'All');
    } else if (section === 'premiums') {
      setPremiumPresetStatus(presetFilter || 'All');
    }
  };

  const handleViewClientPolicies = (clientName: string) => {
    setPolicyPresetStatus('All');
    setPolicyPresetSearch(clientName);
    setActiveSection('policies');
  };

  const handleQuickAddClient = () => {
    setActiveSection('clients');
    setClientCreateSignal((n) => n + 1);
  };

  const handleQuickAddPolicy = () => {
    setActiveSection('policies');
    setPolicyCreateSignal((n) => n + 1);
  };

  const handleQuickAddPremium = () => {
    setActiveSection('premiums');
    setPremiumCreateSignal((n) => n + 1);
  };

  const handleQuickMarkPaid = (premiumId: number) => {
    setPremiumPresetStatus('Attention');
    setActiveSection('premiums');
    setMarkPaidSignal({ id: premiumId, nonce: Date.now() });
  };

  const activeNavMeta = NAV_ITEMS.find((item) => item.id === activeSection) ?? NAV_ITEMS[0];

  const attentionCount =
    (dashboard?.pending_premiums_count ?? 0) + (dashboard?.overdue_premiums_count ?? 0);

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      {/* Brand header */}
      <div className="h-16 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <button
          type="button"
          onClick={() => handleNavigate('dashboard')}
          className="flex items-center gap-2.5 text-left min-w-0"
        >
          <LicLogo className="w-8 h-8 shrink-0" />
          <span className="font-semibold text-[15px] tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
            LIC Agent Portal
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation links — strictly the 5 required core modules */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#eff6ff] dark:bg-blue-950/60 text-[#0b57a4] dark:text-blue-300'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
              }`}
              aria-current={isActive ? 'page' : undefined}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-[#0b57a4] dark:text-blue-400' : 'text-slate-400 dark:text-slate-500'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'premiums' && attentionCount > 0 && (
                <span className="text-xs font-mono tabular-nums font-medium text-amber-700 dark:text-amber-400 shrink-0">
                  {attentionCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Agent Profile Footer — links directly to Admin Profile */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => handleNavigate('admin')}
          className={`w-full flex items-center gap-3 p-2 rounded-lg text-left transition-colors ${
            activeSection === 'admin'
              ? 'bg-[#eff6ff] dark:bg-blue-950/60'
              : 'hover:bg-slate-100 dark:hover:bg-slate-800/70'
          }`}
          aria-label="Open Admin Profile settings"
        >
          {adminProfile?.avatar_url && !avatarFailed ? (
            <img
              src={adminProfile.avatar_url}
              alt={adminProfile.full_name}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="w-9 h-9 rounded-full object-cover object-top border border-slate-200 dark:border-slate-700 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-[#0b57a4] text-white text-xs font-semibold flex items-center justify-center shrink-0">
              {getInitials(adminProfile?.full_name || 'Vikram Menon')}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
              {adminProfile?.full_name || 'Vikram Menon'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {adminProfile?.role_title || 'Senior LIC Advisor'}
            </p>
          </div>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#f4f7fb] dark:bg-[#0b1120] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full shadow-xl">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Top Header Bar */}
        <header className="h-16 sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 dark:text-slate-400 hidden sm:inline whitespace-nowrap">
                LIC Agent Portal
              </span>
              <span className="text-slate-300 dark:text-slate-600 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                {activeNavMeta.label}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDarkMode((prev) => !prev)}
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
            aria-label={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
            <span className="hidden sm:inline">{darkMode ? 'Light Mode' : 'Dark Mode'}</span>
          </button>
        </header>

        {/* Active Module Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeSection === 'dashboard' && (
            <DashboardView
              data={dashboard}
              loading={loading}
              error={loadError}
              onRetry={() => void refreshAll()}
              onNavigate={handleNavigate}
              onQuickAddClient={handleQuickAddClient}
              onQuickAddPolicy={handleQuickAddPolicy}
              onQuickAddPremium={handleQuickAddPremium}
              onQuickMarkPaid={handleQuickMarkPaid}
            />
          )}

          {activeSection === 'clients' && (
            <ClientsView
              clients={clients}
              loading={loading}
              openCreateSignal={clientCreateSignal}
              onRefresh={refreshAll}
              onToast={addToast}
              onViewClientPolicies={handleViewClientPolicies}
            />
          )}

          {activeSection === 'policies' && (
            <PoliciesView
              policies={policies}
              clients={clients}
              loading={loading}
              initialSearch={policyPresetSearch}
              initialStatus={policyPresetStatus}
              openCreateSignal={policyCreateSignal}
              onRefresh={refreshAll}
              onToast={addToast}
            />
          )}

          {activeSection === 'premiums' && (
            <PremiumsView
              premiums={premiums}
              policies={policies}
              loading={loading}
              initialStatus={premiumPresetStatus}
              openCreateSignal={premiumCreateSignal}
              markPaidIdSignal={markPaidSignal}
              onRefresh={refreshAll}
              onToast={addToast}
            />
          )}

          {activeSection === 'commissions' && (
            <CommissionsView
              commissions={commissions}
              policies={policies}
              loading={loading}
              defaultAgentName={adminProfile?.full_name}
              defaultCommissionRate={adminProfile?.default_commission_rate}
              onRefresh={refreshAll}
              onToast={addToast}
            />
          )}

          {activeSection === 'admin' && (
            <AdminView
              profile={adminProfile}
              dashboard={dashboard}
              loading={loading}
              onProfileUpdated={(updated) => {
                setAdminProfile(updated);
                setAvatarFailed(false);
              }}
              onToast={addToast}
            />
          )}
        </main>
      </div>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
