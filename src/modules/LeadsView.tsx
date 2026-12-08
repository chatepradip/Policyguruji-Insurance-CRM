import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  CalendarPlus,
  Car,
  Check,
  CheckCircle2,
  Clock,
  Cloud,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  HeartPulse,
  Kanban,
  List,
  Loader2,
  NotebookPen,
  Plus,
  RefreshCw,
  Search,
  Send,
  Shield,
  TrendingUp,
  UserPlus,
  Volume2,
  X,
} from 'lucide-react';
import { useCRM } from '../context/CRMContext';
import {
  LEAD_PRODUCT_CATEGORIES,
  LEAD_SOURCES,
  LEAD_STAGES,
  LeadProductCategory,
  LeadRecord,
  LeadStage,
} from '../types/crm';
import { CommunicationButtons } from '../components/CommunicationButtons';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { SheetConnectionWizard } from '../components/SheetConnectionWizard';
import { MobileTimePicker } from '../components/MobileTimePicker';
import { formatIndianDate, formatINR, formatRelativeSyncTime } from '../utils/formatters';
import {
  buildSelfWhatsAppReminderText,
  downloadCallbackCalendarInvite,
  formatCallbackTime12h,
  generateAppsScriptAutoReminderCode,
  getMinutesUntilCallback,
  playReminderChime,
  requestLeadNotificationPermission,
} from '../utils/leadReminders';
import { openCustomerWhatsApp } from '../utils/communication';
import {
  fetchWhatsAppCloudStatus,
  sendTestWhatsAppCloudMessage,
  WhatsAppCloudStatus,
} from '../services/whatsappCloudApi';

type ProductFilter = 'all' | 'Motor Insurance' | 'Health Insurance' | 'Life Insurance' | 'Mutual Fund' | 'other';
type StageFilter = 'all' | 'callbacks_today' | LeadStage;

const STAGE_MARATHI: Record<LeadStage, string> = {
  'New Lead': 'नवीन लीड',
  Contacted: 'संपर्क झाला',
  'Callback Scheduled': 'कॉल शेड्यूल',
  'Quote Sent': 'कोटेशन दिले',
  'Follow-Up': 'फॉलो-अप',
  'Proposal / Docs': 'कागदपत्रे / प्रस्ताव',
  'Converted (Won)': 'पॉलिसी पूर्ण',
  'Lost / Dropped': 'बंद / नाही',
};

