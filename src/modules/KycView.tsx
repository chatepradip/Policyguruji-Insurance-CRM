import React, { useMemo, useRef, useState } from 'react';
import {
  ExternalLink,
  Eye,
  EyeOff,
  FolderLock,
  Lock,
  Search,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { KYC_STATUSES, KycRecord } from '../types/crm';
import { useCRM } from '../context/CRMContext';
import { CommunicationButtons } from '../components/CommunicationButtons';
import { maskAadhaar, maskPAN, normalizeUrl } from '../utils/formatters';

export const KycView: React.FC = () => {
  const {
    kycRecords,
    mappings,
    globalSearch,
    permissions,
    activeRole,
    requestRowUpdate,
    requestKycDriveUpload,
    addAuditLog,
    setActiveSection,
    pushToast,
  } = useCRM();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [unmaskedIds, setUnmaskedIds] = useState<Record<string, boolean>>({});
  const [uploadTarget, setUploadTarget] = useState<{
    record: KycRecord;
    docType: 'PAN Card' | 'Aadhaar Card' | 'RC Book' | 'Driving Licence' | 'Other Document';
    exactHeader: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isMapped = mappings.kyc.enabled && Boolean(mappings.kyc.spreadsheetId);
  const q = (search || globalSearch).trim().toLowerCase();

  const filtered = useMemo(() => {
    return kycRecords.filter((k) => {
      if (statusFilter !== 'all' && k.kycStatus.toLowerCase() !== statusFilter.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return (
        k.customerName.toLowerCase().includes(q) ||
        k.mobileNumber.toLowerCase().includes(q) ||
        k.customerId.toLowerCase().includes(q)
      );
    });
  }, [kycRecords, statusFilter, q]);

  const toggleMask = (rec: KycRecord) => {
    if (!permissions.unmaskSensitive) {
      pushToast(
        'error',
        `Restricted: Role "${activeRole}" cannot view unmasked PAN/Aadhaar numbers.`
      );
      return;
    }
    const next = !unmaskedIds[rec.id];
    setUnmaskedIds((prev) => ({ ...prev, [rec.id]: next }));
    if (next) {
      addAuditLog({
        action: 'Unmasked Sensitive KYC ID',
        module: 'kyc',
        recordId: `${rec.customerName} (Row ${rec.sheetRowNumber})`,
        oldValue: 'masked',
        newValue: 'unmasked for verification',
      });
    }
  };

  const triggerUpload = (
    record: KycRecord,
    docType: 'PAN Card' | 'Aadhaar Card' | 'RC Book' | 'Driving Licence' | 'Other Document',
    mapKey: string,
    defaultHeader: string
  ) => {
    if (!permissions.viewKycDocs) {
      pushToast('error', `Your role (${activeRole}) cannot upload KYC documents.`);
      return;
    }
    const exactHeader = mappings.kyc.columnMap[mapKey] || defaultHeader;
    setUploadTarget({ record, docType, exactHeader });
    fileInputRef.current?.click();
  };

  const handleFileChosen = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !uploadTarget) return;

    requestKycDriveUpload({
      file,
      customerName: uploadTarget.record.customerName || 'Customer',
      documentType: uploadTarget.docType,
      kycRowNumber: uploadTarget.record.sheetRowNumber,
      existingKycRow: uploadTarget.record.rawRow,
      targetExactHeader: uploadTarget.exactHeader,
    });
    setUploadTarget(null);
  };

  const handleStatusChange = (rec: KycRecord, newStatus: string) => {
    const statusHeader = mappings.kyc.columnMap.kycStatus || 'KYC Status';
    requestRowUpdate({
      module: 'kyc',
      rowNumber: rec.sheetRowNumber,
      recordLabel: `${rec.customerName} (KYC)`,
      originalRow: rec.rawRow,
      updatesByExactHeader: { [statusHeader]: newStatus },
      title: 'Confirm KYC Status Change',
      description: `Update KYC verification status for ${rec.customerName} to "${newStatus}" in your KYC Google Sheet.`,
    });
  };

  return (
    <div className="space-y-5">
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,image/*"
        onChange={handleFileChosen}
        className="hidden"
      />

      {/* Security Notice & Filters */}
      <div className="rounded-2xl bg-white border border-neutral-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold text-[#0A0F0D]">
              Customer KYC Management
            </h1>
            <p className="text-xs text-neutral-500 mt-0.5">
              PAN & Aadhaar numbers masked by default · Restricted Google Drive KYC document vault
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-[#064E3B] self-start">
            <Lock className="w-3.5 h-3.5" />
            <span>Private Restricted Drive Uploads Only</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-8 relative">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer name, mobile number, or Customer ID..."
              className="w-full h-10 pl-10 pr-3 rounded-xl border border-neutral-300 bg-[#F8FAF9] text-sm focus:outline-none focus:border-[#059669] focus:bg-white"
            />
          </div>
          <div className="md:col-span-4">
            <select
              aria-label="Filter by KYC status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-neutral-300 bg-white text-xs font-semibold"
            >
              <option value="all">All KYC Statuses</option>
              {KYC_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {!isMapped ? (
        <div className="rounded-2xl bg-white border border-neutral-200 p-8 text-center space-y-3">
          <FolderLock className="w-10 h-10 text-[#059669] mx-auto" />
          <h3 className="font-display font-bold text-base">
            Connect Your Customer KYC Google Sheet
          </h3>
          <p className="text-xs text-neutral-600 max-w-md mx-auto">
            Map your KYC Management sheet in Settings to manage PAN, Aadhaar, RC Book, and Driving Licence verification with secure Google Drive uploads.
          </p>
          <button
            type="button"
            onClick={() => setActiveSection('settings')}
            className="h-10 px-4 rounded-xl bg-[#064E3B] text-white text-xs font-semibold"
          >
            Connect KYC Sheet
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-neutral-200 p-8 text-center text-sm text-neutral-500">
          No KYC records match your current search or filter.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((k) => {
            const unmasked = Boolean(unmaskedIds[k.id]);
            const docs = [
              { label: 'PAN Card', key: 'panDocLink', header: 'PAN Document Link', url: k.panDocLink, type: 'PAN Card' as const },
              { label: 'Aadhaar Card', key: 'aadhaarDocLink', header: 'Aadhaar Document Link', url: k.aadhaarDocLink, type: 'Aadhaar Card' as const },
              { label: 'RC Book', key: 'rcBookLink', header: 'RC Book', url: k.rcBookLink, type: 'RC Book' as const },
              { label: 'Driving Licence', key: 'drivingLicenceLink', header: 'Driving Licence', url: k.drivingLicenceLink, type: 'Driving Licence' as const },
              { label: 'Other Docs', key: 'otherDocLink', header: 'Other Required Documents', url: k.otherDocLink, type: 'Other Document' as const },
            ];
            return (
              <div key={k.id} className="rounded-2xl bg-white border border-neutral-200 p-5 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display font-bold text-base text-[#0A0F0D]">
                        {k.customerName || 'Unnamed Customer'}
                      </span>
                      {k.customerId && (
                        <span className="font-mono text-xs text-neutral-500">· {k.customerId}</span>
                      )}
                      <span
                        className={`text-xs font-semibold ${
                          k.kycStatus.toLowerCase() === 'verified'
                            ? 'text-[#059669]'
                            : k.kycStatus.toLowerCase() === 'rejected'
                            ? 'text-red-600'
                            : 'text-amber-700'
                        }`}
                      >
                        · {k.kycStatus}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-4 text-xs font-mono text-neutral-700">
                      <span>
                        PAN: <strong>{unmasked ? k.panNumber || '—' : maskPAN(k.panNumber)}</strong>
                      </span>
                      <span>
                        Aadhaar: <strong>{unmasked ? k.aadhaarNumber || '—' : maskAadhaar(k.aadhaarNumber)}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleMask(k)}
                        className="text-[#064E3B] font-sans font-semibold inline-flex items-center gap-1 hover:underline"
                      >
                        {unmasked ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{unmasked ? 'Mask IDs' : 'Unmask (Admin)'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <CommunicationButtons
                      customerName={k.customerName}
                      mobile={k.mobileNumber}
                      moduleLabel="KYC Management"
                      defaultTemplateId="kyc_pending"
                      policyOrClaimId={k.customerId}
                      variables={{ CustomerName: k.customerName }}
                    />
                    {permissions.viewKycDocs && (
                      <select
                        aria-label="Update KYC status"
                        value={k.kycStatus}
                        onChange={(e) => handleStatusChange(k, e.target.value)}
                        className="h-9 px-2.5 rounded-lg border border-neutral-300 bg-white text-xs font-semibold text-[#0A0F0D]"
                      >
                        {KYC_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>

                {/* Documents Grid with Restricted Drive Upload */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2 border-t border-neutral-100">
                  {docs.map((doc) => {
                    const href = normalizeUrl(doc.url);
                    return (
                      <div
                        key={doc.label}
                        className="p-3 rounded-xl bg-[#F8FAF9] border border-neutral-200 flex flex-col justify-between gap-2"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-semibold text-[#0A0F0D]">{doc.label}</span>
                          {href ? (
                            <ShieldCheck className="w-4 h-4 text-[#059669]" />
                          ) : (
                            <span className="text-[11px] text-neutral-400">Missing</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          {href && permissions.viewKycDocs && (
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-1 h-8 px-2 rounded-lg bg-white border border-neutral-200 text-[11px] font-semibold text-[#064E3B] inline-flex items-center justify-center gap-1 hover:border-[#059669]"
                            >
                              <span>Open</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          {permissions.viewKycDocs && (
                            <button
                              type="button"
                              onClick={() => triggerUpload(k, doc.type, doc.key, doc.header)}
                              className="flex-1 h-8 px-2 rounded-lg bg-[#064E3B] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 hover:bg-[#043b2c]"
                            >
                              <Upload className="w-3 h-3" />
                              <span>{href ? 'Replace' : 'Upload'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
