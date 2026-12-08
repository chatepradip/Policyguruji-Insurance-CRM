import React, { useEffect, useState } from 'react';
import { PolicyGurujiLogo } from './PolicyGurujiLogo';

interface SplashScreenProps {
  logoUrl?: string;
  onComplete: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ logoUrl, onComplete }) => {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeTimer = setTimeout(() => setFading(true), 1200);
    const doneTimer = setTimeout(() => onComplete(), 1600);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, [onComplete]);

  return (
    <div
      onClick={onComplete}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-gradient-to-br from-[#064E3B] via-[#043d2e] to-[#0A0F0D] text-white transition-opacity duration-300 cursor-pointer px-6 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center text-center space-y-5">
        <PolicyGurujiLogo logoUrl={logoUrl} size="lg" inverted />
        <div className="space-y-1">
          <p className="text-xs sm:text-sm font-medium text-emerald-100/85">
            Smart Insurance CRM · Live Google Sheets Workspace
          </p>
        </div>
        <div className="w-40 h-1 rounded-full bg-white/15 overflow-hidden mt-2">
          <div className="h-full bg-emerald-400 rounded-full w-2/3" />
        </div>
      </div>
    </div>
  );
};