const PRODUCT_MARATHI: Record<LeadProductCategory, string> = {
  'Motor Insurance': 'मोटार इन्शुरन्स',
  'Health Insurance': 'हेल्थ इन्शुरन्स',
  'Life Insurance': 'लाईफ इन्शुरन्स',
  'Mutual Fund': 'म्युच्युअल फंड',
  'Term Insurance': 'टर्म इन्शुरन्स',
  Other: 'इतर',
};

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function getDefaultTimePlus1Hr(): string {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatNowStamp(): string {
  const d = new Date();
  const datePart = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  const timePart = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  return `${datePart} ${timePart}`;
}

export const LeadsView: React.FC = () => {
  const {
    isSignedIn,
    isSigningIn,
    signInWithGoogle,
    mappings,
    leads,
    syncSingleModule,
    requestCreateLeadsSheet,
    requestCreateLead,
    requestRowUpdate,
    openWhatsAppComposer,
    businessProfile,
    permissions,
    user,
    pushToast,
  } = useCRM();

  const leadsMapping = mappings.leads;
  const isSheetConnected = Boolean(
    leadsMapping?.enabled && leadsMapping.spreadsheetId && leadsMapping.sheetName
  );

  // View & Filter Controls
  const [productFilter, setProductFilter] = useState<ProductFilter>('all');
  const [stageFilter, setStageFilter] = useState<StageFilter>('all');
  const [viewMode, setViewMode] = useState<'list' | 'pipeline'>('list');
  const [search, setSearch] = useState('');
  const [syncing, setSyncing] = useState(false);

  // Panels & Modals
  const [showAddForm, setShowAddForm] = useState(!isSheetConnected || leads.length === 0);
  const [showAutomationGuide, setShowAutomationGuide] = useState(false);
  const [showSheetMapper, setShowSheetMapper] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<WhatsAppCloudStatus | null>(null);
  const [testingCloud, setTestingCloud] = useState(false);

  useEffect(() => {
    fetchWhatsAppCloudStatus().then(setCloudStatus).catch(() => {});
  }, []);

  // Mobile Notification Permission State
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );

  // New Lead Form State
  const [customerName, setCustomerName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [alternateMobile, setAlternateMobile] = useState('');
  const [productCategory, setProductCategory] = useState<LeadProductCategory>('Motor Insurance');
  const [stage, setStage] = useState<LeadStage>('New Lead');
  const [leadSource, setLeadSource] = useState<string>('Phone Inquiry');
  const [expectedPremium, setExpectedPremium] = useState('');
  const [callbackDate, setCallbackDate] = useState(getTodayIso());
  const [callbackTime, setCallbackTime] = useState('');
  const [shortNote, setShortNote] = useState('');
  const [assignedTo, setAssignedTo] = useState(user?.displayName || 'PolicyGuruji Staff');

  // Edit Callback & Append Short Note Modal State
  const [editingLead, setEditingLead] = useState<LeadRecord | null>(null);
  const [editStage, setEditStage] = useState<LeadStage>('Callback Scheduled');
  const [editCallbackDate, setEditCallbackDate] = useState('');
  const [editCallbackTime, setEditCallbackTime] = useState('');
  const [editNewNote, setEditNewNote] = useState('');
  const [editExpectedPremium, setEditExpectedPremium] = useState('');

  // Product counts
  const productCounts = useMemo(() => {
    const counts = {
      all: leads.length,
      'Motor Insurance': 0,
      'Health Insurance': 0,
      'Life Insurance': 0,
      'Mutual Fund': 0,
      other: 0,
    };
    leads.forEach((l) => {
      if (l.productCategory === 'Motor Insurance') counts['Motor Insurance'] += 1;
      else if (l.productCategory === 'Health Insurance') counts['Health Insurance'] += 1;
      else if (l.productCategory === 'Life Insurance') counts['Life Insurance'] += 1;
      else if (l.productCategory === 'Mutual Fund') counts['Mutual Fund'] += 1;
      else counts.other += 1;
    });
    return counts;
  }, [leads]);

  // Stage counts (within currently selected product tab)
  const productFilteredLeads = useMemo(() => {
    return leads.filter((l) => {
      if (productFilter === 'all') return true;
      if (productFilter === 'other') {
        return l.productCategory === 'Term Insurance' || l.productCategory === 'Other';
      }
      return l.productCategory === productFilter;
    });
  }, [leads, productFilter]);

  const todayCutoffMs = useMemo(() => {
    const end = new Date();
    end.setHours(23, 59, 59, 999);
    return end.getTime();
  }, []);

  const stageCounts = useMemo(() => {
    const map: Record<string, number> = { all: productFilteredLeads.length, callbacks_today: 0 };
    LEAD_STAGES.forEach((s) => {
      map[s] = 0;
    });
    productFilteredLeads.forEach((l) => {
      map[l.stage] = (map[l.stage] || 0) + 1;
      if (
        l.stage !== 'Converted (Won)' &&
        l.stage !== 'Lost / Dropped' &&
        l.reminderStatus !== 'Completed' &&
        l.callbackTimestamp !== null &&
        l.callbackTimestamp <= todayCutoffMs
      ) {
        map.callbacks_today += 1;
      }
    });
    return map;
  }, [productFilteredLeads, todayCutoffMs]);

  // Final filtered & sorted leads (urgent scheduled callbacks first)
  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return productFilteredLeads
      .filter((l) => {
        if (stageFilter === 'callbacks_today') {
          if (
            l.stage === 'Converted (Won)' ||
            l.stage === 'Lost / Dropped' ||
            l.reminderStatus === 'Completed' ||
            l.callbackTimestamp === null ||
            l.callbackTimestamp > todayCutoffMs
          ) {
            return false;
          }
        } else if (stageFilter !== 'all' && l.stage !== stageFilter) {
          return false;
        }

        if (q) {
          const hay = `${l.leadId} ${l.customerName} ${l.mobileNumber} ${l.productCategory} ${l.stage} ${l.shortNotes} ${l.leadSource}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aOpen = a.stage !== 'Converted (Won)' && a.stage !== 'Lost / Dropped';
        const bOpen = b.stage !== 'Converted (Won)' && b.stage !== 'Lost / Dropped';
        if (aOpen !== bOpen) return aOpen ? -1 : 1;
        const aTs = a.callbackTimestamp ?? Number.MAX_SAFE_INTEGER;
        const bTs = b.callbackTimestamp ?? Number.MAX_SAFE_INTEGER;
        if (aTs !== bTs) return aTs - bTs;
        return b.sheetRowNumber - a.sheetRowNumber;
      });
  }, [productFilteredLeads, stageFilter, search, todayCutoffMs]);

  const handleEnableNotifications = async () => {
    const res = await requestLeadNotificationPermission();
    setNotifPermission(res);
    playReminderChime();
    if (res === 'granted') {
      pushToast('success', '5-मिनिटे अगोदरचे मोबाईल नोटिफिकेशन आणि अलर्ट साउंड चालू झाले!');
    } else if (res === 'denied') {
      pushToast('error', 'ब्राउझर सेटिंगमधून Notifications Allow करा (किंवा Calendar .ics अलार्म वापरा).');
    } else {
      pushToast('info', 'In-app 5-minute chime alert active. Add .ics Calendar Alarm for lock-screen alerts.');
    }
  };

  const handleSync = async () => {
    if (!isSheetConnected) return;
    setSyncing(true);
    try {
      await syncSingleModule('leads');
      pushToast('success', 'Leads Google Sheet सिंक झाली.');
    } catch {
      // handled in context
    } finally {
      setSyncing(false);
    }
  };

  const handleSubmitNewLead = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      pushToast('error', 'कृपया आधी Google Account ने Sign-In करा जेणेकरून लीड Google Sheet मध्ये सेव्ह होईल.');
      return;
    }
    if (!customerName.trim() || !mobileNumber.trim()) {
      pushToast('error', 'ग्राहकाचे नाव आणि मोबाईल नंबर आवश्यक आहे.');
      return;
    }

    const cm = leadsMapping.columnMap;
    const nextLeadNum = leads.length + 1;
    const generatedLeadId = `LD-${String(nextLeadNum).padStart(4, '0')}`;
    const effectiveStage: LeadStage =
      callbackDate && callbackTime && stage === 'New Lead' ? 'Callback Scheduled' : stage;
    const stampedNote = shortNote.trim()
      ? `[${formatNowStamp()}] ${shortNote.trim()}`
      : '';

    const valuesByExactHeader: Record<string, string> = {
      [cm.leadId || 'Lead ID']: generatedLeadId,
      [cm.createdDate || 'Created Date']: formatIndianDate(new Date()),
      [cm.customerName || 'Customer Name']: customerName.trim(),
      [cm.mobileNumber || 'Mobile Number']: mobileNumber.trim(),
      [cm.alternateMobile || 'Alternate Mobile']: alternateMobile.trim(),
      [cm.productCategory || 'Product Category']: productCategory,
      [cm.stage || 'Lead Stage']: effectiveStage,
      [cm.leadSource || 'Lead Source']: leadSource,
      [cm.expectedPremium || 'Expected Premium']: expectedPremium.trim(),
      [cm.callbackDate || 'Callback Date']: callbackTime ? callbackDate : '',
      [cm.callbackTime || 'Callback Time']: callbackTime,
      [cm.shortNotes || 'Short Communication Notes']: stampedNote,
      [cm.reminderStatus || 'Reminder Status']: callbackTime ? 'Pending' : '',
      [cm.assignedTo || 'Assigned To']: assignedTo.trim() || 'PolicyGuruji Staff',
      [cm.lastUpdated || 'Last Updated']: formatNowStamp(),
    };

    requestCreateLead({
      recordLabel: `${customerName.trim()} (${productCategory})`,
      valuesByExactHeader,
    });

    // Clear form inputs cleanly
    setCustomerName('');
    setMobileNumber('');
    setAlternateMobile('');
    setExpectedPremium('');
    setCallbackTime('');
    setShortNote('');
    setStage('New Lead');
    setShowAddForm(false);
  };

  const handleQuickStageChange = (lead: LeadRecord, nextStage: LeadStage) => {
    if (nextStage === lead.stage) return;
    const cm = leadsMapping.columnMap;
    const updates: Record<string, string> = {
      [cm.stage || 'Lead Stage']: nextStage,
      [cm.lastUpdated || 'Last Updated']: formatNowStamp(),
    };
    if (nextStage === 'Converted (Won)' || nextStage === 'Lost / Dropped') {
      updates[cm.reminderStatus || 'Reminder Status'] = 'Completed';
    }
    requestRowUpdate({
      module: 'leads',
      rowNumber: lead.sheetRowNumber,
      recordLabel: `${lead.customerName} (${lead.leadId})`,
      originalRow: lead.rawRow,
      updatesByExactHeader: updates,
      title: 'Update Lead Stage',
      description: `Move ${lead.customerName} from "${lead.stage}" to "${nextStage}" in your live Leads Google Sheet.`,
      confirmLabel: 'Confirm Stage Update',
    });
  };

  const openScheduleModal = (lead: LeadRecord) => {
    setEditingLead(lead);
    setEditStage(lead.stage === 'New Lead' ? 'Callback Scheduled' : lead.stage);
    // Normalize date to YYYY-MM-DD for <input type="date" />
    if (/^\d{4}-\d{2}-\d{2}$/.test(lead.callbackDate)) {
      setEditCallbackDate(lead.callbackDate);
    } else {
      setEditCallbackDate(getTodayIso());
    }
    setEditCallbackTime(lead.callbackTime || getDefaultTimePlus1Hr());
    setEditExpectedPremium(lead.expectedPremium || '');
    setEditNewNote('');
  };

  const handleSaveCallbackAndNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLead) return;
    const cm = leadsMapping.columnMap;
    const appendedNote = editNewNote.trim()
      ? [
          `[${formatNowStamp()}] ${editNewNote.trim()}`,
          editingLead.shortNotes?.trim() || '',
        ]
          .filter(Boolean)
          .join(' | ')
      : editingLead.shortNotes;

    const updates: Record<string, string> = {
      [cm.stage || 'Lead Stage']: editStage,
      [cm.callbackDate || 'Callback Date']: editCallbackDate,
      [cm.callbackTime || 'Callback Time']: editCallbackTime,
      [cm.expectedPremium || 'Expected Premium']: editExpectedPremium.trim(),
      [cm.shortNotes || 'Short Communication Notes']: appendedNote,
      [cm.reminderStatus || 'Reminder Status']:
        editStage === 'Converted (Won)' || editStage === 'Lost / Dropped'
          ? 'Completed'
          : editCallbackDate && editCallbackTime
          ? 'Pending'
          : editingLead.reminderStatus,
      [cm.lastUpdated || 'Last Updated']: formatNowStamp(),
    };

    requestRowUpdate({
      module: 'leads',
      rowNumber: editingLead.sheetRowNumber,
      recordLabel: `${editingLead.customerName} (${editingLead.leadId})`,
      originalRow: editingLead.rawRow,
      updatesByExactHeader: updates,
      title: 'Save Callback Schedule & Short Note',
      description: `Update callback date/time, stage, and short communication note for ${editingLead.customerName} in Google Sheets.`,
      confirmLabel: 'Confirm & Save to Sheet',
    });
    setEditingLead(null);
  };

  const handleOpenWhatsAppReminder = (lead: LeadRecord) => {
    const contact = lead.mobileNumber || lead.alternateMobile;
    openWhatsAppComposer({
      customerName: lead.customerName,
      mobile: contact,
      moduleLabel: `Lead · ${lead.productCategory}`,
      defaultTemplateId: 'lead_callback',
      defaultLanguage: 'mr',
      policyOrClaimId: lead.leadId,
      variables: {
        CustomerName: lead.customerName,
        MobileNumber: contact,
        ProductName: lead.productCategory,
        CallbackDate: lead.callbackDate ? formatIndianDate(lead.callbackDate) : 'Today',
        CallbackTime: formatCallbackTime12h(lead.callbackTime),
        ShortNote: lead.shortNotes,
      },
    });
  };

  const handleSelfWhatsAppReminder = (lead: LeadRecord) => {
    const msg = buildSelfWhatsAppReminderText(lead);
    const res = openCustomerWhatsApp(businessProfile.phone, msg);
    if (!res.ok) {
      pushToast('error', res.error || 'Business phone number not configured.');
    }
  };

  const handleCopyAppsScript = async () => {
    try {
      await navigator.clipboard.writeText(
        generateAppsScriptAutoReminderCode(businessProfile.phone.replace(/\D/g, ''))
      );
      setCopiedScript(true);
      pushToast('success', 'Google Apps Script कॉपी झाला!');
      setTimeout(() => setCopiedScript(false), 2500);
    } catch {
      pushToast('error', 'Unable to copy script automatically.');
    }
  };

  if (showSheetMapper) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display font-bold text-lg text-[#0A0F0D]">
            Connect Existing Leads Google Sheet
          </h2>
          <button
            type="button"
            onClick={() => setShowSheetMapper(false)}
            className="h-9 px-3.5 rounded-xl border border-neutral-300 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
          >
            Back to Lead Management
          </button>
        </div>
        <SheetConnectionWizard initialModule="leads" onDone={() => setShowSheetMapper(false)} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Executive Header Banner */}
      <div className="rounded-2xl bg-gradient-to-br from-[#064E3B] via-[#046449] to-[#0A0F0D] text-white p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-200">
              <UserPlus className="w-4 h-4" />
              <span>लीड मॅनेजमेंट · Stage-Wise Pipeline & 5-Min Call Alerts</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              Lead Management CRM
            </h1>
            <p className="text-xs sm:text-sm text-emerald-100/85">
              {isSheetConnected
                ? `Google Sheet: ${leadsMapping.spreadsheetName} / ${leadsMapping.sheetName} · Synced ${formatRelativeSyncTime(
                    leadsMapping.lastSyncedAt
                  )}`
                : 'लीडची गुगल शीट नसली तरी हरकत नाही — खालील फॉर्म भरताच तुमच्या Google Drive मध्ये शीट आपोआप तयार होऊन डेटा सेव्ह होईल.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="h-10 px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-[#0A0F0D] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{showAddForm ? 'Close Lead Form' : 'नवीन लीड जोडा (Add Lead)'}</span>
            </button>

            {isSignedIn && !isSheetConnected && (
              <button
                type="button"
                onClick={requestCreateLeadsSheet}
                className="h-10 px-3.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Create Google Sheet</span>
              </button>
            )}

            {isSheetConnected && (
              <>
                <button
                  type="button"
                  onClick={handleSync}
                  disabled={syncing}
                  className="h-10 px-3.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  <span>{syncing ? 'Syncing...' : 'Sync Sheet'}</span>
                </button>
                <a
                  href={`https://docs.google.com/spreadsheets/d/${leadsMapping.spreadsheetId}/edit`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-10 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Sheet</span>
                </a>
              </>
            )}

            <button
              type="button"
              onClick={handleEnableNotifications}
              className={`h-10 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap border ${
                notifPermission === 'granted'
                  ? 'bg-white text-[#064E3B] border-white'
                  : 'bg-amber-400 text-[#0A0F0D] border-amber-300 hover:bg-amber-300'
              }`}
            >
              {notifPermission === 'granted' ? (
                <BellRing className="w-4 h-4 text-[#059669]" />
              ) : (
                <Bell className="w-4 h-4" />
              )}
              <span>
                {notifPermission === 'granted' ? '5-Min Alert ON' : 'Enable 5-Min Mobile Alert'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Sign-in Prompt if Not Signed In */}
      {!isSignedIn && (
        <div className="rounded-2xl bg-white border-2 border-emerald-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="font-display font-bold text-sm text-[#0A0F0D]">
              Google Drive मध्ये Leads Sheet आपोआप तयार करण्यासाठी Sign-In करा
            </div>
            <p className="text-xs text-neutral-600 mt-0.5">
              Sign-In केल्यावर फॉर्म भरताच "PolicyGuruji - Lead Management CRM" ही Google Sheet तुमच्या Drive मध्ये तयार होऊन प्रत्येक लीड स्टोअर होईल.
            </p>
          </div>
          <GoogleSignInButton
            onClick={signInWithGoogle}
            loading={isSigningIn}
            label="Sign in with Google"
          />
        </div>
      )}

      {/* 5-Minute Alert & Auto-WhatsApp Guide Strip */}
      <div className="rounded-2xl bg-white border border-neutral-200 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#059669] flex items-center justify-center shrink-0">
              <BellRing className="w-4 h-4" />
            </div>
            <div>
              <div className="font-display font-bold text-xs sm:text-sm text-[#0A0F0D]">
                5 मिनिटे अगोदर मोबाईल अलर्ट + Phone Calendar Alarm + WhatsApp रिमाइंडर
              </div>
              <p className="text-[11px] sm:text-xs text-neutral-500">
                App उघडे असताना 5 मिनिटे आधी साउंड + व्हायब्रेशन अलर्ट वाजतो. फोन लॉक असतानाही अलार्मसाठी .ics Calendar Alarm व Background Auto-WhatsApp सेटअप वापरा.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                playReminderChime();
                pushToast('info', '5-मिनिटे अलर्ट साउंड आणि व्हायब्रेशन टेस्ट झाले!');
              }}
              className="h-9 px-3 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 inline-flex items-center gap-1.5"
            >
              <Volume2 className="w-3.5 h-3.5 text-[#059669]" />
              <span>Test Sound</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAutomationGuide((v) => !v)}
              className={`h-9 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 ${
                cloudStatus?.configured
                  ? 'bg-[#064E3B] border-[#064E3B] text-white hover:bg-[#053F30]'
                  : 'bg-emerald-50 border-emerald-200 text-[#064E3B] hover:bg-emerald-100'
              }`}
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>
                {cloudStatus?.configured
                  ? 'WhatsApp Cloud API: Connected'
                  : showAutomationGuide
                  ? 'Hide Cloud API Setup'
                  : 'Connect WhatsApp Cloud API'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowSheetMapper(true)}
              className="h-9 px-3 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-600 hover:bg-neutral-50"
            >
              Connect Existing Sheet
            </button>
          </div>
        </div>

        {showAutomationGuide && (
          <div className="rounded-xl bg-[#F6F9F7] border border-emerald-200 p-4 space-y-4 text-xs text-neutral-700">
            {/* Live Meta WhatsApp Cloud API Server Status & Test Controls */}
            <div className="rounded-xl bg-white border border-emerald-200 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      cloudStatus?.configured
                        ? 'bg-emerald-100 text-[#064E3B]'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {cloudStatus?.configured ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : (
                      <Cloud className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <div className="font-display font-bold text-sm text-[#0A0F0D]">
                      Meta WhatsApp Business Cloud API (Direct Server Integration)
                    </div>
                    <p className="text-xs text-neutral-600 mt-0.5">
                      {cloudStatus?.configured
                        ? `Connected (${cloudStatus.apiVersion}) · Owner WhatsApp: ${cloudStatus.ownerPhoneMasked}${
                            cloudStatus.callbackTemplateName
                              ? ` · Template: ${cloudStatus.callbackTemplateName}`
                              : ''
                          }`
                        : 'तुमचा Meta WhatsApp Cloud API Access Token व Phone Number ID फक्त AI Studio च्या Secrets पॅनेलमध्ये टाका — कीज ब्राउझरमध्ये कधीही दिसणार नाहीत.'}
                    </p>
                  </div>
                </div>

                {cloudStatus?.configured && isSignedIn && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={testingCloud}
                      onClick={async () => {
                        setTestingCloud(true);
                        const res = await sendTestWhatsAppCloudMessage('template');
                        setTestingCloud(false);
                        if (res.ok) {
                          pushToast(
                            'success',
                            `Test Template मेसेज (${res.to}) वर यशस्वीरित्या पाठवला! ID: ${res.messageId}`
                          );
                        } else {
                          pushToast('error', res.error || 'Test send failed');
                        }
                      }}
                      className="h-9 px-3 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      {testingCloud ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>Test Template Send</span>
                    </button>
                    <button
                      type="button"
                      disabled={testingCloud}
                      onClick={async () => {
                        setTestingCloud(true);
                        const res = await sendTestWhatsAppCloudMessage('text');
                        setTestingCloud(false);
                        if (res.ok) {
                          pushToast(
                            'success',
                            `Test Text मेसेज (${res.to}) वर यशस्वीरित्या पाठवला!`
                          );
                        } else {
                          pushToast('error', res.error || 'Text send failed (requires 24h window)');
                        }
                      }}
                      className="h-9 px-3 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-[#064E3B] text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <span>Test Text Send</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2 border-t border-neutral-100 text-[11px]">
                <div className="rounded-lg bg-[#F6F9F7] p-2.5 space-y-1">
                  <div className="font-bold text-[#064E3B]">AI Studio Secrets पॅनेलमध्ये हे Secrets टाका:</div>
                  <div className="font-mono text-neutral-700 space-y-0.5">
                    <div>1. WHATSAPP_ACCESS_TOKEN (Meta Permanent / System Token)</div>
                    <div>2. WHATSAPP_PHONE_NUMBER_ID (Meta Phone Number ID)</div>
                    <div>3. WHATSAPP_OWNER_PHONE (उदा. 917588191875)</div>
                    <div>4. WHATSAPP_CALLBACK_TEMPLATE_NAME (ऐच्छिक — Approved Template)</div>
                  </div>
                </div>
                <div className="rounded-lg bg-[#F6F9F7] p-2.5 space-y-1">
                  <div className="font-bold text-[#064E3B]">अॅपमध्ये ऑटोमॅटिक काय सुरू होईल?</div>
                  <ul className="list-disc pl-4 text-neutral-600 space-y-0.5">
                    <li>कॉलच्या 5 मिनिटे अगोदर तुमच्या WhatsApp वर ऑटोमॅटिक Cloud API रिमाइंडर.</li>
                    <li>प्रत्येक WhatsApp Composer मध्ये थेट <strong>Send via Cloud API</strong> बटन.</li>
                    <li>फोन बंद असतानाही अलार्मसाठी .ics Calendar Alarm व खालील Apps Script.</li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#0A0F0D]">
                  24×7 Background Google Apps Script (अॅप बंद असतानाही Google Sheet मधून थेट Meta Cloud API)
                </span>
                <button
                  type="button"
                  onClick={handleCopyAppsScript}
                  className="h-8 px-3 rounded-lg bg-[#064E3B] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#053F30]"
                >
                  {copiedScript ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedScript ? 'Copied!' : 'Copy Script'}</span>
                </button>
              </div>
              <pre className="p-3 rounded-xl bg-[#0A0F0D] text-emerald-200 text-[11px] overflow-x-auto max-h-48 leading-relaxed">
                {generateAppsScriptAutoReminderCode(businessProfile.phone.replace(/\D/g, ''))}
              </pre>
            </div>
          </div>
        )}
      </div>

      {/* Add New Lead Form (Auto-Creates Google Sheet if Missing & Saves Row!) */}
      {showAddForm && (
        <div className="rounded-2xl bg-white border-2 border-[#059669] p-5 space-y-4">
          <div className="flex items-center justify-between gap-3 border-b border-neutral-100 pb-3">
            <div>
              <h2 className="font-display font-bold text-base text-[#0A0F0D]">
                नवीन लीड नोंदणी फॉर्म (Add New Lead → Saves to Google Sheet)
              </h2>
              <p className="text-xs text-neutral-500">
                {isSheetConnected
                  ? `Saves directly to "${leadsMapping.spreadsheetName} / ${leadsMapping.sheetName}"`
                  : 'हा फॉर्म सेव्ह करताच तुमच्या Google Drive मध्ये नवीन Lead Management Google Sheet आपोआप तयार होईल.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="w-8 h-8 rounded-lg hover:bg-neutral-100 flex items-center justify-center text-neutral-500"
              aria-label="Close lead form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmitNewLead} className="space-y-4">
            {/* Product Category Tactile Selector */}
            <div>
              <label className="block text-xs font-bold text-neutral-700 mb-2">
                लीडचा प्रकार निवडा (Product Category) *
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                {LEAD_PRODUCT_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setProductCategory(cat)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-left transition-colors ${
                      productCategory === cat
                        ? 'bg-[#064E3B] text-white border-[#064E3B]'
                        : 'bg-[#F6F9F7] text-[#0A0F0D] border-neutral-200 hover:border-emerald-400'
                    }`}
                  >
                    <div className="text-xs font-bold truncate">{cat}</div>
                    <div
                      className={`text-[10px] truncate ${
                        productCategory === cat ? 'text-emerald-200' : 'text-neutral-500'
                      }`}
                    >
                      {PRODUCT_MARATHI[cat]}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  ग्राहकाचे नाव (Customer Name) *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Suresh Patil"
                  className="w-full h-10 px-3 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:border-[#059669]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  मोबाईल नंबर (Mobile Number) *
                </label>
                <input
                  type="tel"
                  required
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  placeholder="10-digit mobile"
                  className="w-full h-10 px-3 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:border-[#059669]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  स्टेज (Lead Stage)
                </label>
                <select
                  value={stage}
                  onChange={(e) => setStage(e.target.value as LeadStage)}
                  className="w-full h-10 px-3 rounded-xl border border-neutral-200 bg-white text-sm focus:outline-none focus:border-[#059669]"
                >
                  {LEAD_STAGES.map((st) => (
                    <option key={st} value={st}>
                      {st} ({STAGE_MARATHI[st]})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  अपेक्षित प्रीमियम / SIP (₹)
                </label>
                <input
                  type="text"
                  value={expectedPremium}
                  onChange={(e) => setExpectedPremium(e.target.value)}
                  placeholder="e.g. 15000"
                  className="w-full h-10 px-3 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:border-[#059669]"
                />
              </div>
            </div>

            {/* Callback Date & Time Section (5-Minute Advance Alert) */}
            <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3.5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[#064E3B]">
                <Clock className="w-4 h-4 text-[#059669]" />
                <span>कॉल कधी करायचा आहे? (Schedule Callback — 5 Min Before Alert)</span>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                    कॉलचा दिनांक (Callback Date)
                  </label>
                  <input
                    type="date"
                    value={callbackDate}
                    onChange={(e) => setCallbackDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-neutral-200 bg-white text-sm focus:outline-none focus:border-[#059669]"
                  />
                </div>
                <div className="lg:col-span-2">
                  <MobileTimePicker
                    value={callbackTime}
                    onChange={setCallbackTime}
                    label="कॉलची वेळ (Callback Time)"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                    Lead Source
                  </label>
                  <select
                    value={leadSource}
                    onChange={(e) => setLeadSource(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-neutral-200 bg-white text-sm focus:outline-none focus:border-[#059669]"
                  >
                    {LEAD_SOURCES.map((src) => (
                      <option key={src} value={src}>
                        {src}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                    Assigned To / Alternate Mobile
                  </label>
                  <input
                    type="text"
                    value={assignedTo}
                    onChange={(e) => setAssignedTo(e.target.value)}
                    placeholder="Staff / Agent name"
                    className="w-full h-10 px-3 rounded-xl border border-neutral-200 bg-white text-sm focus:outline-none focus:border-[#059669]"
                  />
                </div>
              </div>
            </div>

            {/* Short Communication Note */}
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                झालेल्या संभाषणाचा शॉर्ट नोट (Short Communication Note)
              </label>
              <textarea
                rows={2}
                value={shortNote}
                onChange={(e) => setShortNote(e.target.value)}
                placeholder="उदा. ग्राहकाने संध्याकाळी ५ वाजता कॉल करायला सांगितले आहे, Family Floater 10L कोटेशन हवे आहे..."
                className="w-full rounded-xl border border-neutral-200 p-3 text-sm focus:outline-none focus:border-[#059669]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="h-10 px-4 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!permissions.editCustomers}
                className="h-10 px-5 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-2"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>
                  {isSheetConnected
                    ? 'Save Lead to Google Sheet'
                    : 'Create Google Sheet & Save Lead'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Product-Wise Lead Category Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {(
          [
            { id: 'all', label: 'All Leads', sub: 'सर्व लीड्स', icon: UserPlus },
            { id: 'Motor Insurance', label: 'Motor Insurance', sub: 'मोटार इन्शुरन्स', icon: Car },
            { id: 'Health Insurance', label: 'Health Insurance', sub: 'हेल्थ इन्शुरन्स', icon: HeartPulse },
            { id: 'Life Insurance', label: 'Life Insurance', sub: 'लाईफ इन्शुरन्स', icon: Shield },
            { id: 'Mutual Fund', label: 'Mutual Fund', sub: 'म्युच्युअल फंड', icon: TrendingUp },
            { id: 'other', label: 'Term & Other', sub: 'टर्म व इतर', icon: FileSpreadsheet },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = productFilter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setProductFilter(item.id)}
              className={`text-left p-3.5 rounded-2xl border transition-colors ${
                active
                  ? 'bg-[#064E3B] text-white border-[#064E3B]'
                  : 'bg-white text-[#0A0F0D] border-neutral-200 hover:border-emerald-400'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <Icon className={`w-4 h-4 ${active ? 'text-emerald-300' : 'text-[#059669]'}`} />
                <span className="font-display text-lg font-bold tabular-nums">
                  {productCounts[item.id]}
                </span>
              </div>
              <div className="text-xs font-bold mt-2 truncate">{item.label}</div>
              <div
                className={`text-[10px] truncate ${
                  active ? 'text-emerald-200' : 'text-neutral-500'
                }`}
              >
                {item.sub}
              </div>
            </button>
          );
        })}
      </div>

      {/* Stage-Wise Filter Bar + View Toggle + Search */}
      <div className="rounded-2xl bg-white border border-neutral-200 p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="नाव, मोबाईल, नोट किंवा लीड ID शोधा..."
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-neutral-200 bg-[#F6F9F7] text-xs sm:text-sm focus:outline-none focus:border-[#059669] focus:bg-white"
            />
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex p-1 rounded-xl bg-[#F6F9F7] border border-neutral-200">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 ${
                  viewMode === 'list' ? 'bg-white text-[#064E3B] shadow-xs' : 'text-neutral-600'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>List & Schedule</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('pipeline')}
                className={`h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 ${
                  viewMode === 'pipeline' ? 'bg-white text-[#064E3B] shadow-xs' : 'text-neutral-600'
                }`}
              >
                <Kanban className="w-3.5 h-3.5" />
                <span>Stage Pipeline</span>
              </button>
            </div>
          </div>
        </div>

        {/* Stage Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setStageFilter('all')}
            className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap ${
              stageFilter === 'all'
                ? 'bg-[#064E3B] text-white'
                : 'bg-[#F6F9F7] text-neutral-700 hover:bg-emerald-50'
            }`}
          >
            All Stages ({stageCounts.all})
          </button>
          <button
            type="button"
            onClick={() => setStageFilter('callbacks_today')}
            className={`h-8 px-3 rounded-lg text-xs font-bold whitespace-nowrap inline-flex items-center gap-1 ${
              stageFilter === 'callbacks_today'
                ? 'bg-amber-600 text-white'
                : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Today's Callbacks ({stageCounts.callbacks_today})</span>
          </button>
          {LEAD_STAGES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStageFilter(st)}
              className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap ${
                stageFilter === st
                  ? 'bg-[#064E3B] text-white'
                  : 'bg-[#F6F9F7] text-neutral-700 hover:bg-emerald-50'
              }`}
            >
              {st} ({stageCounts[st] || 0})
            </button>
          ))}
        </div>
      </div>

      {/* Main Content: Stage Pipeline OR List & Callback Schedule */}
      {filteredLeads.length === 0 ? (
        <div className="rounded-2xl bg-white border border-neutral-200 p-8 text-center space-y-2.5">
          <UserPlus className="w-9 h-9 text-emerald-600/50 mx-auto" />
          <div className="font-display font-bold text-sm text-[#0A0F0D]">
            {leads.length === 0
              ? 'अद्याप कोणतेही लीड नोंदवलेले नाहीत'
              : 'या फिल्टरमध्ये कोणतेही लीड नाहीत'}
          </div>
          <p className="text-xs text-neutral-500 max-w-md mx-auto">
            {leads.length === 0
              ? 'वरील "नवीन लीड जोडा" बटनावर क्लिक करून फॉर्म भरा — तुमची Google Sheet आपोआप तयार होऊन लीड स्टोअर होईल.'
              : 'सर्व लीड्स पाहण्यासाठी "All Leads" किंवा "All Stages" निवडा.'}
          </p>
          {leads.length === 0 && !showAddForm && (
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="mt-2 h-10 px-4 rounded-xl bg-[#059669] text-white text-xs font-bold hover:bg-[#047857]"
            >
              + पहिले लीड जोडा (Add First Lead)
            </button>
          )}
        </div>
      ) : viewMode === 'pipeline' ? (
        /* Stage-Wise Pipeline Columns */
        <div className="flex gap-3.5 overflow-x-auto pb-4">
          {LEAD_STAGES.map((stageName) => {
            const items = filteredLeads.filter((l) => l.stage === stageName);
            return (
              <div
                key={stageName}
                className="w-[300px] shrink-0 rounded-2xl bg-white border border-neutral-200 flex flex-col max-h-[680px]"
              >
                <div className="px-4 py-3 border-b border-neutral-100 flex items-center justify-between bg-[#FAFCFB] rounded-t-2xl">
                  <div>
                    <div className="font-display font-bold text-xs text-[#0A0F0D]">{stageName}</div>
                    <div className="text-[10px] text-neutral-500">{STAGE_MARATHI[stageName]}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-[#064E3B] text-xs font-bold tabular-nums">
                    {items.length}
                  </span>
                </div>

                <div className="p-3 space-y-2.5 overflow-y-auto flex-1">
                  {items.length === 0 ? (
                    <div className="py-6 text-center text-[11px] text-neutral-400">No leads</div>
                  ) : (
                    items.map((lead) => (
                      <div
                        key={lead.id}
                        className="rounded-xl border border-neutral-200 p-3 bg-[#FCFDFC] space-y-2 hover:border-emerald-300 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-display font-bold text-xs text-[#0A0F0D] truncate">
                              {lead.customerName}
                            </div>
                            <div className="text-[11px] font-semibold text-[#059669]">
                              {lead.productCategory}
                            </div>
                          </div>
                          {lead.expectedPremiumNumeric > 0 && (
                            <span className="text-[11px] font-bold text-[#0A0F0D] tabular-nums shrink-0">
                              {formatINR(lead.expectedPremiumNumeric)}
                            </span>
                          )}
                        </div>

                        {lead.callbackDate && lead.callbackTime && (
                          <div className="text-[11px] text-amber-700 font-semibold flex items-center gap-1 tabular-nums">
                            <Clock className="w-3 h-3 shrink-0" />
                            <span>
                              {formatIndianDate(lead.callbackDate)} · {formatCallbackTime12h(lead.callbackTime)}
                            </span>
                          </div>
                        )}

                        {lead.shortNotes && (
                          <p className="text-[11px] text-neutral-600 line-clamp-2 leading-snug">
                            {lead.shortNotes}
                          </p>
                        )}

                        <div className="pt-1 flex items-center justify-between gap-1.5 border-t border-neutral-100">
                          <select
                            aria-label="Change stage"
                            value={lead.stage}
                            onChange={(e) => handleQuickStageChange(lead, e.target.value as LeadStage)}
                            className="h-8 px-2 rounded-lg border border-neutral-200 bg-white text-[11px] font-semibold text-neutral-700 max-w-[140px]"
                          >
                            {LEAD_STAGES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => openScheduleModal(lead)}
                            className="h-8 px-2.5 rounded-lg bg-emerald-50 text-[#064E3B] text-[11px] font-bold hover:bg-emerald-100"
                          >
                            Call / Note
                          </button>
                        </div>

                        <CommunicationButtons
                          customerName={lead.customerName}
                          mobile={lead.mobileNumber}
                          fallbackMobile={lead.alternateMobile}
                          moduleLabel={`Lead ${lead.productCategory}`}
                          defaultTemplateId="lead_callback"
                          policyOrClaimId={lead.leadId}
                          variables={{
                            CustomerName: lead.customerName,
                            ProductName: lead.productCategory,
                            CallbackDate: lead.callbackDate ? formatIndianDate(lead.callbackDate) : '',
                            CallbackTime: formatCallbackTime12h(lead.callbackTime),
                            ShortNote: lead.shortNotes,
                          }}
                        />
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* List & Callback Schedule View (Mobile-First Cards) */
        <div className="space-y-3">
          {filteredLeads.map((lead) => {
            const minsUntil = getMinutesUntilCallback(lead.callbackTimestamp);
            const isClosed = lead.stage === 'Converted (Won)' || lead.stage === 'Lost / Dropped';
            const isImminent = !isClosed && minsUntil !== null && minsUntil <= 5 && minsUntil >= -30;
            const isOverdue = !isClosed && minsUntil !== null && minsUntil < -30;

            return (
              <div
                key={lead.id}
                className={`rounded-2xl bg-white border p-4 sm:p-5 space-y-3 transition-colors ${
                  isImminent
                    ? 'border-[#059669] bg-emerald-50/35'
                    : isOverdue
                    ? 'border-red-200'
                    : 'border-neutral-200'
                }`}
              >
                {/* Top Row: Lead Name, Product, Stage Dropdown */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-display font-bold text-base text-[#0A0F0D]">
                        {lead.customerName}
                      </span>
                      <span className="text-xs font-mono text-neutral-400">{lead.leadId}</span>
                      <span className="text-xs font-bold text-[#059669]">
                        · {lead.productCategory} ({PRODUCT_MARATHI[lead.productCategory]})
                      </span>
                    </div>

                    <div className="text-xs text-neutral-600 flex flex-wrap items-center gap-x-2.5 gap-y-1 tabular-nums">
                      <span className="font-semibold text-[#0A0F0D]">
                        {lead.mobileNumber || 'No Mobile'}
                      </span>
                      {lead.expectedPremiumNumeric > 0 && (
                        <>
                          <span>·</span>
                          <span className="font-bold text-[#064E3B]">
                            Expected: {formatINR(lead.expectedPremiumNumeric)}
                          </span>
                        </>
                      )}
                      <span>·</span>
                      <span>Source: {lead.leadSource}</span>
                      {lead.assignedTo && (
                        <>
                          <span>·</span>
                          <span>Owner: {lead.assignedTo}</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Quick Stage Changer */}
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      aria-label={`Stage for ${lead.customerName}`}
                      value={lead.stage}
                      onChange={(e) => handleQuickStageChange(lead, e.target.value as LeadStage)}
                      className="h-9 px-3 rounded-xl border border-neutral-300 bg-[#F6F9F7] text-xs font-bold text-[#0A0F0D] focus:outline-none focus:border-[#059669]"
                    >
                      {LEAD_STAGES.map((s) => (
                        <option key={s} value={s}>
                          {s} ({STAGE_MARATHI[s]})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Callback Schedule + Short Notes Strip */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                  <div
                    className={`rounded-xl border p-3 flex items-center justify-between gap-2 ${
                      isImminent
                        ? 'bg-emerald-50 border-emerald-300'
                        : isOverdue
                        ? 'bg-red-50 border-red-200'
                        : 'bg-[#F8FAF9] border-neutral-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-neutral-500">
                        Scheduled Callback (कॉल वेळ)
                      </div>
                      {lead.callbackDate && lead.callbackTime ? (
                        <div className="text-xs sm:text-sm font-bold text-[#0A0F0D] tabular-nums mt-0.5">
                          {formatIndianDate(lead.callbackDate)} · {formatCallbackTime12h(lead.callbackTime)}
                          {isImminent && (
                            <span className="ml-2 text-xs font-bold text-[#059669]">
                              ({minsUntil !== null && minsUntil > 0 ? `${minsUntil}m left` : 'Due Now!'})
                            </span>
                          )}
                          {isOverdue && (
                            <span className="ml-2 text-xs font-bold text-red-600">(Overdue)</span>
                          )}
                        </div>
                      ) : (
                        <div className="text-xs text-neutral-500 mt-0.5">Not scheduled yet</div>
                      )}
                    </div>

                    {lead.callbackTimestamp && !isClosed && (
                      <button
                        type="button"
                        onClick={() => {
                          downloadCallbackCalendarInvite(lead);
                          pushToast(
                            'success',
                            '5-मिनिटे अगोदरचा Calendar Alarm (.ics) डाउनलोड झाला — फोनवर ओपन करून सेव्ह करा!'
                          );
                        }}
                        className="h-8 px-2.5 rounded-lg bg-white border border-emerald-200 text-[#064E3B] hover:bg-emerald-50 text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                        title="Add 5-minute before alarm to phone Calendar"
                      >
                        <CalendarPlus className="w-3.5 h-3.5" />
                        <span>5-Min Alarm</span>
                      </button>
                    )}
                  </div>

                  <div className="rounded-xl bg-[#F8FAF9] border border-neutral-200 p-3">
                    <div className="text-[11px] font-semibold text-neutral-500">
                      Short Communication Notes (संभाषण नोट)
                    </div>
                    <div className="text-xs text-[#0A0F0D] mt-0.5 leading-relaxed line-clamp-2">
                      {lead.shortNotes || 'अद्याप शॉर्ट नोट लिहिलेली नाही.'}
                    </div>
                  </div>
                </div>

                {/* Action Buttons Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-100">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openScheduleModal(lead)}
                      className="min-h-[38px] px-3.5 rounded-xl bg-[#064E3B] hover:bg-[#053F30] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <NotebookPen className="w-3.5 h-3.5" />
                      <span>Schedule Call & Note</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenWhatsAppReminder(lead)}
                      className="min-h-[38px] px-3 rounded-xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-[#064E3B] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>WA Callback Msg</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSelfWhatsAppReminder(lead)}
                      className="min-h-[38px] px-3 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Bell className="w-3.5 h-3.5 text-[#059669]" />
                      <span>Self WA Alert</span>
                    </button>
                  </div>

                  <CommunicationButtons
                    customerName={lead.customerName}
                    mobile={lead.mobileNumber}
                    fallbackMobile={lead.alternateMobile}
                    moduleLabel={`Lead · ${lead.productCategory}`}
                    defaultTemplateId="lead_callback"
                    policyOrClaimId={lead.leadId}
                    variables={{
                      CustomerName: lead.customerName,
                      ProductName: lead.productCategory,
                      CallbackDate: lead.callbackDate ? formatIndianDate(lead.callbackDate) : '',
                      CallbackTime: formatCallbackTime12h(lead.callbackTime),
                      ShortNote: lead.shortNotes,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Quick Schedule Callback & Add Short Communication Note Modal */}
      {editingLead && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white border border-neutral-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-[#064E3B] to-[#059669] text-white flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="font-display font-bold text-base truncate">
                  {editingLead.customerName} · {editingLead.productCategory}
                </h3>
                <p className="text-xs text-emerald-100">
                  कॉलचा दिनांक, वेळ आणि झालेले संभाषण (Short Note) अपडेट करा
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingLead(null)}
                className="w-8 h-8 rounded-lg hover:bg-white/15 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCallbackAndNote} className="p-5 space-y-4">
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    कॉलचा दिनांक (Callback Date)
                  </label>
                  <input
                    type="date"
                    value={editCallbackDate}
                    onChange={(e) => setEditCallbackDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:border-[#059669]"
                  />
                </div>
                <MobileTimePicker
                  value={editCallbackTime}
                  onChange={setEditCallbackTime}
                  label="कॉलची वेळ (Callback Time)"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Lead Stage
                  </label>
                  <select
                    value={editStage}
                    onChange={(e) => setEditStage(e.target.value as LeadStage)}
                    className="w-full h-10 px-3 rounded-xl border border-neutral-200 bg-white text-sm focus:outline-none focus:border-[#059669]"
                  >
                    {LEAD_STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st} ({STAGE_MARATHI[st]})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Expected Premium / SIP (₹)
                  </label>
                  <input
                    type="text"
                    value={editExpectedPremium}
                    onChange={(e) => setEditExpectedPremium(e.target.value)}
                    placeholder="e.g. 25000"
                    className="w-full h-10 px-3 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:border-[#059669]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  नवीन शॉर्ट नोट जोडा (Append Short Communication Note)
                </label>
                <textarea
                  rows={3}
                  value={editNewNote}
                  onChange={(e) => setEditNewNote(e.target.value)}
                  placeholder="झालेल्या बोलण्याचा सारांश लिहा (तारीख व वेळेसह मागील नोटमध्ये जोडले जाईल)..."
                  className="w-full rounded-xl border border-neutral-200 p-3 text-sm focus:outline-none focus:border-[#059669]"
                />
                {editingLead.shortNotes && (
                  <div className="mt-2 rounded-lg bg-[#F6F9F7] border border-neutral-200 p-2.5 text-[11px] text-neutral-600 max-h-20 overflow-y-auto">
                    <span className="font-semibold text-[#064E3B]">Previous Notes: </span>
                    {editingLead.shortNotes}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => setEditingLead(null)}
                  className="h-10 px-4 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-10 px-5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold"
                >
                  Review & Save to Sheet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
