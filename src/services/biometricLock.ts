export type AutoLockMode = 'immediate' | '1' | '5' | 'manual';

export interface AppLockConfig {
  enabled: boolean;
  biometricEnabled: boolean;
  credentialId: string | null;
  pinHash: string | null;
  pinSalt: string | null;
  autoLockMode: AutoLockMode;
  enrolledAt: string | null;
}

const LOCK_STORAGE_KEY = 'pg_crm_app_lock_v1';

export const DEFAULT_APP_LOCK_CONFIG: AppLockConfig = {
  enabled: false,
  biometricEnabled: false,
  credentialId: null,
  pinHash: null,
  pinSalt: null,
  autoLockMode: 'immediate',
  enrolledAt: null,
};

export function loadAppLockConfig(): AppLockConfig {
  try {
    const raw = localStorage.getItem(LOCK_STORAGE_KEY);
    if (!raw) return DEFAULT_APP_LOCK_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AppLockConfig>;
    return {
      ...DEFAULT_APP_LOCK_CONFIG,
      ...parsed,
    };
  } catch {
    return DEFAULT_APP_LOCK_CONFIG;
  }
}

export function saveAppLockConfig(config: AppLockConfig): void {
  try {
    localStorage.setItem(LOCK_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota issues
  }
}

function bufferToBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBuffer(base64Url: string): ArrayBuffer {
  const pad = '='.repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + pad).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes.buffer;
}

export async function hashPin(pin: string, existingSalt?: string): Promise<{ hash: string; salt: string }> {
  const salt =
    existingSalt ||
    bufferToBase64Url(crypto.getRandomValues(new Uint8Array(16)).buffer);
  const data = new TextEncoder().encode(`${salt}:${pin}:policyguruji_lock_v1`);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', data);
    return { hash: bufferToBase64Url(digest), salt };
  }
  // Safe fallback for non-secure dev origins without SubtleCrypto
  let h = 2166136261;
  for (let i = 0; i < data.length; i += 1) {
    h ^= data[i];
    h = Math.imul(h, 16777619);
  }
  return { hash: `fnv_${(h >>> 0).toString(16)}`, salt };
}

export async function verifyPin(pin: string, config: AppLockConfig): Promise<boolean> {
  if (!config.pinHash || !config.pinSalt) return false;
  const { hash } = await hashPin(pin, config.pinSalt);
  return hash === config.pinHash;
}

export async function checkBiometricSupport(): Promise<{
  supported: boolean;
  reason?: string;
}> {
  if (typeof window === 'undefined') {
    return { supported: false, reason: 'Browser environment unavailable.' };
  }
  if (!window.isSecureContext) {
    return {
      supported: false,
      reason: 'Fingerprint lock requires HTTPS (secure context).',
    };
  }
  if (!('PublicKeyCredential' in window) || !navigator.credentials) {
    return {
      supported: false,
      reason: 'This browser does not support WebAuthn Fingerprint / Biometric authentication.',
    };
  }
  try {
    const available = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    if (!available) {
      return {
        supported: false,
        reason: 'या डिव्हाइसवर फिंगरप्रिंट / बायोमेट्रिक सेन्सर उपलब्ध किंवा सेट केलेला नाही.',
      };
    }
    return { supported: true };
  } catch {
    return {
      supported: false,
      reason: 'Unable to check device biometric hardware availability.',
    };
  }
}

export async function registerDeviceBiometric(
  userLabel: string
): Promise<{ ok: true; credentialId: string } | { ok: false; error: string }> {
  const support = await checkBiometricSupport();
  if (!support.supported) {
    return { ok: false, error: support.reason || 'Biometric hardware not supported.' };
  }

  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const userId = crypto.getRandomValues(new Uint8Array(16));

    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: {
          name: 'PolicyGuruji CRM',
        },
        user: {
          id: userId,
          name: userLabel || 'policyguruji-user',
          displayName: userLabel || 'PolicyGuruji User',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 }, // ES256
          { type: 'public-key', alg: -257 }, // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;

    if (!credential) {
      return { ok: false, error: 'फिंगरप्रिंट नोंदणी रद्द झाली. कृपया पुन्हा प्रयत्न करा.' };
    }

    return {
      ok: true,
      credentialId: bufferToBase64Url(credential.rawId),
    };
  } catch (err) {
    const name = err instanceof DOMException ? err.name : '';
    if (name === 'NotAllowedError') {
      return {
        ok: false,
        error:
          'फिंगरप्रिंट परवानगी रद्द झाली किंवा ब्राउझर प्रीव्ह्यूमध्ये ब्लॉक झाली आहे. तुम्ही Backup PIN वापरून किंवा फुल-स्क्रीन ॲपमध्ये फिंगरप्रिंट सुरू करू शकता.',
      };
    }
    if (name === 'SecurityError') {
      return {
        ok: false,
        error:
          'हा प्रीव्ह्यू फ्रेम बायोमेट्रिकला परवानगी देत नाही — थेट ब्राउझर टॅब / मोबाइल ॲपमध्ये उघडल्यावर फिंगरप्रिंट त्वरित चालेल. सध्या 4-अंकी पिन लॉक वापरता येईल.',
      };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Fingerprint registration failed.',
    };
  }
}

export async function authenticateDeviceBiometric(
  credentialId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!('PublicKeyCredential' in window) || !navigator.credentials) {
    return { ok: false, error: 'Biometric authentication is not available in this browser.' };
  }
  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [
          {
            type: 'public-key',
            id: base64UrlToBuffer(credentialId),
            transports: ['internal'],
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    });
    if (!assertion) {
      return { ok: false, error: 'फिंगरप्रिंट पडताळणी रद्द झाली.' };
    }
    return { ok: true };
  } catch (err) {
    const name = err instanceof DOMException ? err.name : '';
    if (name === 'NotAllowedError') {
      return { ok: false, error: 'फिंगरप्रिंट पडताळणी रद्द झाली. पुन्हा प्रयत्न करा किंवा PIN वापरा.' };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Biometric verification failed. Please use PIN.',
    };
  }
}
