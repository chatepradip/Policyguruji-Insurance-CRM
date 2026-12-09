import { LeadRecord } from '../types/crm';
import { getFirebaseIdToken } from './googleAuth';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isBackgroundPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

async function fetchVapidPublicKey(): Promise<string | null> {
  try {
    const res = await fetch('/api/push/vapid-public-key', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; publicKey?: string };
    return data.ok && data.publicKey ? data.publicKey : null;
  } catch {
    return null;
  }
}

export interface BackgroundPushEnableResult {
  ok: boolean;
  permission: NotificationPermission | 'unsupported';
  backgroundActive: boolean;
  subscribedDevices?: number;
  error?: string;
}

/**
 * Requests Notification permission, creates/reuses a Web Push subscription on Android/Chrome PWA,
 * and registers it with the Hostinger server so 5-minute callback alarms fire even when the app is closed.
 */
export async function enableBackgroundPushAlarms(): Promise<BackgroundPushEnableResult> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      ok: false,
      permission: 'unsupported',
      backgroundActive: false,
      error: 'या ब्राउझरमध्ये नोटिफिकेशन सपोर्ट नाही. कृपया Chrome मधून ॲप ओपन करा.',
    };
  }

  let permission: NotificationPermission = Notification.permission;
  if (permission !== 'granted') {
    try {
      permission = await Notification.requestPermission();
    } catch {
      permission = Notification.permission;
    }
  }

  if (permission !== 'granted') {
    return {
      ok: false,
      permission,
      backgroundActive: false,
      error: 'ब्राउझर / मोबाईल सेटिंगमधून PolicyGuruji साठी Notifications Allow करा.',
    };
  }

  if (!isBackgroundPushSupported()) {
    return {
      ok: true,
      permission,
      backgroundActive: false,
      error: 'In-app alerts चालू झाले; Background Push साठी ॲप Chrome मधून Home Screen वर Install करा.',
    };
  }

  const publicKey = await fetchVapidPublicKey();
  if (!publicKey) {
    return {
      ok: true,
      permission,
      backgroundActive: false,
      error: 'Local alerts चालू झाले. Background Push सर्व्हर Hostinger वर लाईव्ह झाल्यावर आपोआप कनेक्ट होईल.',
    };
  }

  const idToken = await getFirebaseIdToken();
  if (!idToken) {
    return {
      ok: false,
      permission,
      backgroundActive: false,
      error: 'बॅकग्राउंड अलार्म चालू करण्यासाठी आधी Google Account ने Sign-In करा.',
    };
  }

  try {
    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();

    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    const res = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ subscription: subscription.toJSON() }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      subscribedDevices?: number;
      error?: string;
    };

    if (!res.ok || !data.ok) {
      return {
        ok: false,
        permission,
        backgroundActive: false,
        error: data.error || 'Background push registration failed.',
      };
    }

    return {
      ok: true,
      permission,
      backgroundActive: true,
      subscribedDevices: data.subscribedDevices ?? 1,
    };
  } catch (err) {
    return {
      ok: false,
      permission,
      backgroundActive: false,
      error:
        err instanceof Error
          ? err.message
          : 'Background push subscription तयार करताना अडचण आली.',
    };
  }
}

export interface BackgroundPushStatus {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
  subscribedDevices: number;
  scheduledAlarms: number;
}

export async function getBackgroundPushStatus(): Promise<BackgroundPushStatus> {
  const permission: NotificationPermission | 'unsupported' =
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported';

  if (!isBackgroundPushSupported() || permission !== 'granted') {
    return {
      supported: isBackgroundPushSupported(),
      permission,
      subscribed: false,
      subscribedDevices: 0,
      scheduledAlarms: 0,
    };
  }

  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const localSub = reg ? await reg.pushManager.getSubscription() : null;
    const idToken = await getFirebaseIdToken();
    if (!idToken) {
      return {
        supported: true,
        permission,
        subscribed: Boolean(localSub),
        subscribedDevices: localSub ? 1 : 0,
        scheduledAlarms: 0,
      };
    }

    const res = await fetch('/api/push/status', {
      headers: { Authorization: `Bearer ${idToken}` },
      cache: 'no-store',
    });
    if (!res.ok) {
      return {
        supported: true,
        permission,
        subscribed: Boolean(localSub),
        subscribedDevices: localSub ? 1 : 0,
        scheduledAlarms: 0,
      };
    }

    const data = (await res.json()) as {
      ok?: boolean;
      subscribedDevices?: number;
      scheduledAlarms?: number;
    };
    const devices = Number(data.subscribedDevices || 0);
    return {
      supported: true,
      permission,
      subscribed: Boolean(localSub) && devices > 0,
      subscribedDevices: devices,
      scheduledAlarms: Number(data.scheduledAlarms || 0),
    };
  } catch {
    return {
      supported: isBackgroundPushSupported(),
      permission,
      subscribed: false,
      subscribedDevices: 0,
      scheduledAlarms: 0,
    };
  }
}

