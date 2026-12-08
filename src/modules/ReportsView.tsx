import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import { useCRM } from '../context/CRMContext';
import { formatIndianDate, formatINR, parseIndianDate } from '../utils/formatters';

type ReportId =
  | 'total_policies'
  | 'customer_wise'
  | 'insurer_wise'
  | 'motor_renewal'
  | 'health_renewal'
  | 'life_insurance'
  | 'claim_pending'
  | 'claim_settlement'
  | 'kyc_pending'
  | 'premium_collection'
  | 'monthly_business';

const REPORT_LIST: Array<{ id: ReportId; label: string }> = [
  { id: 'total_policies', label: 'Total Policies Report' },
  { id: 'customer_wise', label: 'Customer-wise Policy Report' },
  { id: 'insurer_wise', label: 'Insurance Company-wise Report' },
  { id: 'motor_renewal', label: 'Motor Renewal Report' },
  { id: 'health_renewal', label: 'Health Renewal Report' },
  { id: 'life_insurance', label: 'Life Insurance Report' },
  { id: 'claim_pending', label: 'Claim Pending Report' },
  { id: 'claim_settlement', label: 'Claim Settlement Report' },
  { id: 'kyc_pending', label: 'KYC Pending Report' },
  { id: 'premium_collection', label: 'Premium Collection Report' },
  { id: 'monthly_business', label: 'Monthly Business Report' },
];

