import React, { useState } from 'react';
import {
  BarChart3,
  Cake,
  CalendarClock,
  ChevronRight,
  FileCheck2,
  Fingerprint,
  Lock,
  MessageSquare,
  Settings,
  Shield,
  UserPlus,
} from 'lucide-react';
import { CRMProvider, useCRM } from './context/CRMContext';
import { AppLockProvider, useAppLock } from './context/AppLockContext';
import { AppShell } from './components/AppShell';
import { AppLockScreen } from './components/AppLockScreen';
import { SplashScreen } from './components/SplashScreen';
import { ConfirmMutationModal } from './components/ConfirmMutationModal';
import { WhatsAppComposerModal } from './components/WhatsAppComposerModal';
import { PolicyRenewalModal } from './components/PolicyRenewalModal';
import { LeadReminderWatcher } from './components/LeadReminderWatcher';
import { PWAInstallButton } from './components/PWAInstallButton';
import { DashboardView } from './modules/DashboardView';
import { LeadsView } from './modules/LeadsView';
import { CustomersView } from './modules/CustomersView';
import { PoliciesView } from './modules/PoliciesView';
import { RenewalsView } from './modules/RenewalsView';
import { ClaimsView } from './modules/ClaimsView';
import { KycView } from './modules/KycView';
import { BirthdaysView } from './modules/BirthdaysView';
import { CommunicationView } from './modules/CommunicationView';
import { ReportsView } from './modules/ReportsView';
import { SettingsView } from './modules/SettingsView';
import { CustomerClaimTrackView } from './modules/CustomerClaimTrackView';

const MoreMenuView: React.FC<{ onOpenSecurity: () => void }> = ({ onOpenSecurity }) => {
  const { setActiveSection, businessProfile, todayBirthdaysCount, upcomingCallbacksCount } = useCRM();
  const { config: lockConfig, lockNow } = useAppLock();

  const items = [
    {
      id: 'leads' as const,
      title:
        upcomingCallbacksCount > 0
          ? `Lead Management · लीड्स (${upcomingCallbacksCount} आज कॉल)`
          : 'Lead Management · लीड मॅनेजमेंट',
      desc: 'Motor/Health/Life/Mutual Fund स्टेज पाइपलाइन, शॉर्ट नोट्स व 5-मिनिट कॉल अलर्ट',
      icon: UserPlus,
    },
    {
      id: 'birthdays' as const,
      title:
        todayBirthdaysCount > 0
          ? `Birthday Wishes · वाढदिवस (${todayBirthdaysCount} आज)`
          : 'Birthday Wishes · वाढदिवसाच्या शुभेच्छा',
      desc: 'Google Drive मधील Birthday Sheet जोडा आणि मराठी/हिंदी/इंग्रजी शुभेच्छा पाठवा',
      icon: Cake,
    },
    {
      id: 'renewals' as const,
      title: 'Renewal Centre',
      desc: 'Expired, Today, 7d, 15d, 30d Motor/Health & Life Due/Grace alerts',
      icon: CalendarClock,
    },
    {
      id: 'kyc' as const,
      title: 'KYC Management',
      desc: 'Masked PAN/Aadhaar verification & restricted Google Drive uploads',
      icon: FileCheck2,
    },
    {
      id: 'reports' as const,
      title: 'Reports & Exports',
      desc: '11 live business reports with CSV, Excel & PDF printing',
      icon: BarChart3,
    },
    {
      id: 'communication' as const,
      title: 'Communication Centre',
      desc: 'Marathi, Hindi & English WhatsApp templates & call logs',
      icon: MessageSquare,
    },
    {
      id: 'settings' as const,
      title: 'Settings, Sheet Mapping & Users',
      desc: 'Connect Google Sheets, Sync Diagnostics, Roles & Audit Logs',
      icon: Settings,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#0A0F0D] text-white p-5 flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold">{businessProfile.brandName}</h1>
          <p className="text-xs text-emerald-200 mt-0.5">{businessProfile.tagline}</p>
          <p className="text-xs text-emerald-100/80 mt-2">
            {businessProfile.phone} · {businessProfile.email}
          </p>
        </div>
        <Shield className="w-10 h-10 text-emerald-300 shrink-0" />
      </div>

      <div className="rounded-2xl bg-white border border-neutral-200 divide-y divide-neutral-100 overflow-hidden">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveSection(item.id)}
              className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAF9] active:bg-emerald-50 transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#064E3B] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm text-[#0A0F0D]">{item.title}</div>
                  <div className="text-xs text-neutral-500 truncate">{item.desc}</div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
            </button>
          );
        })}
      </div>

      {/* Fingerprint App Security Shortcut */}
      <div className="rounded-2xl bg-white border border-emerald-200 p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#064E3B] flex items-center justify-center shrink-0">
            <Fingerprint className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-display font-bold text-sm text-[#0A0F0D]">
              Fingerprint Security · फिंगरप्रिंट लॉक
            </div>
            <div className="text-xs text-neutral-500 truncate">
              {lockConfig.enabled
                ? lockConfig.biometricEnabled
                  ? 'Active · Fingerprint + PIN Protection On'
                  : 'Active · 4-Digit PIN Protection On'
                : 'Settings मधून फिंगरप्रिंट सिक्युरिटी लॉक सुरू करा'}
            </div>
          </div>
        </div>
        {lockConfig.enabled ? (
          <button
            type="button"
            onClick={lockNow}
            className="h-9 px-3 rounded-xl bg-[#064E3B] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Lock</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenSecurity}
            className="h-9 px-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[#064E3B] text-xs font-bold shrink-0"
          >
            Setup
          </button>
        )}
      </div>

      <div className="rounded-2xl bg-white border border-neutral-200 p-4 flex items-center justify-between gap-3">
        <div>
          <div className="font-display font-bold text-sm text-[#0A0F0D]">Android App Mode</div>
          <div className="text-xs text-neutral-500">Install on home screen for native feel</div>
        </div>
        <PWAInstallButton compact />
      </div>
    </div>
  );
};

