import React, { useState } from 'react';

export const DEFAULT_BRAND_EMBLEM =
  '/assets/aistudio/a_clean_flat_graphic_logo_on_a_light_gray_very_pal-1_7ec8d07d.png';

interface PolicyGurujiLogoProps {
  logoUrl?: string;
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  inverted?: boolean;
}

export const PolicyGurujiLogo: React.FC<PolicyGurujiLogoProps> = ({
  logoUrl,
  size = 'md',
  inverted = false,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const src = logoUrl?.trim() || DEFAULT_BRAND_EMBLEM;

  // Render the complete official PolicyGuruji logo asset faithfully without altering its design
  const frameClass =
    size === 'lg'
      ? 'h-32 sm:h-36 w-56 sm:w-64 rounded-2xl'
      : size === 'sm'
      ? 'h-9 sm:h-10 w-[86px] sm:w-[104px] rounded-lg'
      : 'h-11 w-[124px] rounded-xl';

  if (imgFailed) {
    return (
      <div className="flex items-center gap-2 min-w-0 shrink-0">
        <div
          className={`font-display font-bold tracking-tight whitespace-nowrap ${
            size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-base' : 'text-lg'
          } ${inverted ? 'text-white' : 'text-[#0A0F0D]'}`}
        >
          Policy<span className={inverted ? 'text-emerald-300' : 'text-[#059669]'}>Guruji</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center min-w-0 shrink-0">
      <div
        className={`${frameClass} bg-[#EAEAEA] border ${
          inverted ? 'border-white/25 shadow-lg' : 'border-neutral-200/80'
        } flex items-center justify-center overflow-hidden shrink-0`}
      >
        <img
          src={src}
          alt="PolicyGuruji Insurance — Insurance Ki Sanjivani"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain scale-[1.12]"
        />
      </div>
    </div>
  );
};
