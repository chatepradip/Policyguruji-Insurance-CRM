import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileWarning,
  HeartPulse,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Share2,
} from 'lucide-react';
import {
  CLAIM_STATUSES,
  ClaimRecord,
  HEALTH_CLAIM_STATUSES,
  MOTOR_CLAIM_STATUSES,
} from '../types/crm';
import { useCRM } from '../context/CRMContext';
import { ClaimFormModal } from '../components/ClaimFormModal';
import {
  formatIndianDate,
  formatINR,
  normalizeUrl,
} from '../utils/formatters';
import { openCustomerDialer } from '../utils/communication';
import { buildCustomerTrackingUrl } from '../services/claimTracking';

type ClaimTab = 'all' | 'motor' | 'health';

export const ClaimsView: React.FC = () => {
  const {
    claims,
    mappings,
    globalSearch,
    permissions,
    openWhatsAppComposer,
    logCommunication,
    setActiveSection,
    pushToast,
  } = useCRM();

  const [claimTab, setClaimTab] = useState<ClaimTab>('all');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [onlyOverdue, setOnlyOverdue] = useState(false);

  const [modalState, setModalState] = useState<
    | { mode: 'create'; category: 'motor' | 'health'; editingClaim?: null }
    | { mode: 'edit'; category: 'motor' | 'health'; editingClaim: ClaimRecord }
    | null
  >(null);

  const hasAnyClaimsSheet =
    (mappings.motorClaims?.enabled && Boolean(mappings.motorClaims?.spreadsheetId)) ||
    (mappings.healthClaims?.enabled && Boolean(mappings.healthClaims?.spreadsheetId)) ||
    (mappings.claims?.enabled && Boolean(mappings.claims?.spreadsheetId));

  const q = (search || globalSearch).trim().toLowerCase();

  const motorCount = useMemo(
    () => claims.filter((c) => c.claimCategory === 'motor').length,
    [claims]
  );
  const healthCount = useMemo(
    () => claims.filter((c) => c.claimCategory === 'health').length,
    [claims]
  );

  const availableStatuses = useMemo(() => {
    const merged = new Set<string>([
      ...MOTOR_CLAIM_STATUSES,
      ...HEALTH_CLAIM_STATUSES,
    ]);
    return Array.from(merged);
  }, []);

  const filteredClaims = useMemo(() => {
    return claims.filter((c) => {
      if (claimTab === 'motor' && c.claimCategory !== 'motor') return false;
      if (claimTab === 'health' && c.claimCategory !== 'health') return false;
      if (onlyOverdue && !c.isOverdueFollowUp) return false;
      if (statusFilter !== 'all' && c.claimStatus.toLowerCase() !== statusFilter.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return (
        c.claimId.toLowerCase().includes(q) ||
        c.customerName.toLowerCase().includes(q) ||
        c.mobileNumber.toLowerCase().includes(q) ||
        c.policyNumber.toLowerCase().includes(q) ||
        c.insuranceCompany.toLowerCase().includes(q) ||
        (c.vehicleNumber || '').toLowerCase().includes(q) ||
        (c.garageOrHospitalName || '').toLowerCase().includes(q) ||
        (c.patientName || '').toLowerCase().includes(q)
      );
    });
  }, [claims, claimTab, onlyOverdue, statusFilter, q]);

  const overdueCount = claims.filter((c) => c.isOverdueFollowUp).length;

  const handleCall = (cl: ClaimRecord) => {
    const res = openCustomerDialer(cl.mobileNumber);
    if (!res.ok) {
      pushToast('error', res.error || 'Valid mobile number not found.');
      return;
    }
    logCommunication({
      channel: 'Call',
      customerName: cl.customerName,
      mobileNumber: res.normalized?.display || cl.mobileNumber,
      module: 'Claim Management',
      policyOrClaimId: cl.claimId,
    });
  };

  const handleWhatsAppStatus = (cl: ClaimRecord) => {
    const trackUrl = buildCustomerTrackingUrl(cl.claimId);
    const isHealth = cl.claimCategory === 'health';
    const vehicleOrHospital = isHealth
      ? [cl.patientName || cl.customerName, cl.garageOrHospitalName].filter(Boolean).join(' · ')
      : [cl.vehicleNumber, cl.garageOrHospitalName].filter(Boolean).join(' · ');

    openWhatsAppComposer({
      customerName: cl.customerName,
      mobile: cl.mobileNumber,
      moduleLabel: isHealth ? 'Health Claim Status' : 'Motor Claim Status',
      defaultTemplateId: isHealth ? 'health_claim_status' : 'motor_claim_status',
      defaultLanguage: 'mr',
      policyOrClaimId: cl.claimId,
      variables: {
        CustomerName: cl.customerName,
        MobileNumber: cl.mobileNumber,
        ClaimID: cl.claimId,
        PolicyNumber: cl.policyNumber,
        InsuranceCompany: cl.insuranceCompany,
        ClaimStatus: cl.claimStatus,
        VehicleNumber: cl.vehicleNumber,
        VehicleOrHospital: vehicleOrHospital || '—',
        PendingDocuments: cl.pendingDocuments,
        NextFollowUpDate: cl.nextFollowUpDate ? formatIndianDate(cl.nextFollowUpDate) : '',
        ApprovedAmount: cl.settlementAmountNumeric > 0 ? formatINR(cl.settlementAmountNumeric) : '',
        ClaimRemarks: cl.claimRemarks,
        TrackingLink: trackUrl,
      },
    });
  };

  const handleCopyTrackLink = async (cl: ClaimRecord) => {
    const url = buildCustomerTrackingUrl(cl.claimId);
    try {
      await navigator.clipboard.writeText(url);
      pushToast('success', `Customer Live Tracking Link copied (${cl.claimId})!`);
    } catch {
      pushToast('info', url);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Register Actions */}
      <div className="rounded-2xl bg-white border border-neutral-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold text-[#0A0F0D]">
              Claim Management System · मोटार व हेल्थ क्लेम्स
            </h1>
            <p className="text-xs text-neutral-500 mt-0.5 tabular-nums">
              {claims.length} total claims ({motorCount} Motor · {healthCount} Health) · {overdueCount} overdue follow-ups
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setOnlyOverdue((v) => !v)}
              className={`h-10 px-3 rounded-xl text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 ${
                onlyOverdue
                  ? 'bg-red-600 text-white border-red-600'
                  : 'bg-white text-red-700 border-red-200 hover:bg-red-50'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Overdue ({overdueCount})</span>
            </button>

            {permissions.manageClaims && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setModalState({ mode: 'create', category: 'motor', editingClaim: null })
                  }
                  className="h-10 px-3.5 rounded-xl bg-[#064E3B] text-white text-xs font-semibold hover:bg-[#043d2e] inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <Car className="w-3.5 h-3.5" />
                  <span>Motor Claim</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setModalState({ mode: 'create', category: 'health', editingClaim: null })
                  }
                  className="h-10 px-3.5 rounded-xl bg-[#059669] text-white text-xs font-semibold hover:bg-[#047857] inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <HeartPulse className="w-3.5 h-3.5" />
                  <span>Health Claim</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Sub-tabs: All / Motor / Health */}
        <div className="flex flex-wrap items-center gap-2 border-t border-neutral-100 pt-3">
          {(
            [
              { id: 'all', label: `All Claims (${claims.length})` },
              { id: 'motor', label: `Motor Claims (${motorCount})` },
              { id: 'health', label: `Health Claims (${healthCount})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setClaimTab(t.id)}
              className={`h-9 px-3.5 rounded-xl text-xs font-semibold transition-colors ${
                claimTab === t.id
                  ? 'bg-[#064E3B] text-white'
                  : 'bg-[#F8FAF9] text-neutral-700 border border-neutral-200 hover:bg-emerald-50'
              }`}
            >
              {t.label}
            </button>
          ))}

          <div className="ml-auto flex items-center gap-2 text-[11px] text-neutral-500">
            <span>
              Motor Sheet:{' '}
              <strong className={mappings.motorClaims?.enabled ? 'text-[#059669]' : 'text-amber-700'}>
                {mappings.motorClaims?.enabled ? 'Connected' : 'Auto-creates on 1st claim'}
              </strong>
            </span>
            <span>·</span>
            <span>
              Health Sheet:{' '}
              <strong className={mappings.healthClaims?.enabled ? 'text-[#059669]' : 'text-amber-700'}>
                {mappings.healthClaims?.enabled ? 'Connected' : 'Auto-creates on 1st claim'}
              </strong>
            </span>
          </div>
        </div>

        {/* Search & Status Filter */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-8 relative">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Claim ID, Customer, Mobile, Vehicle No., Hospital, Policy No., Insurer..."
              className="w-full h-10 pl-10 pr-3 rounded-xl border border-neutral-300 bg-[#F8FAF9] text-sm focus:outline-none focus:border-[#059669] focus:bg-white"
            />
          </div>
          <div className="md:col-span-4">
            <select
              aria-label="Filter by claim status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-neutral-300 bg-white text-xs font-semibold"
            >
              <option value="all">All Claim Stages</option>
              {availableStatuses.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Claims List / Empty State */}
      {!hasAnyClaimsSheet && claims.length === 0 ? (
        <div className="rounded-2xl bg-white border border-neutral-200 p-8 text-center space-y-4">
          <FileWarning className="w-10 h-10 text-[#059669] mx-auto" />
          <div className="space-y-1">
            <h3 className="font-display font-bold text-base">
              Register Your First Motor or Health Claim
            </h3>
            <p className="text-xs text-neutral-600 max-w-lg mx-auto">
              Motor व Health क्लेमसाठी स्वतंत्र Google Sheets तयार होतील (किंवा तुम्ही Settings मधून आधीची Sheet जोडू शकता). प्रत्येक क्लेमची लाईव्ह ट्रॅकिंग लिंक WhatsApp वर पाठवता येते.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {permissions.manageClaims && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setModalState({ mode: 'create', category: 'motor', editingClaim: null })
                  }
                  className="h-10 px-4 rounded-xl bg-[#064E3B] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Car className="w-4 h-4" />
                  <span>+ Motor Claim Register करा</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setModalState({ mode: 'create', category: 'health', editingClaim: null })
                  }
                  className="h-10 px-4 rounded-xl bg-[#059669] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <HeartPulse className="w-4 h-4" />
                  <span>+ Health Claim Register करा</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setActiveSection('settings')}
              className="h-10 px-4 rounded-xl border border-neutral-300 bg-white text-neutral-700 text-xs font-semibold"
            >
              Connect Existing Sheet
            </button>
          </div>
        </div>
      ) : filteredClaims.length === 0 ? (
        <div className="rounded-2xl bg-white border border-neutral-200 p-8 text-center text-sm text-neutral-500">
          No claims matched your search or status filter.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredClaims.map((cl) => {
            const isHealth = cl.claimCategory === 'health';
            const stages =
              cl.claimCategory === 'motor'
                ? MOTOR_CLAIM_STATUSES
                : isHealth
                ? HEALTH_CLAIM_STATUSES
                : CLAIM_STATUSES;
            const stageIdx = Math.max(
              0,
              stages.findIndex(
                (s) => s.toLowerCase() === cl.claimStatus.toLowerCase()
              )
            );
            const docHref = normalizeUrl(cl.documentLinks);
            const trackUrl = buildCustomerTrackingUrl(cl.claimId);

            return (
              <div
                key={cl.id}
                className={`rounded-2xl bg-white border p-4 sm:p-5 space-y-4 ${
                  cl.isOverdueFollowUp ? 'border-red-300' : 'border-neutral-200'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold ${
                          isHealth
                            ? 'bg-emerald-50 text-[#059669] border border-emerald-200'
                            : cl.claimCategory === 'motor'
                            ? 'bg-slate-100 text-[#064E3B] border border-slate-200'
                            : 'bg-neutral-100 text-neutral-700'
                        }`}
                      >
                        {isHealth ? (
                          <HeartPulse className="w-3 h-3" />
                        ) : (
                          <Car className="w-3 h-3" />
                        )}
                        <span>
                          {isHealth ? 'Health' : cl.claimCategory === 'motor' ? 'Motor' : 'Claim'}
                        </span>
                      </span>
                      <span className="font-mono text-xs font-bold text-[#064E3B]">
                        {cl.claimId}
                      </span>
                      <span className="text-neutral-300">·</span>
                      <span className="font-display font-bold text-base text-[#0A0F0D]">
                        {cl.customerName || 'Unnamed Customer'}
                      </span>
                      <span className="text-neutral-300">·</span>
                      <span
                        className={`text-xs font-semibold ${
                          cl.claimStatus.toLowerCase() === 'settled' ||
                          cl.claimStatus.toLowerCase() === 'approved'
                            ? 'text-[#059669]'
                            : cl.claimStatus.toLowerCase() === 'rejected'
                            ? 'text-red-600'
                            : 'text-amber-700'
                        }`}
                      >
                        {cl.claimStatus}
                      </span>
                      {cl.isOverdueFollowUp && (
                        <span className="text-xs font-bold text-red-600">
                          · Overdue Follow-up
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-neutral-600 flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
                      {cl.vehicleNumber && (
                        <span>
                          Vehicle: <strong className="font-mono text-[#0A0F0D]">{cl.vehicleNumber}</strong>
                        </span>
                      )}
                      {cl.patientName && (
                        <span>
                          Patient: <strong className="text-[#0A0F0D]">{cl.patientName}</strong>
                          {cl.patientRelation ? ` (${cl.patientRelation})` : ''}
                        </span>
                      )}
                      <span>
                        Policy: <strong className="font-mono text-[#0A0F0D]">{cl.policyNumber || '—'}</strong>
                      </span>
                      <span>Insurer: {cl.insuranceCompany || '—'}</span>
                      {cl.tpaName && <span>TPA: {cl.tpaName}</span>}
                      <span>Type: {cl.claimType || '—'}</span>
                      <span>
                        Claim Amt: <strong className="font-mono">{formatINR(cl.claimAmountNumeric)}</strong>
                      </span>
                      {cl.settlementAmountNumeric > 0 && (
                        <span>
                          Settled: <strong className="font-mono text-[#059669]">{formatINR(cl.settlementAmountNumeric)}</strong>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCall(cl)}
                      className="h-9 px-3 rounded-lg bg-[#064E3B] text-white hover:bg-[#053e2f] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Call</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleWhatsAppStatus(cl)}
                      className="h-9 px-3 rounded-lg bg-[#16A34A] text-white hover:bg-[#15803D] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp Status</span>
                    </button>

                    <div className="inline-flex rounded-lg border border-neutral-300 overflow-hidden bg-white">
                      <a
                        href={trackUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open Customer Claim Status Page"
                        className="h-9 px-2.5 text-xs font-semibold text-[#064E3B] hover:bg-emerald-50 inline-flex items-center gap-1"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Status Page</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopyTrackLink(cl)}
                        title="Copy Customer Tracking Link"
                        className="h-9 px-2 border-l border-neutral-200 text-neutral-600 hover:bg-neutral-50 inline-flex items-center"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {docHref && (
                      <a
                        href={docHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-9 px-3 rounded-lg border border-neutral-300 text-xs font-semibold text-[#0A0F0D] inline-flex items-center gap-1"
                      >
                        <span>Docs</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}

                    {permissions.manageClaims && (
                      <button
                        type="button"
                        onClick={() =>
                          setModalState({
                            mode: 'edit',
                            category: isHealth ? 'health' : 'motor',
                            editingClaim: cl,
                          })
                        }
                        className="h-9 px-3 rounded-lg bg-[#0A0F0D] text-white text-xs font-semibold hover:bg-neutral-800"
                      >
                        Update Status
                      </button>
                    )}
                  </div>
                </div>

                {/* Claim Tracking Timeline */}
                <div className="pt-2 overflow-x-auto">
                  <div className="flex items-center min-w-[640px] gap-1">
                    {stages.map((stage, idx) => {
                      const done = idx < stageIdx;
                      const current = idx === stageIdx;
                      return (
                        <div key={stage} className="flex-1 flex flex-col items-center text-center">
                          <div className="w-full flex items-center">
                            <div
                              className={`h-0.5 flex-1 ${
                                idx === 0 ? 'bg-transparent' : done || current ? 'bg-[#059669]' : 'bg-neutral-200'
                              }`}
                            />
                            <div
                              className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                                current
                                  ? 'bg-[#064E3B] text-white ring-4 ring-emerald-100'
                                  : done
                                  ? 'bg-[#059669] text-white'
                                  : 'bg-neutral-200 text-neutral-500'
                              }`}
                            >
                              {done ? <CheckCircle2 className="w-3.5 h-3.5" /> : idx + 1}
                            </div>
                            <div
                              className={`h-0.5 flex-1 ${
                                idx === stages.length - 1
                                  ? 'bg-transparent'
                                  : done
                                  ? 'bg-[#059669]'
                                  : 'bg-neutral-200'
                              }`}
                            />
                          </div>
                          <span
                            className={`mt-1.5 text-[10px] leading-tight ${
                              current ? 'font-bold text-[#064E3B]' : 'text-neutral-500'
                            }`}
                          >
                            {stage}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Metadata Footer */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-neutral-100 text-xs">
                  <div>
                    <span className="text-neutral-500">
                      {isHealth ? 'Hospital: ' : 'Garage / Surveyor: '}
                    </span>
                    <span className="font-medium text-[#0A0F0D]">
                      {[cl.garageOrHospitalName, cl.surveyorDetails].filter(Boolean).join(' · ') || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-neutral-500">Pending Docs: </span>
                    <span className="font-medium text-amber-800">{cl.pendingDocuments || 'None listed'}</span>
                  </div>
                  <div className="tabular-nums">
                    <span className="text-neutral-500">Next Follow-up: </span>
                    <span className={cl.isOverdueFollowUp ? 'font-bold text-red-600' : 'font-medium text-[#0A0F0D]'}>
                      {formatIndianDate(cl.nextFollowUpDate)}
                    </span>
                  </div>
                  {cl.claimRemarks && (
                    <div className="sm:col-span-3 text-neutral-700 bg-[#F8FAF9] p-2.5 rounded-lg">
                      <span className="font-semibold text-neutral-500">Remarks: </span>
                      {cl.claimRemarks}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalState && (
        <ClaimFormModal
          mode={modalState.mode}
          category={modalState.category}
          editingClaim={modalState.editingClaim}
          onClose={() => setModalState(null)}
        />
      )}
    </div>
  );
};
