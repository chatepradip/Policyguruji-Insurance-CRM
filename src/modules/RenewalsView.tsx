import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Search,
} from 'lucide-react';
import { ExpiryBucket, HealthPolicy, LifePolicy, MotorPolicy, SheetModuleKey } from '../types/crm';
import { RenewalBucketFilter, useCRM } from '../context/CRMContext';
import { CommunicationButtons } from '../components/CommunicationButtons';
import { RenewPolicyButton } from '../components/PolicyRenewalModal';
import {
  formatIndianDate,
  formatINR,
  normalizeUrl,
  parseIndianDate,
} from '../utils/formatters';
import { getPolicyWhatsAppTemplateId, isPolicyRecordExpired } from '../utils/communication';

interface UnifiedRenewalItem {
  id: string;
  module: SheetModuleKey;
  typeLabel: 'Motor' | 'Health' | 'Life' | 'Term';
  alertBasis: 'Expiry Date' | 'Due & Grace Date';
  sheetRowNumber: number;
  rawRow: Record<string, string>;
  customerName: string;
  mobile: string;
  fallbackMobile?: string;
  policyNo: string;
  vehicleNo?: string;
  insurer: string;
  targetDateRaw: string;
  graceDateRaw?: string;
  daysRemaining: number | null;
  bucket: ExpiryBucket;
  premiumNumeric: number;
  quoteLink?: string;
  paymentLink?: string;
  statusNote?: string;
  motorPolicy?: MotorPolicy;
  healthPolicy?: HealthPolicy;
  lifePolicy?: LifePolicy;
}

const RENEWAL_BUCKETS: Array<{ id: RenewalBucketFilter; label: string; isPast?: boolean }> = [
  { id: 'expired7', label: 'Last 7d Expired', isPast: true },
  { id: 'expired15', label: 'Last 15d Expired', isPast: true },
  { id: 'expired', label: 'All Expired', isPast: true },
  { id: 'today', label: 'Due Today' },
  { id: 'next7', label: 'Next 7 Days' },
  { id: 'next15', label: 'Next 15 Days' },
  { id: 'next30', label: 'Next 30 Days' },
  { id: 'future', label: 'Future Renewals' },
];

