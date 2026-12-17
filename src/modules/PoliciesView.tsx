import React, { useMemo, useState } from 'react';
import {
  Car,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  HeartPulse,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  ExpiryBucket,
  GenericPolicy,
  HealthPolicy,
  LifePolicy,
  MotorPolicy,
  PolicySubTab,
  SheetModuleKey,
} from '../types/crm';
import { PolicyBucketFilter, useCRM } from '../context/CRMContext';
import { CommunicationButtons } from '../components/CommunicationButtons';
import { PaymentLinkButton, RenewPolicyButton } from '../components/PolicyRenewalModal';
import {
  formatIndianDate,
  formatINR,
  maskBankAccount,
  normalizeUrl,
} from '../utils/formatters';
import {
  getPolicyWhatsAppTemplateId,
  isPolicyRecordExpired,
  normalizeIndianMobileNumber,
} from '../utils/communication';
import { MODULE_SCHEMAS } from '../services/mappingEngine';

const BUCKET_FILTERS: Array<{ id: PolicyBucketFilter; label: string; tone?: 'red' | 'blue' | 'amber' | 'emerald' }> = [
  { id: 'all', label: 'All' },
  { id: 'expired7', label: 'Last 7d Exp', tone: 'red' },
  { id: 'expired15', label: 'Last 15d Exp', tone: 'red' },
  { id: 'expired', label: 'All Expired', tone: 'red' },
  { id: 'today', label: 'Today', tone: 'blue' },
  { id: 'next7', label: 'Next 7d', tone: 'amber' },
  { id: 'next15', label: 'Next 15d', tone: 'amber' },
  { id: 'next30', label: 'Next 30d', tone: 'amber' },
  { id: 'future', label: 'Active', tone: 'emerald' },
];

function matchesPolicyBucket(
  filter: PolicyBucketFilter,
  bucket: ExpiryBucket,
  days: number | null
): boolean {
  if (filter === 'all') return true;
  if (filter === 'expired7') return days !== null && days >= -7 && days <= -1;
  if (filter === 'expired15') return days !== null && days >= -15 && days <= -1;
  return bucket === filter;
}

