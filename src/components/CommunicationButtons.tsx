import React from 'react';
import { Phone } from 'lucide-react';
import { MessageTemplateId } from '../types/crm';
import {
  normalizeIndianMobileNumber,
  openCustomerDialer,
  WhatsAppVariables,
} from '../utils/communication';
import { useCRM } from '../context/CRMContext';

export const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 32 32" fill="currentColor" className={className} aria-hidden="true">
    <path d="M16.01 2.67C8.65 2.67 2.67 8.64 2.67 16c0 2.35.62 4.65 1.79 6.67L2.56 29.33l6.83-1.79A13.28 13.28 0 0 0 16.01 29.33c7.36 0 13.33-5.97 13.33-13.33S23.37 2.67 16.01 2.67zm0 24.4c-2.06 0-4.08-.56-5.84-1.61l-.42-.25-4.05 1.06 1.08-3.95-.27-.43a11.01 11.01 0 0 1-1.69-5.89c0-6.11 4.97-11.08 11.19-11.08 2.96 0 5.75 1.15 7.84 3.25a11.03 11.03 0 0 1 3.25 7.83c0 6.11-4.97 11.07-11.09 11.07zm6.08-8.29c-.33-.17-1.97-.97-2.27-1.08-.31-.11-.53-.17-.75.17-.22.33-.86 1.08-1.06 1.3-.19.22-.39.25-.72.08-.33-.17-1.4-.52-2.67-1.65-.99-.88-1.66-1.97-1.85-2.3-.19-.33-.02-.51.15-.68.15-.15.33-.39.5-.58.17-.19.22-.33.33-.55.11-.22.06-.42-.03-.58-.08-.17-.75-1.8-1.03-2.47-.27-.65-.55-.56-.75-.57h-.64c-.22 0-.58.08-.89.42-.31.33-1.17 1.14-1.17 2.78s1.2 3.22 1.36 3.44c.17.22 2.35 3.6 5.7 5.04.8.34 1.42.55 1.9.7.8.25 1.53.22 2.1.13.64-.1 1.97-.81 2.25-1.58.28-.78.28-1.44.19-1.58-.08-.14-.3-.22-.64-.39z" />
  </svg>
);

interface CommunicationButtonsProps {
  customerName: string;
  mobile?: string | null;
  fallbackMobile?: string | null;
  moduleLabel: string;
  defaultTemplateId?: MessageTemplateId;
  variables?: WhatsAppVariables;
  policyOrClaimId?: string;
  size?: 'sm' | 'md' | 'lg';
  fullWidthOnMobile?: boolean;
  uniformWidth?: boolean;
}

/**
 * Mandatory Reusable One-Click Call & WhatsApp Action Pair.
 * Always visibly displayed beside customer mobile numbers across ALL CRM modules — never hidden in menus.
 */
export const CommunicationButtons: React.FC<CommunicationButtonsProps> = ({
  customerName,
  mobile,
  fallbackMobile,
  moduleLabel,
  defaultTemplateId,
  variables,
  policyOrClaimId,
  size = 'sm',
  fullWidthOnMobile = false,
  uniformWidth = false,
}) => {
  const { openWhatsAppComposer, logCommunication, pushToast } = useCRM();

  // Resolve primary -> fallback automatically (e.g., Customer Mobile -> Phone; Proposer Mobile -> Customer Phone)
  const primaryNorm = normalizeIndianMobileNumber(mobile);
  const fallbackNorm = normalizeIndianMobileNumber(fallbackMobile);
  const activeNorm = primaryNorm.valid ? primaryNorm : fallbackNorm.valid ? fallbackNorm : primaryNorm;
  const rawUsed = primaryNorm.valid ? mobile || '' : fallbackNorm.valid ? fallbackMobile || '' : mobile || fallbackMobile || '';
  const isValid = activeNorm.valid;

  const handleCall = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isValid) {
      pushToast('error', activeNorm.error || 'No valid Indian mobile number available for this customer.');
      return;
    }
    const res = openCustomerDialer(rawUsed);
    if (!res.ok) {
      pushToast('error', res.error || 'Could not open dialer.');
      return;
    }
    logCommunication({
      channel: 'Call',
      customerName: customerName || 'Customer',
      mobileNumber: activeNorm.display,
      module: moduleLabel,
      policyOrClaimId,
    });
  };

  const handleWhatsApp = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isValid) {
      pushToast('error', activeNorm.error || 'No valid Indian mobile number available for WhatsApp.');
      return;
    }
    openWhatsAppComposer({
      customerName: customerName || 'Customer',
      mobile: rawUsed,
      moduleLabel,
      defaultTemplateId,
      policyOrClaimId,
      variables: {
        CustomerName: customerName,
        MobileNumber: activeNorm.display,
        ...variables,
      },
    });
  };

  const btnSizing =
    size === 'lg'
      ? 'h-12 px-5 text-sm rounded-xl gap-2'
      : size === 'md'
      ? 'h-10 px-3.5 text-xs rounded-xl gap-1.5'
      : 'h-9 px-3 text-xs rounded-lg gap-1.5';

  const callWidthCls = uniformWidth && size === 'sm' ? 'w-[70px] px-0' : '';
  const waWidthCls = uniformWidth && size === 'sm' ? 'w-[102px] px-0' : '';

  return (
    <div
      className={`inline-flex items-center gap-1.5 shrink-0 ${
        fullWidthOnMobile ? 'w-full sm:w-auto grid grid-cols-2 sm:inline-flex' : ''
      }`}
    >
      <button
        type="button"
        onClick={handleCall}
        disabled={!isValid}
        title={isValid ? `Call ${activeNorm.display}` : activeNorm.error || 'Mobile number missing'}
        className={`inline-flex items-center justify-center font-semibold transition-all whitespace-nowrap shrink-0 active:scale-[0.97] ${btnSizing} ${callWidthCls} ${
          isValid
            ? 'bg-[#064E3B] text-white hover:bg-[#043b2c] shadow-xs cursor-pointer'
            : 'bg-neutral-100 text-neutral-400 border border-neutral-200 cursor-not-allowed'
        }`}
      >
        <Phone className={size === 'lg' ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
        <span>{size === 'lg' ? 'Call Customer' : 'Call'}</span>
      </button>

      <button
        type="button"
        onClick={handleWhatsApp}
        disabled={!isValid}
        title={isValid ? `WhatsApp ${activeNorm.display}` : activeNorm.error || 'Mobile number missing'}
        className={`inline-flex items-center justify-center font-semibold transition-all whitespace-nowrap shrink-0 active:scale-[0.97] ${btnSizing} ${waWidthCls} ${
          isValid
            ? 'bg-[#16A34A] text-white hover:bg-[#15803D] shadow-xs cursor-pointer'
            : 'bg-neutral-100 text-neutral-400 border border-neutral-200 cursor-not-allowed'
        }`}
      >
        <WhatsAppIcon className={size === 'lg' ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
        <span>{size === 'lg' ? 'WhatsApp Customer' : 'WhatsApp'}</span>
      </button>
    </div>
  );
};
