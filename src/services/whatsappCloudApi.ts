import { getFirebaseIdToken } from './googleAuth';

export interface WhatsAppCloudStatus {
  configured: boolean;
  apiVersion: string;
  ownerPhoneConfigured: boolean;
  ownerPhoneMasked: string;
  callbackTemplateName: string;
  callbackTemplateLang: string;
}

export interface WhatsAppCloudSendResponse {
  ok: boolean;
  messageId?: string;
  to?: string;
  modeUsed?: 'text' | 'template';
  error?: string;
}

export async function fetchWhatsAppCloudStatus(): Promise<WhatsAppCloudStatus> {
  try {
    const res = await fetch('/api/whatsapp/status');
    if (!res.ok) {
      return {
        configured: false,
        apiVersion: 'v21.0',
        ownerPhoneConfigured: false,
        ownerPhoneMasked: 'Not set',
        callbackTemplateName: '',
        callbackTemplateLang: 'en_US',
      };
    }
    return (await res.json()) as WhatsAppCloudStatus;
  } catch {
    return {
      configured: false,
      apiVersion: 'v21.0',
      ownerPhoneConfigured: false,
      ownerPhoneMasked: 'Not set',
      callbackTemplateName: '',
      callbackTemplateLang: 'en_US',
    };
  }
}

export async function sendViaWhatsAppCloudApi(params: {
  to?: string;
  toOwner?: boolean;
  mode?: 'text' | 'template' | 'auto';
  message?: string;
  templateName?: string;
  templateLang?: string;
  templateParams?: string[];
}): Promise<WhatsAppCloudSendResponse> {
  const idToken = await getFirebaseIdToken();
  if (!idToken) {
    return {
      ok: false,
      error: 'Please sign in with Google before sending messages via WhatsApp Cloud API.',
    };
  }

  try {
    const res = await fetch('/api/whatsapp/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(params),
    });
    const data = (await res.json().catch(() => ({}))) as WhatsAppCloudSendResponse;
    if (!res.ok) {
      return {
        ok: false,
        error: data.error || `WhatsApp Cloud API request failed (${res.status})`,
      };
    }
    return data;
  } catch {
    return {
      ok: false,
      error: 'Network error while contacting PolicyGuruji WhatsApp Cloud API server.',
    };
  }
}

export async function sendTestWhatsAppCloudMessage(
  mode: 'template' | 'text' = 'template',
  to?: string
): Promise<WhatsAppCloudSendResponse> {
  const idToken = await getFirebaseIdToken();
  if (!idToken) {
    return {
      ok: false,
      error: 'Please sign in with Google to run a WhatsApp Cloud API test.',
    };
  }

  try {
    const res = await fetch('/api/whatsapp/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ mode, to }),
    });
    const data = (await res.json().catch(() => ({}))) as WhatsAppCloudSendResponse;
    if (!res.ok) {
      return {
        ok: false,
        error: data.error || `Test message failed (${res.status})`,
      };
    }
    return data;
  } catch {
    return {
      ok: false,
      error: 'Network error while sending test message.',
    };
  }
}
