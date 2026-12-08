import React, { useState } from 'react';
import {
  CheckCircle2,
  Fingerprint,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { useAppLock } from '../context/AppLockContext';
import { useCRM } from '../context/CRMContext';
import { AutoLockMode } from '../services/biometricLock';

export const FingerprintSecurityCard: React.FC = () => {
  const {
    config,
    biometricSupported,
    biometricReason,
    checkingSupport,
    setupFingerprintLock,
    setupPinOnlyLock,
    enrollFingerprintOnExistingLock,
    updateAutoLockMode,
    disableLock,
    lockNow,
  } = useAppLock();
  const { user, pushToast, addAuditLog } = useCRM();

  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [autoLockMode, setAutoLockMode] = useState<AutoLockMode>(config.autoLockMode || 'immediate');
  const [disablePin, setDisablePin] = useState('');
  const [showDisableConfirm, setShowDisableConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);

  const userLabel = user?.email || user?.displayName || 'PolicyGuruji Advisor';

  const handleEnableFingerprint = async () => {
    setInlineError(null);
    if (!/^\d{4}$/.test(pin)) {
      setInlineError('आधी 4 अंकी Backup PIN टाका (उदा. 1234).');
      return;
    }
    if (pin !== confirmPin) {
      setInlineError('दोन्ही 4-अंकी PIN जुळत नाहीत. कृपया पुन्हा तपासा.');
      return;
    }
    setBusy(true);
    const res = await setupFingerprintLock({ pin, userLabel, autoLockMode });
    setBusy(false);

    if (res.ok) {
      setPin('');
      setConfirmPin('');
      addAuditLog({
        action: 'Enabled Fingerprint & PIN App Lock',
        module: 'security',
        recordId: userLabel,
        oldValue: 'Unlocked',
        newValue: `Fingerprint + PIN (${autoLockMode})`,
      });
      pushToast('success', 'फिंगरप्रिंट सिक्युरिटी लॉक यशस्वीरित्या सुरू झाले!');
    } else {
      setInlineError(res.error);
    }
  };

  const handleEnablePinOnly = async () => {
    setInlineError(null);
    if (!/^\d{4}$/.test(pin)) {
      setInlineError('कृपया 4 अंकी PIN टाका.');
      return;
    }
    if (pin !== confirmPin) {
      setInlineError('दोन्ही 4-अंकी PIN जुळत नाहीत.');
      return;
    }
    setBusy(true);
    const res = await setupPinOnlyLock({ pin, autoLockMode });
    setBusy(false);

    if (res.ok) {
      setPin('');
      setConfirmPin('');
      addAuditLog({
        action: 'Enabled 4-Digit PIN App Lock',
        module: 'security',
        recordId: userLabel,
        oldValue: 'Unlocked',
        newValue: `PIN Lock (${autoLockMode})`,
      });
      pushToast('success', '4-अंकी सिक्युरिटी PIN लॉक सुरू झाले!');
    } else {
      setInlineError(res.error);
    }
  };

  const handleAddFingerprintToExisting = async () => {
    setInlineError(null);
    setBusy(true);
    const res = await enrollFingerprintOnExistingLock(userLabel);
    setBusy(false);
    if (res.ok) {
      addAuditLog({
        action: 'Registered Device Fingerprint',
        module: 'security',
        recordId: userLabel,
        oldValue: 'PIN Only',
        newValue: 'Fingerprint + PIN',
      });
      pushToast('success', 'तुमचे फिंगरप्रिंट यशस्वीरित्या जोडले गेले!');
    } else {
      setInlineError(res.error);
    }
  };

  const handleDisableLock = async (e: React.FormEvent) => {
    e.preventDefault();
    setInlineError(null);
    setBusy(true);
    const res = await disableLock(disablePin);
    setBusy(false);
    if (res.ok) {
      setDisablePin('');
      setShowDisableConfirm(false);
      addAuditLog({
        action: 'Disabled App Security Lock',
        module: 'security',
        recordId: userLabel,
        oldValue: 'Enabled',
        newValue: 'Disabled',
      });
      pushToast('info', 'अॅप सिक्युरिटी लॉक बंद केले आहे.');
    } else {
      setInlineError(res.error);
    }
  };

  return (
    <div className="space-y-5">
      {/* Hero Status Banner */}
      <div className="rounded-2xl bg-gradient-to-br from-[#064E3B] via-[#055B44] to-[#0A0F0D] text-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
            <Fingerprint className="w-6 h-6 text-emerald-300" />
          </div>
          <div>
            <div className="text-xs font-semibold text-emerald-200 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              <span>App Security · फिंगरप्रिंट आणि पिन लॉक</span>
            </div>
            <h2 className="font-display text-lg sm:text-xl font-bold mt-0.5">
              {config.enabled
                ? config.biometricEnabled
                  ? 'Fingerprint + PIN Lock Active'
                  : '4-Digit PIN Lock Active'
                : 'Protect PolicyGuruji with Fingerprint Lock'}
            </h2>
            <p className="text-xs text-emerald-100/85 mt-1 max-w-xl">
              तुमचा सर्व पॉलिसी, ग्राहक आणि KYC डेटा सुरक्षित ठेवण्यासाठी फिंगरप्रिंट (Biometric) + 4-अंकी Backup PIN लॉक चालू करा. तुम्ही स्वतः Sign Out करेपर्यंत Google Account लॉगिन राहील.
            </p>
          </div>
        </div>

        {config.enabled && (
          <button
            type="button"
            onClick={lockNow}
            className="h-10 px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-[#0A0F0D] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Lock className="w-4 h-4" />
            <span>Lock App Now</span>
          </button>
        )}
      </div>

      {/* Hardware Availability Strip */}
      <div
        className={`rounded-2xl border p-4 flex items-start gap-3 text-xs ${
          biometricSupported
            ? 'bg-emerald-50/70 border-emerald-200 text-[#064E3B]'
            : 'bg-amber-50/80 border-amber-200 text-amber-900'
        }`}
      >
        {biometricSupported ? (
          <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
        ) : (
          <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        )}
        <div>
          <div className="font-bold">
            {checkingSupport
              ? 'डिव्हाइसचा फिंगरप्रिंट सेन्सर तपासत आहे...'
              : biometricSupported
              ? 'या डिव्हाइसवर फिंगरप्रिंट / बायोमेट्रिक सेन्सर उपलब्ध आहे (Ready)'
              : 'बायोमेट्रिक सेन्सर माहिती'}
          </div>
          {!checkingSupport && !biometricSupported && biometricReason && (
            <p className="mt-0.5 leading-relaxed">{biometricReason}</p>
          )}
          {biometricSupported && (
            <p className="mt-0.5 text-emerald-900/80">
              तुमच्या फोनवरील Android Fingerprint / Face Unlock किंवा लॅपटॉपवरील Touch ID / Windows Hello ने थेट अनलॉक करता येईल.
            </p>
          )}
        </div>
      </div>

      {inlineError && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-semibold text-red-700">
          {inlineError}
        </div>
      )}

      {/* Active Lock Management OR Setup Form */}
      {config.enabled ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Auto-Lock Timing & Fingerprint Enrollment */}
          <div className="rounded-2xl bg-white border border-neutral-200 p-5 space-y-4">
            <h3 className="font-display font-bold text-sm text-[#0A0F0D]">
              Auto-Lock Settings (ऑटो-लॉक वेळ)
            </h3>

            <div className="space-y-2">
              {(
                [
                  { id: 'immediate', label: 'प्रत्येक वेळी अॅप उघडताना (Immediate on App Open)' },
                  { id: '1', label: '1 मिनिटानंतर बॅकग्राउंडमधून परत आल्यावर (After 1 min)' },
                  { id: '5', label: '5 मिनिटांनंतर बॅकग्राउंडमधून परत आल्यावर (After 5 min)' },
                  { id: 'manual', label: 'फक्त मॅन्युअल लॉक बटणाने (Manual Lock Only)' },
                ] as Array<{ id: AutoLockMode; label: string }>
              ).map((opt) => (
                <label
                  key={opt.id}
                  className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer text-xs font-semibold transition-colors ${
                    config.autoLockMode === opt.id
                      ? 'bg-emerald-50 border-[#059669] text-[#064E3B]'
                      : 'bg-[#F8FAF9] border-neutral-200 text-neutral-700 hover:border-emerald-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="autoLockMode"
                    checked={config.autoLockMode === opt.id}
                    onChange={() => {
                      updateAutoLockMode(opt.id);
                      pushToast('success', 'ऑटो-लॉक सेटिंग अपडेट झाले.');
                    }}
                    className="accent-[#059669]"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>

            {!config.biometricEnabled && biometricSupported && (
              <button
                type="button"
                disabled={busy}
                onClick={handleAddFingerprintToExisting}
                className="w-full h-11 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Fingerprint className="w-4 h-4" />
                <span>{busy ? 'Registering...' : 'Add Fingerprint Unlock (फिंगरप्रिंट जोडा)'}</span>
              </button>
            )}
          </div>

          {/* Lock Actions & Disable */}
          <div className="rounded-2xl bg-white border border-neutral-200 p-5 space-y-4">
            <h3 className="font-display font-bold text-sm text-[#0A0F0D]">
              Security Status & Controls
            </h3>

            <div className="rounded-xl bg-[#F6F9F7] border border-neutral-200 p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-neutral-600">Fingerprint Biometric</span>
                <span
                  className={`font-bold ${
                    config.biometricEnabled ? 'text-[#059669]' : 'text-neutral-500'
                  }`}
                >
                  {config.biometricEnabled ? 'Active (Enabled)' : 'Not Registered'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-neutral-600">4-Digit Backup PIN</span>
                <span className="font-bold text-[#059669]">Encrypted & Active</span>
              </div>
              {config.enrolledAt && (
                <div className="flex items-center justify-between">
                  <span className="text-neutral-600">Activated On</span>
                  <span className="font-mono text-[#0A0F0D]">
                    {new Date(config.enrolledAt).toLocaleDateString('en-IN')}
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={lockNow}
                className="flex-1 h-10 px-4 rounded-xl bg-[#064E3B] hover:bg-[#053F30] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Test Lock Screen</span>
              </button>

              {!showDisableConfirm && (
                <button
                  type="button"
                  onClick={() => {
                    setShowDisableConfirm(true);
                    setInlineError(null);
                  }}
                  className="h-10 px-4 rounded-xl border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Disable Lock</span>
                </button>
              )}
            </div>

            {showDisableConfirm && (
              <form
                onSubmit={handleDisableLock}
                className="rounded-xl bg-red-50/70 border border-red-200 p-3.5 space-y-3"
              >
                <div className="text-xs font-bold text-red-800">
                  लॉक बंद करण्यासाठी तुमचा 4-अंकी PIN टाका:
                </div>
                <div className="flex gap-2">
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={disablePin}
                    onChange={(e) => setDisablePin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="4-digit PIN"
                    className="flex-1 h-10 px-3 rounded-xl border border-red-300 bg-white text-sm font-mono tracking-widest"
                  />
                  <button
                    type="submit"
                    disabled={busy || disablePin.length !== 4}
                    className="h-10 px-4 rounded-xl bg-red-600 text-white text-xs font-bold disabled:opacity-50"
                  >
                    Turn Off
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDisableConfirm(false);
                      setDisablePin('');
                    }}
                    className="h-10 px-3 rounded-xl border border-neutral-300 bg-white text-xs font-semibold text-neutral-700"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-neutral-200 p-5 sm:p-6 space-y-5">
          <div>
            <h3 className="font-display font-bold text-base text-[#0A0F0D]">
              Setup Fingerprint & 4-Digit Backup PIN (सेटअप करा)
            </h3>
            <p className="text-xs text-neutral-600 mt-0.5">
              आधी 4 अंकी Backup PIN सेट करा (कधी फिंगरप्रिंट चालले नाही तर अनलॉक करण्यासाठी उपयोगी पडतो), त्यानंतर फिंगरप्रिंट नोंदणी करा.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                4-Digit Backup PIN *
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                className="w-full h-11 px-3.5 rounded-xl border border-neutral-300 text-base font-mono tracking-[0.4em] focus:outline-none focus:border-[#059669]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Confirm 4-Digit PIN *
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                className="w-full h-11 px-3.5 rounded-xl border border-neutral-300 text-base font-mono tracking-[0.4em] focus:outline-none focus:border-[#059669]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Auto-Lock Timing
              </label>
              <select
                value={autoLockMode}
                onChange={(e) => setAutoLockMode(e.target.value as AutoLockMode)}
                className="w-full h-11 px-3 rounded-xl border border-neutral-300 bg-white text-xs font-semibold text-[#0A0F0D]"
              >
                <option value="immediate">Immediate on App Open</option>
                <option value="1">After 1 minute idle</option>
                <option value="5">After 5 minutes idle</option>
                <option value="manual">Manual Lock Button Only</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={busy || !biometricSupported}
              onClick={handleEnableFingerprint}
              className="h-11 px-5 rounded-xl bg-[#064E3B] hover:bg-[#053F30] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 disabled:opacity-50"
            >
              <Fingerprint className="w-4 h-4 text-emerald-300" />
              <span>
                {busy ? 'Scanning Fingerprint...' : 'Enable Fingerprint + PIN Lock (फिंगरप्रिंट सुरू करा)'}
              </span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={handleEnablePinOnly}
              className="h-11 px-4 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-50 text-[#0A0F0D] text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50"
            >
              <KeyRound className="w-4 h-4 text-[#059669]" />
              <span>Enable 4-Digit PIN Only</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
