import React, { useEffect, useMemo, useState } from 'react';
import { Car, Check, HeartPulse, Search, Sparkles, X } from 'lucide-react';
import {
  ClaimRecord,
  ClaimStatus,
  HEALTH_CLAIM_STATUSES,
  MOTOR_CLAIM_STATUSES,
} from '../types/crm';
import { useCRM } from '../context/CRMContext';
import {
  HEALTH_CLAIMS_FIELD_SCHEMA,
  MOTOR_CLAIMS_FIELD_SCHEMA,
} from '../services/mappingEngine';

const MOTOR_INSURER_MASTER = [
  'Tata AIG',
  'HDFC ERGO',
  'ICICI Lombard',
  'Bajaj Allianz',
  'Reliance General',
  'Liberty General',
  'SBI General',
  'Cholamandalam MS',
  'Digit Insurance',
  'Acko General',
  'New India Assurance',
  'United India Insurance',
  'National Insurance',
  'Oriental Insurance',
  'IFFCO Tokio',
  'Future Generali',
  'Kotak General',
  'Magma HDI',
  'Royal Sundaram',
  'Universal Sompo',
];

const HEALTH_INSURER_MASTER = [
  'Star Health',
  'Niva Bupa (Max Bupa)',
  'Care Health',
  'HDFC ERGO',
  'Tata AIG',
  'ICICI Lombard',
  'SBI General',
  'Aditya Birla Health',
  'ManipalCigna',
  'Bajaj Allianz',
  'Cholamandalam MS',
  'Reliance General',
  'New India Assurance',
  'United India Insurance',
  'National Insurance',
  'Oriental Insurance',
];

const MOTOR_CLAIM_TYPES = [
  'Own Damage (Cashless Garage)',
  'Own Damage (Reimbursement)',
  'Zero-Dep / Bumper-to-Bumper',
  'Theft / Total Loss',
  'Third Party',
  'Glass / Windshield',
];

const HEALTH_CLAIM_TYPES = [
  'Cashless Hospitalization',
  'Reimbursement',
  'Pre / Post Hospitalization',
  'Day Care Procedure',
  'Maternity / Newborn',
];

const HEALTH_TPA_OPTIONS = [
  'In-House (Direct Company)',
  'Medi Assist',
  'Vidal Health',
  'MDIndia',
  'Raksha TPA',
  'Paramount Health',
  'Heritage Health',
  'Family Health Plan (FHPL)',
  'Good Health TPA',
];

const PATIENT_RELATIONS = ['Self', 'Spouse', 'Son', 'Daughter', 'Father', 'Mother', 'Other'];

const MOTOR_DOC_CHIPS = [
  'RC Copy',
  'Driving Licence',
  'Policy Copy',
  'Claim Form',
  'Repair Estimate',
  'FIR / Panchnama',
  'Final Garage Bill',
  'Cancelled Cheque / NEFT',
  'KYC (PAN & Aadhaar)',
];

const HEALTH_DOC_CHIPS = [
  'Discharge Summary',
  'Final Hospital Bill',
  'Payment Receipts',
  'Lab / Investigation Reports',
  'Doctor Prescription',
  'Indoor Case Papers',
  'Cancelled Cheque / NEFT',
  'Aadhaar & PAN KYC',
];

