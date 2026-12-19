import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Cake,
  CalendarClock,
  FileCheck2,
  FileWarning,
  LayoutDashboard,
  Lock,
  MessageSquare,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shield,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { NavSection } from '../types/crm';
import { useCRM } from '../context/CRMContext';
import { useAppLock } from '../context/AppLockContext';
import { PolicyGurujiLogo } from './PolicyGurujiLogo';
import { PWAInstallButton, OfflineIndicator } from './PWAInstallButton';
import { GoogleSignInButton } from './GoogleSignInButton';
import { CommunicationButtons } from './CommunicationButtons';
import { formatRelativeSyncTime } from '../utils/formatters';

interface AppShellProps {
  children: React.ReactNode;
}

const DESKTOP_NAV: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'leads', label: 'Leads Pipeline', icon: UserPlus },
  { id: 'customers', label: 'Customers 360°', icon: Users },
  { id: 'policies', label: 'Policies', icon: Shield },
  { id: 'renewals', label: 'Renewal Centre', icon: CalendarClock },
  { id: 'birthdays', label: 'Birthdays', icon: Cake },
  { id: 'claims', label: 'Claims', icon: FileWarning },
  { id: 'kyc', label: 'KYC Vault', icon: FileCheck2 },
  { id: 'communication', label: 'Communication', icon: MessageSquare },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings & Sheets', icon: Settings },
];