const PolicyGurujiCRMContent: React.FC = () => {
  const { activeSection, setActiveSection, pendingMutation, closePendingMutation, businessProfile } = useCRM();
  const [showSplash, setShowSplash] = useState(true);
  const [settingsInitialTab, setSettingsInitialTab] = useState<'sheets' | 'security'>('sheets');

  const handleOpenSecuritySettings = () => {
    setSettingsInitialTab('security');
    setActiveSection('settings');
  };

  return (
    <>
      {showSplash && (
        <SplashScreen
          logoUrl={businessProfile.logoUrl}
          onComplete={() => setShowSplash(false)}
        />
      )}

      <AppShell>
        {activeSection === 'dashboard' && <DashboardView />}
        {activeSection === 'leads' && <LeadsView />}
        {activeSection === 'customers' && <CustomersView />}
        {activeSection === 'policies' && <PoliciesView />}
        {activeSection === 'renewals' && <RenewalsView />}
        {activeSection === 'claims' && <ClaimsView />}
        {activeSection === 'kyc' && <KycView />}
        {activeSection === 'birthdays' && <BirthdaysView />}
        {activeSection === 'communication' && <CommunicationView />}
        {activeSection === 'reports' && <ReportsView />}
        {activeSection === 'settings' && <SettingsView initialTab={settingsInitialTab} />}
        {activeSection === 'more' && <MoreMenuView onOpenSecurity={handleOpenSecuritySettings} />}
      </AppShell>

      <LeadReminderWatcher />
      <WhatsAppComposerModal />
      <PolicyRenewalModal />
      <ConfirmMutationModal mutation={pendingMutation} onClose={closePendingMutation} />
      <AppLockScreen />
    </>
  );
};

export default function App() {
  const [publicTrackParam, setPublicTrackParam] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    if (params.has('track')) return params.get('track') || '';
    if (params.get('page') === 'claim-status') return '';
    return null;
  });

  if (publicTrackParam !== null) {
    return (
      <CustomerClaimTrackView
        initialClaimId={publicTrackParam}
        onExitToCrm={() => {
          if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.searchParams.delete('track');
            url.searchParams.delete('page');
            window.history.replaceState({}, '', url.pathname + url.search);
          }
          setPublicTrackParam(null);
        }}
      />
    );
  }

  return (
    <AppLockProvider>
      <CRMProvider>
        <PolicyGurujiCRMContent />
      </CRMProvider>
    </AppLockProvider>
  );
}
