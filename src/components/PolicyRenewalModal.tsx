import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarCheck2,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  ExternalLink,
  FileSpreadsheet,
  HeartPulse,
  Loader2,
  RefreshCw,
  Shield,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useCRM } from '../context/CRMContext';
import { formatIndianDate, formatINR, normalizeUrl, parseIndianDate } from '../utils/formatters';
import { WhatsAppIcon } from './CommunicationButtons';

/* -------------------------------------------------------------------------- */
/*  Attractive, Responsive Renew Button (Motor / Health / Life / Renewals)    */
/* -------------------------------------------------------------------------- */

interface RenewPolicyButtonProps {
  onClick: () => void;
  size?: 'sm' | 'md';
  label?: string;
  fullWidth?: boolean;
  uniformWidth?: boolean;
}

export const RenewPolicyButton: React.FC<RenewPolicyButtonProps> = ({
  onClick,
  size = 'sm',
  label = 'Renew',
  fullWidth = false,
  uniformWidth = false,
}) => {
  const sizeCls =
    size === 'md'
      ? 'h-10 px-4 text-xs sm:text-sm rounded-xl'
      : uniformWidth
      ? 'h-9 w-[86px] text-xs rounded-lg justify-center'
      : 'h-9 px-3 text-xs rounded-lg';
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${sizeCls} ${
        fullWidth ? 'w-full justify-center' : ''
      } bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] hover:from-[#053F30] hover:to-[#047857] text-white font-semibold shadow-xs hover:shadow-sm active:scale-[0.97] transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer`}
      title="पॉलिसी रिन्यू करा आणि Google Sheet ऑटो-अपडेट करा"
    >
      <RefreshCw className={size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
      <span>{label}</span>
    </button>
  );
};

interface PaymentLinkButtonProps {
  url?: string | null;
  size?: 'sm' | 'md';
  label?: string;
  uniformWidth?: boolean;
}

