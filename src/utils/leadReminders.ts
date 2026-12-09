import { LeadRecord } from '../types/crm';
import { formatIndianDate } from './formatters';

/**
 * Formats 24-hour "HH:mm" into readable 12-hour "hh:mm AM/PM"
 */
export function formatCallbackTime12h(timeStr?: string | null): string {
  const raw = String(timeStr ?? '').trim();
  if (!raw) return '—';
  if (/am|pm/i.test(raw)) return raw.toUpperCase();
  const m = raw.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return raw;
  let h = Number(m[1]);
  const mins = m[2];
  const mer = h >= 12 ? 'PM' : 'AM';
  if (h === 0) h = 12;
  else if (h > 12) h -= 12;
  return `${String(h).padStart(2, '0')}:${mins} ${mer}`;
}

/**
 * Signed minutes until scheduled callback (e.g., 5 = 5 mins remaining, -2 = 2 mins past).
 */
export function getMinutesUntilCallback(
  callbackTimestamp: number | null,
  nowMs: number = Date.now()
): number | null {
  if (callbackTimestamp === null) return null;
  return Math.ceil((callbackTimestamp - nowMs) / 60000);
}

/**
 * Determines whether a lead should fire its 5-minute-before callback reminder now.
 */
export function shouldTriggerFiveMinuteAlert(
  lead: LeadRecord,
  nowMs: number,
  alertedKeys: Set<string>,
  snoozedUntilMap: Record<string, number>
): boolean {
  if (lead.stage === 'Converted (Won)' || lead.stage === 'Lost / Dropped') return false;
  if (lead.reminderStatus.toLowerCase() === 'completed') return false;
  if (lead.callbackTimestamp === null) return false;

  const slotKey = `${lead.id}_${lead.callbackTimestamp}`;
  if (alertedKeys.has(slotKey)) return false;

  const snoozedUntil = snoozedUntilMap[slotKey];
  if (snoozedUntil && nowMs < snoozedUntil) return false;

  const diffMs = lead.callbackTimestamp - nowMs;
  const diffMins = diffMs / 60000;
  // Trigger from 5 minutes before up to 30 minutes past scheduled callback time
  return diffMins <= 5 && diffMins >= -30;
}

/**
 * Plays an urgent alarm-clock style double-ring tone + strong vibration on Android.
 */
export function playAlarmRingPulse(): void {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([400, 150, 400, 150, 600]);
    }
  } catch {
    // ignore unsupported vibration
  }

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const startAt = ctx.currentTime;
    // Urgent alarm-clock style repeating notes (A5 -> C#6 -> E6 -> A5 -> C#6 -> E6)
    const pattern = [
      { freq: 880, offset: 0.0, dur: 0.14 },
      { freq: 1108.73, offset: 0.16, dur: 0.14 },
      { freq: 1318.51, offset: 0.32, dur: 0.22 },
      { freq: 880, offset: 0.68, dur: 0.14 },
      { freq: 1108.73, offset: 0.84, dur: 0.14 },
      { freq: 1318.51, offset: 1.0, dur: 0.28 },
    ];

    pattern.forEach(({ freq, offset, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, startAt + offset);
      gain.gain.setValueAtTime(0.001, startAt + offset);
      gain.gain.exponentialRampToValueAtTime(0.35, startAt + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, startAt + offset + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startAt + offset);
      osc.stop(startAt + offset + dur + 0.02);
    });

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1600);
  } catch {
    // Autoplay policy may block audio until first user gesture
  }
}

let activeAlarmTimer: number | null = null;
let activeAlarmStopTimeout: number | null = null;

/**
 * Starts a repeating alarm ringtone (rings every 2.8 seconds up to 60 seconds)
 * until stopRepeatingAlarmRingtone() is called.
 */
export function startRepeatingAlarmRingtone(): void {
  stopRepeatingAlarmRingtone();
  playAlarmRingPulse();
  activeAlarmTimer = window.setInterval(() => {
    playAlarmRingPulse();
  }, 2800);
  // Safety auto-stop after 60 seconds so it never drains battery infinitely
  activeAlarmStopTimeout = window.setTimeout(() => {
    stopRepeatingAlarmRingtone();
  }, 60_000);
}