const MOBILE_BOTTOM_NAV: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'policies', label: 'Policies', icon: Shield },
  { id: 'claims', label: 'Claims', icon: FileWarning },
  { id: 'more', label: 'More', icon: MoreHorizontal },
];

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const {
    activeSection,
    setActiveSection,
    setActivePolicyTab,
    openCustomerProfile,
    globalSearch,
    setGlobalSearch,
    isSignedIn,
    isSigningIn,
    signInWithGoogle,
    isSyncing,
    lastGlobalSyncAt,
    syncAllMappedSheets,
    hasAnyConnectedSheet,
    customers360,
    motorPolicies,
    healthPolicies,
    lifePolicies,
    upcomingCallbacksCount,
    todayBirthdaysCount,
    activeRole,
    businessProfile,
    toasts,
  } = useCRM();

  const { config: lockConfig, lockNow } = useAppLock();
  const [searchFocused, setSearchFocused] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  // Instant Global Search Results WITH Call & WhatsApp buttons right inside results!
  const searchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (q.length < 2) return [];
    const results: Array<{
      id: string;
      title: string;
      subtitle: string;
      mobile: string;
      fallbackMobile?: string;
      customerId?: string;
      module: string;
      policyNo?: string;
      vehicleNo?: string;
    }> = [];

    customers360.forEach((c) => {
      if (
        c.name.toLowerCase().includes(q) ||
        c.mobile.toLowerCase().includes(q) ||
        c.customerId.toLowerCase().includes(q)
      ) {
        results.push({
          id: `c_${c.customerId}`,
          title: c.name,
          subtitle: `${c.customerId} · ${c.totalPolicies} policies`,
          mobile: c.mobile,
          fallbackMobile: c.alternateMobile,
          customerId: c.customerId,
          module: 'Search Customer',
        });
      }
    });

    motorPolicies.forEach((m) => {
      if (
        m.registrationNo.toLowerCase().includes(q) ||
        m.policyNo.toLowerCase().includes(q) ||
        m.insurer.toLowerCase().includes(q)
      ) {
        results.push({
          id: `m_${m.id}`,
          title: `${m.customerName} · ${m.registrationNo}`,
          subtitle: `Motor · ${m.policyNo} · ${m.insurer}`,
          mobile: m.customerMobile,
          fallbackMobile: m.phone,
          module: 'Search Motor',
          policyNo: m.policyNo,
          vehicleNo: m.registrationNo,
        });
      }
    });

    healthPolicies.forEach((h) => {
      if (h.policyNo.toLowerCase().includes(q) || h.company.toLowerCase().includes(q)) {
        results.push({
          id: `h_${h.id}`,
          title: `${h.customerName} · ${h.company}`,
          subtitle: `Health · ${h.policyNo} · ${h.planName}`,
          mobile: h.proposerMobile,
          fallbackMobile: h.customerPhone,
          module: 'Search Health',
          policyNo: h.policyNo,
        });
      }
    });

    lifePolicies.forEach((l) => {
      if (l.policyNo.toLowerCase().includes(q) || l.productName.toLowerCase().includes(q)) {
        results.push({
          id: `l_${l.id}`,
          title: `${l.clientName} · ${l.productName}`,
          subtitle: `Life · ${l.policyNo} · ${l.paidNotPaid}`,
          mobile: l.clientContact,
          module: 'Search Life',
          policyNo: l.policyNo,
        });
      }
    });

    return results.slice(0, 8);
  }, [globalSearch, customers360, motorPolicies, healthPolicies, lifePolicies]);

  return (
    <div className="min-h-screen flex bg-[#F6F9F7] text-[#0A0F0D]">
      {/* Desktop Sidebar (256px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-neutral-200 z-30 no-print">
        <div className="h-16 px-5 flex items-center border-b border-neutral-200">
          <PolicyGurujiLogo logoUrl={businessProfile.logoUrl} size="sm" showTagline />
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {DESKTOP_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`w-full h-11 px-3.5 rounded-xl flex items-center gap-3 text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#064E3B] text-white'
                    : 'text-neutral-700 hover:bg-[#F6F9F7] hover:text-[#064E3B]'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-emerald-300' : 'text-neutral-500'}`} />
                <span className="truncate flex-1 text-left">{item.label}</span>
                {item.id === 'leads' && upcomingCallbacksCount > 0 && (
                  <span
                    className={`text-[11px] font-bold tabular-nums px-1.5 py-0.5 rounded-md ${
                      active ? 'bg-amber-400 text-[#0A0F0D]' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {upcomingCallbacksCount}
                  </span>
                )}
                {item.id === 'birthdays' && todayBirthdaysCount > 0 && (
                  <span
                    className={`text-[11px] font-bold tabular-nums px-1.5 py-0.5 rounded-md ${
                      active ? 'bg-emerald-400 text-[#0A0F0D]' : 'bg-emerald-100 text-[#064E3B]'
                    }`}
                  >
                    {todayBirthdaysCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-neutral-200 space-y-2.5 bg-[#FAFCFB]">
          <div className="text-xs text-neutral-600">
            <div className="font-semibold text-[#0A0F0D] truncate">{businessProfile.brandName}</div>
            <div className="text-[11px] text-neutral-500">
              Role: <strong className="text-[#064E3B]">{activeRole}</strong>
            </div>
            <div className="text-[11px] text-neutral-500 tabular-nums mt-0.5">
              Sync: {formatRelativeSyncTime(lastGlobalSyncAt)}
            </div>
          </div>
          <PWAInstallButton compact />
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar (Compact 52px mobile, 64px desktop) */}
        <header className="sticky top-0 z-30 h-[54px] lg:h-16 bg-white/95 backdrop-blur-md border-b border-neutral-200 px-3 sm:px-6 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="lg:hidden shrink-0">
              <PolicyGurujiLogo logoUrl={businessProfile.logoUrl} size="sm" />
            </div>

            {/* Global Search Bar */}
            <div className="relative flex-1 max-w-lg">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalSearch}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search customer, mobile, vehicle no., policy..."
                className="w-full h-9 lg:h-10 pl-9 pr-8 rounded-xl border border-neutral-200 bg-[#F6F9F7] text-xs sm:text-sm focus:outline-none focus:border-[#059669] focus:bg-white"
              />
              {globalSearch && (
                <button
                  type="button"
                  onClick={() => setGlobalSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}

              {/* Global Search Results Dropdown with Direct Call & WhatsApp */}
              {searchFocused && searchResults.length > 0 && (
                <div className="absolute left-0 right-0 top-12 z-50 rounded-2xl bg-white border border-neutral-200 shadow-xl overflow-hidden divide-y divide-neutral-100">
                  {searchResults.map((r) => (
                    <div
                      key={r.id}
                      className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#F8FAF9]"
                    >
                      <button
                        type="button"
                        onMouseDown={() => {
                          if (r.customerId) {
                            openCustomerProfile(r.customerId);
                          } else if (r.module.includes('Motor')) {
                            setActivePolicyTab('motor');
                            setActiveSection('policies');
                          } else if (r.module.includes('Health')) {
                            setActivePolicyTab('health');
                            setActiveSection('policies');
                          } else if (r.module.includes('Life')) {
                            setActivePolicyTab('life');
                            setActiveSection('policies');
                          }
                        }}
                        className="text-left min-w-0"
                      >
                        <div className="text-xs font-bold text-[#0A0F0D] truncate">{r.title}</div>
                        <div className="text-[11px] text-neutral-500 truncate">{r.subtitle}</div>
                      </button>
                      <CommunicationButtons
                        customerName={r.title.split(' · ')[0]}
                        mobile={r.mobile}
                        fallbackMobile={r.fallbackMobile}
                        moduleLabel={r.module}
                        policyOrClaimId={r.policyNo}
                        variables={{
                          CustomerName: r.title.split(' · ')[0],
                          PolicyNumber: r.policyNo,
                          VehicleNumber: r.vehicleNo,
                        }}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Header Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveSection('leads')}
              aria-label="Lead Management"
              title="लीड मॅनेजमेंट (Lead Management)"
              className={`h-9 px-2.5 sm:px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                activeSection === 'leads'
                  ? 'bg-[#064E3B] border-[#064E3B] text-white'
                  : 'bg-emerald-50 border-emerald-200 text-[#064E3B] hover:bg-emerald-100'
              }`}
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              <span className="hidden xs:inline sm:inline">Leads</span>
              {upcomingCallbacksCount > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                    activeSection === 'leads'
                      ? 'bg-amber-400 text-[#0A0F0D]'
                      : 'bg-amber-600 text-white'
                  }`}
                >
                  {upcomingCallbacksCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('birthdays')}
              aria-label="Birthday Wishes"
              title="वाढदिवसाच्या शुभेच्छा (Birthday Wishes)"
              className={`h-9 px-2.5 sm:px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                activeSection === 'birthdays'
                  ? 'bg-[#064E3B] border-[#064E3B] text-white'
                  : 'bg-emerald-50 border-emerald-200 text-[#064E3B] hover:bg-emerald-100'
              }`}
            >
              <Cake className="w-4 h-4 shrink-0" />
              <span>Birthday</span>
              {todayBirthdaysCount > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                    activeSection === 'birthdays'
                      ? 'bg-emerald-400 text-[#0A0F0D]'
                      : 'bg-[#064E3B] text-white'
                  }`}
                >
                  {todayBirthdaysCount}
                </span>
              )}
            </button>

            {lockConfig.enabled && (
              <button
                type="button"
                onClick={lockNow}
                aria-label="Lock App"
                title="अॅप लॉक करा (Lock PolicyGuruji)"
                className="h-9 w-9 rounded-xl bg-neutral-100 hover:bg-emerald-50 border border-neutral-200 text-[#064E3B] inline-flex items-center justify-center shrink-0 transition-colors"
              >
                <Lock className="w-4 h-4" />
              </button>
            )}

            {isSignedIn ? (
              <button
                type="button"
                onClick={() => (hasAnyConnectedSheet ? syncAllMappedSheets() : setActiveSection('settings'))}
                disabled={isSyncing}
                className="h-9 px-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[#064E3B] text-xs font-semibold hover:bg-emerald-100 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{isSyncing ? 'Syncing...' : 'Sync Now'}</span>
              </button>
            ) : (
              <GoogleSignInButton
                onClick={signInWithGoogle}
                loading={isSigningIn}
                label="Sign in"
                className="!h-9 !px-3 !text-xs !rounded-xl"
              />
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-24 lg:pb-8">
          {children}
        </main>
      </div>

      {/* Floating Add New Quick Shortcut on Mobile */}
      <div className="lg:hidden fixed bottom-[72px] right-4 z-30 no-print">
        {quickAddOpen && (
          <div className="mb-2 w-48 rounded-2xl bg-white border border-neutral-200 shadow-xl p-2 space-y-1">
            {(
              [
                { label: 'Add New Lead (नवीन लीड)', action: () => setActiveSection('leads') },
                { label: 'Birthday Wishes (वाढदिवस)', action: () => setActiveSection('birthdays') },
                { label: 'Motor Policy', action: () => { setActivePolicyTab('motor'); setActiveSection('policies'); } },
                { label: 'Health Policy', action: () => { setActivePolicyTab('health'); setActiveSection('policies'); } },
                { label: 'Life Policy', action: () => { setActivePolicyTab('life'); setActiveSection('policies'); } },
                { label: 'Register Claim', action: () => setActiveSection('claims') },
                { label: 'Map Google Sheet', action: () => setActiveSection('settings') },
              ] as const
            ).map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => {
                  opt.action();
                  setQuickAddOpen(false);
                }}
                className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-[#0A0F0D] hover:bg-emerald-50 hover:text-[#064E3B]"
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={() => setQuickAddOpen((v) => !v)}
          aria-label="Quick Add"
          className="w-12 h-12 rounded-2xl bg-[#059669] text-white shadow-lg shadow-emerald-900/25 flex items-center justify-center active:scale-95 transition-transform"
        >
          {quickAddOpen ? <X className="w-5 h-5" /> : <Plus className="w-6 h-6" />}
        </button>
      </div>

      {/* Android Mobile Fixed Bottom Navigation Bar (5 Tabs: Dashboard, Customers, Policies, Claims, More) */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-neutral-200 pb-safe no-print"
      >
        <div className="grid grid-cols-5 h-[58px]">
          {MOBILE_BOTTOM_NAV.map((tab) => {
            const Icon = tab.icon;
            const isMoreSubSection = ['leads', 'renewals', 'birthdays', 'kyc', 'communication', 'reports', 'settings', 'more'].includes(
              activeSection
            );
            const active =
              tab.id === 'more' ? isMoreSubSection : activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSection(tab.id)}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors ${
                  active ? 'text-[#064E3B]' : 'text-neutral-500'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.8]'}`} />
                <span className={`text-[10px] tracking-tight ${active ? 'font-bold' : 'font-medium'}`}>
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div className="fixed top-16 right-3 sm:right-4 z-[80] space-y-2 max-w-[calc(100vw-1.5rem)] sm:max-w-sm no-print pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`px-4 py-3 rounded-xl text-xs font-semibold shadow-lg border break-words ${
                t.type === 'success'
                  ? 'bg-[#064E3B] text-white border-emerald-700'
                  : t.type === 'error'
                  ? 'bg-red-700 text-white border-red-800'
                  : 'bg-[#0A0F0D] text-white border-neutral-700'
              }`}
            >
              {t.text}
            </div>
          ))}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
};