export const PaymentLinkButton: React.FC<PaymentLinkButtonProps> = ({
  url,
  size = 'sm',
  label = 'Payment Link',
  uniformWidth = false,
}) => {
  const href = normalizeUrl(url);
  const sizeCls =
    size === 'md'
      ? 'h-10 px-4 text-xs sm:text-sm rounded-xl'
      : uniformWidth
      ? 'h-9 w-[128px] text-xs rounded-lg justify-center'
      : 'h-9 px-3 text-xs rounded-lg';

  if (!href) {
    return (
      <button
        type="button"
        disabled
        title="Google Sheet मधील 'Payment Link' कॉलममध्ये लिंक उपलब्ध नाही"
        className={`${sizeCls} bg-neutral-100 text-neutral-400 border border-neutral-200 font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-not-allowed`}
      >
        <CreditCard className={size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
        <span>{label}</span>
      </button>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      title={`Open Payment Link: ${href}`}
      className={`${sizeCls} bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold shadow-xs hover:shadow-sm active:scale-[0.97] transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer`}
    >
      <CreditCard className={size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
      <span>{label}</span>
      <ExternalLink className={size === 'md' ? 'w-3.5 h-3.5 opacity-85' : 'w-3 h-3 opacity-85'} />
    </a>
  );
};

/* -------------------------------------------------------------------------- */
/*  Date Helpers (Indian DD/MM/YYYY <-> HTML Date Input YYYY-MM-DD)           */
/* -------------------------------------------------------------------------- */

function dateToIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function isoToIndianDate(iso: string): string {
  const trimmed = iso.trim();
  const m = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return trimmed;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function parseToIso(raw?: string): string {
  const d = parseIndianDate(raw);
  return d ? dateToIso(d) : '';
}

function addToIso(
  baseIso: string,
  delta: { years?: number; months?: number; days?: number }
): string {
  const parsed = parseIndianDate(baseIso) || new Date();
  const next = new Date(
    parsed.getFullYear() + (delta.years || 0),
    parsed.getMonth() + (delta.months || 0),
    parsed.getDate() + (delta.days || 0)
  );
  return dateToIso(next);
}

function getLifeAdvanceFromFrequency(freq: string): {
  months?: number;
  years?: number;
  graceDays: number;
} {
  const lower = freq.toLowerCase();
  if (lower.includes('month')) return { months: 1, graceDays: 15 };
  if (lower.includes('quarter') || lower.includes('qtr')) return { months: 3, graceDays: 30 };
  if (lower.includes('half') || lower.includes('semi')) return { months: 6, graceDays: 30 };
  return { years: 1, graceDays: 30 };
}

/* -------------------------------------------------------------------------- */
/*  Quick Policy Type Presets (Preserves & Augments User's Existing Sheet)    */
/* -------------------------------------------------------------------------- */

const MOTOR_TYPE_PRESETS = [
  'Comprehensive',
  'Third Party',
  'Standalone OD',
  'Zero Dep',
  'Bundled (1+3)',
  'Bundled (1+5)',
];

const MOTOR_VERTICAL_PRESETS = ['Private Car', 'Two Wheeler', 'GCV', 'PCV', 'Misc-D'];

const HEALTH_TYPE_PRESETS = [
  'Family Floater',
  'Individual',
  'Super Top-Up',
  'Senior Citizen',
  'Critical Illness',
];

const LIFE_STATUS_PRESETS = ['PAID', 'NOT PAID', 'GRACE'];
const LIFE_FREQ_PRESETS = ['Yearly', 'Half-Yearly', 'Quarterly', 'Monthly'];
const LIFE_METHOD_PRESETS = ['Online', 'UPI', 'NACH / ECS', 'Cheque', 'Cash'];

const MOTOR_STANDARD_INSURERS = [
  'Acko General Insurance',
  'Bajaj Allianz General Insurance',
  'Cholamandalam MS General Insurance',
  'Future Generali India Insurance',
  'Go Digit General Insurance',
  'HDFC ERGO General Insurance',
  'ICICI Lombard General Insurance',
  'IFFCO Tokio General Insurance',
  'Kotak Mahindra General Insurance',
  'Liberty General Insurance',
  'Magma HDI General Insurance',
  'National Insurance',
  'New India Assurance',
  'Oriental Insurance',
  'Raheja QBE General Insurance',
  'Reliance General Insurance',
  'Royal Sundaram General Insurance',
  'SBI General Insurance',
  'Shriram General Insurance',
  'Tata AIG General Insurance',
  'United India Insurance',
  'Universal Sompo General Insurance',
  'Zuno General Insurance',
];

const HEALTH_STANDARD_INSURERS = [
  'Aditya Birla Health Insurance',
  'Bajaj Allianz General Insurance',
  'Care Health Insurance',
  'Cholamandalam MS General Insurance',
  'Future Generali India Insurance',
  'Galaxy Health Insurance',
  'Go Digit General Insurance',
  'HDFC ERGO General Insurance',
  'ICICI Lombard General Insurance',
  'IFFCO Tokio General Insurance',
  'Kotak Mahindra General Insurance',
  'ManipalCigna Health Insurance',
  'National Insurance',
  'New India Assurance',
  'Niva Bupa Health Insurance',
  'Oriental Insurance',
  'Reliance General Insurance',
  'Royal Sundaram General Insurance',
  'SBI General Insurance',
  'Star Health and Allied Insurance',
  'Tata AIG General Insurance',
  'United India Insurance',
  'Universal Sompo General Insurance',
];

const LIFE_STANDARD_INSURERS = [
  'Aditya Birla Sun Life Insurance',
  'Ageas Federal Life Insurance',
  'Aviva Life Insurance',
  'Axis Max Life Insurance',
  'Bajaj Allianz Life Insurance',
  'Bandhan Life Insurance',
  'Bharti AXA Life Insurance',
  'Canara HSBC Life Insurance',
  'Edelweiss Life Insurance',
  'Future Generali India Life Insurance',
  'HDFC Life Insurance',
  'ICICI Prudential Life Insurance',
  'IndiaFirst Life Insurance',
  'Kotak Mahindra Life Insurance',
  'LIC of India',
  'Max Life Insurance',
  'PNB MetLife India Insurance',
  'Pramerica Life Insurance',
  'Reliance Nippon Life Insurance',
  'SBI Life Insurance',
  'Shriram Life Insurance',
  'Star Union Dai-ichi Life Insurance',
  'Tata AIA Life Insurance',
];

/* -------------------------------------------------------------------------- */
/*  Main Policy Renewal Modal                                                 */
/* -------------------------------------------------------------------------- */

interface RenewalFormState {
  // Primary dates (stored as ISO YYYY-MM-DD in inputs, written as DD/MM/YYYY to Google Sheets)
  expiryDateIso: string; // Motor & Health
  syncHealthEndDate: boolean; // Health optional End Date sync
  dueDateIso: string; // Life
  graceDateIso: string; // Life
  paidToDateIso: string; // Life

  // Core editable fields
  policyNo: string;
  company: string; // Motor: Insurer | Health: Company | Life: SRC
  policyType: string; // Motor: Product Name | Health: Plan Type | Life: Product Name
  secondaryPlan: string; // Motor: Vertical | Health: Plan Name | Life: Billing Frequency
  premium: string; // Motor: Renewal Premium | Health: Premium | Life: Premium Amount with Tax

  // Module-specific extras
  sumInsured: string; // Health: Sum Insuard
  tenure: string; // Health: Tenure
  paidStatus: string; // Life: PAID/NOT-PAID
  collectionMethod: string; // Life: Renewal Collection Method

  // Optional links & notes
  paymentLink: string;
  renewalNoticeUrl: string;
  insurerNotice: string;
  source: string;
}

export const PolicyRenewalModal: React.FC = () => {
  const {
    renewalTarget,
    closePolicyRenewal,
    mappings,
    motorPolicies,
    healthPolicies,
    lifePolicies,
    executeRowUpdateDirect,
    openWhatsAppComposer,
  } = useCRM();

  const [form, setForm] = useState<RenewalFormState>({
    expiryDateIso: '',
    syncHealthEndDate: true,
    dueDateIso: '',
    graceDateIso: '',
    paidToDateIso: '',
    policyNo: '',
    company: '',
    policyType: '',
    secondaryPlan: '',
    premium: '',
    sumInsured: '',
    tenure: '',
    paidStatus: 'PAID',
    collectionMethod: '',
    paymentLink: '',
    renewalNoticeUrl: '',
    insurerNotice: '',
    source: '',
  });

  const [showOptionalLinks, setShowOptionalLinks] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completedInfo, setCompletedInfo] = useState<{
    sheetName: string;
    updatedCount: number;
    customerName: string;
    mobile: string;
    fallbackMobile?: string;
    vehicleNo?: string;
    policyNo: string;
    company: string;
    policyType: string;
    nextDateDisplay: string;
    premiumDisplay: string;
  } | null>(null);

  // Dynamic suggestions from the user's live Google Sheets
  const motorInsurerSuggestions = useMemo(() => {
    const s = new Set<string>();
    motorPolicies.forEach((p) => p.insurer && s.add(p.insurer.trim()));
    return Array.from(s).sort();
  }, [motorPolicies]);

  const healthCompanySuggestions = useMemo(() => {
    const s = new Set<string>();
    healthPolicies.forEach((p) => p.company && s.add(p.company.trim()));
    return Array.from(s).sort();
  }, [healthPolicies]);

  const lifeCompanySuggestions = useMemo(() => {
    const s = new Set<string>();
    lifePolicies.forEach((p) => p.src && s.add(p.src.trim()));
    return Array.from(s).sort();
  }, [lifePolicies]);

  const motorProductSuggestions = useMemo(() => {
    const s = new Set<string>(MOTOR_TYPE_PRESETS);
    motorPolicies.forEach((p) => p.productName && s.add(p.productName.trim()));
    return Array.from(s);
  }, [motorPolicies]);

  const healthPlanTypeSuggestions = useMemo(() => {
    const s = new Set<string>(HEALTH_TYPE_PRESETS);
    healthPolicies.forEach((p) => p.planType && s.add(p.planType.trim()));
    return Array.from(s);
  }, [healthPolicies]);

  // Initialize form whenever a policy is selected for renewal
  useEffect(() => {
    if (!renewalTarget) {
      setCompletedInfo(null);
      setErrorMsg(null);
      setShowOptionalLinks(false);
      return;
    }

    setCompletedInfo(null);
    setErrorMsg(null);
    setShowOptionalLinks(false);

    if (renewalTarget.module === 'motor') {
      const m = renewalTarget.policy;
      const baseIso = parseToIso(m.expiryDate) || dateToIso(new Date());
      setForm({
        expiryDateIso: addToIso(baseIso, { years: 1 }),
        syncHealthEndDate: false,
        dueDateIso: '',
        graceDateIso: '',
        paidToDateIso: '',
        policyNo: m.policyNo || '',
        company: m.insurer || '',
        policyType: m.productName || '',
        secondaryPlan: m.vertical || '',
        premium: m.renewalPremium || '',
        sumInsured: '',
        tenure: '',
        paidStatus: '',
        collectionMethod: '',
        paymentLink: m.paymentLink || '',
        renewalNoticeUrl: m.renewalNoticeUrl || '',
        insurerNotice: m.insurerNotice || '',
        source: m.source || '',
      });
    } else if (renewalTarget.module === 'health') {
      const h = renewalTarget.policy;
      const baseIso = parseToIso(h.expiryDate || h.endDate) || dateToIso(new Date());
      const tenureYears = /\b3\b/.test(h.tenure) ? 3 : /\b2\b/.test(h.tenure) ? 2 : 1;
      setForm({
        expiryDateIso: addToIso(baseIso, { years: tenureYears }),
        syncHealthEndDate: Boolean(h.endDate),
        dueDateIso: '',
        graceDateIso: '',
        paidToDateIso: '',
        policyNo: h.policyNo || '',
        company: h.company || '',
        policyType: h.planType || '',
        secondaryPlan: h.planName || '',
        premium: h.premium || '',
        sumInsured: h.sumInsured || '',
        tenure: h.tenure || (tenureYears === 1 ? '1 Year' : `${tenureYears} Years`),
        paidStatus: '',
        collectionMethod: '',
        paymentLink: h.paymentLink || '',
        renewalNoticeUrl: h.renewalNotice || '',
        insurerNotice: h.companyRenewalNotice || '',
        source: '',
      });
    } else {
      const l = renewalTarget.policy;
      const baseDueIso = parseToIso(l.dueDate) || dateToIso(new Date());
      const adv = getLifeAdvanceFromFrequency(l.billingFrequency || 'Yearly');
      const nextDueIso = addToIso(baseDueIso, { years: adv.years, months: adv.months });
      const nextGraceIso = addToIso(nextDueIso, { days: adv.graceDays });
      setForm({
        expiryDateIso: '',
        syncHealthEndDate: false,
        dueDateIso: nextDueIso,
        graceDateIso: nextGraceIso,
        paidToDateIso: dateToIso(new Date()),
        policyNo: l.policyNo || '',
        company: l.src || '',
        policyType: l.productName || '',
        secondaryPlan: l.billingFrequency || 'Yearly',
        premium: l.premiumAmountWithTax || '',
        sumInsured: '',
        tenure: '',
        paidStatus: 'PAID',
        collectionMethod: l.renewalCollectionMethod || '',
        paymentLink: l.renewalLink || '',
        renewalNoticeUrl: '',
        insurerNotice: '',
        source: '',
      });
    }
  }, [renewalTarget]);

  // Build exact-header Google Sheet payload + live diff preview
  const { updatesByExactHeader, pendingChanges, cfg, rawRow, rowNumber, recordLabel } = useMemo(() => {
    if (!renewalTarget) {
      return {
        updatesByExactHeader: {} as Record<string, string>,
        pendingChanges: [] as Array<{ header: string; oldVal: string; newVal: string }>,
        cfg: null,
        rawRow: {} as Record<string, string>,
        rowNumber: 0,
        recordLabel: '',
      };
    }

    const moduleCfg = mappings[renewalTarget.module];
    const col = moduleCfg.columnMap;
    const detectedSet = new Set(moduleCfg.detectedHeaders);
    const updates: Record<string, string> = {};

    const putIfHeaderExists = (exactHeader: string, val: string) => {
      if (!exactHeader) return;
      // Only write to columns that exist in the sheet (or when detectedHeaders is empty before first sync)
      if (detectedSet.size === 0 || detectedSet.has(exactHeader)) {
        updates[exactHeader] = val.trim();
      }
    };

    if (renewalTarget.module === 'motor') {
      const m = renewalTarget.policy;
      putIfHeaderExists(col.expiryDate || 'Expiry Date', isoToIndianDate(form.expiryDateIso));
      putIfHeaderExists(col.policyNo || 'Policy No.', form.policyNo);
      putIfHeaderExists(col.insurer || 'Insurer', form.company);
      putIfHeaderExists(col.productName || 'Product Name', form.policyType);
      putIfHeaderExists(col.vertical || 'Vertical', form.secondaryPlan);
      putIfHeaderExists(col.renewalPremium || 'Renewal Premium', form.premium);
      putIfHeaderExists(col.paymentLink || 'Payment Link', form.paymentLink);
      putIfHeaderExists(col.renewalNoticeUrl || 'Renewal Notice URL', form.renewalNoticeUrl);
      putIfHeaderExists(col.insurerNotice || 'Insurer Notice', form.insurerNotice);
      putIfHeaderExists(col.source || 'Source', form.source);

      const original = m.rawRow;
      const formulaSet = new Set(moduleCfg.formulaColumns.map((f) => f.toLowerCase()));
      const changes = Object.entries(updates)
        .filter(([h]) => !formulaSet.has(h.toLowerCase()))
        .map(([h, nextVal]) => ({
          header: h,
          oldVal: (original[h] ?? '').trim(),
          newVal: nextVal.trim(),
        }))
        .filter((c) => c.oldVal !== c.newVal);

      return {
        updatesByExactHeader: updates,
        pendingChanges: changes,
        cfg: moduleCfg,
        rawRow: original,
        rowNumber: m.sheetRowNumber,
        recordLabel: `${m.customerName} (${form.policyNo || m.policyNo})`,
      };
    }

    if (renewalTarget.module === 'health') {
      const h = renewalTarget.policy;
      const formattedExpiry = isoToIndianDate(form.expiryDateIso);
      putIfHeaderExists(col.expiryDate || 'Expiry Date', formattedExpiry);
      if (form.syncHealthEndDate) {
        putIfHeaderExists(col.endDate || 'End Date', formattedExpiry);
      }
      putIfHeaderExists(col.policyNo || 'Policy No.', form.policyNo);
      putIfHeaderExists(col.company || 'Company', form.company);
      putIfHeaderExists(col.planType || 'Plan Type', form.policyType);
      putIfHeaderExists(col.planName || 'Plan Name', form.secondaryPlan);
      putIfHeaderExists(col.premium || 'Premium', form.premium);
      putIfHeaderExists(col.sumInsured || 'Sum Insuard', form.sumInsured);
      putIfHeaderExists(col.tenure || 'Tenure', form.tenure);
      putIfHeaderExists(col.paymentLink || 'Payment Link', form.paymentLink);
      putIfHeaderExists(col.renewalNotice || 'Renewal Notice', form.renewalNoticeUrl);
      putIfHeaderExists(col.companyRenewalNotice || 'Company Renewal Notice', form.insurerNotice);

      const original = h.rawRow;
      const formulaSet = new Set(moduleCfg.formulaColumns.map((f) => f.toLowerCase()));
      const changes = Object.entries(updates)
        .filter(([hdr]) => !formulaSet.has(hdr.toLowerCase()))
        .map(([hdr, nextVal]) => ({
          header: hdr,
          oldVal: (original[hdr] ?? '').trim(),
          newVal: nextVal.trim(),
        }))
        .filter((c) => c.oldVal !== c.newVal);

      return {
        updatesByExactHeader: updates,
        pendingChanges: changes,
        cfg: moduleCfg,
        rawRow: original,
        rowNumber: h.sheetRowNumber,
        recordLabel: `${h.customerName} (${form.policyNo || h.policyNo})`,
      };
    }

    // Life Insurance
    const l = renewalTarget.policy;
    putIfHeaderExists(col.dueDate || 'Due Date', isoToIndianDate(form.dueDateIso));
    putIfHeaderExists(col.graceDate || 'Grace Date', isoToIndianDate(form.graceDateIso));
    putIfHeaderExists(col.paidToDate || 'Paid To Date', isoToIndianDate(form.paidToDateIso));
    putIfHeaderExists(col.paidNotPaid || 'PAID/NOT-PAID', form.paidStatus);
    putIfHeaderExists(col.policyNo || 'Policy No', form.policyNo);
    putIfHeaderExists(col.src || 'SRC', form.company);
    putIfHeaderExists(col.productName || 'Product Name', form.policyType);
    putIfHeaderExists(col.billingFrequency || 'Billing Frequency', form.secondaryPlan);
    putIfHeaderExists(col.premiumAmountWithTax || 'Premium Amount with Tax', form.premium);
    putIfHeaderExists(col.renewalCollectionMethod || 'Renewal Collection Method', form.collectionMethod);
    putIfHeaderExists(col.renewalLink || 'Renewal Link', form.paymentLink);

    const original = l.rawRow;
    const formulaSet = new Set(moduleCfg.formulaColumns.map((f) => f.toLowerCase()));
    const changes = Object.entries(updates)
      .filter(([hdr]) => !formulaSet.has(hdr.toLowerCase()))
      .map(([hdr, nextVal]) => ({
        header: hdr,
        oldVal: (original[hdr] ?? '').trim(),
        newVal: nextVal.trim(),
      }))
      .filter((c) => c.oldVal !== c.newVal);

    return {
      updatesByExactHeader: updates,
      pendingChanges: changes,
      cfg: moduleCfg,
      rawRow: original,
      rowNumber: l.sheetRowNumber,
      recordLabel: `${l.clientName} (${form.policyNo || l.policyNo})`,
    };
  }, [renewalTarget, mappings, form]);

  if (!renewalTarget) return null;

  const isMotor = renewalTarget.module === 'motor';
  const isHealth = renewalTarget.module === 'health';
  const isLife = renewalTarget.module === 'life';

  const customerName = isMotor
    ? renewalTarget.policy.customerName
    : isHealth
    ? renewalTarget.policy.customerName
    : renewalTarget.policy.clientName;

  const subtitle = isMotor
    ? `${renewalTarget.policy.registrationNo || 'Vehicle'} · Current Expiry: ${formatIndianDate(
        renewalTarget.policy.expiryDate
      )}`
    : isHealth
    ? `${renewalTarget.policy.company || 'Health'} · Current Expiry: ${formatIndianDate(
        renewalTarget.policy.expiryDate || renewalTarget.policy.endDate
      )}`
    : `${renewalTarget.policy.productName || 'Life'} · Current Due: ${formatIndianDate(
        renewalTarget.policy.dueDate
      )}`;

  const handleQuickMotorAdvance = (years: number) => {
    if (!isMotor) return;
    const baseIso = parseToIso(renewalTarget.policy.expiryDate) || dateToIso(new Date());
    setForm((prev) => ({ ...prev, expiryDateIso: addToIso(baseIso, { years }) }));
  };

  const handleQuickHealthAdvance = (years: number) => {
    if (!isHealth) return;
    const baseIso =
      parseToIso(renewalTarget.policy.expiryDate || renewalTarget.policy.endDate) ||
      dateToIso(new Date());
    setForm((prev) => ({
      ...prev,
      expiryDateIso: addToIso(baseIso, { years }),
      tenure: years === 1 ? '1 Year' : `${years} Years`,
    }));
  };

  const handleQuickLifeAdvance = (label: string, delta: { years?: number; months?: number }, graceDays: number) => {
    if (!isLife) return;
    const baseDueIso = parseToIso(renewalTarget.policy.dueDate) || dateToIso(new Date());
    const nextDueIso = addToIso(baseDueIso, delta);
    setForm((prev) => ({
      ...prev,
      dueDateIso: nextDueIso,
      graceDateIso: addToIso(nextDueIso, { days: graceDays }),
      secondaryPlan: label,
      paidStatus: 'PAID',
      paidToDateIso: dateToIso(new Date()),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if ((isMotor || isHealth) && !form.expiryDateIso) {
      setErrorMsg('कृपया नवीन एक्सपायरी तारीख (Expiry Date) निवडा.');
      return;
    }
    if (isLife && !form.dueDateIso) {
      setErrorMsg('कृपया पुढील Due Date निवडा.');
      return;
    }
    if (pendingChanges.length === 0) {
      setErrorMsg('कोणताही बदल केलेला नाही. कृपया नवीन माहिती टाका.');
      return;
    }

    setSaving(true);
    const res = await executeRowUpdateDirect({
      module: renewalTarget.module,
      rowNumber,
      recordLabel,
      originalRow: rawRow,
      updatesByExactHeader,
      auditAction: `Renewed ${renewalTarget.module.toUpperCase()} Policy`,
    });
    setSaving(false);

    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }

    const numericPrem = Number(String(form.premium || '').replace(/[^\d.]/g, '')) || 0;
    setCompletedInfo({
      sheetName: res.sheetName,
      updatedCount: res.updatedCount,
      customerName,
      mobile: isMotor
        ? renewalTarget.policy.customerMobile
        : isHealth
        ? renewalTarget.policy.proposerMobile
        : renewalTarget.policy.clientContact,
      fallbackMobile: isMotor
        ? renewalTarget.policy.phone
        : isHealth
        ? renewalTarget.policy.customerPhone
        : undefined,
      vehicleNo: isMotor ? renewalTarget.policy.registrationNo : undefined,
      policyNo: form.policyNo || '—',
      company: form.company || (isLife ? form.policyType : '—'),
      policyType: form.policyType || '—',
      nextDateDisplay: isLife
        ? isoToIndianDate(form.dueDateIso)
        : isoToIndianDate(form.expiryDateIso),
      premiumDisplay: numericPrem > 0 ? formatINR(numericPrem) : form.premium || '—',
    });
  };

  const handleSendRenewedWhatsApp = () => {
    if (!completedInfo) return;
    openWhatsAppComposer({
      customerName: completedInfo.customerName,
      mobile: completedInfo.mobile || completedInfo.fallbackMobile || '',
      moduleLabel: `${renewalTarget.module.toUpperCase()} Renewed`,
      defaultTemplateId: 'policy_issued',
      defaultLanguage: 'mr',
      policyOrClaimId: completedInfo.policyNo,
      variables: {
        CustomerName: completedInfo.customerName,
        VehicleNumber: completedInfo.vehicleNo,
        PolicyNumber: completedInfo.policyNo,
        InsuranceCompany: completedInfo.company,
        ExpiryDate: completedInfo.nextDateDisplay,
        DueDate: completedInfo.nextDateDisplay,
        PremiumAmount: completedInfo.premiumDisplay,
      },
    });
    closePolicyRenewal();
  };

  const HeaderIcon = isMotor ? Car : isHealth ? HeartPulse : Shield;

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl bg-white border border-neutral-200 shadow-2xl overflow-hidden flex flex-col max-h-[93vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#0A0F0D] text-white flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0 mt-0.5">
              <HeaderIcon className="w-5 h-5 text-emerald-200" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display font-bold text-base sm:text-lg leading-tight">
                  {isMotor
                    ? 'Motor Policy Renew'
                    : isHealth
                    ? 'Health Policy Renew'
                    : 'Life Policy Renew / Paid'}
                </h3>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-white/15 text-emerald-100">
                  Google Sheet Row #{rowNumber}
                </span>
              </div>
              <p className="text-xs text-emerald-100 mt-0.5 truncate">
                <strong className="text-white">{customerName}</strong> · {subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closePolicyRenewal}
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 shrink-0"
            aria-label="Close renewal modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Completed State */}
        {completedInfo ? (
          <div className="p-6 space-y-5 overflow-y-auto">
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 text-center space-y-2.5">
              <div className="w-12 h-12 rounded-2xl bg-[#059669] text-white flex items-center justify-center mx-auto shadow-md">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h4 className="font-display font-bold text-lg text-[#064E3B]">
                पॉलिसी यशस्वीरित्या रिन्यू व अपडेट झाली!
              </h4>
              <p className="text-xs sm:text-sm text-emerald-900">
                तुमच्या <strong>"{completedInfo.sheetName}"</strong> Google Sheet मध्ये{' '}
                <strong>{completedInfo.updatedCount}</strong> फील्ड्स आपोआप अपडेट झाले आहेत.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#F8FAF9] border border-neutral-200">
                <div className="text-neutral-500">{isLife ? 'Next Due Date' : 'New Expiry Date'}</div>
                <div className="font-mono font-bold text-sm text-[#064E3B] mt-0.5">
                  {completedInfo.nextDateDisplay}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#F8FAF9] border border-neutral-200">
                <div className="text-neutral-500">New Policy No.</div>
                <div className="font-mono font-bold text-sm text-[#0A0F0D] mt-0.5 break-all">
                  {completedInfo.policyNo}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#F8FAF9] border border-neutral-200">
                <div className="text-neutral-500">Company & Type</div>
                <div className="font-semibold text-sm text-[#0A0F0D] mt-0.5">
                  {completedInfo.company} · {completedInfo.policyType}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#F8FAF9] border border-neutral-200">
                <div className="text-neutral-500">Updated Premium</div>
                <div className="font-mono font-bold text-sm text-[#064E3B] mt-0.5">
                  {completedInfo.premiumDisplay}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={closePolicyRenewal}
                className="h-11 px-5 rounded-xl border border-neutral-300 bg-white text-sm font-semibold text-neutral-700 hover:bg-neutral-50"
              >
                Done
              </button>
              <button
                type="button"
                onClick={handleSendRenewedWhatsApp}
                className="h-11 px-5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm"
              >
                <WhatsAppIcon className="w-4 h-4 text-white" />
                <span>ग्राहकाला "Policy Renewed" WhatsApp पाठवा</span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              {errorMsg && (
                <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700 font-medium">
                  {errorMsg}
                </div>
              )}

              {/* Google Sheet Live Sync Indicator */}
              {cfg && (
                <div className="rounded-xl bg-[#F6F9F7] border border-emerald-200/80 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0 text-[#064E3B]">
                    <FileSpreadsheet className="w-4 h-4 text-[#059669] shrink-0" />
                    <span className="truncate">
                      Auto-syncing to <strong>{cfg.spreadsheetName}</strong> →{' '}
                      <strong>{cfg.sheetName}</strong>
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-emerald-700 shrink-0">
                    Formulas Safe
                  </span>
                </div>
              )}

              {/* SECTION 1: NEW EXPIRY / DUE DATE + SMART QUICK BUTTONS */}
              {(isMotor || isHealth) ? (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold text-[#064E3B] inline-flex items-center gap-1.5">
                      <CalendarCheck2 className="w-4 h-4 text-[#059669]" />
                      <span>नवीन एक्सपायरी तारीख (New Expiry Date) *</span>
                    </label>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {isMotor
                        ? [
                            { label: '+1 Yr', years: 1 },
                            { label: '+3 Yr', years: 3 },
                            { label: '+5 Yr', years: 5 },
                          ].map((btn) => (
                            <button
                              key={btn.label}
                              type="button"
                              onClick={() => handleQuickMotorAdvance(btn.years)}
                              className="h-7 px-2.5 rounded-lg bg-white border border-emerald-300 text-[#064E3B] hover:bg-emerald-100 text-[11px] font-bold"
                            >
                              {btn.label}
                            </button>
                          ))
                        : [
                            { label: '+1 Yr', years: 1 },
                            { label: '+2 Yr', years: 2 },
                            { label: '+3 Yr', years: 3 },
                          ].map((btn) => (
                            <button
                              key={btn.label}
                              type="button"
                              onClick={() => handleQuickHealthAdvance(btn.years)}
                              className="h-7 px-2.5 rounded-lg bg-white border border-emerald-300 text-[#064E3B] hover:bg-emerald-100 text-[11px] font-bold"
                            >
                              {btn.label}
                            </button>
                          ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                    <input
                      type="date"
                      required
                      value={form.expiryDateIso}
                      onChange={(e) => setForm((p) => ({ ...p, expiryDateIso: e.target.value }))}
                      className="w-full h-11 px-3.5 rounded-xl border border-emerald-300 bg-white text-sm font-bold text-[#0A0F0D] focus:outline-none focus:border-[#059669]"
                    />
                    <div className="text-xs text-neutral-600">
                      Google Sheet Format:{' '}
                      <span className="font-mono font-bold text-[#064E3B]">
                        {isoToIndianDate(form.expiryDateIso) || '—'}
                      </span>
                      {isHealth && (
                        <label className="mt-1.5 flex items-center gap-2 text-[11px] text-neutral-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={form.syncHealthEndDate}
                            onChange={(e) =>
                              setForm((p) => ({ ...p, syncHealthEndDate: e.target.checked }))
                            }
                            className="rounded border-neutral-300 text-[#059669]"
                          />
                          <span>Also update "End Date" column</span>
                        </label>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#064E3B] inline-flex items-center gap-1.5">
                      <CalendarCheck2 className="w-4 h-4 text-[#059669]" />
                      <span>पुढील प्रीमियम तारखा (Next Due & Grace Dates)</span>
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {[
                        { label: 'Yearly (+1 Yr)', delta: { years: 1 }, grace: 30, freq: 'Yearly' },
                        { label: 'Half-Yr (+6m)', delta: { months: 6 }, grace: 30, freq: 'Half-Yearly' },
                        { label: 'Qtr (+3m)', delta: { months: 3 }, grace: 30, freq: 'Quarterly' },
                        { label: 'Monthly (+1m)', delta: { months: 1 }, grace: 15, freq: 'Monthly' },
                      ].map((btn) => (
                        <button
                          key={btn.label}
                          type="button"
                          onClick={() => handleQuickLifeAdvance(btn.freq, btn.delta, btn.grace)}
                          className="h-7 px-2 rounded-lg bg-white border border-emerald-300 text-[#064E3B] hover:bg-emerald-100 text-[11px] font-bold"
                        >
                          {btn.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                        Next Due Date *
                      </label>
                      <input
                        type="date"
                        required
                        value={form.dueDateIso}
                        onChange={(e) => {
                          const nextDue = e.target.value;
                          const adv = getLifeAdvanceFromFrequency(form.secondaryPlan);
                          setForm((p) => ({
                            ...p,
                            dueDateIso: nextDue,
                            graceDateIso: nextDue ? addToIso(nextDue, { days: adv.graceDays }) : p.graceDateIso,
                          }));
                        }}
                        className="w-full h-10 px-3 rounded-xl border border-emerald-300 bg-white text-sm font-semibold focus:outline-none focus:border-[#059669]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                        Next Grace Date
                      </label>
                      <input
                        type="date"
                        value={form.graceDateIso}
                        onChange={(e) => setForm((p) => ({ ...p, graceDateIso: e.target.value }))}
                        className="w-full h-10 px-3 rounded-xl border border-neutral-300 bg-white text-sm focus:outline-none focus:border-[#059669]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                        Paid To Date
                      </label>
                      <input
                        type="date"
                        value={form.paidToDateIso}
                        onChange={(e) => setForm((p) => ({ ...p, paidToDateIso: e.target.value }))}
                        className="w-full h-10 px-3 rounded-xl border border-neutral-300 bg-white text-sm focus:outline-none focus:border-[#059669]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* SECTION 2: POLICY NUMBER, COMPANY NAME, PREMIUM */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    नवीन पॉलिसी नंबर (Policy No.)
                  </label>
                  <input
                    type="text"
                    value={form.policyNo}
                    onChange={(e) => setForm((p) => ({ ...p, policyNo: e.target.value }))}
                    placeholder="Enter renewed policy number"
                    className="w-full h-10 px-3 rounded-xl border border-neutral-300 text-sm font-mono focus:outline-none focus:border-[#059669]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    {isLife ? 'कंपनी / सोर्स (Company / SRC)' : 'विमा कंपनीचे नाव (Select Insurance Company)'}
                  </label>
                  {(() => {
                    const sheetCompanies = isMotor
                      ? motorInsurerSuggestions
                      : isHealth
                      ? healthCompanySuggestions
                      : lifeCompanySuggestions;
                    const standardCompanies = isMotor
                      ? MOTOR_STANDARD_INSURERS
                      : isHealth
                      ? HEALTH_STANDARD_INSURERS
                      : LIFE_STANDARD_INSURERS;

                    const sheetSet = new Set(sheetCompanies.map((c) => c.toLowerCase()));
                    const extraStandard = standardCompanies.filter(
                      (c) => !sheetSet.has(c.toLowerCase())
                    );
                    const currentVal = form.company.trim();
                    const hasCurrentInOptions =
                      !currentVal ||
                      sheetSet.has(currentVal.toLowerCase()) ||
                      standardCompanies.some((c) => c.toLowerCase() === currentVal.toLowerCase());

                    return (
                      <select
                        aria-label="Select Insurance Company"
                        value={form.company}
                        onChange={(e) => setForm((p) => ({ ...p, company: e.target.value }))}
                        className="w-full h-10 px-3 rounded-xl border border-neutral-300 bg-white text-sm font-medium text-[#0A0F0D] focus:outline-none focus:border-[#059669]"
                      >
                        <option value="">-- विमा कंपनी निवडा (Select Company) --</option>
                        {!hasCurrentInOptions && currentVal && (
                          <option value={currentVal}>{currentVal} (Current)</option>
                        )}
                        {sheetCompanies.length > 0 && (
                          <optgroup label="तुमच्या Google Sheet मधील कंपन्या">
                            {sheetCompanies.map((c) => (
                              <option key={`sheet_${c}`} value={c}>
                                {c}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        <optgroup label="सर्व भारतीय विमा कंपन्या (All Insurers)">
                          {extraStandard.map((c) => (
                            <option key={`std_${c}`} value={c}>
                              {c}
                            </option>
                          ))}
                        </optgroup>
                      </select>
                    );
                  })()}
                </div>
              </div>

              {/* SECTION 3: POLICY TYPE (Third Party / Comprehensive / Plan Type / Product Name) */}
              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      {isMotor
                        ? 'पॉलिसी टाईप / प्रॉडक्ट (Product Name — उदा. Third Party, Comprehensive)'
                        : isHealth
                        ? 'पॉलिसी टाईप (Plan Type — उदा. Family Floater, Individual)'
                        : 'पॉलिसी / प्लॅनचे नाव (Product Name)'}
                    </label>
                    <input
                      type="text"
                      list="pg_renewal_policy_types"
                      value={form.policyType}
                      onChange={(e) => setForm((p) => ({ ...p, policyType: e.target.value }))}
                      placeholder={
                        isMotor
                          ? 'Comprehensive / Third Party / Standalone OD'
                          : isHealth
                          ? 'Family Floater / Individual / Super Top-Up'
                          : 'Enter Life Plan / Product Name'
                      }
                      className="w-full h-10 px-3 rounded-xl border border-neutral-300 text-sm focus:outline-none focus:border-[#059669]"
                    />
                    <datalist id="pg_renewal_policy_types">
                      {(isMotor
                        ? motorProductSuggestions
                        : isHealth
                        ? healthPlanTypeSuggestions
                        : []
                      ).map((t) => (
                        <option key={t} value={t} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      {isMotor
                        ? 'व्हेईकल व्हर्टिकल (Vertical)'
                        : isHealth
                        ? 'प्लॅनचे नाव (Plan Name)'
                        : 'प्रीमियम मोड (Billing Frequency)'}
                    </label>
                    <input
                      type="text"
                      value={form.secondaryPlan}
                      onChange={(e) => setForm((p) => ({ ...p, secondaryPlan: e.target.value }))}
                      placeholder={
                        isMotor
                          ? 'Private Car / Two Wheeler / GCV'
                          : isHealth
                          ? 'e.g. Optima Secure / Family Health Optima'
                          : 'Yearly / Half-Yearly / Quarterly / Monthly'
                      }
                      className="w-full h-10 px-3 rounded-xl border border-neutral-300 text-sm focus:outline-none focus:border-[#059669]"
                    />
                  </div>
                </div>

                {/* Quick 1-Tap Policy Type Chips */}
                {(isMotor || isHealth) && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-semibold text-neutral-500 mr-0.5">
                      Quick Select:
                    </span>
                    {(isMotor ? MOTOR_TYPE_PRESETS : HEALTH_TYPE_PRESETS).map((preset) => {
                      const active = form.policyType.trim().toLowerCase() === preset.toLowerCase();
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setForm((p) => ({ ...p, policyType: preset }))}
                          className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                            active
                              ? 'bg-[#064E3B] text-white border-[#064E3B]'
                              : 'bg-white text-neutral-700 border-neutral-200 hover:border-emerald-400'
                          }`}
                        >
                          {preset}
                        </button>
                      );
                    })}
                  </div>
                )}

                {isMotor && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-semibold text-neutral-500 mr-0.5">
                      Vertical:
                    </span>
                    {MOTOR_VERTICAL_PRESETS.map((v) => {
                      const active = form.secondaryPlan.trim().toLowerCase() === v.toLowerCase();
                      return (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setForm((p) => ({ ...p, secondaryPlan: v }))}
                          className={`h-6 px-2 rounded-md text-[11px] font-medium border transition-colors ${
                            active
                              ? 'bg-emerald-100 text-[#064E3B] border-emerald-400'
                              : 'bg-[#F8FAF9] text-neutral-600 border-neutral-200 hover:border-emerald-300'
                          }`}
                        >
                          {v}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* SECTION 4: PREMIUM + HEALTH SI/TENURE OR LIFE PAID STATUS/COLLECTION */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    {isLife ? 'प्रीमियम रक्कम (Premium w/ Tax)' : 'नवीन प्रीमियम (Renewal Premium ₹)'}
                  </label>
                  <input
                    type="text"
                    value={form.premium}
                    onChange={(e) => setForm((p) => ({ ...p, premium: e.target.value }))}
                    placeholder="e.g. 12500"
                    className="w-full h-10 px-3 rounded-xl border border-neutral-300 text-sm font-mono font-semibold focus:outline-none focus:border-[#059669]"
                  />
                </div>

                {isHealth && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        Sum Insured (Sheet: Sum Insuard)
                      </label>
                      <input
                        type="text"
                        value={form.sumInsured}
                        onChange={(e) => setForm((p) => ({ ...p, sumInsured: e.target.value }))}
                        placeholder="e.g. 500000"
                        className="w-full h-10 px-3 rounded-xl border border-neutral-300 text-sm font-mono focus:outline-none focus:border-[#059669]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        Tenure (मुदत)
                      </label>
                      <input
                        type="text"
                        value={form.tenure}
                        onChange={(e) => setForm((p) => ({ ...p, tenure: e.target.value }))}
                        placeholder="1 Year / 2 Years / 3 Years"
                        className="w-full h-10 px-3 rounded-xl border border-neutral-300 text-sm focus:outline-none focus:border-[#059669]"
                      />
                    </div>
                  </>
                )}

                {isLife && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        PAID / NOT-PAID Status
                      </label>
                      <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-100 h-10">
                        {LIFE_STATUS_PRESETS.map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setForm((p) => ({ ...p, paidStatus: st }))}
                            className={`flex-1 h-8 rounded-lg text-[11px] font-bold transition-colors ${
                              form.paidStatus.toUpperCase() === st
                                ? 'bg-[#064E3B] text-white'
                                : 'text-neutral-600 hover:text-neutral-900'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        Collection Method
                      </label>
                      <input
                        type="text"
                        list="pg_life_methods"
                        value={form.collectionMethod}
                        onChange={(e) => setForm((p) => ({ ...p, collectionMethod: e.target.value }))}
                        placeholder="Online / UPI / NACH"
                        className="w-full h-10 px-3 rounded-xl border border-neutral-300 text-sm focus:outline-none focus:border-[#059669]"
                      />
                      <datalist id="pg_life_methods">
                        {LIFE_METHOD_PRESETS.map((m) => (
                          <option key={m} value={m} />
                        ))}
                      </datalist>
                    </div>
                  </>
                )}

                {isMotor && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      Source / Channel (Optional)
                    </label>
                    <input
                      type="text"
                      value={form.source}
                      onChange={(e) => setForm((p) => ({ ...p, source: e.target.value }))}
                      placeholder="Direct / Agent / Online"
                      className="w-full h-10 px-3 rounded-xl border border-neutral-300 text-sm focus:outline-none focus:border-[#059669]"
                    />
                  </div>
                )}
              </div>

              {isLife && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-semibold text-neutral-500 mr-0.5">
                    Billing Frequency:
                  </span>
                  {LIFE_FREQ_PRESETS.map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, secondaryPlan: f }))}
                      className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold border ${
                        form.secondaryPlan.toLowerCase() === f.toLowerCase()
                          ? 'bg-[#064E3B] text-white border-[#064E3B]'
                          : 'bg-white text-neutral-700 border-neutral-200'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              )}

              {/* COLLAPSIBLE OPTIONAL LINKS SECTION */}
              <div className="rounded-xl border border-neutral-200 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowOptionalLinks((v) => !v)}
                  className="w-full px-3.5 py-2.5 bg-[#F8FAF9] flex items-center justify-between text-xs font-semibold text-neutral-700 hover:bg-neutral-100"
                >
                  <span>Payment Link / Renewal Notice URL (Optional)</span>
                  {showOptionalLinks ? (
                    <ChevronUp className="w-4 h-4 text-neutral-500" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-neutral-500" />
                  )}
                </button>
                {showOptionalLinks && (
                  <div className="p-3.5 space-y-3 bg-white border-t border-neutral-100">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-neutral-500">
                        रिन्यूअल पूर्ण झाल्यावर जुन्या पेमेंट लिंक क्लिअर करू शकता.
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            paymentLink: '',
                            renewalNoticeUrl: '',
                            insurerNotice: '',
                          }))
                        }
                        className="h-7 px-2.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-red-100 shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Clear Old Links</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                          {isLife ? 'Renewal Link' : 'Payment Link'}
                        </label>
                        <input
                          type="text"
                          value={form.paymentLink}
                          onChange={(e) => setForm((p) => ({ ...p, paymentLink: e.target.value }))}
                          placeholder="https://..."
                          className="w-full h-9 px-3 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#059669]"
                        />
                      </div>
                      {!isLife && (
                        <div>
                          <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                            {isMotor ? 'Renewal Notice URL' : 'Renewal Notice'}
                          </label>
                          <input
                            type="text"
                            value={form.renewalNoticeUrl}
                            onChange={(e) =>
                              setForm((p) => ({ ...p, renewalNoticeUrl: e.target.value }))
                            }
                            placeholder="https://..."
                            className="w-full h-9 px-3 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#059669]"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* LIVE CHANGES SUMMARY (OLD -> NEW) */}
              <div className="rounded-xl border border-neutral-200 bg-[#F8FAF9] p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#0A0F0D] inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#059669]" />
                    <span>Google Sheet मध्ये होणारे बदल ({pendingChanges.length})</span>
                  </span>
                  <span className="text-[11px] text-neutral-500">Original headers preserved</span>
                </div>

                {pendingChanges.length === 0 ? (
                  <p className="text-xs text-neutral-500">
                    अजून कोणताही बदल केलेला नाही. वरील फील्ड्स एडिट करा.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                    {pendingChanges.map((ch) => (
                      <div
                        key={ch.header}
                        className="flex flex-wrap items-center gap-1.5 text-xs bg-white rounded-lg border border-neutral-200/80 px-2.5 py-1.5"
                      >
                        <span className="font-semibold text-[#0A0F0D]">{ch.header}:</span>
                        <span className="text-neutral-400 line-through break-all">
                          {ch.oldVal || '(empty)'}
                        </span>
                        <ArrowRight className="w-3 h-3 text-[#059669] shrink-0" />
                        <span className="font-semibold text-[#064E3B] break-all">
                          {ch.newVal || '(cleared)'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-4 bg-neutral-50 border-t border-neutral-200 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={closePolicyRenewal}
                disabled={saving}
                className="h-11 px-4 rounded-xl border border-neutral-300 bg-white text-sm font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || pendingChanges.length === 0}
                className="h-11 px-5 rounded-xl bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] hover:from-[#053F30] hover:to-[#047857] text-white text-sm font-semibold shadow-sm active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Google Sheet अपडेट होत आहे...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Save Renewed & Sync Google Sheet</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
