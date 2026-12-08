import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  AppLockConfig,
  authenticateDeviceBiometric,
  AutoLockMode,
  checkBiometricSupport,
  DEFAULT_APP_LOCK_CONFIG,
  hashPin,
  loadAppLockConfig,
  registerDeviceBiometric,
  saveAppLockConfig,
  verifyPin,
} from '../services/biometricLock';

interface AppLockContextValue {
  config: AppLockConfig;
  isLocked: boolean;
  biometricSupported: boolean;
  biometricReason: string | null;
  checkingSupport: boolean;
  setupFingerprintLock: (params: {
    pin: string;
    userLabel: string;
    autoLockMode: AutoLockMode;
  }) => Promise<{ ok: true; biometricRegistered: boolean; note?: string } | { ok: false; error: string }>;
  setupPinOnlyLock: (params: {
    pin: string;
    autoLockMode: AutoLockMode;
  }) => Promise<{ ok: true } | { ok: false; error: string }>;
  enrollFingerprintOnExistingLock: (
    userLabel: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  updateAutoLockMode: (mode: AutoLockMode) => void;
  disableLock: (pinToVerify?: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  lockNow: () => void;
  unlockWithBiometric: () => Promise<{ ok: true } | { ok: false; error: string }>;
  unlockWithPin: (pin: string) => Promise<boolean>;
}

const AppLockContext = createContext<AppLockContextValue | null>(null);

export const AppLockProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [config, setConfig] = useState<AppLockConfig>(() => loadAppLockConfig());
  const [isLocked, setIsLocked] = useState<boolean>(() => {
    const initial = loadAppLockConfig();
    return initial.enabled && initial.autoLockMode !== 'manual';
  });
  const [biometricSupported, setBiometricSupported] = useState(false);
  const [biometricReason, setBiometricReason] = useState<string | null>(null);
  const [checkingSupport, setCheckingSupport] = useState(true);
  const hiddenAtRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    checkBiometricSupport().then((res) => {
      if (!active) return;
      setBiometricSupported(res.supported);
      setBiometricReason(res.reason || null);
      setCheckingSupport(false);
    });
    return () => {
      active = false;
    };
  }, []);

  // Auto-lock when app goes to background and returns after configured threshold
  useEffect(() => {
    if (!config.enabled || config.autoLockMode === 'manual') return;

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now();
      } else if (document.visibilityState === 'visible') {
        const hiddenAt = hiddenAtRef.current;
        hiddenAtRef.current = null;
        if (!hiddenAt) return;
        const elapsedMs = Date.now() - hiddenAt;
        if (config.autoLockMode === 'immediate' && elapsedMs > 1500) {
          setIsLocked(true);
        } else if (config.autoLockMode === '1' && elapsedMs >= 60 * 1000) {
          setIsLocked(true);
        } else if (config.autoLockMode === '5' && elapsedMs >= 5 * 60 * 1000) {
          setIsLocked(true);
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [config.enabled, config.autoLockMode]);

  const persist = useCallback((next: AppLockConfig) => {
    setConfig(next);
    saveAppLockConfig(next);
  }, []);

  const setupFingerprintLock: AppLockContextValue['setupFingerprintLock'] = useCallback(
    async ({ pin, userLabel, autoLockMode }) => {
      if (!/^\d{4}$/.test(pin)) {
        return { ok: false, error: 'कृपया 4 अंकी Backup PIN टाका (फक्त अंक).' };
      }
      const { hash, salt } = await hashPin(pin);
      const bio = await registerDeviceBiometric(userLabel);

      if (bio.ok) {
        const next: AppLockConfig = {
          enabled: true,
          biometricEnabled: true,
          credentialId: bio.credentialId,
          pinHash: hash,
          pinSalt: salt,
          autoLockMode,
          enrolledAt: new Date().toISOString(),
        };
        persist(next);
        setIsLocked(false);
        return { ok: true, biometricRegistered: true };
      }

      // If hardware/iframe blocked WebAuthn, still allow graceful feedback without corrupting state
      return { ok: false, error: bio.error };
    },
    [persist]
  );

  const setupPinOnlyLock: AppLockContextValue['setupPinOnlyLock'] = useCallback(
    async ({ pin, autoLockMode }) => {
      if (!/^\d{4}$/.test(pin)) {
        return { ok: false, error: 'कृपया 4 अंकी PIN टाका (फक्त अंक).' };
      }
      const { hash, salt } = await hashPin(pin);
      const next: AppLockConfig = {
        enabled: true,
        biometricEnabled: false,
        credentialId: null,
        pinHash: hash,
        pinSalt: salt,
        autoLockMode,
        enrolledAt: new Date().toISOString(),
      };
      persist(next);
      setIsLocked(false);
      return { ok: true };
    },
    [persist]
  );

  const enrollFingerprintOnExistingLock = useCallback(
    async (userLabel: string): Promise<{ ok: true } | { ok: false; error: string }> => {
      if (!config.enabled) {
        return { ok: false, error: 'आधी App Lock सुरू करा.' };
      }
      const bio = await registerDeviceBiometric(userLabel);
      if (!bio.ok) return bio;
      const next: AppLockConfig = {
        ...config,
        biometricEnabled: true,
        credentialId: bio.credentialId,
        enrolledAt: new Date().toISOString(),
      };
      persist(next);
      return { ok: true };
    },
    [config, persist]
  );

  const updateAutoLockMode = useCallback(
    (autoLockMode: AutoLockMode) => {
      persist({ ...config, autoLockMode });
    },
    [config, persist]
  );

  const disableLock = useCallback(
    async (pinToVerify?: string): Promise<{ ok: true } | { ok: false; error: string }> => {
      if (config.enabled && config.pinHash) {
        if (!pinToVerify) {
          return { ok: false, error: 'लॉक बंद करण्यासाठी तुमचा 4-अंकी PIN टाका.' };
        }
        const ok = await verifyPin(pinToVerify, config);
        if (!ok) {
          return { ok: false, error: 'चुकीचा PIN. कृपया योग्य 4-अंकी PIN टाका.' };
        }
      }
      persist(DEFAULT_APP_LOCK_CONFIG);
      setIsLocked(false);
      return { ok: true };
    },
    [config, persist]
  );

  const lockNow = useCallback(() => {
    if (config.enabled) {
      setIsLocked(true);
    }
  }, [config.enabled]);

  const unlockWithBiometric = useCallback(async (): Promise<
    { ok: true } | { ok: false; error: string }
  > => {
    if (!config.biometricEnabled || !config.credentialId) {
      return { ok: false, error: 'फिंगरप्रिंट सेट केलेले नाही. कृपया PIN वापरा.' };
    }
    const res = await authenticateDeviceBiometric(config.credentialId);
    if (res.ok) {
      setIsLocked(false);
      return { ok: true };
    }
    return res;
  }, [config.biometricEnabled, config.credentialId]);

  const unlockWithPin = useCallback(
    async (pin: string): Promise<boolean> => {
      const ok = await verifyPin(pin, config);
      if (ok) {
        setIsLocked(false);
      }
      return ok;
    },
    [config]
  );

  return (
    <AppLockContext.Provider
      value={{
        config,
        isLocked,
        biometricSupported,
        biometricReason,
        checkingSupport,
        setupFingerprintLock,
        setupPinOnlyLock,
        enrollFingerprintOnExistingLock,
        updateAutoLockMode,
        disableLock,
        lockNow,
        unlockWithBiometric,
        unlockWithPin,
      }}
    >
      {children}
    </AppLockContext.Provider>
  );
};

export function useAppLock(): AppLockContextValue {
  const ctx = useContext(AppLockContext);
  if (!ctx) throw new Error('useAppLock must be used within AppLockProvider');
  return ctx;
}