/**
 * Immediately silences any active repeating alarm ringtone and vibration.
 */
export function stopRepeatingAlarmRingtone(): void {
  if (activeAlarmTimer !== null) {
    window.clearInterval(activeAlarmTimer);
    activeAlarmTimer = null;
  }
  if (activeAlarmStopTimeout !== null) {
    window.clearTimeout(activeAlarmStopTimeout);
    activeAlarmStopTimeout = null;
  }
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(0);
    }
  } catch {
    // ignore
  }
}

/**
 * Plays a clear 3-note chime via Web Audio API and vibrates Android devices.
 */
export function playReminderChime(): void {
  playAlarmRingPulse();
}

/**
 * Requests browser / Android PWA notification permission cleanly.
 */
export async function requestLeadNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

/**
 * Dispatches a native OS / Android PWA Notification when permission is granted.
 */
export async function triggerMobileNotification(lead: LeadRecord): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const title = `5 मिनिटांत कॉल: ${lead.customerName} (${lead.productCategory})`;
  const body = `वेळ: ${formatCallbackTime12h(lead.callbackTime)} · मोबाईल: ${
    lead.mobileNumber || 'N/A'
  }${lead.shortNotes ? `\nनोट: ${lead.shortNotes.slice(0, 100)}` : ''}`;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: `lead_cb_${lead.id}_${lead.callbackTimestamp}`,
          requireInteraction: true,
        });
        return;
      }
    }
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag: `lead_cb_${lead.id}_${lead.callbackTimestamp}`,
    });
  } catch {
    // Fallback handled by in-app alert banner + chime
  }
}

/**
 * Generates and downloads an .ics calendar event with a built-in -5 minute phone alarm.
 * Works natively on Android Google Calendar & iOS even when the browser/PWA is completely closed.
 */
export function downloadCallbackCalendarInvite(lead: LeadRecord): boolean {
  if (!lead.callbackTimestamp) return false;

  const start = new Date(lead.callbackTimestamp);
  const end = new Date(lead.callbackTimestamp + 15 * 60 * 1000);

  const toIcsUtc = (d: Date) =>
    d
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}Z$/, 'Z');

  const escapeIcs = (s: string) =>
    s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

  const summary = `Call ${lead.customerName} — ${lead.productCategory} (PolicyGuruji)`;
  const desc = [
    `Lead ID: ${lead.leadId}`,
    `Customer: ${lead.customerName}`,
    `Mobile: ${lead.mobileNumber || 'N/A'}`,
    `Product: ${lead.productCategory}`,
    `Stage: ${lead.stage}`,
    lead.shortNotes ? `Short Notes: ${lead.shortNotes}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PolicyGuruji Insurance CRM//Lead Callback//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${lead.leadId}-${lead.callbackTimestamp}@policyguruji.com`,
    `DTSTAMP:${toIcsUtc(new Date())}`,
    `DTSTART:${toIcsUtc(start)}`,
    `DTEND:${toIcsUtc(end)}`,
    `SUMMARY:${escapeIcs(summary)}`,
    `DESCRIPTION:${escapeIcs(desc)}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT5M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcs(`5 mins before call: ${lead.customerName} (${lead.mobileNumber})`)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `PolicyGuruji_Call_${lead.customerName.replace(/[^a-zA-Z0-9]/g, '_')}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return true;
}

/**
 * Formats a clean Marathi + English WhatsApp reminder message to send to yourself or team.
 */
