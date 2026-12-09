import React, { useEffect, useRef, useState } from 'react';
import { BellRing, Check, Clock, Phone, Send, VolumeX, X } from 'lucide-react';
import { useCRM } from '../context/CRMContext';
import { LeadRecord } from '../types/crm';
import {
  buildSelfWhatsAppReminderText,
  formatCallbackTime12h,
  getMinutesUntilCallback,
  shouldTriggerFiveMinuteAlert,
  startRepeatingAlarmRingtone,
  stopRepeatingAlarmRingtone,
  triggerMobileNotification,
} from '../utils/leadReminders';
import { openCustomerDialer, openCustomerWhatsApp } from '../utils/communication';
import { formatIndianDate } from '../utils/formatters';
import { syncLeadAlarmsToServer } from '../services/pushNotifications';

/**
 * Global background watcher mounted at app root.
 * 1) Automatically syncs all scheduled Lead callbacks to the Hostinger background Web Push server
 *    so 5-minute mobile notifications ring even when the app is completely closed & phone is locked.
 * 2) When the app is open (or opened by tapping a background push notification), triggers a
 *    repeating alarm-clock ringtone + vibration + interactive Call/WhatsApp alert popup.
 */
export const LeadReminderWatcher: React.FC = () => {
  const {
    isSignedIn,
    leads,
    mappings,
    businessProfile,
    openWhatsAppComposer,
    requestRowUpdate,
    logCommunication,
    setActiveSection,
    pushToast,
  } = useCRM();

  const [activeAlertLeads, setActiveAlertLeads] = useState<LeadRecord[]>([]);
  const [isRinging, setIsRinging] = useState(false);

  const alertedKeysRef = useRef<Set<string>>(new Set());
  const snoozedUntilRef = useRef<Record<string, number>>({});
  const pendingAlarmLeadIdRef = useRef<string | null>(null);

  // Auto-sync scheduled Lead callbacks to Hostinger server for closed-app Web Push alarms
  useEffect(() => {
    if (!isSignedIn) return;
    const syncTimer = window.setTimeout(() => {
      syncLeadAlarmsToServer(leads).catch(() => {});
    }, 800);
    return () => window.clearTimeout(syncTimer);
  }, [isSignedIn, leads]);

  // Handle deep-link from tapped closed-app push notification (/?section=leads&alarmLead=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const sectionParam = params.get('section');
    const alarmLeadParam = params.get('alarmLead');
    if (sectionParam === 'leads') {
      setActiveSection('leads');
    }
    if (alarmLeadParam) {
      pendingAlarmLeadIdRef.current = alarmLeadParam;
    }
    if (sectionParam || alarmLeadParam) {
      params.delete('section');
      params.delete('alarmLead');
      params.delete('autoCall');
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    }
  }, [setActiveSection]);

  // Listen for Service Worker messages when notification is tapped while app is in background
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onSwMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; leadId?: string } | null;
      if (data?.type === 'POLICYGURUJI_OPEN_LEAD_ALARM') {
        setActiveSection('leads');
        if (data.leadId) {
          pendingAlarmLeadIdRef.current = data.leadId;
          const match = leads.find((l) => l.id === data.leadId || l.leadId === data.leadId);
          if (match) {
            setActiveAlertLeads((prev) => [match, ...prev.filter((p) => p.id !== match.id)]);
            startRepeatingAlarmRingtone();
            setIsRinging(true);
            pendingAlarmLeadIdRef.current = null;
          }
        }
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
  }, [leads, setActiveSection]);

  // Once leads finish loading from IndexedDB / Google Sheets, open any pending deep-linked alarm lead
  useEffect(() => {
    const pendingId = pendingAlarmLeadIdRef.current;
    if (!pendingId || leads.length === 0) return;
    const match = leads.find((l) => l.id === pendingId || l.leadId === pendingId);
    if (match) {
      pendingAlarmLeadIdRef.current = null;
      setActiveAlertLeads((prev) => [match, ...prev.filter((p) => p.id !== match.id)]);
      startRepeatingAlarmRingtone();
      setIsRinging(true);
    }
  }, [leads]);

  // Local 15-second foreground check
  useEffect(() => {
    const checkReminders = () => {
      const nowMs = Date.now();
      const newlyTriggered: LeadRecord[] = [];

      for (const lead of leads) {
        if (
          shouldTriggerFiveMinuteAlert(
            lead,
            nowMs,
            alertedKeysRef.current,
            snoozedUntilRef.current
          )
        ) {
          const slotKey = `${lead.id}_${lead.callbackTimestamp}`;
          alertedKeysRef.current.add(slotKey);
          newlyTriggered.push(lead);
        }
      }

      if (newlyTriggered.length > 0) {
        startRepeatingAlarmRingtone();
        setIsRinging(true);
        newlyTriggered.forEach((lead) => {
          triggerMobileNotification(lead).catch(() => {});
        });
        setActiveAlertLeads((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          return [...newlyTriggered.filter((l) => !existingIds.has(l.id)), ...prev];
        });
      }
    };

    checkReminders();
    const timer = window.setInterval(checkReminders, 15000);
    return () => window.clearInterval(timer);
  }, [leads]);

  // Stop alarm tone cleanly when all alerts are dismissed or component unmounts
  useEffect(() => {
    if (activeAlertLeads.length === 0) {
      stopRepeatingAlarmRingtone();
      setIsRinging(false);
    }
    return () => {
      stopRepeatingAlarmRingtone();
    };
  }, [activeAlertLeads.length]);

  if (activeAlertLeads.length === 0) return null;

  const currentLead = activeAlertLeads[0];
  const minsLeft = getMinutesUntilCallback(currentLead.callbackTimestamp);

  const silenceAlarm = () => {
    stopRepeatingAlarmRingtone();
    setIsRinging(false);
  };

  const dismissLead = (leadId: string) => {
    silenceAlarm();
    setActiveAlertLeads((prev) => prev.filter((l) => l.id !== leadId));
  };

  const handleSnooze5Min = (lead: LeadRecord) => {
    const slotKey = `${lead.id}_${lead.callbackTimestamp}`;
    alertedKeysRef.current.delete(slotKey);
    snoozedUntilRef.current[slotKey] = Date.now() + 5 * 60 * 1000;
    dismissLead(lead.id);
    pushToast('info', `${lead.customerName} चा रिमाइंडर 5 मिनिटांसाठी Snooze केला.`);
  };

  const handleCallLead = (lead: LeadRecord) => {
    silenceAlarm();
    const contact = lead.mobileNumber || lead.alternateMobile;
    const res = openCustomerDialer(contact);
    if (!res.ok) {
      pushToast('error', res.error || 'Invalid mobile number');
      return;
    }
    logCommunication({
      channel: 'Call',
      customerName: lead.customerName,
      mobileNumber: res.normalized?.display || contact,
      module: 'Lead Callback Alert',
      policyOrClaimId: lead.leadId,
    });
  };

  const handleWhatsAppCustomer = (lead: LeadRecord) => {
    silenceAlarm();
    const contact = lead.mobileNumber || lead.alternateMobile;
    openWhatsAppComposer({
      customerName: lead.customerName,
      mobile: contact,
      moduleLabel: 'Lead Callback Alert',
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

  const handleWhatsAppSelf = (lead: LeadRecord) => {
    silenceAlarm();
    const msg = buildSelfWhatsAppReminderText(lead);
    const res = openCustomerWhatsApp(businessProfile.phone, msg);
    if (!res.ok) {
      pushToast('error', res.error || 'Business WhatsApp number is not configured.');
    }
  };

  const handleMarkDone = (lead: LeadRecord) => {
    dismissLead(lead.id);
    const remHeader = mappings.leads?.columnMap?.reminderStatus || 'Reminder Status';
    if (mappings.leads?.enabled && lead.sheetRowNumber > 0) {
      requestRowUpdate({
        module: 'leads',
        rowNumber: lead.sheetRowNumber,
        recordLabel: `${lead.customerName} (${lead.leadId})`,
        originalRow: lead.rawRow,
        updatesByExactHeader: { [remHeader]: 'Completed' },
        title: 'Mark Callback Reminder Completed',
        description: `Update Reminder Status to "Completed" for ${lead.customerName} in your Leads Google Sheet.`,
        confirmLabel: 'Confirm & Mark Completed',
      });
    }
  };

  return (
    <div className="fixed inset-x-3 bottom-20 lg:bottom-6 lg:left-auto lg:right-6 lg:w-[430px] z-[75] no-print">
      <div className="rounded-2xl bg-white border-2 border-[#059669] shadow-2xl overflow-hidden">
        {/* Alert Header */}
        <div className="px-4 py-3 bg-gradient-to-r from-[#064E3B] to-[#059669] text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BellRing className={`w-5 h-5 text-emerald-200 shrink-0 ${isRinging ? 'animate-bounce' : ''}`} />
            <div className="min-w-0">
              <div className="font-display font-bold text-sm truncate">
                {minsLeft !== null && minsLeft > 0
                  ? `${minsLeft} मिनिटांत कॉल अलार्म!`
                  : 'कॉल करण्याची वेळ झाली आहे!'}
              </div>
              <div className="text-[11px] text-emerald-100 tabular-nums">
                {currentLead.callbackDate ? formatIndianDate(currentLead.callbackDate) : 'Today'} ·{' '}
                {formatCallbackTime12h(currentLead.callbackTime)}
                {activeAlertLeads.length > 1 ? ` · +${activeAlertLeads.length - 1} more` : ''}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {isRinging && (
              <button
                type="button"
                onClick={silenceAlarm}
                className="h-8 px-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#0A0F0D] text-[11px] font-bold inline-flex items-center gap-1"
                title="Stop alarm ringtone"
              >
                <VolumeX className="w-3.5 h-3.5" />
                <span>Stop</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => dismissLead(currentLead.id)}
              className="w-8 h-8 rounded-lg hover:bg-white/15 flex items-center justify-center shrink-0"
              aria-label="Dismiss reminder"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Alert Body */}
        <div className="p-4 space-y-3">
          <div>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setActiveSection('leads')}
                className="font-display font-bold text-base text-[#0A0F0D] hover:text-[#059669] text-left truncate"
              >
                {currentLead.customerName}
              </button>
              <span className="text-xs font-bold text-[#064E3B] shrink-0">
                {currentLead.productCategory}
              </span>
            </div>
            <div className="text-xs text-neutral-600 font-mono tabular-nums mt-0.5">
              {currentLead.mobileNumber || 'No Mobile'} · Stage: {currentLead.stage}
            </div>
          </div>

          {currentLead.shortNotes && (
            <div className="rounded-xl bg-[#F6F9F7] border border-neutral-200 p-2.5 text-xs text-neutral-700 leading-relaxed max-h-24 overflow-y-auto">
              <span className="font-semibold text-[#064E3B]">Short Note: </span>
              {currentLead.shortNotes}
            </div>
          )}

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleCallLead(currentLead)}
              className="min-h-[42px] px-3 rounded-xl bg-[#064E3B] hover:bg-[#053F30] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              <Phone className="w-4 h-4" />
              <span>Call Customer</span>
            </button>
            <button
              type="button"
              onClick={() => handleWhatsAppCustomer(currentLead)}
              className="min-h-[42px] px-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              <Send className="w-4 h-4" />
              <span>WA Customer</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-100">
            <button
              type="button"
              onClick={() => handleWhatsAppSelf(currentLead)}
              className="h-9 px-2.5 rounded-lg bg-emerald-50 text-[#064E3B] hover:bg-emerald-100 text-[11px] font-bold inline-flex items-center gap-1"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Self WA Reminder</span>
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleSnooze5Min(currentLead)}
                className="h-9 px-2.5 rounded-lg border border-neutral-200 text-neutral-700 hover:bg-neutral-50 text-[11px] font-semibold inline-flex items-center gap-1"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Snooze 5m</span>
              </button>
              <button
                type="button"
                onClick={() => handleMarkDone(currentLead)}
                className="h-9 px-2.5 rounded-lg border border-emerald-200 bg-white text-[#064E3B] hover:bg-emerald-50 text-[11px] font-bold inline-flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Done</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