function toIsoDateInput(ddmmyyyy?: string): string {
  const s = String(ddmmyyyy || '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  if (m) {
    return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  return '';
}

function toSheetDate(isoOrRaw: string): string {
  const s = String(isoOrRaw || '').trim();
  if (!s) return '';
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) {
    return `${m[3]}/${m[2]}/${m[1]}`;
  }
  return s;
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function parseDocTokens(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

interface ClaimFormModalProps {
  mode: 'create' | 'edit';
  category: 'motor' | 'health';
  editingClaim?: ClaimRecord | null;
  onClose: () => void;
}

export const ClaimFormModal: React.FC<ClaimFormModalProps> = ({
  mode,
  category,
  editingClaim,
  onClose,
}) => {
  const {
    motorPolicies,
    healthPolicies,
    mappings,
    requestCreateClaim,
    requestRowUpdate,
    pushToast,
  } = useCRM();

  const isMotor = category === 'motor';
  const statusList = isMotor ? MOTOR_CLAIM_STATUSES : HEALTH_CLAIM_STATUSES;
  const typeList = isMotor ? MOTOR_CLAIM_TYPES : HEALTH_CLAIM_TYPES;
  const docChips = isMotor ? MOTOR_DOC_CHIPS : HEALTH_DOC_CHIPS;

  // Merge live synced sheet insurers with curated Indian insurers list
  const companyOptions = useMemo(() => {
    const base = isMotor ? MOTOR_INSURER_MASTER : HEALTH_INSURER_MASTER;
    const fromSheet = isMotor
      ? motorPolicies.map((p) => p.insurer)
      : healthPolicies.map((p) => p.company);
    const seen = new Map<string, string>();
    [...fromSheet, ...base].forEach((name) => {
      const clean = String(name || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!seen.has(key)) seen.set(key, clean);
    });
    return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
  }, [isMotor, motorPolicies, healthPolicies]);

  // Policy search for instant auto-fill
  const [policySearch, setPolicySearch] = useState('');
  const [showPolicyDropdown, setShowPolicyDropdown] = useState(false);

  const matchingPolicies = useMemo(() => {
    const q = policySearch.trim().toLowerCase();
    if (isMotor) {
      const list = q
        ? motorPolicies.filter(
            (p) =>
              p.customerName.toLowerCase().includes(q) ||
              p.primaryMobile.toLowerCase().includes(q) ||
              p.policyNo.toLowerCase().includes(q) ||
              p.registrationNo.toLowerCase().includes(q) ||
              p.insurer.toLowerCase().includes(q)
          )
        : motorPolicies;
      return list.slice(0, 10).map((p) => ({
        id: p.id,
        customerName: p.customerName,
        mobile: p.primaryMobile,
        policyNo: p.policyNo,
        insurer: p.insurer,
        extra: p.registrationNo,
        subtitle: `${p.registrationNo || 'Vehicle'} · ${p.insurer || 'Motor'} · ${p.policyNo}`,
      }));
    } else {
      const list = q
        ? healthPolicies.filter(
            (p) =>
              p.customerName.toLowerCase().includes(q) ||
              p.primaryMobile.toLowerCase().includes(q) ||
              p.policyNo.toLowerCase().includes(q) ||
              p.company.toLowerCase().includes(q) ||
              p.planName.toLowerCase().includes(q)
          )
        : healthPolicies;
      return list.slice(0, 10).map((p) => ({
        id: p.id,
        customerName: p.customerName,
        mobile: p.primaryMobile,
        policyNo: p.policyNo,
        insurer: p.company,
        extra: p.planName,
        subtitle: `${p.planName || 'Health'} · ${p.company || 'Health'} · ${p.policyNo}`,
      }));
    }
  }, [isMotor, motorPolicies, healthPolicies, policySearch]);

  // Form fields
  const [claimId, setClaimId] = useState(() =>
    editingClaim
      ? editingClaim.claimId
      : `${isMotor ? 'MTR' : 'HLT'}-${Date.now().toString().slice(-6)}`
  );
  const [customerName, setCustomerName] = useState(editingClaim?.customerName || '');
  const [mobileNumber, setMobileNumber] = useState(editingClaim?.mobileNumber || '');
  const [policyNumber, setPolicyNumber] = useState(editingClaim?.policyNumber || '');
  const [vehicleNumber, setVehicleNumber] = useState(editingClaim?.vehicleNumber || '');
  const [patientName, setPatientName] = useState(editingClaim?.patientName || '');
  const [patientRelation, setPatientRelation] = useState(
    editingClaim?.patientRelation || 'Self'
  );
  const [tpaName, setTpaName] = useState(
    editingClaim?.tpaName || 'In-House (Direct Company)'
  );
  const [customTpa, setCustomTpa] = useState('');
  const [insuranceCompany, setInsuranceCompany] = useState(
    editingClaim?.insuranceCompany || ''
  );
  const [customCompany, setCustomCompany] = useState('');
  const [claimType, setClaimType] = useState(
    editingClaim?.claimType || (isMotor ? MOTOR_CLAIM_TYPES[0] : HEALTH_CLAIM_TYPES[0])
  );
  const [claimStatus, setClaimStatus] = useState<ClaimStatus>(() => {
    if (editingClaim?.claimStatus) {
      const matched = statusList.find(
        (s) => s.toLowerCase() === editingClaim.claimStatus.toLowerCase()
      );
      if (matched) return matched;
    }
    return 'New Claim';
  });
  const [dateOfIncidentIso, setDateOfIncidentIso] = useState(() =>
    toIsoDateInput(editingClaim?.dateOfIncident)
  );
  const [dischargeDateIso, setDischargeDateIso] = useState(() =>
    toIsoDateInput(editingClaim?.dischargeDate)
  );
  const [garageOrHospitalName, setGarageOrHospitalName] = useState(
    editingClaim?.garageOrHospitalName || ''
  );
  const [surveyorDetails, setSurveyorDetails] = useState(
    editingClaim?.surveyorDetails || ''
  );
  const [claimAmount, setClaimAmount] = useState(editingClaim?.claimAmount || '');
  const [settlementAmount, setSettlementAmount] = useState(
    editingClaim?.settlementAmount || ''
  );
  const [settlementDateIso, setSettlementDateIso] = useState(() =>
    toIsoDateInput(editingClaim?.settlementDate)
  );
  const [nextFollowUpIso, setNextFollowUpIso] = useState(() =>
    toIsoDateInput(editingClaim?.nextFollowUpDate) || addDaysIso(3)
  );
  const [pendingDocuments, setPendingDocuments] = useState(
    editingClaim?.pendingDocuments || ''
  );
  const [documentLinks, setDocumentLinks] = useState(editingClaim?.documentLinks || '');
  const [claimRemarks, setClaimRemarks] = useState(editingClaim?.claimRemarks || '');

  // If editing an existing company not in dropdown list, preserve it as __OTHER__
  const isCustomCompanySelected =
    insuranceCompany === '__OTHER__' ||
    (Boolean(insuranceCompany) &&
      !companyOptions.some((c) => c.toLowerCase() === insuranceCompany.toLowerCase()));

  useEffect(() => {
    if (
      editingClaim?.insuranceCompany &&
      !companyOptions.some(
        (c) => c.toLowerCase() === editingClaim.insuranceCompany.toLowerCase()
      )
    ) {
      setCustomCompany(editingClaim.insuranceCompany);
      setInsuranceCompany('__OTHER__');
    }
    if (
      editingClaim?.tpaName &&
      !HEALTH_TPA_OPTIONS.some((t) => t.toLowerCase() === editingClaim.tpaName?.toLowerCase())
    ) {
      setCustomTpa(editingClaim.tpaName);
      setTpaName('__OTHER__');
    }
  }, [editingClaim, companyOptions]);

  const selectedDocTokens = useMemo(() => parseDocTokens(pendingDocuments), [pendingDocuments]);

  const toggleDocChip = (chip: string) => {
    const tokens = parseDocTokens(pendingDocuments);
    const exists = tokens.some((t) => t.toLowerCase() === chip.toLowerCase());
    const next = exists
      ? tokens.filter((t) => t.toLowerCase() !== chip.toLowerCase())
      : [...tokens, chip];
    setPendingDocuments(next.join(', '));
  };

  const applyPolicySelection = (item: (typeof matchingPolicies)[number]) => {
    setCustomerName(item.customerName);
    setMobileNumber(item.mobile);
    setPolicyNumber(item.policyNo);
    if (isMotor) {
      setVehicleNumber(item.extra);
    } else if (!patientName.trim()) {
      setPatientName(item.customerName);
    }
    if (item.insurer) {
      const match = companyOptions.find(
        (c) => c.toLowerCase() === item.insurer.toLowerCase()
      );
      if (match) {
        setInsuranceCompany(match);
        setCustomCompany('');
      } else {
        setInsuranceCompany('__OTHER__');
        setCustomCompany(item.insurer);
      }
    }
    setPolicySearch('');
    setShowPolicyDropdown(false);
  };

  const resolvedCompany =
    insuranceCompany === '__OTHER__' ? customCompany.trim() : insuranceCompany.trim();
  const resolvedTpa = tpaName === '__OTHER__' ? customTpa.trim() : tpaName.trim();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !mobileNumber.trim() || !policyNumber.trim()) {
      pushToast('error', 'Customer Name, Mobile Number आणि Policy Number आवश्यक आहेत.');
      return;
    }
    if (isMotor && !vehicleNumber.trim()) {
      pushToast('error', 'Motor Claim साठी Vehicle Number आवश्यक आहे.');
      return;
    }

    const finalClaimId =
      claimId.trim() || `${isMotor ? 'MTR' : 'HLT'}-${Date.now().toString().slice(-6)}`;
    const todayStr = new Date().toLocaleDateString('en-GB');

    if (mode === 'create') {
      const schema = isMotor ? MOTOR_CLAIMS_FIELD_SCHEMA : HEALTH_CLAIMS_FIELD_SCHEMA;
      const cm = mappings[isMotor ? 'motorClaims' : 'healthClaims']?.columnMap || {};
      const headerFor = (key: string) => {
        if (cm[key]) return cm[key];
        return schema.find((f) => f.key === key)?.exactHeader || key;
      };

      const valuesByExactHeader: Record<string, string> = {
        [headerFor('claimId')]: finalClaimId,
        [headerFor('claimRegistrationDate')]: todayStr,
        [headerFor('customerName')]: customerName.trim(),
        [headerFor('mobileNumber')]: mobileNumber.trim(),
        [headerFor('policyNumber')]: policyNumber.trim(),
        [headerFor('insuranceCompany')]: resolvedCompany,
        [headerFor('claimType')]: claimType,
        [headerFor('dateOfIncident')]: toSheetDate(dateOfIncidentIso),
        [headerFor('garageOrHospitalName')]: garageOrHospitalName.trim(),
        [headerFor('claimAmount')]: claimAmount.trim(),
        [headerFor('claimStatus')]: claimStatus,
        [headerFor('pendingDocuments')]: pendingDocuments.trim(),
        [headerFor('nextFollowUpDate')]: toSheetDate(nextFollowUpIso),
        [headerFor('lastFollowUpDate')]: todayStr,
        [headerFor('settlementAmount')]: settlementAmount.trim(),
        [headerFor('settlementDate')]: toSheetDate(settlementDateIso),
        [headerFor('claimRemarks')]: claimRemarks.trim(),
        [headerFor('documentLinks')]: documentLinks.trim(),
      };

      if (isMotor) {
        valuesByExactHeader[headerFor('vehicleNumber')] = vehicleNumber.trim().toUpperCase();
        valuesByExactHeader[headerFor('surveyorDetails')] = surveyorDetails.trim();
      } else {
        valuesByExactHeader[headerFor('patientName')] =
          patientName.trim() || customerName.trim();
        valuesByExactHeader[headerFor('patientRelation')] = patientRelation;
        valuesByExactHeader[headerFor('tpaName')] = resolvedTpa;
        valuesByExactHeader[headerFor('dischargeDate')] = toSheetDate(dischargeDateIso);
      }

      requestCreateClaim({
        category,
        recordLabel: `${finalClaimId} · ${customerName.trim()}`,
        uniqueIdentifierValue: finalClaimId,
        valuesByExactHeader,
      });
      onClose();
      return;
    }

    if (!editingClaim) return;
    const mod = editingClaim.sourceModule;
    const cm = mappings[mod]?.columnMap || {};
    const updates: Record<string, string> = {
      [cm.insuranceCompany || 'Insurance Company']: resolvedCompany,
      [cm.claimType || (mod === 'healthClaims' ? 'Claim Category' : 'Claim Type')]: claimType,
      [cm.claimStatus || 'Claim Status']: claimStatus,
      [cm.nextFollowUpDate || 'Next Follow-up Date']: toSheetDate(nextFollowUpIso),
      [cm.lastFollowUpDate || 'Last Follow-up Date']: todayStr,
      [cm.pendingDocuments || 'Pending Documents']: pendingDocuments.trim(),
      [cm.claimAmount || (mod === 'claims' ? 'Claim Amount' : 'Estimated Claim Amount')]:
        claimAmount.trim(),
      [cm.settlementAmount ||
      (mod === 'healthClaims' ? 'Approved / Settled Amount' : 'Settlement Amount')]:
        settlementAmount.trim(),
      [cm.settlementDate || 'Settlement Date']: toSheetDate(settlementDateIso),
      [cm.claimRemarks || 'Claim Remarks']: claimRemarks.trim(),
      [cm.documentLinks || 'Document Links']: documentLinks.trim(),
    };

    if (mod === 'motorClaims') {
      updates[cm.vehicleNumber || 'Vehicle Number'] = vehicleNumber.trim().toUpperCase();
      updates[cm.garageOrHospitalName || 'Garage / Workshop Name'] =
        garageOrHospitalName.trim();
      updates[cm.surveyorDetails || 'Surveyor Name & Contact'] = surveyorDetails.trim();
      updates[cm.dateOfIncident || 'Date of Accident'] = toSheetDate(dateOfIncidentIso);
    } else if (mod === 'healthClaims') {
      updates[cm.patientName || 'Patient Name'] = patientName.trim() || customerName.trim();
      updates[cm.patientRelation || 'Patient Relation'] = patientRelation;
      updates[cm.tpaName || 'TPA Name'] = resolvedTpa;
      updates[cm.garageOrHospitalName || 'Hospital Name'] = garageOrHospitalName.trim();
      updates[cm.dateOfIncident || 'Admission Date'] = toSheetDate(dateOfIncidentIso);
      updates[cm.dischargeDate || 'Discharge Date'] = toSheetDate(dischargeDateIso);
    } else {
      updates[cm.surveyorDetails || 'Surveyor Details'] = surveyorDetails.trim();
      updates[cm.dateOfIncident || 'Date of Incident'] = toSheetDate(dateOfIncidentIso);
    }

    requestRowUpdate({
      module: mod,
      rowNumber: editingClaim.sheetRowNumber,
      recordLabel: `${editingClaim.claimId} · ${editingClaim.customerName}`,
      originalRow: editingClaim.rawRow,
      updatesByExactHeader: updates,
      title: `Confirm ${isMotor ? 'Motor' : 'Health'} Claim Update`,
      description: `Update claim status and details in "${
        mappings[mod]?.sheetName || 'Claims Sheet'
      }" row #${editingClaim.sheetRowNumber}.`,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl bg-white border border-neutral-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
      >
        {/* Sticky Header */}
        <div
          className={`px-5 py-4 text-white flex items-center justify-between shrink-0 ${
            isMotor ? 'bg-[#064E3B]' : 'bg-[#0F5132]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              {isMotor ? <Car className="w-5 h-5" /> : <HeartPulse className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h3 className="font-display font-bold text-base truncate">
                {mode === 'create'
                  ? isMotor
                    ? 'Register Motor Claim · मोटार क्लेम'
                    : 'Register Health Claim · हेल्थ क्लेम'
                  : `Update ${isMotor ? 'Motor' : 'Health'} Claim · ${editingClaim?.claimId}`}
              </h3>
              <p className="text-[11px] text-emerald-100/90 truncate">
                {isMotor
                  ? 'Stores in separate Motor Claims Google Sheet'
                  : 'Stores in separate Health Claims Google Sheet'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg hover:bg-white/10 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Responsive Form Body */}
        <div className="p-4 sm:p-5 space-y-5 overflow-y-auto flex-1">
          {/* Quick Policy Auto-Fill Picker (only in create mode) */}
          {mode === 'create' && (isMotor ? motorPolicies.length > 0 : healthPolicies.length > 0) && (
            <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3.5 space-y-2 relative">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#064E3B]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  Quick Auto-Fill from {isMotor ? 'Motor' : 'Health'} Policy (नाव / गाडी / पॉलिसी निवडा)
                </span>
              </div>
              <div className="relative">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={policySearch}
                  onFocus={() => setShowPolicyDropdown(true)}
                  onChange={(e) => {
                    setPolicySearch(e.target.value);
                    setShowPolicyDropdown(true);
                  }}
                  placeholder={
                    isMotor
                      ? 'Search customer name, mobile, MH-XX vehicle no., policy no...'
                      : 'Search proposer name, mobile, policy no., insurer...'
                  }
                  className="w-full h-11 pl-9 pr-3 rounded-xl border border-emerald-300 bg-white text-sm focus:outline-none focus:border-[#059669]"
                />
              </div>
              {showPolicyDropdown && matchingPolicies.length > 0 && (
                <div className="max-h-48 overflow-y-auto rounded-xl border border-emerald-200 bg-white divide-y divide-neutral-100 shadow-lg">
                  {matchingPolicies.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => applyPolicySelection(item)}
                      className="w-full px-3 py-2.5 text-left hover:bg-emerald-50 transition-colors flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#0A0F0D] truncate">
                          {item.customerName} {item.mobile ? `· ${item.mobile}` : ''}
                        </div>
                        <div className="text-[11px] text-neutral-500 truncate">{item.subtitle}</div>
                      </div>
                      <span className="text-[11px] font-semibold text-[#059669] shrink-0">
                        Select
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Section 1: Customer & Policy Details */}
          <div className="space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
              1. Customer & Policy Details
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Claim ID
                </label>
                <input
                  type="text"
                  value={claimId}
                  readOnly={mode === 'edit'}
                  onChange={(e) => setClaimId(e.target.value)}
                  className={`w-full h-11 px-3 rounded-xl border border-neutral-300 text-sm font-mono ${
                    mode === 'edit' ? 'bg-neutral-100 text-neutral-600' : 'bg-white'
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Insurance Company (Dropdown) *
                </label>
                <select
                  value={isCustomCompanySelected ? '__OTHER__' : insuranceCompany}
                  onChange={(e) => {
                    const val = e.target.value;
                    setInsuranceCompany(val);
                    if (val !== '__OTHER__') setCustomCompany('');
                  }}
                  className="w-full h-11 px-3 rounded-xl border border-neutral-300 bg-white text-sm"
                >
                  <option value="">-- Select Insurance Company --</option>
                  {companyOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="__OTHER__">Other (Type Custom Company)</option>
                </select>
                {isCustomCompanySelected && (
                  <input
                    type="text"
                    value={customCompany}
                    onChange={(e) => setCustomCompany(e.target.value)}
                    placeholder="Enter insurance company name..."
                    className="mt-2 w-full h-11 px-3 rounded-xl border border-emerald-400 text-sm"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  {isMotor ? 'Customer Name *' : 'Proposer / Customer Name *'}
                </label>
                <input
                  type="text"
                  value={customerName}
                  readOnly={mode === 'edit'}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Full Name"
                  className={`w-full h-11 px-3 rounded-xl border border-neutral-300 text-sm ${
                    mode === 'edit' ? 'bg-neutral-100 text-neutral-600' : 'bg-white'
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Mobile Number *
                </label>
                <input
                  type="tel"
                  value={mobileNumber}
                  readOnly={mode === 'edit'}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  placeholder="10-digit Mobile"
                  className={`w-full h-11 px-3 rounded-xl border border-neutral-300 text-sm ${
                    mode === 'edit' ? 'bg-neutral-100 text-neutral-600' : 'bg-white'
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Policy Number *
                </label>
                <input
                  type="text"
                  value={policyNumber}
                  readOnly={mode === 'edit'}
                  onChange={(e) => setPolicyNumber(e.target.value)}
                  placeholder="Policy No."
                  className={`w-full h-11 px-3 rounded-xl border border-neutral-300 text-sm font-mono ${
                    mode === 'edit' ? 'bg-neutral-100 text-neutral-600' : 'bg-white'
                  }`}
                />
              </div>

              {isMotor ? (
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Vehicle Registration No. *
                  </label>
                  <input
                    type="text"
                    value={vehicleNumber}
                    onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                    placeholder="e.g. MH-14-DA-6283"
                    className="w-full h-11 px-3 rounded-xl border border-neutral-300 text-sm font-mono uppercase"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Patient Name
                  </label>
                  <input
                    type="text"
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    placeholder="Leave blank if same as Proposer"
                    className="w-full h-11 px-3 rounded-xl border border-neutral-300 text-sm"
                  />
                </div>
              )}

              {!isMotor && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      Patient Relation (Dropdown)
                    </label>
                    <select
                      value={patientRelation}
                      onChange={(e) => setPatientRelation(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-neutral-300 bg-white text-sm"
                    >
                      {PATIENT_RELATIONS.map((rel) => (
                        <option key={rel} value={rel}>
                          {rel}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      TPA Name (Dropdown)
                    </label>
                    <select
                      value={tpaName}
                      onChange={(e) => setTpaName(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-neutral-300 bg-white text-sm"
                    >
                      {HEALTH_TPA_OPTIONS.map((tpa) => (
                        <option key={tpa} value={tpa}>
                          {tpa}
                        </option>
                      ))}
                      <option value="__OTHER__">Other (Type Custom TPA)</option>
                    </select>
                    {tpaName === '__OTHER__' && (
                      <input
                        type="text"
                        value={customTpa}
                        onChange={(e) => setCustomTpa(e.target.value)}
                        placeholder="Enter TPA name..."
                        className="mt-2 w-full h-11 px-3 rounded-xl border border-emerald-400 text-sm"
                      />
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Section 2: Incident / Hospital & Status */}
          <div className="space-y-3 pt-2 border-t border-neutral-100">
            <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
              2. {isMotor ? 'Accident, Garage & Claim Stage' : 'Hospitalization & Claim Stage'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  {isMotor ? 'Claim Type (Dropdown)' : 'Claim Category (Dropdown)'}
                </label>
                <select
                  value={claimType}
                  onChange={(e) => setClaimType(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-neutral-300 bg-white text-sm"
                >
                  {typeList.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                  {!typeList.includes(claimType) && claimType && (
                    <option value={claimType}>{claimType}</option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Claim Status (Dropdown) *
                </label>
                <select
                  value={claimStatus}
                  onChange={(e) => setClaimStatus(e.target.value as ClaimStatus)}
                  className="w-full h-11 px-3 rounded-xl border border-emerald-400 bg-emerald-50/40 text-sm font-semibold text-[#064E3B]"
                >
                  {statusList.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  {isMotor ? 'Date of Accident' : 'Admission Date'}
                </label>
                <input
                  type="date"
                  value={dateOfIncidentIso}
                  onChange={(e) => setDateOfIncidentIso(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-neutral-300 text-sm"
                />
              </div>

              {!isMotor ? (
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Discharge Date (if discharged)
                  </label>
                  <input
                    type="date"
                    value={dischargeDateIso}
                    onChange={(e) => setDischargeDateIso(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-neutral-300 text-sm"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Surveyor Name & Mobile
                  </label>
                  <input
                    type="text"
                    value={surveyorDetails}
                    onChange={(e) => setSurveyorDetails(e.target.value)}
                    placeholder="Surveyor name / contact"
                    className="w-full h-11 px-3 rounded-xl border border-neutral-300 text-sm"
                  />
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  {isMotor ? 'Garage / Workshop Name & City' : 'Hospital Name & City'}
                </label>
                <input
                  type="text"
                  value={garageOrHospitalName}
                  onChange={(e) => setGarageOrHospitalName(e.target.value)}
                  placeholder={
                    isMotor
                      ? 'e.g. Chowgule Ford Workshop, Pune'
                      : 'e.g. Sahyadri Super Speciality Hospital, Pune'
                  }
                  className="w-full h-11 px-3 rounded-xl border border-neutral-300 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Amounts, Follow-up & Pending Docs */}
          <div className="space-y-3 pt-2 border-t border-neutral-100">
            <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
              3. Claim Amounts, Follow-up & Pending Docs
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Estimated Claim Amount (₹)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={claimAmount}
                  onChange={(e) => setClaimAmount(e.target.value)}
                  placeholder="e.g. 45000"
                  className="w-full h-11 px-3 rounded-xl border border-neutral-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  {isMotor ? 'Settlement Amount (₹)' : 'Approved / Settled Amount (₹)'}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={settlementAmount}
                  onChange={(e) => setSettlementAmount(e.target.value)}
                  placeholder="Approved amount"
                  className="w-full h-11 px-3 rounded-xl border border-neutral-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Next Follow-up Date
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={nextFollowUpIso}
                    onChange={(e) => setNextFollowUpIso(e.target.value)}
                    className="flex-1 h-11 px-3 rounded-xl border border-neutral-300 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setNextFollowUpIso(addDaysIso(3))}
                    className="h-11 px-2.5 rounded-xl border border-neutral-300 text-xs font-semibold hover:bg-neutral-50 shrink-0"
                  >
                    +3d
                  </button>
                  <button
                    type="button"
                    onClick={() => setNextFollowUpIso(addDaysIso(7))}
                    className="h-11 px-2.5 rounded-xl border border-neutral-300 text-xs font-semibold hover:bg-neutral-50 shrink-0"
                  >
                    +7d
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Settlement Date (optional)
                </label>
                <input
                  type="date"
                  value={settlementDateIso}
                  onChange={(e) => setSettlementDateIso(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-neutral-300 text-sm"
                />
              </div>

              {/* 1-Click Pending Docs Chips */}
              <div className="sm:col-span-2 space-y-2">
                <label className="block text-xs font-semibold text-neutral-700">
                  Pending Documents (१-क्लिक निवड करा)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {docChips.map((chip) => {
                    const active = selectedDocTokens.some(
                      (t) => t.toLowerCase() === chip.toLowerCase()
                    );
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => toggleDocChip(chip)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors inline-flex items-center gap-1 ${
                          active
                            ? 'bg-amber-600 text-white border-amber-600'
                            : 'bg-neutral-50 text-neutral-700 border-neutral-300 hover:bg-amber-50'
                        }`}
                      >
                        {active && <Check className="w-3 h-3" />}
                        <span>{chip}</span>
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={pendingDocuments}
                  onChange={(e) => setPendingDocuments(e.target.value)}
                  placeholder="Selected docs appear here (or type additional docs)..."
                  className="w-full h-11 px-3 rounded-xl border border-neutral-300 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Document Drive Link (optional)
                </label>
                <input
                  type="url"
                  value={documentLinks}
                  onChange={(e) => setDocumentLinks(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  className="w-full h-11 px-3 rounded-xl border border-neutral-300 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Status Notes / Remarks (ग्राहकालाही दिसू शकतील)
                </label>
                <textarea
                  rows={2}
                  value={claimRemarks}
                  onChange={(e) => setClaimRemarks(e.target.value)}
                  placeholder="e.g. Surveyor inspection done, waiting for final repair invoice."
                  className="w-full p-3 rounded-xl border border-neutral-300 text-sm"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="px-4 sm:px-5 py-3.5 bg-neutral-50 border-t border-neutral-200 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-11 px-4 rounded-xl border border-neutral-300 bg-white text-sm font-semibold text-neutral-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="h-11 px-5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-semibold"
          >
            {mode === 'create' ? 'Review & Save to Sheet' : 'Review & Update Sheet'}
          </button>
        </div>
      </form>
    </div>
  );
};
