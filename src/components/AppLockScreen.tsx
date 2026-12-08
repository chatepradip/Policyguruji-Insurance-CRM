import React, { useEffect, useRef, useState } from 'react';
import { Delete, Fingerprint, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { useAppLock } from '../context/AppLockContext';
import { useCRM } from '../context/CRMContext';
import { PolicyGurujiLogo } from './PolicyGurujiLogo';

export const AppLockScreen: React.FC = () => {
  const { config, isLocked, unlockWithBiometric, unlockWithPin } = useAppLock();
  const { businessProfile, user } = useCRM();

  const [mode, setMode] = useState<'fingerprint' | 'pin'>(
    config.biometricEnabled && config.credentialId ? 'fingerprint' : 'pin'
  );
  const [pin, setPin] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const autoPromptedRef = useRef(false);

  const hasFingerprint = Boolean(config.biometricEnabled && config.credentialId);

  useEffect(() => {
    if (!isLocked) {
      autoPromptedRef.current = false;
      setPin('');
      setErrorMsg(null);
      return;
    }
    setMode(hasFingerprint ? 'fingerprint' : 'pin');
  }, [isLocked, hasFingerprint]);

  // Trigger native fingerprint prompt automatically once lock screen opens
  useEffect(() => {
    if (!isLocked || !hasFingerprint || mode !== 'fingerprint' || autoPromptedRef.current) return;
    autoPromptedRef.current = true;
    const timer = window.setTimeout(() => {
      handleFingerprintUnlock();
    }, 260);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLocked, hasFingerprint, mode]);

  // Cooldown countdown after repeated wrong PIN attempts
  useEffect(() => {
    if (!cooldownUntil) return;
    const tick = () => {
      const rem = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
      setCooldownLeft(rem);
      if (rem === 0) {
        setCooldownUntil(0);
        setFailedAttempts(0);
        setErrorMsg(null);
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [cooldownUntil]);

  if (!isLocked) return null;

  const handleFingerprintUnlock = async () => {
    if (verifying) return;
    setVerifying(true);
    setErrorMsg(null);
    const res = await unlockWithBiometric();
    setVerifying(false);
    if (!res.ok) {
      setErrorMsg(res.error);
    }
  };

  const handleDigitPress = async (digit: string) => {
    if (verifying || cooldownLeft > 0) return;
    const next = (pin + digit).slice(0, 4);
    setPin(next);
    setErrorMsg(null);

    if (next.length === 4) {
      setVerifying(true);
      const ok = await unlockWithPin(next);
      setVerifying(false);
      if (!ok) {
        const attempts = failedAttempts + 1;
        setFailedAttempts(attempts);
        setPin('');
        if (attempts >= 5) {
          setCooldownUntil(Date.now() + 15_000);
          setErrorMsg('5 वेळा चुकीचा PIN टाकला गेला. 15 सेकंद थांबा किंवा फिंगरप्रिंट वापरा.');
        } else {
          setErrorMsg(`चुकीचा PIN (${attempts}/5). कृपया पुन्हा प्रयत्न करा.`);
        }
      }
    }
  };

  const handleBackspace = () => {
    if (verifying) return;
    setPin((prev) => prev.slice(0, -1));
    setErrorMsg(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="PolicyGuruji App Security Lock"
      className="fixed inset-0 z-[100] bg-gradient-to-br from-[#064E3B] via-[#04523E] to-[#0A0F0D] text-white flex flex-col items-center justify-center p-5 select-none"
    >
      <div className="w-full max-w-sm rounded-3xl bg-white text-[#0A0F0D] shadow-2xl border border-emerald-200/40 overflow-hidden">
        {/* Top Brand & Lock Header */}
        <div className="px-6 pt-6 pb-5 bg-gradient-to-b from-[#F4FAF7] to-white border-b border-neutral-100 flex flex-col items-center text-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#064E3B] text-emerald-300 flex items-center justify-center shadow-md shadow-emerald-900/20">
            <Lock className="w-6 h-6" />
          </div>
          <PolicyGurujiLogo logoUrl={businessProfile.logoUrl} size="md" showTagline />
          <div className="space-y-0.5">
            <h1 className="font-display font-bold text-base text-[#0A0F0D]">
              PolicyGuruji Security Lock
            </h1>
            <p className="text-xs text-neutral-500">
              {user?.email ? `${user.email} · ` : ''}तुमचा CRM डेटा सुरक्षित आहे
            </p>
          </div>
        </div>

        {/* Body: Fingerprint Mode OR PIN Mode */}
        <div className="p-6 space-y-5">
          {mode === 'fingerprint' && hasFingerprint ? (
            <div className="flex flex-col items-center text-center space-y-4 py-2">
              <button
                type="button"
                onClick={handleFingerprintUnlock}
                disabled={verifying}
                className={`w-24 h-24 rounded-full flex items-center justify-center transition-all shadow-lg ${
                  verifying
                    ? 'bg-emerald-100 text-[#059669] scale-95 animate-pulse ring-4 ring-emerald-300'
                    : 'bg-[#064E3B] text-white hover:bg-[#053F30] active:scale-95 ring-4 ring-emerald-100'
                }`}
                aria-label="Unlock with Fingerprint"
              >
                <Fingerprint className="w-12 h-12" />
              </button>

              <div className="space-y-1">
                <div className="font-display font-bold text-sm text-[#0A0F0D]">
                  {verifying
                    ? 'फिंगरप्रिंट तपासत आहे...'
                    : 'फिंगरप्रिंटने अनलॉक करा (Touch Sensor)'}
                </div>
                <p className="text-xs text-neutral-500">
                  बायोमेट्रिक सेन्सरवर बोट ठेवा किंवा खालील बटणावर टॅप करा
                </p>
              </div>

              {errorMsg && (
                <div className="w-full rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 font-medium">
                  {errorMsg}
                </div>
              )}

              <div className="w-full pt-2 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={handleFingerprintUnlock}
                  disabled={verifying}
                  className="w-full h-11 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Fingerprint className="w-4 h-4" />
                  <span>{verifying ? 'Verifying...' : 'Scan Fingerprint'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('pin');
                    setErrorMsg(null);
                  }}
                  className="w-full h-10 rounded-xl border border-neutral-200 text-neutral-700 hover:bg-neutral-50 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>4-अंकी Backup PIN वापरा (Use PIN)</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="text-center space-y-1">
                <div className="font-display font-bold text-sm text-[#0A0F0D]">
                  4-अंकी Security PIN टाका
                </div>
                <p className="text-xs text-neutral-500">Enter your 4-digit PolicyGuruji PIN</p>
              </div>

              {/* 4 PIN Dots */}
              <div className="flex items-center justify-center gap-3.5 py-1">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className={`w-4 h-4 rounded-full border-2 transition-all ${
                      pin.length > idx
                        ? 'bg-[#064E3B] border-[#064E3B] scale-110'
                        : 'bg-neutral-100 border-neutral-300'
                    }`}
                  />
                ))}
              </div>

              {errorMsg && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 font-medium text-center">
                  {errorMsg}
                  {cooldownLeft > 0 ? ` (${cooldownLeft}s)` : ''}
                </div>
              )}

              {/* Touch-Friendly Numeric Keypad */}
              <div className="grid grid-cols-3 gap-2.5 max-w-[260px] mx-auto">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    disabled={cooldownLeft > 0 || verifying}
                    onClick={() => handleDigitPress(d)}
                    className="h-13 rounded-2xl bg-[#F6F9F7] hover:bg-emerald-50 active:bg-emerald-100 border border-neutral-200 font-display text-xl font-bold text-[#0A0F0D] tabular-nums transition-colors disabled:opacity-40"
                  >
                    {d}
                  </button>
                ))}
                {hasFingerprint ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('fingerprint');
                      setErrorMsg(null);
                      setTimeout(() => handleFingerprintUnlock(), 120);
                    }}
                    className="h-13 rounded-2xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#064E3B] flex items-center justify-center"
                    aria-label="Switch to Fingerprint"
                    title="फिंगरप्रिंट वापरा"
                  >
                    <Fingerprint className="w-6 h-6" />
                  </button>
                ) : (
                  <div />
                )}
                <button
                  type="button"
                  disabled={cooldownLeft > 0 || verifying}
                  onClick={() => handleDigitPress('0')}
                  className="h-13 rounded-2xl bg-[#F6F9F7] hover:bg-emerald-50 active:bg-emerald-100 border border-neutral-200 font-display text-xl font-bold text-[#0A0F0D] tabular-nums transition-colors disabled:opacity-40"
                >
                  0
                </button>
                <button
                  type="button"
                  disabled={pin.length === 0 || verifying}
                  onClick={handleBackspace}
                  className="h-13 rounded-2xl bg-neutral-100 hover:bg-neutral-200 border border-neutral-200 text-neutral-700 flex items-center justify-center disabled:opacity-40"
                  aria-label="Backspace"
                >
                  <Delete className="w-5 h-5" />
                </button>
              </div>
            </div>
          )}

          <div className="pt-1 flex items-center justify-center gap-1.5 text-[11px] text-neutral-400">
            <ShieldCheck className="w-3.5 h-3.5 text-[#059669]" />
            <span>Device-level Biometric & Encrypted PIN Protection</span>
          </div>
        </div>
      </div>
    </div>
  );
};