export function buildSelfWhatsAppReminderText(lead: LeadRecord): string {
  const dateDisplay = lead.callbackDate ? formatIndianDate(lead.callbackDate) : 'Today';
  const timeDisplay = formatCallbackTime12h(lead.callbackTime);
  return [
    `🔔 *PolicyGuruji Lead Call Reminder (5 Min Alert)*`,
    ``,
    `👤 *ग्राहक:* ${lead.customerName}`,
    `📱 *मोबाईल:* ${lead.mobileNumber || 'N/A'}`,
    `🛡️ *प्रॉडक्ट:* ${lead.productCategory}`,
    `📌 *स्टेज:* ${lead.stage}`,
    `⏰ *कॉल वेळ:* ${dateDisplay} · ${timeDisplay}`,
    lead.shortNotes ? `📝 *शॉर्ट नोट:* ${lead.shortNotes}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Ready-to-use Google Apps Script for 100% automated background 5-minute alerts
 * (Email + optional WhatsApp Cloud API / WATI webhook) directly from the Leads Google Sheet.
 */
export function generateAppsScriptAutoReminderCode(ownerPhone = '917588191875'): string {
  return `/**
 * PolicyGuruji CRM — Automatic 5-Minute Lead Callback Reminder (Google Apps Script)
 * Setup: Open your "PolicyGuruji - Lead Management CRM" Google Sheet ->
 * Extensions -> Apps Script -> Paste this code -> Triggers -> Add Trigger:
 * Function: checkLeadCallbacksEvery5Min | Time-driven | Every 5 minutes.
 */
function checkLeadCallbacksEvery5Min() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Leads');
  if (!sheet) return;
  var data = sheet.getDataRange().getValues();
  if (data.length < 2) return;

  var headers = data[0];
  var col = function(name) { return headers.indexOf(name); };
  var now = new Date().getTime();

  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    var stage = String(row[col('Lead Stage')] || '');
    var remStatus = String(row[col('Reminder Status')] || '');
    if (stage === 'Converted (Won)' || stage === 'Lost / Dropped' || remStatus === 'Alerted' || remStatus === 'Completed') {
      continue;
    }

    var cbDate = row[col('Callback Date')];
    var cbTime = row[col('Callback Time')];
    if (!cbDate || !cbTime) continue;

    var dStr = (cbDate instanceof Date)
      ? Utilities.formatDate(cbDate, Session.getScriptTimeZone(), 'yyyy-MM-dd')
      : String(cbDate).trim();
    var tStr = (cbTime instanceof Date)
      ? Utilities.formatDate(cbTime, Session.getScriptTimeZone(), 'HH:mm')
      : String(cbTime).trim();

    var target = new Date(dStr + 'T' + tStr + ':00');
    var minsLeft = (target.getTime() - now) / 60000;

    if (minsLeft <= 6 && minsLeft >= -5) {
      var name = row[col('Customer Name')];
      var mobile = row[col('Mobile Number')];
      var product = row[col('Product Category')];
      var notes = row[col('Short Communication Notes')];

      var msg = '🔔 PolicyGuruji Call Reminder (5 Min): ' + name +
        ' (' + mobile + ') | ' + product + ' | Time: ' + tStr +
        (notes ? ' | Note: ' + notes : '');

      // 1) Automatic Email Notification to your Google account (works instantly, free)
      MailApp.sendEmail(Session.getActiveUser().getEmail(), '5-Min Call Alert: ' + name, msg);

      // 2) Direct Meta WhatsApp Cloud API Call (paste your Phone Number ID & Permanent Token in Script Properties)
      var props = PropertiesService.getScriptProperties();
      var waToken = props.getProperty('WHATSAPP_ACCESS_TOKEN');
      var phoneId = props.getProperty('WHATSAPP_PHONE_NUMBER_ID');
      if (waToken && phoneId) {
        UrlFetchApp.fetch('https://graph.facebook.com/v21.0/' + phoneId + '/messages', {
          method: 'post',
          contentType: 'application/json',
          headers: { Authorization: 'Bearer ' + waToken },
          payload: JSON.stringify({
            messaging_product: 'whatsapp',
            to: '${ownerPhone}',
            type: 'text',
            text: { body: msg }
          })
        });
      }

      sheet.getRange(i + 1, col('Reminder Status') + 1).setValue('Alerted');
    }
  }
}`;
}
