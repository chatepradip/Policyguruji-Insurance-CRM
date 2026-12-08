import React, { useEffect, useRef, useState } from 'react';
import { BellRing, Check, CheckCircle2, Clock, Cloud, Loader2, Phone, Send, X } from 'lucide-react';
import { useCRM } from '../context/CRMContext';
import { LeadRecord } from '../types/crm';
import {
  buildSelfWhatsAppReminderText,
  formatCallbackTime12h,
  getMinutesUntilCallback,
  playReminderChime,
  shouldTriggerFiveMinuteAlert,
  triggerMobileNotification,
} from '../utils/leadReminders';
import { openCustomerDialer, openCustomerWhatsApp } from '../utils/communication';
import {
  fetchWhatsAppCloudStatus,
  sendViaWhatsAppCloudApi,
  WhatsAppCloudStatus,
} from '../services/whatsappCloudApi';
import { formatIndianDate } from '../utils/formatters';

/**
 * Global background watcher mounted at app root.
 * Checks all scheduled Lead callbacks every 15 seconds and triggers a 5-minute advance
 * mobile notification, audible chime + vibration, interactive Call/WhatsApp alert popup,
 * and automatic Meta WhatsApp Cloud API reminder to the owner when configured on the server.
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
  const [cloudStatus, setCloudStatus] = useState<WhatsAppCloudStatus | null>(null);
  const [cloudSentIds, setCloudSentIds] = useState<Record<string, 'sending' | 'sent' | 'error'>>({});
  const [sendingCustomerCloud, setSendingCustomerCloud] = useState(false);

  const alertedKeysRef = useRef<Set<string>>(new Set());
  const snoozedUntilRef = useRef<Record<string, number>>({});

  // Check if Meta WhatsApp Cloud API secrets are configured on server
  useEffect(() => {
    fetchWhatsAppCloudStatus().then(setCloudStatus).catch(() => {});
  }, []);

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
        playReminderChime();
        newlyTriggered.forEach((lead) => {
          triggerMobileNotification(lead).catch(() => {});

          // Automatic 5-minute advance WhatsApp Cloud API reminder to owner's WhatsApp!
          if (cloudStatus?.configured && isSignedIn) {
            setCloudSentIds((prev) => ({ ...prev, [lead.id]: 'sending' }));
            sendViaWhatsAppCloudApi({
              toOwner: true,
              mode: 'auto',
              message: buildSelfWhatsAppReminderText(lead),
              templateParams: [
                lead.customerName,
                lead.productCategory,
                formatCallbackTime12h(lead.callbackTime),
                lead.mobileNumber || 'N/A',
              ],
            })
              .then((res) => {
                if (res.ok) {
                  setCloudSentIds((prev) => ({ ...prev, [lead.id]: 'sent' }));
                  pushToast(
                    'success',
                    `${lead.customerName} चा 5-मिनिट WhatsApp Cloud API रिमाइंडर तुमच्या WhatsApp वर पाठवला!`
                  );
                } else {
                  setCloudSentIds((prev) => ({ ...prev, [lead.id]: 'error' }));
                }
              })
              .catch(() => {
                setCloudSentIds((prev) => ({ ...prev, [lead.id]: 'error' }));
              });
          }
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
  }, [leads, cloudStatus?.configured, isSignedIn, pushToast]);

  if (activeAlertLeads.length === 0) return null;

  const currentLead = activeAlertLeads[0];
  const minsLeft = getMinutesUntilCallback(currentLead.callbackTimestamp);
  const autoCloudState = cloudSentIds[currentLead.id];

  const dismissLead = (leadId: string) => {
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

  const handleDirectCloudSendToCustomer = async (lead: LeadRecord) => {
    const contact = lead.mobileNumber || lead.alternateMobile;
    if (!contact) return;
    setSendingCustomerCloud(true);
    const msg = `नमस्कार ${lead.customerName} जी, PolicyGuruji Insurance कडून नमस्कार.\n\n${lead.productCategory} संदर्भात आपला ठरलेला कॉल ${formatCallbackTime12h(lead.callbackTime)} वाजता आहे. काही बदल असल्यास येथे कळवा किंवा +91 7588191875 वर संपर्क साधा.`;
    const res = await sendViaWhatsAppCloudApi({
      to: contact,
      mode: 'auto',
      message: msg,
      templateParams: [
        lead.customerName,
        lead.productCategory,
        lead.callbackDate ? formatIndianDate(lead.callbackDate) : 'Today',
        formatCallbackTime12h(lead.callbackTime),
      ],
    });
    setSendingCustomerCloud(false);
    if (res.ok) {
      logCommunication({
        channel: 'WhatsApp',
        customerName: lead.customerName,
        mobileNumber: contact,
        module: 'Lead Callback (Cloud API)',
        policyOrClaimId: lead.leadId,
        templateTitle: `Cloud API (${res.modeUsed})`,
        messagePreview: msg.slice(0, 140),
      });
      pushToast('success', `${lead.customerName} यांना WhatsApp Cloud API द्वारे रिमाइंडर पाठवला!`);
    } else {
      pushToast('error', res.error || 'Cloud API send failed');
    }
  };

  const handleWhatsAppSelf = (lead: LeadRecord) => {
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
            <BellRing className="w-5 h-5 text-emerald-200 shrink-0" />
            <div className="min-w-0">
              <div className="font-display font-bold text-sm truncate">
                {minsLeft !== null && minsLeft > 0
                  ? `${minsLeft} मिनिटांत कॉल रिमाइंडर!`
                  : 'कॉल करण्याची वेळ झाली आहे!'}
              </div>
              <div className="text-[11px] text-emerald-100 tabular-nums">
                {currentLead.callbackDate ? formatIndianDate(currentLead.callbackDate) : 'Today'} ·{' '}
                {formatCallbackTime12h(currentLead.callbackTime)}
                {activeAlertLeads.length > 1 ? ` · +${activeAlertLeads.length - 1} more` : ''}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => dismissLead(currentLead.id)}
            className="w-8 h-8 rounded-lg hover:bg-white/15 flex items-center justify-center shrink-0"
            aria-label="Dismiss reminder"
          >
            <X className="w-4 h-4" />
          </button>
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

          {autoCloudState && (
            <div
              className={`rounded-xl px-3 py-2 text-xs font-semibold flex items-center gap-2 ${
                autoCloudState === 'sent'
                  ? 'bg-emerald-50 text-[#064E3B] border border-emerald-200'
                  : autoCloudState === 'sending'
                  ? 'bg-neutral-50 text-neutral-700 border border-neutral-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              {autoCloudState === 'sending' && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
              {autoCloudState === 'sent' && <CheckCircle2 className="w-3.5 h-3.5 text-[#059669] shrink-0" />}
              {autoCloudState === 'error' && <Cloud className="w-3.5 h-3.5 shrink-0" />}
              <span>
                {autoCloudState === 'sent'
                  ? 'Auto WhatsApp Cloud API रिमाइंडर तुमच्या नंबरवर पाठवला!'
                  : autoCloudState === 'sending'
                  ? 'WhatsApp Cloud API रिमाइंडर पाठवत आहे...'
                  : 'Cloud API auto-alert failed — खालील Self WA बटन वापरा.'}
              </span>
            </div>
          )}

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
            {cloudStatus?.configured ? (
              <button
                type="button"
                disabled={sendingCustomerCloud}
                onClick={() => handleDirectCloudSendToCustomer(currentLead)}
                className="min-h-[42px] px-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                {sendingCustomerCloud ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Cloud className="w-4 h-4" />
                )}
                <span>Cloud API Send</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleWhatsAppCustomer(currentLead)}
                className="min-h-[42px] px-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Send className="w-4 h-4" />
                <span>WA Customer</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-100">
            <button
              type="button"
              onClick={() =>
                cloudStatus?.configured
                  ? handleWhatsAppCustomer(currentLead)
                  : handleWhatsAppSelf(currentLead)
              }
              className="h-9 px-2.5 rounded-lg bg-emerald-50 text-[#064E3B] hover:bg-emerald-100 text-[11px] font-bold inline-flex items-center gap-1"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{cloudStatus?.configured ? 'Edit & Open WA' : 'Self WA Reminder'}</span>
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