export const RenewalsView: React.FC = () => {
  const {
    motorPolicies,
    healthPolicies,
    lifePolicies,
    termPolicies,
    mappings,
    globalSearch,
    requestRowUpdate,
    openPolicyRenewal,
    permissions,
    setActiveSection,
    hasAnyConnectedSheet,
    renewalBucketFilter: bucket,
    setRenewalBucketFilter: setBucket,
  } = useCRM();

  const [typeFilter, setTypeFilter] = useState<'all' | 'Motor' | 'Health' | 'Life' | 'Term'>('all');
  const [insurerFilter, setInsurerFilter] = useState('all');
  const [search, setSearch] = useState('');

  const allItems = useMemo<UnifiedRenewalItem[]>(() => {
    const out: UnifiedRenewalItem[] = [];

    motorPolicies.forEach((m) =>
      out.push({
        id: m.id,
        module: 'motor',
        typeLabel: 'Motor',
        alertBasis: 'Expiry Date',
        sheetRowNumber: m.sheetRowNumber,
        rawRow: m.rawRow,
        customerName: m.customerName,
        mobile: m.customerMobile,
        fallbackMobile: m.phone,
        policyNo: m.policyNo,
        vehicleNo: m.registrationNo,
        insurer: m.insurer,
        targetDateRaw: m.expiryDate,
        daysRemaining: m.daysRemaining,
        bucket: m.expiryBucket,
        premiumNumeric: m.renewalPremiumNumeric,
        quoteLink: m.viewMoreQuote,
        paymentLink: m.paymentLink,
        statusNote: m.policyStatus,
        motorPolicy: m,
      })
    );

    healthPolicies.forEach((h) =>
      out.push({
        id: h.id,
        module: 'health',
        typeLabel: 'Health',
        alertBasis: 'Expiry Date',
        sheetRowNumber: h.sheetRowNumber,
        rawRow: h.rawRow,
        customerName: h.customerName,
        mobile: h.proposerMobile,
        fallbackMobile: h.customerPhone,
        policyNo: h.policyNo,
        insurer: h.company,
        targetDateRaw: h.expiryDate || h.endDate,
        daysRemaining: h.daysRemaining,
        bucket: h.expiryBucket,
        premiumNumeric: h.premiumNumeric,
        paymentLink: h.paymentLink,
        statusNote: h.renewalStatus,
        healthPolicy: h,
      })
    );

    // Life Insurance uses Due Date & Grace Date separately from Policy Expiry!
    lifePolicies
      .filter((l) => l.paymentStatusLabel !== 'Paid')
      .forEach((l) =>
        out.push({
          id: l.id,
          module: 'life',
          typeLabel: 'Life',
          alertBasis: 'Due & Grace Date',
          sheetRowNumber: l.sheetRowNumber,
          rawRow: l.rawRow,
          customerName: l.clientName,
          mobile: l.clientContact,
          policyNo: l.policyNo,
          insurer: l.productName || l.src,
          targetDateRaw: l.dueDate,
          graceDateRaw: l.graceDate,
          daysRemaining: l.daysToDueDate,
          bucket: l.dueBucket,
          premiumNumeric: l.premiumNumeric,
          paymentLink: l.renewalLink,
          statusNote: l.inGracePeriod ? 'In Grace Period' : l.paidNotPaid || l.paymentStatusLabel,
          lifePolicy: l,
        })
      );

    termPolicies.forEach((t) =>
      out.push({
        id: t.id,
        module: 'term',
        typeLabel: 'Term',
        alertBasis: 'Due & Grace Date',
        sheetRowNumber: t.sheetRowNumber,
        rawRow: t.rawRow,
        customerName: t.customerName,
        mobile: t.mobile,
        policyNo: t.policyNo,
        insurer: t.insurer,
        targetDateRaw: t.dueDate,
        daysRemaining: t.daysRemaining,
        bucket: t.expiryBucket,
        premiumNumeric: t.premiumNumeric,
        paymentLink: t.documentLink,
        statusNote: t.policyStatus,
      })
    );

    return out.sort((a, b) => (a.daysRemaining ?? 9999) - (b.daysRemaining ?? 9999));
  }, [motorPolicies, healthPolicies, lifePolicies, termPolicies]);

  const bucketCounts = useMemo(() => {
    const counts: Record<RenewalBucketFilter, number> = {
      expired7: 0,
      expired15: 0,
      expired: 0,
      today: 0,
      next7: 0,
      next15: 0,
      next30: 0,
      future: 0,
    };
    allItems.forEach((item) => {
      if (typeFilter !== 'all' && item.typeLabel !== typeFilter) return;
      if (item.daysRemaining !== null && item.daysRemaining >= -7 && item.daysRemaining <= -1) {
        counts.expired7 += 1;
      }
      if (item.daysRemaining !== null && item.daysRemaining >= -15 && item.daysRemaining <= -1) {
        counts.expired15 += 1;
      }
      if (item.bucket !== 'unknown') {
        counts[item.bucket] += 1;
      }
    });
    return counts;
  }, [allItems, typeFilter]);

  const insurers = useMemo(() => {
    const set = new Set<string>();
    allItems.forEach((i) => i.insurer && set.add(i.insurer));
    return Array.from(set).sort();
  }, [allItems]);

  const q = (search || globalSearch).trim().toLowerCase();

  const visibleItems = useMemo(() => {
    return allItems.filter((item) => {
      if (bucket === 'expired7') {
        if (item.daysRemaining === null || item.daysRemaining < -7 || item.daysRemaining > -1) return false;
      } else if (bucket === 'expired15') {
        if (item.daysRemaining === null || item.daysRemaining < -15 || item.daysRemaining > -1) return false;
      } else if (item.bucket !== bucket) {
        return false;
      }
      if (typeFilter !== 'all' && item.typeLabel !== typeFilter) return false;
      if (insurerFilter !== 'all' && item.insurer !== insurerFilter) return false;
      if (!q) return true;
      return (
        item.customerName.toLowerCase().includes(q) ||
        item.policyNo.toLowerCase().includes(q) ||
        item.mobile.toLowerCase().includes(q) ||
        (item.vehicleNo || '').toLowerCase().includes(q) ||
        item.insurer.toLowerCase().includes(q)
      );
    });
  }, [allItems, bucket, typeFilter, insurerFilter, q]);

  const handleMarkRenewalCompleted = (item: UnifiedRenewalItem) => {
    const cfg = mappings[item.module];
    const updates: Record<string, string> = {};

    if (item.module === 'life') {
      const paidHeader = cfg.columnMap.paidNotPaid || 'PAID/NOT-PAID';
      const paidToHeader = cfg.columnMap.paidToDate || 'Paid To Date';
      updates[paidHeader] = 'PAID';
      const todayFormatted = new Date().toLocaleDateString('en-GB'); // DD/MM/YYYY
      if (cfg.detectedHeaders.includes(paidToHeader)) {
        updates[paidToHeader] = todayFormatted;
      }
    } else {
      // Advance existing Expiry Date by +1 year on the original record (never creates unlinked duplicate)
      const expiryHeader =
        item.module === 'motor'
          ? cfg.columnMap.expiryDate || 'Expiry Date'
          : item.module === 'health'
          ? cfg.columnMap.expiryDate || 'Expiry Date'
          : cfg.columnMap.dueDate || 'Premium Due Date';
      const baseDate = parseIndianDate(item.targetDateRaw) || new Date();
      const nextYear = new Date(baseDate.getFullYear() + 1, baseDate.getMonth(), baseDate.getDate());
      const nextFormatted = `${String(nextYear.getDate()).padStart(2, '0')}/${String(
        nextYear.getMonth() + 1
      ).padStart(2, '0')}/${nextYear.getFullYear()}`;
      updates[expiryHeader] = nextFormatted;
    }

    requestRowUpdate({
      module: item.module,
      rowNumber: item.sheetRowNumber,
      recordLabel: `${item.customerName} (${item.policyNo})`,
      originalRow: item.rawRow,
      updatesByExactHeader: updates,
      title: 'Confirm Mark Renewal Completed',
      description:
        item.module === 'life'
          ? `Mark Life Insurance policy ${item.policyNo} as PAID in your original Google Sheet row #${item.sheetRowNumber}.`
          : `Update ${item.typeLabel} policy ${item.policyNo} expiry date by +1 year in original Google Sheet row #${item.sheetRowNumber} without creating duplicate records.`,
      confirmLabel: 'Confirm Renewal Update',
    });
  };

  const totalBucketPremium = visibleItems.reduce((s, i) => s + i.premiumNumeric, 0);

  return (
    <div className="space-y-5">
      {/* Header & Bucket Tabs */}
      <div className="rounded-2xl bg-white border border-neutral-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold text-[#0A0F0D]">
              Renewal Management Centre
            </h1>
            <p className="text-xs text-neutral-500 mt-0.5">
              Motor & Health tracked via Expiry Date · Life Insurance tracked via Due Date & Grace Date
            </p>
          </div>
          <div className="text-right tabular-nums">
            <div className="text-xs text-neutral-500">Selected Bucket Premium</div>
            <div className="font-display font-bold text-lg text-[#064E3B]">
              {formatINR(totalBucketPremium)}
            </div>
          </div>
        </div>

        {/* 8 Renewal Stage Buckets (incl. Last 7d & Last 15d Expired) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          {RENEWAL_BUCKETS.map((b) => {
            const active = bucket === b.id;
            const count = bucketCounts[b.id];
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => setBucket(b.id)}
                className={`p-3 rounded-xl border text-left transition-all ${
                  active
                    ? b.isPast
                      ? 'bg-red-600 text-white border-red-600'
                      : 'bg-[#064E3B] text-white border-[#064E3B]'
                    : b.isPast
                    ? 'bg-red-50/50 text-[#0A0F0D] border-red-200/80 hover:border-red-400'
                    : 'bg-[#F8FAF9] text-[#0A0F0D] border-neutral-200 hover:border-emerald-400'
                }`}
              >
                <div
                  className={`text-[11px] font-semibold leading-tight ${
                    active ? 'text-white/90' : b.isPast ? 'text-red-700' : 'text-neutral-600'
                  }`}
                >
                  {b.label}
                </div>
                <div
                  className={`font-display text-xl font-bold mt-1 tabular-nums ${
                    active ? 'text-white' : b.isPast ? 'text-red-700' : 'text-[#0A0F0D]'
                  }`}
                >
                  {count}
                </div>
              </button>
            );
          })}
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 relative">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer, mobile, vehicle no., policy no., insurer..."
              className="w-full h-10 pl-10 pr-3 rounded-xl border border-neutral-300 bg-[#F8FAF9] text-sm focus:outline-none focus:border-[#059669] focus:bg-white"
            />
          </div>
          <div className="md:col-span-3">
            <select
              aria-label="Filter by insurance type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
              className="w-full h-10 px-3 rounded-xl border border-neutral-300 bg-white text-xs font-semibold"
            >
              <option value="all">All Insurance Types</option>
              <option value="Motor">Motor Insurance</option>
              <option value="Health">Health Insurance</option>
              <option value="Life">Life Insurance (Due/Grace)</option>
              <option value="Term">Term Insurance</option>
            </select>
          </div>
          <div className="md:col-span-3">
            <select
              aria-label="Filter by insurer"
              value={insurerFilter}
              onChange={(e) => setInsurerFilter(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-neutral-300 bg-white text-xs font-semibold"
            >
              <option value="all">All Insurance Companies</option>
              {insurers.map((ins) => (
                <option key={ins} value={ins}>
                  {ins}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {!hasAnyConnectedSheet ? (
        <div className="rounded-2xl bg-white border border-neutral-200 p-8 text-center space-y-3">
          <CalendarClock className="w-10 h-10 text-[#059669] mx-auto" />
          <h3 className="font-display font-bold text-base">Connect Sheets to Track Live Renewals</h3>
          <button
            type="button"
            onClick={() => setActiveSection('settings')}
            className="h-10 px-4 rounded-xl bg-[#064E3B] text-white text-xs font-semibold"
          >
            Connect Google Sheets
          </button>
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="rounded-2xl bg-white border border-neutral-200 p-8 text-center text-sm text-neutral-500">
          No policies in "{RENEWAL_BUCKETS.find((b) => b.id === bucket)?.label}" for the selected filters.
        </div>
      ) : (
        <div className="space-y-3">
          {visibleItems.map((item) => {
            const quoteHref = normalizeUrl(item.quoteLink);
            const payHref = normalizeUrl(item.paymentLink);
            return (
              <div
                key={item.id}
                className="rounded-2xl bg-white border border-neutral-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display font-bold text-sm sm:text-base text-[#0A0F0D]">
                      {item.customerName}
                    </span>
                    <span className="text-xs text-neutral-400">·</span>
                    <span className="text-xs font-semibold text-[#064E3B]">{item.typeLabel}</span>
                    {item.vehicleNo && (
                      <>
                        <span className="text-xs text-neutral-400">·</span>
                        <span className="font-mono text-xs font-semibold text-[#0A0F0D]">
                          {item.vehicleNo}
                        </span>
                      </>
                    )}
                    {item.statusNote && (
                      <>
                        <span className="text-xs text-neutral-400">·</span>
                        <span
                          className={`text-xs font-semibold ${
                            item.bucket === 'expired'
                              ? 'text-red-600'
                              : item.bucket === 'today'
                              ? 'text-blue-600'
                              : 'text-amber-700'
                          }`}
                        >
                          {item.statusNote}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="text-xs text-neutral-600 flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
                    <span>Policy: <strong className="font-mono text-[#0A0F0D]">{item.policyNo || '—'}</strong></span>
                    <span>Insurer: {item.insurer || '—'}</span>
                    <span>
                      {item.module === 'life' ? 'Due Date' : 'Expiry Date'}:{' '}
                      <strong className="text-[#0A0F0D]">{formatIndianDate(item.targetDateRaw)}</strong>
                    </span>
                    {item.graceDateRaw && (
                      <span>
                        Grace Date: <strong className="text-amber-700">{formatIndianDate(item.graceDateRaw)}</strong>
                      </span>
                    )}
                    <span>
                      Premium: <strong className="font-mono text-[#064E3B]">{formatINR(item.premiumNumeric)}</strong>
                    </span>
                  </div>
                </div>

                {/* Actions: Call, WhatsApp Reminder, Quote Link, Payment Link, Mark Completed */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <CommunicationButtons
                    customerName={item.customerName}
                    mobile={item.mobile}
                    fallbackMobile={item.fallbackMobile}
                    moduleLabel={`Renewal (${item.typeLabel})`}
                    defaultTemplateId={getPolicyWhatsAppTemplateId(
                      item.typeLabel === 'Motor'
                        ? 'motor'
                        : item.typeLabel === 'Health'
                        ? 'health'
                        : item.typeLabel === 'Life'
                        ? 'life'
                        : 'term',
                      isPolicyRecordExpired(item.bucket, item.daysRemaining)
                    )}
                    policyOrClaimId={item.policyNo}
                    variables={{
                      CustomerName: item.customerName,
                      VehicleNumber: item.vehicleNo,
                      PolicyNumber: item.policyNo,
                      InsuranceCompany: item.insurer,
                      ExpiryDate: formatIndianDate(item.targetDateRaw),
                      DueDate: formatIndianDate(item.targetDateRaw),
                      GraceDate: item.graceDateRaw ? formatIndianDate(item.graceDateRaw) : undefined,
                      PremiumAmount: formatINR(item.premiumNumeric),
                      PaymentLink: item.paymentLink,
                    }}
                  />

                  {quoteHref && (
                    <a
                      href={quoteHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-9 px-3 rounded-lg border border-neutral-300 bg-white text-xs font-semibold text-[#0A0F0D] hover:bg-neutral-50 inline-flex items-center gap-1"
                    >
                      <span>Quote</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}

                  {payHref && (
                    <a
                      href={payHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-9 px-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-semibold text-[#064E3B] hover:bg-emerald-100 inline-flex items-center gap-1"
                    >
                      <span>Pay Link</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}

                  {permissions.updatePolicies && (
                    item.motorPolicy ? (
                      <RenewPolicyButton
                        label="Renew"
                        onClick={() => openPolicyRenewal({ module: 'motor', policy: item.motorPolicy! })}
                      />
                    ) : item.healthPolicy ? (
                      <RenewPolicyButton
                        label="Renew"
                        onClick={() => openPolicyRenewal({ module: 'health', policy: item.healthPolicy! })}
                      />
                    ) : item.lifePolicy ? (
                      <RenewPolicyButton
                        label="Renew / Paid"
                        onClick={() => openPolicyRenewal({ module: 'life', policy: item.lifePolicy! })}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleMarkRenewalCompleted(item)}
                        className="h-9 px-3 rounded-lg border border-[#064E3B] text-[#064E3B] text-xs font-semibold hover:bg-[#064E3B] hover:text-white transition-colors inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Renewed</span>
                      </button>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