export const ReportsView: React.FC = () => {
  const {
    motorPolicies,
    healthPolicies,
    lifePolicies,
    termPolicies,
    otherPolicies,
    claims,
    kycRecords,
    customers360,
    permissions,
    activeRole,
    addAuditLog,
    pushToast,
  } = useCRM();

  const [reportId, setReportId] = useState<ReportId>('total_policies');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const inRange = (rawDate?: string) => {
    if (!fromDate && !toDate) return true;
    const d = parseIndianDate(rawDate);
    if (!d) return false;
    if (fromDate && d < new Date(fromDate)) return false;
    if (toDate && d > new Date(`${toDate}T23:59:59`)) return false;
    return true;
  };

  const reportData = useMemo<{ columns: string[]; rows: string[][] }>(() => {
    switch (reportId) {
      case 'total_policies': {
        const rows: string[][] = [
          ...motorPolicies
            .filter((m) => inRange(m.expiryDate))
            .map((m) => ['Motor', m.customerName, m.primaryMobile, m.policyNo, m.insurer, formatIndianDate(m.expiryDate), formatINR(m.renewalPremiumNumeric), m.policyStatus]),
          ...healthPolicies
            .filter((h) => inRange(h.expiryDate || h.endDate))
            .map((h) => ['Health', h.customerName, h.primaryMobile, h.policyNo, h.company, formatIndianDate(h.expiryDate || h.endDate), formatINR(h.premiumNumeric), h.renewalStatus]),
          ...lifePolicies
            .filter((l) => inRange(l.dueDate))
            .map((l) => ['Life', l.clientName, l.clientContact, l.policyNo, l.productName, formatIndianDate(l.dueDate), formatINR(l.premiumNumeric), l.paidNotPaid || l.paymentStatusLabel]),
          ...[...termPolicies, ...otherPolicies]
            .filter((g) => inRange(g.dueDate))
            .map((g) => [g.module.toUpperCase(), g.customerName, g.mobile, g.policyNo, g.insurer, formatIndianDate(g.dueDate), formatINR(g.premiumNumeric), g.policyStatus]),
        ];
        return {
          columns: ['Type', 'Customer', 'Mobile', 'Policy No.', 'Insurer / Product', 'Expiry / Due Date', 'Premium', 'Status'],
          rows,
        };
      }

      case 'customer_wise':
        return {
          columns: ['Customer ID', 'Customer Name', 'Mobile', 'Motor', 'Health', 'Life', 'Term/Other', 'Total Policies', 'Total Premium'],
          rows: customers360.map((c) => [
            c.customerId,
            c.name,
            c.mobile,
            String(c.motorPolicies.length),
            String(c.healthPolicies.length),
            String(c.lifePolicies.length),
            String(c.termPolicies.length + c.otherPolicies.length),
            String(c.totalPolicies),
            formatINR(c.totalPremium),
          ]),
        };

      case 'insurer_wise': {
        const map = new Map<string, { count: number; premium: number }>();
        const add = (ins: string, prem: number) => {
          const k = ins || 'Unspecified';
          const prev = map.get(k) || { count: 0, premium: 0 };
          map.set(k, { count: prev.count + 1, premium: prev.premium + prem });
        };
        motorPolicies.filter((m) => inRange(m.expiryDate)).forEach((m) => add(m.insurer, m.renewalPremiumNumeric));
        healthPolicies.filter((h) => inRange(h.expiryDate || h.endDate)).forEach((h) => add(h.company, h.premiumNumeric));
        lifePolicies.filter((l) => inRange(l.dueDate)).forEach((l) => add(l.src || l.productName, l.premiumNumeric));
        termPolicies.filter((t) => inRange(t.dueDate)).forEach((t) => add(t.insurer, t.premiumNumeric));
        return {
          columns: ['Insurance Company / Source', 'Total Policies', 'Aggregate Premium'],
          rows: Array.from(map.entries())
            .sort((a, b) => b[1].premium - a[1].premium)
            .map(([ins, val]) => [ins, String(val.count), formatINR(val.premium)]),
        };
      }

      case 'motor_renewal':
        return {
          columns: ['Customer Name', 'Mobile', 'Registration No', 'Insurer', 'Policy No.', 'Expiry Date', 'Days Left', 'Renewal Premium', 'Status'],
          rows: motorPolicies
            .filter((m) => inRange(m.expiryDate))
            .map((m) => [
              m.customerName,
              m.primaryMobile,
              m.registrationNo,
              m.insurer,
              m.policyNo,
              formatIndianDate(m.expiryDate),
              m.daysRemaining !== null ? String(m.daysRemaining) : '—',
              formatINR(m.renewalPremiumNumeric),
              m.policyStatus,
            ]),
        };

      case 'health_renewal':
        return {
          columns: ['Proposer Name', 'Mobile', 'Company', 'Plan Name', 'Policy No.', 'Sum Insured', 'Premium', 'Expiry Date', 'Status'],
          rows: healthPolicies
            .filter((h) => inRange(h.expiryDate || h.endDate))
            .map((h) => [
              h.customerName,
              h.primaryMobile,
              h.company,
              h.planName,
              h.policyNo,
              formatINR(h.sumInsuredNumeric),
              formatINR(h.premiumNumeric),
              formatIndianDate(h.expiryDate || h.endDate),
              h.renewalStatus,
            ]),
        };

      case 'life_insurance':
        return {
          columns: ['Client Name', 'Client Contact', 'Policy No', 'Product Name', 'Premium w/ Tax', 'PAID/NOT-PAID', 'Due Date', 'Grace Date', 'Billing Freq'],
          rows: lifePolicies
            .filter((l) => inRange(l.dueDate))
            .map((l) => [
              l.clientName,
              l.clientContact,
              l.policyNo,
              l.productName,
              formatINR(l.premiumNumeric),
              l.paidNotPaid || l.paymentStatusLabel,
              formatIndianDate(l.dueDate),
              formatIndianDate(l.graceDate),
              l.billingFrequency,
            ]),
        };

      case 'claim_pending':
        return {
          columns: ['Claim ID', 'Customer Name', 'Mobile', 'Policy Number', 'Insurer', 'Claim Amount', 'Status', 'Pending Docs', 'Next Follow-up'],
          rows: claims
            .filter((c) => !['settled', 'closed', 'rejected'].includes(c.claimStatus.toLowerCase()))
            .map((c) => [
              c.claimId,
              c.customerName,
              c.mobileNumber,
              c.policyNumber,
              c.insuranceCompany,
              formatINR(c.claimAmountNumeric),
              c.claimStatus,
              c.pendingDocuments,
              formatIndianDate(c.nextFollowUpDate),
            ]),
        };

      case 'claim_settlement':
        return {
          columns: ['Claim ID', 'Customer Name', 'Policy Number', 'Insurer', 'Claim Amount', 'Settlement Amount', 'Settlement Date', 'Status'],
          rows: claims
            .filter((c) => ['settled', 'closed', 'approved'].includes(c.claimStatus.toLowerCase()))
            .map((c) => [
              c.claimId,
              c.customerName,
              c.policyNumber,
              c.insuranceCompany,
              formatINR(c.claimAmountNumeric),
              formatINR(c.settlementAmountNumeric),
              formatIndianDate(c.settlementDate),
              c.claimStatus,
            ]),
        };

      case 'kyc_pending':
        return {
          columns: ['Customer ID', 'Customer Name', 'Mobile', 'PAN Status', 'Aadhaar Status', 'Overall KYC Status', 'Remarks'],
          rows: kycRecords
            .filter((k) => k.kycStatus.toLowerCase() !== 'verified')
            .map((k) => [
              k.customerId || '—',
              k.customerName,
              k.mobileNumber,
              k.panStatus || 'Pending',
              k.aadhaarStatus || 'Pending',
              k.kycStatus,
              k.remarks || '—',
            ]),
        };

      case 'premium_collection':
        return {
          columns: ['Product Line', 'Policy Count', 'Total Premium (₹)'],
          rows: [
            ['Motor Insurance', String(motorPolicies.length), formatINR(motorPolicies.reduce((s, p) => s + p.renewalPremiumNumeric, 0))],
            ['Health Insurance', String(healthPolicies.length), formatINR(healthPolicies.reduce((s, p) => s + p.premiumNumeric, 0))],
            ['Life Insurance', String(lifePolicies.length), formatINR(lifePolicies.reduce((s, p) => s + p.premiumNumeric, 0))],
            ['Term Insurance', String(termPolicies.length), formatINR(termPolicies.reduce((s, p) => s + p.premiumNumeric, 0))],
            ['Other Products', String(otherPolicies.length), formatINR(otherPolicies.reduce((s, p) => s + p.premiumNumeric, 0))],
          ],
        };

      case 'monthly_business': {
        const buckets = new Map<string, { label: string; count: number; premium: number }>();
        const push = (raw?: string, amt = 0) => {
          const d = parseIndianDate(raw);
          if (!d) return;
          const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
          const label = d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
          const cur = buckets.get(k) || { label, count: 0, premium: 0 };
          cur.count += 1;
          cur.premium += amt;
          buckets.set(k, cur);
        };
        motorPolicies.forEach((m) => push(m.expiryDate, m.renewalPremiumNumeric));
        healthPolicies.forEach((h) => push(h.expiryDate || h.endDate, h.premiumNumeric));
        lifePolicies.forEach((l) => push(l.dueDate, l.premiumNumeric));
        return {
          columns: ['Month', 'Policies Count', 'Aggregate Premium (₹)'],
          rows: Array.from(buckets.entries())
            .sort((a, b) => b[0].localeCompare(a[0]))
            .map(([, v]) => [v.label, String(v.count), formatINR(v.premium)]),
        };
      }
    }
  }, [reportId, motorPolicies, healthPolicies, lifePolicies, termPolicies, otherPolicies, claims, kycRecords, customers360, fromDate, toDate]);

  const currentReportTitle = REPORT_LIST.find((r) => r.id === reportId)?.label || 'Report';

  const exportCsv = () => {
    if (!permissions.exportData) {
      pushToast('error', `Your role (${activeRole}) does not have export permission.`);
      return;
    }
    const escape = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [
      reportData.columns.map(escape).join(','),
      ...reportData.rows.map((r) => r.map(escape).join(',')),
    ].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    triggerDownload(blob, `PolicyGuruji_${reportId}_${new Date().toISOString().slice(0, 10)}.csv`);
    addAuditLog({
      action: 'Exported CSV Report',
      module: 'reports',
      recordId: currentReportTitle,
      oldValue: '-',
      newValue: `${reportData.rows.length} rows`,
    });
  };

  const exportExcel = () => {
    if (!permissions.exportData) {
      pushToast('error', `Your role (${activeRole}) does not have export permission.`);
      return;
    }
    const htmlTable = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
      <head><meta charset="UTF-8" /></head>
      <body>
        <h2>PolicyGuruji Insurance — ${currentReportTitle}</h2>
        <table border="1">
          <thead><tr>${reportData.columns.map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr></thead>
          <tbody>${reportData.rows
            .map((r) => `<tr>${r.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`)
            .join('')}</tbody>
        </table>
      </body></html>`;
    const blob = new Blob([htmlTable], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    triggerDownload(blob, `PolicyGuruji_${reportId}_${new Date().toISOString().slice(0, 10)}.xls`);
    addAuditLog({
      action: 'Exported Excel Report',
      module: 'reports',
      recordId: currentReportTitle,
      oldValue: '-',
      newValue: `${reportData.rows.length} rows`,
    });
  };

  const handlePrintPdf = () => {
    if (!permissions.exportData) {
      pushToast('error', `Your role (${activeRole}) does not have export permission.`);
      return;
    }
    window.print();
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-white border border-neutral-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold text-[#0A0F0D]">
              Reports & Business Analytics
            </h1>
            <p className="text-xs text-neutral-500 mt-0.5">
              11 live business reports calculated exclusively from your connected Google Sheets
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              type="button"
              onClick={exportCsv}
              className="h-9 px-3.5 rounded-xl border border-neutral-300 bg-white text-xs font-semibold text-[#0A0F0D] hover:bg-neutral-50 inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={exportExcel}
              className="h-9 px-3.5 rounded-xl bg-[#059669] text-white text-xs font-semibold hover:bg-[#047857] inline-flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel (.xls)</span>
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              className="h-9 px-3.5 rounded-xl bg-[#0A0F0D] text-white text-xs font-semibold hover:bg-neutral-800 inline-flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 no-print">
          <div className="md:col-span-6">
            <label className="block text-[11px] font-semibold text-neutral-500 mb-1">Report Type</label>
            <select
              value={reportId}
              onChange={(e) => setReportId(e.target.value as ReportId)}
              className="w-full h-10 px-3 rounded-xl border border-neutral-300 bg-white text-sm font-semibold text-[#0A0F0D]"
            >
              {REPORT_LIST.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] font-semibold text-neutral-500 mb-1">From Date</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-neutral-300 text-xs"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] font-semibold text-neutral-500 mb-1">To Date</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-neutral-300 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Report Data Table */}
      <div className="rounded-2xl bg-white border border-neutral-200 overflow-hidden">
        <div className="px-5 py-3.5 bg-[#F6F9F7] border-b border-neutral-200 flex items-center justify-between">
          <span className="font-display font-bold text-sm text-[#0A0F0D]">{currentReportTitle}</span>
          <span className="text-xs font-mono text-neutral-600 tabular-nums">
            {reportData.rows.length} rows
          </span>
        </div>
        {reportData.rows.length === 0 ? (
          <div className="p-8 text-center text-sm text-neutral-500">
            No spreadsheet records found for this report & date range.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-neutral-200 bg-white text-neutral-600 font-semibold">
                  {reportData.columns.map((col) => (
                    <th key={col} className="py-3 px-4 whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {reportData.rows.slice(0, 200).map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#F8FAF9]">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="py-2.5 px-4 whitespace-nowrap tabular-nums text-[#0A0F0D]">
                        {cell || '—'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function escapeHtml(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