export const PoliciesView: React.FC = () => {
  const {
    activePolicyTab,
    setActivePolicyTab,
    policyBucketFilter: bucketFilter,
    setPolicyBucketFilter: setBucketFilter,
    motorPolicies,
    healthPolicies,
    lifePolicies,
    termPolicies,
    otherPolicies,
    mappings,
    globalSearch,
    setActiveSection,
    permissions,
    requestRowUpdate,
    requestRowAppend,
    openPolicyRenewal,
    addAuditLog,
    pushToast,
  } = useCRM();

  const [search, setSearch] = useState('');
  const [insurerFilter, setInsurerFilter] = useState<string>('all');
  const [paidFilter, setPaidFilter] = useState<'all' | 'paid' | 'unpaid' | 'grace'>('all');
  const [page, setPage] = useState(1);
  const pageSize = 25;

  // Detail & Edit Drawer State
  const [detailMotor, setDetailMotor] = useState<MotorPolicy | null>(null);
  const [detailHealth, setDetailHealth] = useState<HealthPolicy | null>(null);
  const [detailLife, setDetailLife] = useState<LifePolicy | null>(null);
  const [revealedBankIds, setRevealedBankIds] = useState<Record<string, boolean>>({});
  const [editorState, setEditorState] = useState<{
    mode: 'add' | 'edit';
    module: SheetModuleKey;
    rowNumber?: number;
    originalRow?: Record<string, string>;
    recordLabel?: string;
    formValues: Record<string, string>;
  } | null>(null);

  const q = (search || globalSearch).trim().toLowerCase();

  const insurersForTab = useMemo(() => {
    const s = new Set<string>();
    if (activePolicyTab === 'motor') motorPolicies.forEach((p) => p.insurer && s.add(p.insurer));
    if (activePolicyTab === 'health') healthPolicies.forEach((p) => p.company && s.add(p.company));
    if (activePolicyTab === 'life') lifePolicies.forEach((p) => (p.src || p.productName) && s.add(p.src || p.productName));
    if (activePolicyTab === 'term') termPolicies.forEach((p) => p.insurer && s.add(p.insurer));
    if (activePolicyTab === 'other') otherPolicies.forEach((p) => p.insurer && s.add(p.insurer));
    return Array.from(s).sort();
  }, [activePolicyTab, motorPolicies, healthPolicies, lifePolicies, termPolicies, otherPolicies]);

  const filteredMotor = useMemo(() => {
    return motorPolicies.filter((p) => {
      if (!matchesPolicyBucket(bucketFilter, p.expiryBucket, p.daysRemaining)) return false;
      if (insurerFilter !== 'all' && p.insurer !== insurerFilter) return false;
      if (!q) return true;
      return (
        p.customerName.toLowerCase().includes(q) ||
        p.registrationNo.toLowerCase().includes(q) ||
        p.policyNo.toLowerCase().includes(q) ||
        p.customerMobile.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.insurer.toLowerCase().includes(q) ||
        p.productName.toLowerCase().includes(q)
      );
    });
  }, [motorPolicies, bucketFilter, insurerFilter, q]);

  const filteredHealth = useMemo(() => {
    return healthPolicies.filter((p) => {
      if (!matchesPolicyBucket(bucketFilter, p.expiryBucket, p.daysRemaining)) return false;
      if (insurerFilter !== 'all' && p.company !== insurerFilter) return false;
      if (!q) return true;
      return (
        p.customerName.toLowerCase().includes(q) ||
        p.policyNo.toLowerCase().includes(q) ||
        p.proposerMobile.toLowerCase().includes(q) ||
        p.customerPhone.toLowerCase().includes(q) ||
        p.company.toLowerCase().includes(q) ||
        p.planName.toLowerCase().includes(q)
      );
    });
  }, [healthPolicies, bucketFilter, insurerFilter, q]);

  const filteredLife = useMemo(() => {
    return lifePolicies.filter((p) => {
      if (!matchesPolicyBucket(bucketFilter, p.dueBucket, p.daysToDueDate)) return false;
      if (insurerFilter !== 'all' && (p.src || p.productName) !== insurerFilter) return false;
      if (paidFilter === 'paid' && p.paymentStatusLabel !== 'Paid') return false;
      if (paidFilter === 'unpaid' && p.paymentStatusLabel === 'Paid') return false;
      if (paidFilter === 'grace' && !p.inGracePeriod) return false;
      if (!q) return true;
      return (
        p.clientName.toLowerCase().includes(q) ||
        p.policyNo.toLowerCase().includes(q) ||
        p.clientContact.toLowerCase().includes(q) ||
        p.productName.toLowerCase().includes(q) ||
        p.agentName.toLowerCase().includes(q)
      );
    });
  }, [lifePolicies, bucketFilter, insurerFilter, paidFilter, q]);

  const filteredGeneric = useMemo(() => {
    const source = activePolicyTab === 'term' ? termPolicies : otherPolicies;
    return source.filter((p) => {
      if (!matchesPolicyBucket(bucketFilter, p.expiryBucket, p.daysRemaining)) return false;
      if (insurerFilter !== 'all' && p.insurer !== insurerFilter) return false;
      if (!q) return true;
      return (
        p.customerName.toLowerCase().includes(q) ||
        p.policyNo.toLowerCase().includes(q) ||
        p.mobile.toLowerCase().includes(q) ||
        p.insurer.toLowerCase().includes(q) ||
        p.productName.toLowerCase().includes(q)
      );
    });
  }, [activePolicyTab, termPolicies, otherPolicies, bucketFilter, insurerFilter, q]);

  const currentTabBucketCounts = useMemo(() => {
    const counts: Record<PolicyBucketFilter, number> = {
      all: 0,
      expired7: 0,
      expired15: 0,
      expired: 0,
      today: 0,
      next7: 0,
      next15: 0,
      next30: 0,
      future: 0,
    };
    const items: Array<{ bucket: ExpiryBucket; days: number | null }> =
      activePolicyTab === 'motor'
        ? motorPolicies.map((p) => ({ bucket: p.expiryBucket, days: p.daysRemaining }))
        : activePolicyTab === 'health'
        ? healthPolicies.map((p) => ({ bucket: p.expiryBucket, days: p.daysRemaining }))
        : activePolicyTab === 'life'
        ? lifePolicies.map((p) => ({ bucket: p.dueBucket, days: p.daysToDueDate }))
        : (activePolicyTab === 'term' ? termPolicies : otherPolicies).map((p) => ({
            bucket: p.expiryBucket,
            days: p.daysRemaining,
          }));

    counts.all = items.length;
    items.forEach(({ bucket, days }) => {
      if (days !== null && days >= -7 && days <= -1) counts.expired7 += 1;
      if (days !== null && days >= -15 && days <= -1) counts.expired15 += 1;
      if (bucket !== 'unknown') {
        counts[bucket] += 1;
      }
    });
    return counts;
  }, [activePolicyTab, motorPolicies, healthPolicies, lifePolicies, termPolicies, otherPolicies]);

  const currentListCount =
    activePolicyTab === 'motor'
      ? filteredMotor.length
      : activePolicyTab === 'health'
      ? filteredHealth.length
      : activePolicyTab === 'life'
      ? filteredLife.length
      : filteredGeneric.length;

  const totalPages = Math.max(1, Math.ceil(currentListCount / pageSize));
  const sliceStart = (page - 1) * pageSize;
  const sliceEnd = page * pageSize;

  const openAddModal = () => {
    const mod = activePolicyTab as SheetModuleKey;
    const cfg = mappings[mod];
    if (!cfg.enabled || !cfg.spreadsheetId) {
      pushToast('error', `Connect your ${activePolicyTab.toUpperCase()} Google Sheet first in Settings.`);
      return;
    }
    const initial: Record<string, string> = {};
    MODULE_SCHEMAS[mod].forEach((spec) => {
      if (spec.isFormulaProtected) return;
      const exactH = cfg.columnMap[spec.key] || spec.exactHeader;
      initial[exactH] = '';
    });
    setEditorState({
      mode: 'add',
      module: mod,
      formValues: initial,
    });
  };

  const openEditModal = (
    module: SheetModuleKey,
    rowNumber: number,
    originalRow: Record<string, string>,
    recordLabel: string
  ) => {
    const cfg = mappings[module];
    const initial: Record<string, string> = {};
    MODULE_SCHEMAS[module].forEach((spec) => {
      if (spec.isFormulaProtected) return;
      const exactH = cfg.columnMap[spec.key] || spec.exactHeader;
      initial[exactH] = originalRow[exactH] ?? '';
    });
    setEditorState({
      mode: 'edit',
      module,
      rowNumber,
      originalRow,
      recordLabel,
      formValues: initial,
    });
  };

  const handleSubmitEditor = () => {
    if (!editorState) return;
    const cfg = mappings[editorState.module];
    const uniqueKeyHeader = cfg.uniqueIdHeader || MODULE_SCHEMAS[editorState.module].find((s) => s.key === 'policyNo')?.exactHeader || 'Policy No.';

    if (editorState.mode === 'add') {
      const uniqueVal = editorState.formValues[uniqueKeyHeader] || '';
      requestRowAppend({
        module: editorState.module,
        recordLabel: uniqueVal || `New ${editorState.module} record`,
        uniqueIdentifierValue: uniqueVal,
        valuesByExactHeader: editorState.formValues,
      });
    } else if (editorState.rowNumber && editorState.originalRow) {
      requestRowUpdate({
        module: editorState.module,
        rowNumber: editorState.rowNumber,
        recordLabel: editorState.recordLabel || `Row ${editorState.rowNumber}`,
        originalRow: editorState.originalRow,
        updatesByExactHeader: editorState.formValues,
      });
    }
    setEditorState(null);
  };

  const isCurrentTabMapped =
    mappings[activePolicyTab].enabled && Boolean(mappings[activePolicyTab].spreadsheetId);

  return (
    <div className="space-y-5">
      {/* Module Sub-Tabs */}
      <div className="rounded-2xl bg-white border border-neutral-200 p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {(
              [
                { id: 'motor', label: `Motor (${motorPolicies.length})`, icon: Car },
                { id: 'health', label: `Health (${healthPolicies.length})`, icon: HeartPulse },
                { id: 'life', label: `Life (${lifePolicies.length})`, icon: Shield },
                { id: 'term', label: `Term (${termPolicies.length})`, icon: ShieldCheck },
                { id: 'other', label: `Other (${otherPolicies.length})`, icon: FileSpreadsheet },
              ] as Array<{ id: PolicySubTab; label: string; icon: React.ComponentType<{ className?: string }> }>
            ).map((t) => {
              const Icon = t.icon;
              const active = activePolicyTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setActivePolicyTab(t.id);
                    setInsurerFilter('all');
                    setPaidFilter('all');
                    setPage(1);
                  }}
                  className={`h-10 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#064E3B] text-white'
                      : 'bg-[#F6F9F7] text-neutral-700 hover:bg-emerald-50 hover:text-[#064E3B]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {permissions.updatePolicies && isCurrentTabMapped && (
            <button
              type="button"
              onClick={openAddModal}
              className="h-10 px-4 rounded-xl bg-[#059669] text-white text-xs font-semibold hover:bg-[#047857] inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add {activePolicyTab.charAt(0).toUpperCase() + activePolicyTab.slice(1)} Policy</span>
            </button>
          )}
        </div>

        {/* Search & Filters */}
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className={activePolicyTab === 'life' ? 'md:col-span-6 relative' : 'md:col-span-8 relative'}>
              <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={
                  activePolicyTab === 'motor'
                    ? 'Search vehicle no., customer name, mobile, policy no., insurer...'
                    : activePolicyTab === 'health'
                    ? 'Search proposer name, mobile, policy no., plan, company...'
                    : 'Search client name, policy no., contact, product, agent...'
                }
                className="w-full h-10 pl-10 pr-3 rounded-xl border border-neutral-300 bg-[#F8FAF9] text-sm focus:outline-none focus:border-[#059669] focus:bg-white"
              />
            </div>

            <div className={activePolicyTab === 'life' ? 'md:col-span-3' : 'md:col-span-4'}>
              <select
                aria-label="Filter by insurer"
                value={insurerFilter}
                onChange={(e) => {
                  setInsurerFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full h-10 px-3 rounded-xl border border-neutral-300 bg-white text-xs font-medium text-[#0A0F0D]"
              >
                <option value="all">All Insurers / Sources</option>
                {insurersForTab.map((ins) => (
                  <option key={ins} value={ins}>
                    {ins}
                  </option>
                ))}
              </select>
            </div>

            {activePolicyTab === 'life' && (
              <div className="md:col-span-3">
                <select
                  aria-label="Filter by payment status"
                  value={paidFilter}
                  onChange={(e) => {
                    setPaidFilter(e.target.value as typeof paidFilter);
                    setPage(1);
                  }}
                  className="w-full h-10 px-3 rounded-xl border border-neutral-300 bg-white text-xs font-medium text-[#0A0F0D]"
                >
                  <option value="all">All Paid/Unpaid</option>
                  <option value="paid">Paid</option>
                  <option value="unpaid">Not Paid / Due</option>
                  <option value="grace">In Grace Period</option>
                </select>
              </div>
            )}
          </div>

          {/* Expiry Window Filter Buttons (incl. Last 7d & Last 15d Expired) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {BUCKET_FILTERS.map((b) => {
              const active = bucketFilter === b.id;
              const count = currentTabBucketCounts[b.id];
              const activeCls =
                b.tone === 'red'
                  ? 'bg-red-600 text-white border-red-600'
                  : b.tone === 'blue'
                  ? 'bg-blue-600 text-white border-blue-600'
                  : b.tone === 'amber'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-[#064E3B] text-white border-[#064E3B]';
              const idleCls =
                b.tone === 'red'
                  ? 'bg-red-50/70 text-red-700 border-red-200 hover:bg-red-100/80'
                  : b.tone === 'blue'
                  ? 'bg-blue-50/70 text-blue-700 border-blue-200 hover:bg-blue-100/80'
                  : b.tone === 'amber'
                  ? 'bg-amber-50/70 text-amber-800 border-amber-200 hover:bg-amber-100/80'
                  : 'bg-[#F6F9F7] text-neutral-700 border-neutral-200 hover:bg-emerald-50 hover:text-[#064E3B]';
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    setBucketFilter(b.id);
                    setPage(1);
                  }}
                  className={`h-9 px-3 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors ${
                    active ? activeCls : idleCls
                  }`}
                >
                  <span>{b.label}</span>
                  <span
                    className={`tabular-nums text-[11px] font-bold ${
                      active ? 'text-white/90' : 'opacity-75'
                    }`}
                  >
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Empty Sheet Not Mapped State */}
      {!isCurrentTabMapped ? (
        <div className="rounded-2xl bg-white border border-neutral-200 p-8 text-center space-y-3">
          <FileSpreadsheet className="w-10 h-10 text-[#059669] mx-auto" />
          <h3 className="font-display font-bold text-base text-[#0A0F0D]">
            {activePolicyTab.charAt(0).toUpperCase() + activePolicyTab.slice(1)} Insurance Sheet Not Connected
          </h3>
          <p className="text-xs text-neutral-600 max-w-md mx-auto">
            Map your existing Google Sheet for this module in Settings to view live records with exact column headers and two-way sync.
          </p>
          <button
            type="button"
            onClick={() => setActiveSection('settings')}
            className="h-10 px-4 rounded-xl bg-[#064E3B] text-white text-xs font-semibold hover:bg-[#043b2c]"
          >
            Configure Sheet Mapping
          </button>
        </div>
      ) : activePolicyTab === 'motor' ? (
        <MotorList
          items={filteredMotor.slice(sliceStart, sliceEnd)}
          onSelect={setDetailMotor}
          onEdit={(m) => openEditModal('motor', m.sheetRowNumber, m.rawRow, `${m.customerName} (${m.policyNo})`)}
          onRenew={(m) => openPolicyRenewal({ module: 'motor', policy: m })}
          canEdit={permissions.updatePolicies}
        />
      ) : activePolicyTab === 'health' ? (
        <HealthList
          items={filteredHealth.slice(sliceStart, sliceEnd)}
          onSelect={setDetailHealth}
          onEdit={(h) => openEditModal('health', h.sheetRowNumber, h.rawRow, `${h.customerName} (${h.policyNo})`)}
          onRenew={(h) => openPolicyRenewal({ module: 'health', policy: h })}
          canEdit={permissions.updatePolicies}
        />
      ) : activePolicyTab === 'life' ? (
        <LifeList
          items={filteredLife.slice(sliceStart, sliceEnd)}
          onSelect={setDetailLife}
          onEdit={(l) => openEditModal('life', l.sheetRowNumber, l.rawRow, `${l.clientName} (${l.policyNo})`)}
          onRenew={(l) => openPolicyRenewal({ module: 'life', policy: l })}
          canEdit={permissions.updatePolicies}
        />
      ) : (
        <GenericList
          items={filteredGeneric.slice(sliceStart, sliceEnd)}
          module={activePolicyTab === 'term' ? 'term' : 'other'}
          onEdit={(g) =>
            openEditModal(g.module, g.sheetRowNumber, g.rawRow, `${g.customerName} (${g.policyNo})`)
          }
          canEdit={permissions.updatePolicies}
        />
      )}

      {/* Pagination */}
      {isCurrentTabMapped && totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-neutral-600">
          <span className="tabular-nums">
            Page {page} of {totalPages} · {currentListCount} records
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="h-9 px-3 rounded-lg border border-neutral-300 bg-white font-semibold disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="h-9 px-3 rounded-lg border border-neutral-300 bg-white font-semibold disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Motor Policy Details Modal (shows all 20 exact Motor columns + clickable URLs) */}
      {detailMotor && (
        <PolicyDetailModal
          title={`${detailMotor.customerName} · Motor Policy`}
          subtitle={`${detailMotor.registrationNo || 'Vehicle'} · Policy ${detailMotor.policyNo || '—'}`}
          onClose={() => setDetailMotor(null)}
          commBar={
            <div className="flex flex-wrap items-center gap-2">
              <CommunicationButtons
                customerName={detailMotor.customerName}
                mobile={detailMotor.customerMobile}
                fallbackMobile={detailMotor.phone}
                moduleLabel="Motor Details"
                defaultTemplateId={getPolicyWhatsAppTemplateId(
                  'motor',
                  isPolicyRecordExpired(detailMotor.expiryBucket, detailMotor.daysRemaining)
                )}
                policyOrClaimId={detailMotor.policyNo}
                size="md"
                variables={{
                  CustomerName: detailMotor.customerName,
                  VehicleNumber: detailMotor.registrationNo,
                  PolicyNumber: detailMotor.policyNo,
                  InsuranceCompany: detailMotor.insurer,
                  ExpiryDate: formatIndianDate(detailMotor.expiryDate),
                  PremiumAmount: formatINR(detailMotor.renewalPremiumNumeric),
                  PaymentLink: detailMotor.paymentLink,
                }}
              />
              {permissions.updatePolicies && (
                <RenewPolicyButton
                  size="md"
                  label="Renew Policy"
                  onClick={() => {
                    const target = detailMotor;
                    setDetailMotor(null);
                    openPolicyRenewal({ module: 'motor', policy: target });
                  }}
                />
              )}
            </div>
          }
          fields={[
            ['Customer Name', detailMotor.customerName],
            ['Customer Mobile (Primary)', detailMotor.customerMobile || '—'],
            ['Phone (Fallback)', detailMotor.phone || '—'],
            ['Registration No', detailMotor.registrationNo || '—'],
            ['Registration Date', formatIndianDate(detailMotor.registrationDate)],
            ['Manufacturing Year', detailMotor.manufacturingYear || '—'],
            ['Policy No.', detailMotor.policyNo || '—'],
            ['Insurer', detailMotor.insurer || '—'],
            ['Product Name', detailMotor.productName || '—'],
            ['Vertical', detailMotor.vertical || '—'],
            ['Expiry Date', formatIndianDate(detailMotor.expiryDate)],
            ['Days Remaining (Calculated)', detailMotor.daysRemaining !== null ? `${detailMotor.daysRemaining} days` : '—'],
            ['Sheet Days (Original)', detailMotor.sheetDays || '—'],
            ['Renewal Premium', detailMotor.renewalPremium ? formatINR(detailMotor.renewalPremiumNumeric) : '—'],
            ['Engine No', detailMotor.engineNo || '—'],
            ['Chassis No', detailMotor.chassisNo || '—'],
            ['Source', detailMotor.source || '—'],
            ['Insurer Notice', detailMotor.insurerNotice || '—'],
          ]}
          links={[
            { label: 'View More Quote', url: detailMotor.viewMoreQuote },
            { label: 'Payment Link', url: detailMotor.paymentLink },
            { label: 'Renewal Notice URL', url: detailMotor.renewalNoticeUrl },
            { label: 'Insurer Notice Link', url: detailMotor.insurerNotice },
          ]}
        />
      )}

      {/* Health Policy Details Modal (shows all 16 exact Health columns + clickable URLs) */}
      {detailHealth && (
        <PolicyDetailModal
          title={`${detailHealth.customerName} · Health Policy`}
          subtitle={`${detailHealth.company || 'Insurer'} · Policy ${detailHealth.policyNo || '—'}`}
          onClose={() => setDetailHealth(null)}
          commBar={
            <div className="flex flex-wrap items-center gap-2">
              <CommunicationButtons
                customerName={detailHealth.customerName}
                mobile={detailHealth.proposerMobile}
                fallbackMobile={detailHealth.customerPhone}
                moduleLabel="Health Details"
                defaultTemplateId={getPolicyWhatsAppTemplateId(
                  'health',
                  isPolicyRecordExpired(detailHealth.expiryBucket, detailHealth.daysRemaining)
                )}
                policyOrClaimId={detailHealth.policyNo}
                size="md"
                variables={{
                  CustomerName: detailHealth.customerName,
                  PolicyNumber: detailHealth.policyNo,
                  InsuranceCompany: detailHealth.company,
                  ExpiryDate: formatIndianDate(detailHealth.expiryDate || detailHealth.endDate),
                  PremiumAmount: formatINR(detailHealth.premiumNumeric),
                  PaymentLink: detailHealth.paymentLink,
                }}
              />
              {permissions.updatePolicies && (
                <RenewPolicyButton
                  size="md"
                  label="Renew Policy"
                  onClick={() => {
                    const target = detailHealth;
                    setDetailHealth(null);
                    openPolicyRenewal({ module: 'health', policy: target });
                  }}
                />
              )}
              <PaymentLinkButton size="md" url={detailHealth.paymentLink} />
            </div>
          }
          fields={[
            ['Proposer Name', detailHealth.customerName],
            ['Proposer Mobile (Primary)', detailHealth.proposerMobile || '—'],
            ['Customer Phone (Fallback)', detailHealth.customerPhone || '—'],
            ['Policy No.', detailHealth.policyNo || '—'],
            ['Company', detailHealth.company || '—'],
            ['Plan Name', detailHealth.planName || '—'],
            ['Plan Type', detailHealth.planType || '—'],
            ['Sum Insured (Sheet: Sum Insuard)', detailHealth.sumInsured ? formatINR(detailHealth.sumInsuredNumeric) : '—'],
            ['Premium', detailHealth.premium ? formatINR(detailHealth.premiumNumeric) : '—'],
            ['Tenure', detailHealth.tenure || '—'],
            ['Expiry Date', formatIndianDate(detailHealth.expiryDate)],
            ['End Date', formatIndianDate(detailHealth.endDate)],
            ['Days Remaining', detailHealth.daysRemaining !== null ? `${detailHealth.daysRemaining} days` : '—'],
            ['Renewal Status', detailHealth.renewalStatus],
          ]}
          links={[
            { label: 'Payment Link', url: detailHealth.paymentLink },
            { label: 'Renewal Notice', url: detailHealth.renewalNotice },
            { label: 'Company Renewal Notice', url: detailHealth.companyRenewalNotice },
          ]}
        />
      )}

      {/* Life Policy Details Modal (shows all 25 exact Life columns + Confidential Masked Bank Account) */}
      {detailLife && (
        <PolicyDetailModal
          title={`${detailLife.clientName} · Life Policy`}
          subtitle={`${detailLife.productName || 'Life Plan'} · Policy ${detailLife.policyNo || '—'}`}
          onClose={() => setDetailLife(null)}
          commBar={
            <div className="flex flex-wrap items-center gap-2">
              <CommunicationButtons
                customerName={detailLife.clientName}
                mobile={detailLife.clientContact}
                moduleLabel="Life Details"
                defaultTemplateId={getPolicyWhatsAppTemplateId(
                  'life',
                  isPolicyRecordExpired(detailLife.dueBucket, detailLife.daysToDueDate) ||
                    detailLife.paymentStatusLabel === 'Overdue'
                )}
                policyOrClaimId={detailLife.policyNo}
                size="md"
                variables={{
                  CustomerName: detailLife.clientName,
                  PolicyNumber: detailLife.policyNo,
                  InsuranceCompany: detailLife.productName,
                  DueDate: formatIndianDate(detailLife.dueDate),
                  GraceDate: formatIndianDate(detailLife.graceDate),
                  PremiumAmount: formatINR(detailLife.premiumNumeric),
                  PaymentLink: detailLife.renewalLink,
                }}
              />
              {permissions.updatePolicies && (
                <RenewPolicyButton
                  size="md"
                  label="Renew / Mark Paid"
                  onClick={() => {
                    const target = detailLife;
                    setDetailLife(null);
                    openPolicyRenewal({ module: 'life', policy: target });
                  }}
                />
              )}
            </div>
          }
          fields={[
            ['Client Name', detailLife.clientName],
            ['Client Contact', detailLife.clientContact || '—'],
            ['Policy Holder Email ID', detailLife.policyHolderEmailId || '—'],
            ['Policy No', detailLife.policyNo || '—'],
            ['Product Name', detailLife.productName || '—'],
            ['SRC', detailLife.src || '—'],
            ['Premium Amount with Tax', detailLife.premiumAmountWithTax ? formatINR(detailLife.premiumNumeric) : '—'],
            ['Suspense Amount', detailLife.suspenseAmount || '—'],
            ['PAID/NOT-PAID', detailLife.paidNotPaid || detailLife.paymentStatusLabel],
            ['Policy Commencement Date', formatIndianDate(detailLife.policyCommencementDate)],
            ['Due Date', formatIndianDate(detailLife.dueDate)],
            ['Paid To Date', formatIndianDate(detailLife.paidToDate)],
            ['Grace Date', formatIndianDate(detailLife.graceDate)],
            ['Days to Due Date (Calc)', detailLife.daysToDueDate !== null ? `${detailLife.daysToDueDate} days` : '—'],
            ['Sheet DAYS (Original)', detailLife.sheetDays || '—'],
            ['Billing Frequency', detailLife.billingFrequency || '—'],
            ['Renewal Collection Method', detailLife.renewalCollectionMethod || '—'],
            ['Payment Method Flagging', detailLife.paymentMethodFlagging || '—'],
            ['SI Flag', detailLife.siFlag || '—'],
            ['Customer Bank Name', detailLife.customerBankName || '—'],
            ['LG Code', detailLife.lgCode || '—'],
            ['Zbancnum', detailLife.zbancnum || '—'],
            ['Agent ID / Name', [detailLife.agentId, detailLife.agentName].filter(Boolean).join(' · ') || '—'],
          ]}
          extraSlot={
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-amber-900">
                  Confidential: Customer Bank Account Number
                </div>
                <div className="font-mono text-sm font-bold text-[#0A0F0D] mt-0.5">
                  {revealedBankIds[detailLife.id]
                    ? detailLife.customerBankAccountNumber || 'Not Provided'
                    : maskBankAccount(detailLife.customerBankAccountNumber)}
                </div>
              </div>
              {detailLife.customerBankAccountNumber && (
                <button
                  type="button"
                  onClick={() => {
                    if (!permissions.unmaskSensitive) {
                      pushToast('error', 'Restricted: Only Super Admin or Admin can unmask confidential bank numbers.');
                      return;
                    }
                    const next = !revealedBankIds[detailLife.id];
                    setRevealedBankIds((p) => ({ ...p, [detailLife.id]: next }));
                    if (next) {
                      addAuditLog({
                        action: 'Unmasked Confidential Bank Account',
                        module: 'life',
                        recordId: detailLife.policyNo || detailLife.id,
                        oldValue: 'masked',
                        newValue: 'viewed by authorized admin',
                      });
                    }
                  }}
                  className="h-9 px-3 rounded-lg border border-amber-300 bg-white text-xs font-semibold text-amber-900 inline-flex items-center gap-1.5"
                >
                  {revealedBankIds[detailLife.id] ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>Mask</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>Reveal</span>
                    </>
                  )}
                </button>
              )}
            </div>
          }
          links={[{ label: 'Renewal Link', url: detailLife.renewalLink }]}
        />
      )}

      {/* Add / Edit Policy Sheet Sync Modal */}
      {editorState && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4">
          <div className="w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl bg-white border border-neutral-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-4 bg-[#064E3B] text-white flex items-center justify-between">
              <h3 className="font-display font-bold text-base">
                {editorState.mode === 'add' ? 'Add New' : 'Edit'} {editorState.module.toUpperCase()} Sheet Record
              </h3>
              <button
                type="button"
                onClick={() => setEditorState(null)}
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {Object.entries(editorState.formValues).map(([exactHeader, val]) => (
                <div key={exactHeader}>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    {exactHeader === 'Sum Insuard' ? 'Sum Insured (Sheet: Sum Insuard)' : exactHeader}
                  </label>
                  <input
                    type="text"
                    value={val}
                    onChange={(e) =>
                      setEditorState((prev) =>
                        prev
                          ? {
                              ...prev,
                              formValues: { ...prev.formValues, [exactHeader]: e.target.value },
                            }
                          : null
                      )
                    }
                    className="w-full h-10 px-3 rounded-xl border border-neutral-300 text-sm focus:outline-none focus:border-[#059669]"
                  />
                </div>
              ))}
            </div>
            <div className="px-5 py-4 bg-neutral-50 border-t border-neutral-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditorState(null)}
                className="h-10 px-4 rounded-xl border border-neutral-300 bg-white text-sm font-semibold text-neutral-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmitEditor}
                className="h-10 px-5 rounded-xl bg-[#059669] text-white text-sm font-semibold hover:bg-[#047857]"
              >
                Review & Sync to Sheet
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ---------- Status Label Helper (Color + Explicit Text Label, Never Color Alone) ---------- */
function ExpiryStatusText({ status, days }: { status: string; days: number | null }) {
  const tone =
    status === 'Expired' || status === 'Overdue'
      ? 'text-red-600'
      : status === 'Expires Today'
      ? 'text-blue-600'
      : status === 'Expiring Soon' || status === 'Grace Period'
      ? 'text-amber-700'
      : 'text-[#059669]';

  const daysText =
    days === null
      ? ''
      : days < 0
      ? ` · ${Math.abs(days)}d ago`
      : days === 0
      ? ' · Today'
      : ` · ${days}d left`;

  return (
    <span className={`text-xs font-semibold tabular-nums whitespace-nowrap ${tone}`}>
      {status}
      {daysText}
    </span>
  );
}

/* ---------- Motor List (Exact 20-Header Mapping) ---------- */
const MotorList: React.FC<{
  items: MotorPolicy[];
  onSelect: (m: MotorPolicy) => void;
  onEdit: (m: MotorPolicy) => void;
  onRenew: (m: MotorPolicy) => void;
  canEdit: boolean;
}> = ({ items, onSelect, onEdit, onRenew, canEdit }) => {
  if (items.length === 0) {
    return (
      <div className="rounded-2xl bg-white border border-neutral-200 p-8 text-center text-sm text-neutral-500">
        No Motor Insurance policies match your current search or filter.
      </div>
    );
  }
  return (
    <>
      <div className="hidden lg:block rounded-2xl bg-white border border-neutral-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-neutral-200 bg-[#F6F9F7] text-xs font-semibold text-neutral-600">
                <th className="py-3 px-4">Customer & Mobile</th>
                <th className="py-3 px-4">Registration No / Product</th>
                <th className="py-3 px-4">Insurer & Policy No.</th>
                <th className="py-3 px-4">Expiry & Status</th>
                <th className="py-3 px-4 text-right">Renewal Premium</th>
                <th className="py-3 px-4 text-right">Call / WhatsApp & Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 text-sm">
              {items.map((m) => {
                const norm = normalizeIndianMobileNumber(m.primaryMobile);
                return (
                  <tr key={m.id} className="hover:bg-[#F8FAF9]">
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onSelect(m)}
                        className="font-display font-semibold text-[#0A0F0D] hover:text-[#059669] text-left"
                      >
                        {m.customerName || 'Unnamed'}
                      </button>
                      <div className="font-mono text-xs text-neutral-600 tabular-nums">
                        {norm.valid ? norm.display : m.primaryMobile || 'Missing'}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-mono text-xs font-bold text-[#0A0F0D]">{m.registrationNo || '—'}</div>
                      <div className="text-xs text-neutral-500">{m.productName || m.vertical || '—'}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-xs font-semibold text-[#0A0F0D]">{m.insurer || '—'}</div>
                      <div className="font-mono text-xs text-neutral-500">{m.policyNo || '—'}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-xs font-medium text-[#0A0F0D] tabular-nums">
                        {formatIndianDate(m.expiryDate)}
                      </div>
                      <ExpiryStatusText status={m.policyStatus} days={m.daysRemaining} />
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-[#064E3B] tabular-nums">
                      {m.renewalPremium ? formatINR(m.renewalPremiumNumeric) : '—'}
                    </td>
                    <td className="py-3 px-4 align-middle">
                      <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                        <CommunicationButtons
                          customerName={m.customerName}
                          mobile={m.customerMobile}
                          fallbackMobile={m.phone}
                          moduleLabel="Motor Insurance"
                          defaultTemplateId={getPolicyWhatsAppTemplateId(
                            'motor',
                            isPolicyRecordExpired(m.expiryBucket, m.daysRemaining)
                          )}
                          policyOrClaimId={m.policyNo}
                          uniformWidth
                          variables={{
                            CustomerName: m.customerName,
                            VehicleNumber: m.registrationNo,
                            PolicyNumber: m.policyNo,
                            InsuranceCompany: m.insurer,
                            ExpiryDate: formatIndianDate(m.expiryDate),
                            PremiumAmount: formatINR(m.renewalPremiumNumeric),
                            PaymentLink: m.paymentLink,
                          }}
                        />
                        {canEdit && (
                          <RenewPolicyButton onClick={() => onRenew(m)} label="Renew" uniformWidth />
                        )}
                        <button
                          type="button"
                          onClick={() => onSelect(m)}
                          className="h-9 w-[66px] rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 inline-flex items-center justify-center shrink-0"
                        >
                          Details
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => onEdit(m)}
                            className="h-9 w-9 rounded-lg border border-neutral-200 flex items-center justify-center text-neutral-600 hover:text-[#064E3B] shrink-0"
                            aria-label="Edit Motor Policy"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Cards */}
      <div className="lg:hidden space-y-3">
        {items.map((m) => (
          <div key={m.id} className="rounded-2xl bg-white border border-neutral-200 p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => onSelect(m)}
                  className="font-display font-bold text-base text-[#0A0F0D] text-left truncate block"
                >
                  {m.customerName || 'Unnamed'}
                </button>
                <div className="font-mono text-xs font-semibold text-[#064E3B] mt-0.5">
                  {m.registrationNo || '—'} · {m.insurer || 'Insurer'}
                </div>
              </div>
              <ExpiryStatusText status={m.policyStatus} days={m.daysRemaining} />
            </div>
            <div className="text-xs text-neutral-600 flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
              <span>Policy: {m.policyNo || '—'}</span>
              <span>Expiry: {formatIndianDate(m.expiryDate)}</span>
              <span className="font-semibold text-[#0A0F0D]">
                Premium: {m.renewalPremium ? formatINR(m.renewalPremiumNumeric) : '—'}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <CommunicationButtons
                customerName={m.customerName}
                mobile={m.customerMobile}
                fallbackMobile={m.phone}
                moduleLabel="Motor Insurance"
                defaultTemplateId={getPolicyWhatsAppTemplateId(
                  'motor',
                  isPolicyRecordExpired(m.expiryBucket, m.daysRemaining)
                )}
                policyOrClaimId={m.policyNo}
                variables={{
                  CustomerName: m.customerName,
                  VehicleNumber: m.registrationNo,
                  PolicyNumber: m.policyNo,
                  InsuranceCompany: m.insurer,
                  ExpiryDate: formatIndianDate(m.expiryDate),
                  PremiumAmount: formatINR(m.renewalPremiumNumeric),
                  PaymentLink: m.paymentLink,
                }}
              />
              <div className="flex items-center gap-1.5">
                {canEdit && (
                  <RenewPolicyButton onClick={() => onRenew(m)} label="Renew" />
                )}
                <button
                  type="button"
                  onClick={() => onSelect(m)}
                  className="h-9 px-3 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700"
                >
                  Details
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
};

/* ---------- Health List (Exact 16-Header Mapping incl. Sum Insuard) ---------- */
const HealthList: React.FC<{
  items: HealthPolicy[];
  onSelect: (h: HealthPolicy) => void;
  onEdit: (h: HealthPolicy) => void;
  onRenew: (h: HealthPolicy) => void;
  canEdit: boolean;
}> = ({ items, onSelect, onEdit, onRenew, canEdit }) => {
  if (items.length === 0) {
    return (
      <div className="rounded-2xl bg-white border border-neutral-200 p-8 text-center text-sm text-neutral-500">
        No Health Insurance policies match your current search or filter.
      </div>
    );
  }
  return (
    <>
      <div className="hidden lg:block rounded-2xl bg-white border border-neutral-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-neutral-200 bg-[#F6F9F7] text-xs font-semibold text-neutral-600">
                <th className="py-3 px-4 whitespace-nowrap">Proposer & Mobile</th>
                <th className="py-3 px-4 whitespace-nowrap">Company & Plan</th>
                <th className="py-3 px-4 whitespace-nowrap">Policy No.</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Sum Insured / Premium</th>
                <th className="py-3 px-4 whitespace-nowrap">Expiry & Tenure</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Call / WhatsApp & Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 text-sm">
              {items.map((h) => {
                const norm = normalizeIndianMobileNumber(h.primaryMobile);
                return (
                  <tr key={h.id} className="hover:bg-[#F8FAF9]">
                    <td className="py-3 px-4 align-middle min-w-[170px]">
                      <button
                        type="button"
                        onClick={() => onSelect(h)}
                        className="font-display font-semibold text-[#0A0F0D] hover:text-[#059669] text-left leading-snug"
                      >
                        {h.customerName}
                      </button>
                      <div className="font-mono text-xs text-neutral-600 tabular-nums whitespace-nowrap mt-0.5">
                        {norm.valid ? norm.display : h.primaryMobile || 'Missing'}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-middle max-w-[200px]">
                      <div className="text-xs font-semibold text-[#0A0F0D] truncate">{h.company || '—'}</div>
                      <div className="text-xs text-neutral-500 line-clamp-2">
                        {h.planName || '—'} {h.planType ? `· ${h.planType}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-middle font-mono text-xs text-neutral-700 whitespace-nowrap">
                      {h.policyNo || '—'}
                    </td>
                    <td className="py-3 px-4 align-middle text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      <div className="font-semibold text-[#0A0F0D]">
                        SI: {h.sumInsured ? formatINR(h.sumInsuredNumeric) : '—'}
                      </div>
                      <div className="text-[#064E3B] font-semibold mt-0.5">
                        {h.premium ? formatINR(h.premiumNumeric) : '—'}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-middle whitespace-nowrap">
                      <div className="text-xs font-medium text-[#0A0F0D] tabular-nums">
                        {formatIndianDate(h.expiryDate || h.endDate)} {h.tenure ? `· ${h.tenure}` : ''}
                      </div>
                      <ExpiryStatusText status={h.renewalStatus} days={h.daysRemaining} />
                    </td>
                    <td className="py-3 px-4 align-middle">
                      <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                        <CommunicationButtons
                          customerName={h.customerName}
                          mobile={h.proposerMobile}
                          fallbackMobile={h.customerPhone}
                          moduleLabel="Health Insurance"
                          defaultTemplateId={getPolicyWhatsAppTemplateId(
                            'health',
                            isPolicyRecordExpired(h.expiryBucket, h.daysRemaining)
                          )}
                          policyOrClaimId={h.policyNo}
                          uniformWidth
                          variables={{
                            CustomerName: h.customerName,
                            PolicyNumber: h.policyNo,
                            InsuranceCompany: h.company,
                            ExpiryDate: formatIndianDate(h.expiryDate || h.endDate),
                            PremiumAmount: formatINR(h.premiumNumeric),
                            PaymentLink: h.paymentLink,
                          }}
                        />
                        {canEdit && (
                          <RenewPolicyButton onClick={() => onRenew(h)} label="Renew" uniformWidth />
                        )}
                        <PaymentLinkButton url={h.paymentLink} uniformWidth />
                        <button
                          type="button"
                          onClick={() => onSelect(h)}
                          className="h-9 w-[66px] rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 inline-flex items-center justify-center shrink-0"
                        >
                          Details
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => onEdit(h)}
                            className="h-9 w-9 rounded-lg border border-neutral-200 flex items-center justify-center text-neutral-600 hover:text-[#064E3B] shrink-0"
                            aria-label="Edit Health Policy"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="lg:hidden space-y-3">
        {items.map((h) => (
          <div key={h.id} className="rounded-2xl bg-white border border-neutral-200 p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <button
                  type="button"
                  onClick={() => onSelect(h)}
                  className="font-display font-bold text-base text-[#0A0F0D] text-left"
                >
                  {h.customerName}
                </button>
                <div className="text-xs text-neutral-600 mt-0.5">
                  {h.company || 'Insurer'} · {h.planName || h.planType || 'Health'}
                </div>
              </div>
              <ExpiryStatusText status={h.renewalStatus} days={h.daysRemaining} />
            </div>
            <div className="text-xs text-neutral-600 flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
              <span>Policy: {h.policyNo || '—'}</span>
              <span>SI: {h.sumInsured ? formatINR(h.sumInsuredNumeric) : '—'}</span>
              <span className="font-semibold text-[#064E3B]">Premium: {formatINR(h.premiumNumeric)}</span>
              <span>Expiry: {formatIndianDate(h.expiryDate || h.endDate)}</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CommunicationButtons
                customerName={h.customerName}
                mobile={h.proposerMobile}
                fallbackMobile={h.customerPhone}
                moduleLabel="Health Insurance"
                defaultTemplateId={getPolicyWhatsAppTemplateId(
                  'health',
                  isPolicyRecordExpired(h.expiryBucket, h.daysRemaining)
                )}
                policyOrClaimId={h.policyNo}
                variables={{
                  CustomerName: h.customerName,
                  PolicyNumber: h.policyNo,
                  InsuranceCompany: h.company,
                  ExpiryDate: formatIndianDate(h.expiryDate || h.endDate),
                  PremiumAmount: formatINR(h.premiumNumeric),
                  PaymentLink: h.paymentLink,
                }}
              />
              <div className="flex flex-wrap items-center gap-1.5">
                {canEdit && (
                  <RenewPolicyButton onClick={() => onRenew(h)} label="Renew" />
                )}
                <PaymentLinkButton url={h.paymentLink} />
                <button
                  type="button"
                  onClick={() => onSelect(h)}
                  className="h-9 px-3 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700"
                >
                  Details
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
};

/* ---------- Life List (Exact 25-Header Mapping + Due/Grace Date Alerts) ---------- */
const LifeList: React.FC<{
  items: LifePolicy[];
  onSelect: (l: LifePolicy) => void;
  onEdit: (l: LifePolicy) => void;
  onRenew: (l: LifePolicy) => void;
  canEdit: boolean;
}> = ({ items, onSelect, onEdit, onRenew, canEdit }) => {
  if (items.length === 0) {
    return (
      <div className="rounded-2xl bg-white border border-neutral-200 p-8 text-center text-sm text-neutral-500">
        No Life Insurance policies match your current search or filter.
      </div>
    );
  }
  return (
    <>
      <div className="hidden lg:block rounded-2xl bg-white border border-neutral-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-neutral-200 bg-[#F6F9F7] text-xs font-semibold text-neutral-600">
                <th className="py-3 px-4">Client & Contact</th>
                <th className="py-3 px-4">Policy No & Product</th>
                <th className="py-3 px-4">Due Date & Grace Date</th>
                <th className="py-3 px-4 text-right">Premium (w/ Tax)</th>
                <th className="py-3 px-4">PAID / Mode</th>
                <th className="py-3 px-4 text-right">Call / WhatsApp & Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 text-sm">
              {items.map((l) => {
                const norm = normalizeIndianMobileNumber(l.clientContact);
                return (
                  <tr key={l.id} className="hover:bg-[#F8FAF9]">
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onSelect(l)}
                        className="font-display font-semibold text-[#0A0F0D] hover:text-[#059669] text-left"
                      >
                        {l.clientName}
                      </button>
                      <div className="font-mono text-xs text-neutral-600 tabular-nums">
                        {norm.valid ? norm.display : l.clientContact || 'Missing'}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-mono text-xs font-semibold text-[#0A0F0D]">{l.policyNo || '—'}</div>
                      <div className="text-xs text-neutral-500">{l.productName || '—'}</div>
                    </td>
                    <td className="py-3 px-4 text-xs tabular-nums">
                      <div className="font-medium text-[#0A0F0D]">Due: {formatIndianDate(l.dueDate)}</div>
                      <div className="text-neutral-500">Grace: {formatIndianDate(l.graceDate)}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-[#064E3B] tabular-nums">
                      {l.premiumAmountWithTax ? formatINR(l.premiumNumeric) : '—'}
                    </td>
                    <td className="py-3 px-4">
                      <ExpiryStatusText
                        status={l.paidNotPaid || l.paymentStatusLabel}
                        days={l.daysToDueDate}
                      />
                      <div className="text-xs text-neutral-500">
                        {[l.billingFrequency, l.renewalCollectionMethod].filter(Boolean).join(' · ') || '—'}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-middle">
                      <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                        <CommunicationButtons
                          customerName={l.clientName}
                          mobile={l.clientContact}
                          moduleLabel="Life Insurance"
                          defaultTemplateId={getPolicyWhatsAppTemplateId(
                            'life',
                            isPolicyRecordExpired(l.dueBucket, l.daysToDueDate) ||
                              l.paymentStatusLabel === 'Overdue'
                          )}
                          policyOrClaimId={l.policyNo}
                          uniformWidth
                          variables={{
                            CustomerName: l.clientName,
                            PolicyNumber: l.policyNo,
                            InsuranceCompany: l.productName,
                            DueDate: formatIndianDate(l.dueDate),
                            GraceDate: formatIndianDate(l.graceDate),
                            PremiumAmount: formatINR(l.premiumNumeric),
                            PaymentLink: l.renewalLink,
                          }}
                        />
                        {canEdit && (
                          <RenewPolicyButton onClick={() => onRenew(l)} label="Renew" uniformWidth />
                        )}
                        <button
                          type="button"
                          onClick={() => onSelect(l)}
                          className="h-9 w-[66px] rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 inline-flex items-center justify-center shrink-0"
                        >
                          Details
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => onEdit(l)}
                            className="h-9 w-9 rounded-lg border border-neutral-200 flex items-center justify-center text-neutral-600 hover:text-[#064E3B] shrink-0"
                            aria-label="Edit Life Policy"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="lg:hidden space-y-3">
        {items.map((l) => (
          <div key={l.id} className="rounded-2xl bg-white border border-neutral-200 p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <button
                  type="button"
                  onClick={() => onSelect(l)}
                  className="font-display font-bold text-base text-[#0A0F0D] text-left"
                >
                  {l.clientName}
                </button>
                <div className="text-xs text-neutral-600 mt-0.5">
                  {l.policyNo || '—'} · {l.productName || 'Life'}
                </div>
              </div>
              <ExpiryStatusText status={l.paidNotPaid || l.paymentStatusLabel} days={l.daysToDueDate} />
            </div>
            <div className="text-xs text-neutral-600 flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
              <span>Due: {formatIndianDate(l.dueDate)}</span>
              <span>Grace: {formatIndianDate(l.graceDate)}</span>
              <span className="font-semibold text-[#064E3B]">Premium: {formatINR(l.premiumNumeric)}</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CommunicationButtons
                customerName={l.clientName}
                mobile={l.clientContact}
                moduleLabel="Life Insurance"
                defaultTemplateId={getPolicyWhatsAppTemplateId(
                  'life',
                  isPolicyRecordExpired(l.dueBucket, l.daysToDueDate) ||
                    l.paymentStatusLabel === 'Overdue'
                )}
                policyOrClaimId={l.policyNo}
                variables={{
                  CustomerName: l.clientName,
                  PolicyNumber: l.policyNo,
                  InsuranceCompany: l.productName,
                  DueDate: formatIndianDate(l.dueDate),
                  GraceDate: formatIndianDate(l.graceDate),
                  PremiumAmount: formatINR(l.premiumNumeric),
                  PaymentLink: l.renewalLink,
                }}
              />
              <div className="flex items-center gap-1.5">
                {canEdit && (
                  <RenewPolicyButton onClick={() => onRenew(l)} label="Renew" />
                )}
                <button
                  type="button"
                  onClick={() => onSelect(l)}
                  className="h-9 px-3 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700"
                >
                  Details
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
};

/* ---------- Term & Other Policies List ---------- */
const GenericList: React.FC<{
  items: GenericPolicy[];
  module: 'term' | 'other';
  onEdit: (g: GenericPolicy) => void;
  canEdit: boolean;
}> = ({ items, module, onEdit, canEdit }) => {
  if (items.length === 0) {
    return (
      <div className="rounded-2xl bg-white border border-neutral-200 p-8 text-center text-sm text-neutral-500">
        No {module === 'term' ? 'Term' : 'Other'} Insurance policies match your current search.
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {items.map((g) => (
        <div
          key={g.id}
          className="rounded-2xl bg-white border border-neutral-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-1">
            <div className="font-display font-bold text-sm text-[#0A0F0D]">
              {g.customerName} · {g.productName || g.insurer}
            </div>
            <div className="text-xs text-neutral-600 font-mono tabular-nums flex flex-wrap gap-x-3 gap-y-1">
              <span>Policy: {g.policyNo || '—'}</span>
              <span>Due: {formatIndianDate(g.dueDate)}</span>
              <span>Sum Assured: {g.sumAssured || '—'}</span>
              <span className="font-semibold text-[#064E3B]">Premium: {formatINR(g.premiumNumeric)}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <CommunicationButtons
              customerName={g.customerName}
              mobile={g.mobile}
              moduleLabel={module === 'term' ? 'Term Insurance' : 'Other Insurance'}
              defaultTemplateId={getPolicyWhatsAppTemplateId(
                module,
                isPolicyRecordExpired(g.expiryBucket, g.daysRemaining)
              )}
              policyOrClaimId={g.policyNo}
              variables={{
                CustomerName: g.customerName,
                PolicyNumber: g.policyNo,
                InsuranceCompany: g.insurer,
                ExpiryDate: formatIndianDate(g.dueDate),
                PremiumAmount: formatINR(g.premiumNumeric),
              }}
            />
            {canEdit && (
              <button
                type="button"
                onClick={() => onEdit(g)}
                className="h-9 px-3 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700"
              >
                Edit
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};

/* ---------- Shared Detail Drawer Modal ---------- */
const PolicyDetailModal: React.FC<{
  title: string;
  subtitle: string;
  commBar: React.ReactNode;
  fields: Array<[string, string]>;
  links: Array<{ label: string; url?: string }>;
  extraSlot?: React.ReactNode;
  onClose: () => void;
}> = ({ title, subtitle, commBar, fields, links, extraSlot, onClose }) => {
  const validLinks = links
    .map((l) => ({ label: l.label, href: normalizeUrl(l.url) }))
    .filter((l): l is { label: string; href: string } => Boolean(l.href));

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl bg-white border border-neutral-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-4 bg-gradient-to-r from-[#064E3B] to-[#0A0F0D] text-white flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display font-bold text-base sm:text-lg truncate">{title}</h3>
            <p className="text-xs text-emerald-200 font-mono truncate">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-neutral-100">
            <span className="text-xs font-semibold text-neutral-600">Direct Customer Communication</span>
            {commBar}
          </div>

          {validLinks.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {validLinks.map((l) => (
                <a
                  key={l.label}
                  href={l.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[#064E3B] text-xs font-semibold hover:bg-emerald-100 inline-flex items-center gap-1.5"
                >
                  <span>{l.label}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ))}
            </div>
          )}

          {extraSlot}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {fields.map(([label, value]) => (
              <div key={label} className="p-3 rounded-xl bg-[#F8FAF9] border border-neutral-200/70">
                <div className="text-[11px] font-medium text-neutral-500">{label}</div>
                <div className="text-sm font-semibold text-[#0A0F0D] mt-0.5 break-words">{value}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
