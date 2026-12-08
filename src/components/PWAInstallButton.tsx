import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-lg bg-[#064E3B] text-white font-medium hover:bg-[#053e2f] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 ${
          compact ? 'h-9 px-3 text-xs' : 'h-10 px-4 text-sm'
        }`}
      >
        <Download className="w-4 h-4" />
        <span>Install App</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-[#064E3B] font-medium hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'h-9 px-2.5 text-xs' : 'h-10 px-3.5 text-sm'
        }`}
      >
        <Smartphone className="w-4 h-4" />
        <span>{compact ? 'Install' : 'Install Android App'}</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 border border-neutral-200 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-[#0A0F0D]">
                  Install PolicyGuruji CRM on {isIOS ? 'iPhone / iPad' : 'Android'}
                </h3>
                <p className="mt-1 text-sm text-neutral-600">
                  Run PolicyGuruji directly from your home screen with full-screen navigation and instant dialer access.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-2 rounded-lg text-neutral-500 hover:bg-neutral-100"
                aria-label="Close install guide"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-sm text-neutral-700 list-decimal pl-5">
                <li>Open PolicyGuruji CRM in Safari.</li>
                <li>Tap the <strong>Share</strong> icon in the bottom toolbar.</li>
                <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                <li>Tap <strong>Add</strong> to pin the PolicyGuruji icon.</li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2.5 text-sm text-neutral-700 list-decimal pl-5">
                <li>Open this CRM URL in <strong>Google Chrome</strong> on your Android phone.</li>
                <li>Tap the <strong>three-dot menu (⋮)</strong> in the top-right corner of Chrome.</li>
                <li>Select <strong>Add to Home screen</strong> or <strong>Install app</strong>.</li>
                <li>Confirm <strong>Install</strong> to launch PolicyGuruji like a native Android app.</li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full h-11 rounded-xl bg-[#064E3B] text-white text-sm font-semibold hover:bg-[#053e2f] transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-[#0A0F0D] px-3.5 py-2 text-xs font-medium text-white shadow-lg border border-amber-500/40">
      <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
      <span>Offline Mode — Showing cached records. Sync resumes when online.</span>
    </div>
  );
};
