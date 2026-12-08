import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileWarning,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { CLAIM_STATUSES, ClaimRecord, ClaimStatus } from '../types/crm';
import { useCRM } from '../context/CRMContext';
import { CommunicationButtons } from '../components/CommunicationButtons';
import { formatIndianDate, formatINR, normalizeUrl } from '../utils/formatters';

export const ClaimsView: React.FC = () => {
  const {
    claims,
    mappings,
    globalSearch,
    permissions,
    requestRowUpdate,
    requestRowAppend,
    setActiveSection,
    pushToast,
  } = useCRM();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [onlyOverdue, setOnlyOverdue] = useState(false);
  const [editingClaim, setEditingClaim] = useState<ClaimRecord | null>(null);
  const [editStatus, setEditStatus] = useState<ClaimStatus>('Under Process');
  const [editNextFollowUp, setEditNextFollowUp] = useState('');
  const [editSettlementAmt, setEditSettlementAmt] = useState('');
  const [editPendingDocs, setEditPendingDocs] = useState('');
  const [editRemarks, setEditRemarks] = useState('');
  const [showAddClaim, setShowAddClaim] = useState(false);
  const [newClaimForm, setNewClaimForm] = useState({
    claimId: '',
    customerName: '',
    mobileNumber: '',
    policyNumber: '',
    insuranceCompany: '',
    claimType: 'Motor Claim',
    claimAmount: '',
    claimStatus: 'New Claim' as ClaimStatus,
    nextFollowUpDate: '',
    claimRemarks: '',
  });

  const isMapped = mappings.claims.enabled && Boolean(mappings.claims.spreadsheetId);
  const q = (search || globalSearch).trim().toLowerCase();

  const filteredClaims = useMemo(() => {
    return claims.filter((c) => {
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
        c.insuranceCompany.toLowerCase().includes(q)
      );
    });
  }, [claims, onlyOverdue, statusFilter, q]);

  const openEditor = (cl: ClaimRecord) => {
    setEditingClaim(cl);
    const matchedStatus =
      CLAIM_STATUSES.find((s) => s.toLowerCase() === cl.claimStatus.toLowerCase()) || 'Under Process';
    setEditStatus(matchedStatus);
    setEditNextFollowUp(cl.nextFollowUpDate);
    setEditSettlementAmt(cl.settlementAmount);
    setEditPendingDocs(cl.pendingDocuments);
    setEditRemarks(cl.claimRemarks);
  };

  const handleSaveClaimEdit = () => {
    if (!editingClaim) return;
    const cm = mappings.claims.columnMap;
    const updates: Record<string, string> = {
      [cm.claimStatus || 'Claim Status']: editStatus,
      [cm.nextFollowUpDate || 'Next Follow-up Date']: editNextFollowUp,
      [cm.settlementAmount || 'Settlement Amount']: editSettlementAmt,
      [cm.pendingDocuments || 'Pending Documents']: editPendingDocs,
      [cm.claimRemarks || 'Claim Remarks']: editRemarks,
      [cm.lastFollowUpDate || 'Last Follow-up Date']: new Date().toLocaleDateString('en-GB'),
    };
    requestRowUpdate({
      module: 'claims',
      rowNumber: editingClaim.sheetRowNumber,
      recordLabel: `${editingClaim.claimId} · ${editingClaim.customerName}`,
      originalRow: editingClaim.rawRow,
      updatesByExactHeader: updates,
      title: 'Confirm Claim Status Update',
      description: `Save updated claim stage and follow-up remarks to your Claim Management Google Sheet row #${editingClaim.sheetRowNumber}.`,
    });
    setEditingClaim(null);
  };

  const handleAddClaim = () => {
    if (!newClaimForm.customerName.trim() || !newClaimForm.policyNumber.trim()) {
      pushToast('error', 'Customer Name and Policy Number are required.');
      return;
    }
    const cm = mappings.claims.columnMap;
    const claimId = newClaimForm.claimId.trim() || `CLM-${Date.now().toString().slice(-6)}`;
    requestRowAppend({
      module: 'claims',
      recordLabel: `${claimId} · ${newClaimForm.customerName}`,
      uniqueIdentifierValue: claimId,
      valuesByExactHeader: {
        [cm.claimId || 'Claim ID']: claimId,
        [cm.customerName || 'Customer Name']: newClaimForm.customerName,
        [cm.mobileNumber || 'Mobile Number']: newClaimForm.mobileNumber,
        [cm.policyNumber || 'Policy Number']: newClaimForm.policyNumber,
        [cm.insuranceCompany || 'Insurance Company']: newClaimForm.insuranceCompany,
        [cm.claimType || 'Claim Type']: newClaimForm.claimType,
        [cm.claimRegistrationDate || 'Claim Registration Date']: new Date().toLocaleDateString('en-GB'),
        [cm.claimAmount || 'Claim Amount']: newClaimForm.claimAmount,
        [cm.claimStatus || 'Claim Status']: newClaimForm.claimStatus,
        [cm.nextFollowUpDate || 'Next Follow-up Date']: newClaimForm.nextFollowUpDate,
        [cm.claimRemarks || 'Claim Remarks']: newClaimForm.claimRemarks,
      },
    });
    setShowAddClaim(false);
  };

  const overdueCount = claims.filter((c) => c.isOverdueFollowUp).length;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-white border border-neutral-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold text-[#0A0F0D]">
              Claim Management System
            </h1>
            <p className="text-xs text-neutral-500 mt-0.5 tabular-nums">
              {claims.length} total claims · {overdueCount} overdue follow-ups
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setOnlyOverdue((v) => !v)}
              className={`h-10 px-3.5 rounded-xl text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 ${
                onlyOverdue
                  ? 'bg-red-600 text-white border-red-600'
                  : 'bg-white text-red-700 border-red-200 hover:bg-red-50'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Overdue Follow-ups ({overdueCount})</span>
            </button>
            {permissions.manageClaims && isMapped && (
              <button
                type="button"
                onClick={() => setShowAddClaim(true)}
                className="h-10 px-4 rounded-xl bg-[#059669] text-white text-xs font-semibold hover:bg-[#047857] inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Register Claim</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-8 relative">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Claim ID, Customer Name, Mobile, Policy Number, Insurer..."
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
              <option value="all">All 10 Claim Stages</option>
              {CLAIM_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {!isMapped ? (
        <div className="rounded-2xl bg-white border border-neutral-200 p-8 text-center space-y-3">
          <FileWarning className="w-10 h-10 text-[#059669] mx-auto" />
          <h3 className="font-display font-bold text-base">
            Connect Your Claim Management Google Sheet
          </h3>
          <p className="text-xs text-neutral-600 max-w-md mx-auto">
            Map your Claim Management worksheet in Settings to track live 10-stage claim timelines, surveyor notes, pending documents, and settlements.
          </p>
          <button
            type="button"
            onClick={() => setActiveSection('settings')}
            className="h-10 px-4 rounded-xl bg-[#064E3B] text-white text-xs font-semibold"
          >
            Connect Claims Sheet
          </button>
        </div>
      ) : filteredClaims.length === 0 ? (
        <div className="rounded-2xl bg-white border border-neutral-200 p-8 text-center text-sm text-neutral-500">
          No claims matched your search or status filter.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredClaims.map((cl) => {
            const stageIdx = Math.max(
              0,
              CLAIM_STATUSES.findIndex(
                (s) => s.toLowerCase() === cl.claimStatus.toLowerCase()
              )
            );
            const docHref = normalizeUrl(cl.documentLinks);
            return (
              <div
                key={cl.id}
                className={`rounded-2xl bg-white border p-5 space-y-4 ${
                  cl.isOverdueFollowUp ? 'border-red-300' : 'border-neutral-200'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#064E3B]">{cl.claimId}</span>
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
                      <span>Policy: <strong className="font-mono text-[#0A0F0D]">{cl.policyNumber || '—'}</strong></span>
                      <span>Insurer: {cl.insuranceCompany || '—'}</span>
                      <span>Type: {cl.claimType || '—'}</span>
                      <span>Claim Amt: <strong className="font-mono">{formatINR(cl.claimAmountNumeric)}</strong></span>
                      {cl.settlementAmountNumeric > 0 && (
                        <span>
                          Settled: <strong className="font-mono text-[#059669]">{formatINR(cl.settlementAmountNumeric)}</strong>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <CommunicationButtons
                      customerName={cl.customerName}
                      mobile={cl.mobileNumber}
                      moduleLabel="Claim Management"
                      defaultTemplateId="claim_followup"
                      policyOrClaimId={cl.claimId}
                      variables={{
                        CustomerName: cl.customerName,
                        ClaimID: cl.claimId,
                        PolicyNumber: cl.policyNumber,
                        InsuranceCompany: cl.insuranceCompany,
                      }}
                    />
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
                        onClick={() => openEditor(cl)}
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
                    {CLAIM_STATUSES.map((stage, idx) => {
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
                                idx === CLAIM_STATUSES.length - 1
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
                    <span className="text-neutral-500">Surveyor: </span>
                    <span className="font-medium text-[#0A0F0D]">{cl.surveyorDetails || '—'}</span>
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

      {/* Update Claim Modal */}
      {editingClaim && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4">
          <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white border border-neutral-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-[#064E3B] text-white flex items-center justify-between">
              <h3 className="font-display font-bold text-base">
                Update Claim · {editingClaim.claimId}
              </h3>
              <button type="button" onClick={() => setEditingClaim(null)} className="p-1.5 rounded-lg hover:bg-white/10">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Claim Status</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as ClaimStatus)}
                  className="w-full h-10 px-3 rounded-xl border border-neutral-300 text-sm"
                >
                  {CLAIM_STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">Next Follow-up Date</label>
                  <input
                    type="text"
                    value={editNextFollowUp}
                    onChange={(e) => setEditNextFollowUp(e.target.value)}
                    placeholder="DD/MM/YYYY"
                    className="w-full h-10 px-3 rounded-xl border border-neutral-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">Settlement Amount (₹)</label>
                  <input
                    type="text"
                    value={editSettlementAmt}
                    onChange={(e) => setEditSettlementAmt(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-neutral-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Pending Documents</label>
                <input
                  type="text"
                  value={editPendingDocs}
                  onChange={(e) => setEditPendingDocs(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-neutral-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Claim Remarks</label>
                <textarea
                  rows={3}
                  value={editRemarks}
                  onChange={(e) => setEditRemarks(e.target.value)}
                  className="w-full p-3 rounded-xl border border-neutral-300 text-sm"
                />
              </div>
            </div>
            <div className="px-5 py-4 bg-neutral-50 border-t border-neutral-200 flex justify-end gap-2">
              <button type="button" onClick={() => setEditingClaim(null)} className="h-10 px-4 rounded-xl border border-neutral-300 bg-white text-sm font-semibold">
                Cancel
              </button>
              <button type="button" onClick={handleSaveClaimEdit} className="h-10 px-5 rounded-xl bg-[#059669] text-white text-sm font-semibold">
                Review & Save to Sheet
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Register New Claim Modal */}
      {showAddClaim && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4">
          <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white border border-neutral-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-[#064E3B] text-white flex items-center justify-between">
              <h3 className="font-display font-bold text-base">Register New Claim</h3>
              <button type="button" onClick={() => setShowAddClaim(false)} className="p-1.5 rounded-lg hover:bg-white/10">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[70vh] overflow-y-auto">
              {(
                [
                  ['claimId', 'Claim ID (auto if blank)'],
                  ['customerName', 'Customer Name *'],
                  ['mobileNumber', 'Mobile Number *'],
                  ['policyNumber', 'Policy Number *'],
                  ['insuranceCompany', 'Insurance Company'],
                  ['claimType', 'Claim Type'],
                  ['claimAmount', 'Claim Amount (₹)'],
                  ['nextFollowUpDate', 'Next Follow-up Date (DD/MM/YYYY)'],
                ] as const
              ).map(([field, label]) => (
                <div key={field}>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">{label}</label>
                  <input
                    type="text"
                    value={newClaimForm[field]}
                    onChange={(e) => setNewClaimForm({ ...newClaimForm, [field]: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-neutral-300 text-sm"
                  />
                </div>
              ))}
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Remarks</label>
                <textarea
                  rows={2}
                  value={newClaimForm.claimRemarks}
                  onChange={(e) => setNewClaimForm({ ...newClaimForm, claimRemarks: e.target.value })}
                  className="w-full p-3 rounded-xl border border-neutral-300 text-sm"
                />
              </div>
            </div>
            <div className="px-5 py-4 bg-neutral-50 border-t border-neutral-200 flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddClaim(false)} className="h-10 px-4 rounded-xl border border-neutral-300 bg-white text-sm font-semibold">
                Cancel
              </button>
              <button type="button" onClick={handleAddClaim} className="h-10 px-5 rounded-xl bg-[#059669] text-white text-sm font-semibold">
                Review & Append to Sheet
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