/**
 * Syncs all upcoming scheduled Lead callbacks to the Hostinger background push scheduler.
 * Also silently re-registers an existing browser PushSubscription if the server restarted.
 */
export async function syncLeadAlarmsToServer(leads: LeadRecord[]): Promise<{
  ok: boolean;
  syncedCount: number;
  subscribedDevices: number;
}> {
  try {
    const idToken = await getFirebaseIdToken();
    if (!idToken) {
      return { ok: false, syncedCount: 0, subscribedDevices: 0 };
    }

    // If the browser already has a valid push subscription, quietly ensure server knows about it
    if (isBackgroundPushSupported() && Notification.permission === 'granted') {
      const reg = await navigator.serviceWorker.getRegistration();
      const existingSub = reg ? await reg.pushManager.getSubscription() : null;
      if (existingSub) {
        await fetch('/api/push/subscribe', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ subscription: existingSub.toJSON() }),
        }).catch(() => {});
      }
    }

    const now = Date.now();
    const upcoming = leads
      .filter(
        (l) =>
          l.stage !== 'Converted (Won)' &&
          l.stage !== 'Lost / Dropped' &&
          l.reminderStatus.toLowerCase() !== 'completed' &&
          l.callbackTimestamp !== null &&
          l.callbackTimestamp >= now - 30 * 60 * 1000
      )
      .map((l) => ({
        id: l.id,
        leadId: l.leadId,
        customerName: l.customerName,
        mobileNumber: l.mobileNumber || l.alternateMobile || '',
        productCategory: l.productCategory,
        callbackTime: l.callbackTime,
        callbackTimestamp: l.callbackTimestamp,
        shortNotes: l.shortNotes || '',
      }));

    const res = await fetch('/api/push/sync-alarms', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ alarms: upcoming }),
    });

    if (!res.ok) {
      return { ok: false, syncedCount: 0, subscribedDevices: 0 };
    }

    const data = (await res.json()) as {
      ok?: boolean;
      syncedCount?: number;
      subscribedDevices?: number;
    };

    return {
      ok: Boolean(data.ok),
      syncedCount: Number(data.syncedCount || 0),
      subscribedDevices: Number(data.subscribedDevices || 0),
    };
  } catch {
    return { ok: false, syncedCount: 0, subscribedDevices: 0 };
  }
}

/**
 * Triggers a real Web Push alarm from the Hostinger server (default 10 seconds later)
 * so the user can close the app / lock the phone and verify the alarm rings cleanly.
 */
export async function sendTestBackgroundAlarm(delaySeconds = 10): Promise<{
  ok: boolean;
  scheduledInSeconds?: number;
  error?: string;
}> {
  const idToken = await getFirebaseIdToken();
  if (!idToken) {
    return { ok: false, error: 'कृपया आधी Google Account ने Sign-In करा.' };
  }

  try {
    const res = await fetch('/api/push/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ delaySeconds }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      scheduledInSeconds?: number;
      error?: string;
    };

    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Test background alarm पाठवता आला नाही.' };
    }

    return { ok: true, scheduledInSeconds: data.scheduledInSeconds ?? delaySeconds };
  } catch {
    return {
      ok: false,
      error: 'Background Push सर्व्हर उपलब्ध नाही (Hostinger वर डिप्लॉय झाल्यावर हे काम करेल).',
    };
  }
}
