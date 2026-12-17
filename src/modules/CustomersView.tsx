import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Car,
  ChevronRight,
  ExternalLink,
  FileText,
  HeartPulse,
  Mail,
  MapPin,
  Phone,
  Search,
  Shield,
  UserCheck,
  Users,
} from 'lucide-react';
import { Customer360, MessageTemplateId } from '../types/crm';
import { useCRM } from '../context/CRMContext';
import { CommunicationButtons } from '../components/CommunicationButtons';
import { PaymentLinkButton, RenewPolicyButton } from '../components/PolicyRenewalModal';
import {
  formatIndianDate,
  formatINR,
  maskAadhaar,
  maskBankAccount,
  maskPAN,
  normalizeUrl,
} from '../utils/formatters';
import {
  getPolicyWhatsAppTemplateId,
  isPolicyRecordExpired,
  normalizeIndianMobileNumber,
  WhatsAppVariables,
} from '../utils/communication';

function getCustomerSmartWhatsApp(c: Customer360): {
  defaultTemplateId: MessageTemplateId;
  policyOrClaimId?: string;
  variables: WhatsAppVariables;
} {
  const norm = normalizeIndianMobileNumber(c.mobile);
  const baseMobile = norm.valid ? norm.display : c.mobile;

  // 1. Prioritize any EXPIRED / OVERDUE policy first (Motor -> Health -> unpaid Life -> Term)
  const expMotor = c.motorPolicies.find((m) => isPolicyRecordExpired(m.expiryBucket, m.daysRemaining));
  if (expMotor) {
    return {
      defaultTemplateId: 'motor_expired',
      policyOrClaimId: expMotor.policyNo,
      variables: {
        CustomerName: expMotor.customerName || c.name,
        MobileNumber: baseMobile,
        VehicleNumber: expMotor.registrationNo,
        PolicyNumber: expMotor.policyNo,
        InsuranceCompany: expMotor.insurer,
        ExpiryDate: formatIndianDate(expMotor.expiryDate),
        PremiumAmount: formatINR(expMotor.renewalPremiumNumeric),
        PaymentLink: expMotor.paymentLink,
      },
    };
  }

  const expHealth = c.healthPolicies.find((h) => isPolicyRecordExpired(h.expiryBucket, h.daysRemaining));
  if (expHealth) {
    return {
      defaultTemplateId: 'health_expired',
      policyOrClaimId: expHealth.policyNo,
      variables: {
        CustomerName: expHealth.customerName || c.name,
        MobileNumber: baseMobile,
        PolicyNumber: expHealth.policyNo,
        InsuranceCompany: expHealth.company,
        ExpiryDate: formatIndianDate(expHealth.expiryDate || expHealth.endDate),
        PremiumAmount: formatINR(expHealth.premiumNumeric),
        PaymentLink: expHealth.paymentLink,
      },
    };
  }

  const expLife = c.lifePolicies.find(
    (l) =>
      l.paymentStatusLabel !== 'Paid' &&
      (isPolicyRecordExpired(l.dueBucket, l.daysToDueDate) || l.paymentStatusLabel === 'Overdue')
  );
  if (expLife) {
    return {
      defaultTemplateId: 'life_expired',
      policyOrClaimId: expLife.policyNo,
      variables: {
        CustomerName: expLife.clientName || c.name,
        MobileNumber: baseMobile,
        PolicyNumber: expLife.policyNo,
        InsuranceCompany: expLife.productName,
        DueDate: formatIndianDate(expLife.dueDate),
        GraceDate: formatIndianDate(expLife.graceDate),
        PremiumAmount: formatINR(expLife.premiumNumeric),
        PaymentLink: expLife.renewalLink,
      },
    };
  }

  const expTerm = c.termPolicies.find((t) => isPolicyRecordExpired(t.expiryBucket, t.daysRemaining));
  if (expTerm) {
    return {
      defaultTemplateId: 'term_expired',
      policyOrClaimId: expTerm.policyNo,
      variables: {
        CustomerName: expTerm.customerName || c.name,
        MobileNumber: baseMobile,
        PolicyNumber: expTerm.policyNo,
        InsuranceCompany: expTerm.insurer,
        ExpiryDate: formatIndianDate(expTerm.dueDate),
        DueDate: formatIndianDate(expTerm.dueDate),
        PremiumAmount: formatINR(expTerm.premiumNumeric),
      },
    };
  }

  // 2. Otherwise use the first active policy's product-specific renewal template
  if (c.motorPolicies[0]) {
    const m = c.motorPolicies[0];
    return {
      defaultTemplateId: 'motor_renewal',
      policyOrClaimId: m.policyNo,
      variables: {
        CustomerName: m.customerName || c.name,
        MobileNumber: baseMobile,
        VehicleNumber: m.registrationNo,
        PolicyNumber: m.policyNo,
        InsuranceCompany: m.insurer,
        ExpiryDate: formatIndianDate(m.expiryDate),
        PremiumAmount: formatINR(m.renewalPremiumNumeric),
        PaymentLink: m.paymentLink,
      },
    };
  }

  if (c.healthPolicies[0]) {
    const h = c.healthPolicies[0];
    return {
      defaultTemplateId: 'health_renewal',
      policyOrClaimId: h.policyNo,
      variables: {
        CustomerName: h.customerName || c.name,
        MobileNumber: baseMobile,
        PolicyNumber: h.policyNo,
        InsuranceCompany: h.company,
        ExpiryDate: formatIndianDate(h.expiryDate || h.endDate),
        PremiumAmount: formatINR(h.premiumNumeric),
        PaymentLink: h.paymentLink,
      },
    };
  }

  if (c.lifePolicies[0]) {
    const l = c.lifePolicies[0];
    return {
      defaultTemplateId: 'life_premium',
      policyOrClaimId: l.policyNo,
      variables: {
        CustomerName: l.clientName || c.name,
        MobileNumber: baseMobile,
        PolicyNumber: l.policyNo,
        InsuranceCompany: l.productName,
        DueDate: formatIndianDate(l.dueDate),
        GraceDate: formatIndianDate(l.graceDate),
        PremiumAmount: formatINR(l.premiumNumeric),
        PaymentLink: l.renewalLink,
      },
    };
  }

  if (c.termPolicies[0]) {
    const t = c.termPolicies[0];
    return {
      defaultTemplateId: 'term_premium',
      policyOrClaimId: t.policyNo,
      variables: {
        CustomerName: t.customerName || c.name,
        MobileNumber: baseMobile,
        PolicyNumber: t.policyNo,
        InsuranceCompany: t.insurer,
        ExpiryDate: formatIndianDate(t.dueDate),
        DueDate: formatIndianDate(t.dueDate),
        PremiumAmount: formatINR(t.premiumNumeric),
      },
    };
  }

  return {
    defaultTemplateId: 'policy_expiry',
    variables: {
      CustomerName: c.name,
      MobileNumber: baseMobile,
    },
  };
}

export const CustomersView: React.FC = () => {
  const {
    customers360,
    selectedCustomerId,
    openCustomerProfile,
    closeCustomerProfile,
    globalSearch,
    commLogs,
    setActiveSection,
    hasAnyConnectedSheet,
    permissions,
  } = useCRM();

  const [localSearch, setLocalSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | Customer360['status']>('all');
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const effectiveQuery = (localSearch || globalSearch).trim().toLowerCase();

  const filteredCustomers = useMemo(() => {
    return customers360.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!effectiveQuery) return true;
      const inBasic =
        c.name.toLowerCase().includes(effectiveQuery) ||
        c.customerId.toLowerCase().includes(effectiveQuery) ||
        c.mobile.toLowerCase().includes(effectiveQuery) ||
        c.normalizedMobile10.includes(effectiveQuery) ||
        c.alternateMobile.toLowerCase().includes(effectiveQuery);
      if (inBasic) return true;
      const inMotor = c.motorPolicies.some(
        (m) =>
          m.registrationNo.toLowerCase().includes(effectiveQuery) ||
          m.policyNo.toLowerCase().includes(effectiveQuery) ||
          m.insurer.toLowerCase().includes(effectiveQuery)
      );
      if (inMotor) return true;
      const inHealth = c.healthPolicies.some(
        (h) =>
          h.policyNo.toLowerCase().includes(effectiveQuery) ||
          h.company.toLowerCase().includes(effectiveQuery)
      );
      if (inHealth) return true;
      const inLife = c.lifePolicies.some(
        (l) =>
          l.policyNo.toLowerCase().includes(effectiveQuery) ||
          l.productName.toLowerCase().includes(effectiveQuery)
      );
      if (inLife) return true;
      return c.termPolicies.some((t) => t.policyNo.toLowerCase().includes(effectiveQuery));
    });
  }, [customers360, statusFilter, effectiveQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredCustomers.length / pageSize));
  const paginated = filteredCustomers.slice((page - 1) * pageSize, page * pageSize);

  const selectedCustomer = useMemo(
    () => customers360.find((c) => c.customerId === selectedCustomerId) || null,
    [customers360, selectedCustomerId]
  );

  // Render Customer 360° Profile when a customer is selected
  if (selectedCustomer) {
    return (
      <Customer360ProfileView
        customer={selectedCustomer}
        onBack={closeCustomerProfile}
        commLogs={commLogs.filter(
          (l) =>
            l.customerName.toLowerCase() === selectedCustomer.name.toLowerCase() ||
            (selectedCustomer.normalizedMobile10 &&
              l.mobileNumber.replace(/\D/g, '').endsWith(selectedCustomer.normalizedMobile10))
        )}
        canViewSensitive={permissions.unmaskSensitive}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Search */}
      <div className="rounded-2xl bg-white border border-neutral-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold text-[#0A0F0D]">
              Customer Management (360° Directory)
            </h1>
            <p className="text-xs text-neutral-500 mt-0.5 tabular-nums">
              {filteredCustomers.length} unique customers unified from live Motor, Health, Life, Claims & KYC sheets
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-neutral-100 rounded-xl self-start">
            {(['all', 'Active', 'Renewal Due', 'Action Needed'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setStatusFilter(st);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-white text-[#064E3B] shadow-xs'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                {st === 'all' ? 'All' : st}
              </button>
            ))}
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={localSearch}
            onChange={(e) => {
              setLocalSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by customer name, mobile number, vehicle no., policy no., or Customer ID..."
            className="w-full h-11 pl-10 pr-4 rounded-xl border border-neutral-300 bg-[#F8FAF9] text-sm focus:outline-none focus:border-[#059669] focus:bg-white"
          />
        </div>
      </div>

      {/* Empty State when no sheets connected */}
      {!hasAnyConnectedSheet ? (
        <div className="rounded-2xl bg-white border border-neutral-200 p-8 text-center space-y-3">
          <Users className="w-10 h-10 text-emerald-700 mx-auto" />
          <h3 className="font-display font-bold text-base text-[#0A0F0D]">
            Connect Google Sheets to Load Your Customers
          </h3>
          <p className="text-xs text-neutral-600 max-w-md mx-auto">
            PolicyGuruji automatically builds a unified 360° Customer Directory from your live Motor, Health, Life, Claims, and KYC spreadsheets.
          </p>
          <button
            type="button"
            onClick={() => setActiveSection('settings')}
            className="h-10 px-4 rounded-xl bg-[#059669] text-white text-xs font-semibold hover:bg-[#047857]"
          >
            Connect Google Sheets
          </button>
        </div>
      ) : paginated.length === 0 ? (
        <div className="rounded-2xl bg-white border border-neutral-200 p-8 text-center text-sm text-neutral-500">
          No customers matched "{effectiveQuery || statusFilter}".
        </div>
      ) : (
        <>
          {/* Desktop Table with Visible CALL & WHATSAPP directly beside Mobile Number */}
          <div className="hidden lg:block rounded-2xl bg-white border border-neutral-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-neutral-200 bg-[#F6F9F7] text-xs font-semibold text-neutral-600">
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Customer ID</th>
                    <th className="py-3 px-4">Mobile & Quick Actions</th>
                    <th className="py-3 px-4 text-right">Policies</th>
                    <th className="py-3 px-4 text-right">Total Premium</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">360° Profile</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 text-sm">
                  {paginated.map((c) => {
                    const norm = normalizeIndianMobileNumber(c.mobile);
                    const smartWa = getCustomerSmartWhatsApp(c);
                    return (
                      <tr key={c.customerId} className="hover:bg-[#F8FAF9] transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-display font-semibold text-[#0A0F0D]">{c.name}</div>
                          <div className="text-xs text-neutral-500">
                            {[
                              c.motorPolicies.length ? `${c.motorPolicies.length} Motor` : null,
                              c.healthPolicies.length ? `${c.healthPolicies.length} Health` : null,
                              c.lifePolicies.length ? `${c.lifePolicies.length} Life` : null,
                              c.termPolicies.length ? `${c.termPolicies.length} Term` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ') || 'Profile'}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-neutral-600 tabular-nums">
                          {c.customerId}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <span className="font-mono text-xs font-semibold text-[#0A0F0D] tabular-nums whitespace-nowrap">
                              {norm.valid ? norm.display : c.mobile || 'Missing'}
                            </span>
                            <CommunicationButtons
                              customerName={c.name}
                              mobile={c.mobile}
                              fallbackMobile={c.alternateMobile}
                              moduleLabel="Customer List"
                              defaultTemplateId={smartWa.defaultTemplateId}
                              policyOrClaimId={smartWa.policyOrClaimId}
                              variables={smartWa.variables}
                            />
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                          {c.totalPolicies}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-[#064E3B]">
                          {formatINR(c.totalPremium)}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`text-xs font-semibold ${
                              c.status === 'Action Needed'
                                ? 'text-red-600'
                                : c.status === 'Renewal Due'
                                ? 'text-amber-700'
                                : 'text-[#059669]'
                            }`}
                          >
                            {c.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => openCustomerProfile(c.customerId)}
                            className="h-9 px-3 rounded-lg border border-neutral-300 bg-white text-xs font-semibold text-[#0A0F0D] hover:border-[#059669] hover:text-[#064E3B] inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <span>View Profile</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Touch-First Cards with Side-by-Side Call & WhatsApp Buttons */}
          <div className="lg:hidden space-y-3">
            {paginated.map((c) => {
              const norm = normalizeIndianMobileNumber(c.mobile);
              const smartWa = getCustomerSmartWhatsApp(c);
              return (
                <div
                  key={c.customerId}
                  className="rounded-2xl bg-white border border-neutral-200 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => openCustomerProfile(c.customerId)}
                        className="font-display font-bold text-base text-[#0A0F0D] text-left truncate block"
                      >
                        {c.name}
                      </button>
                      <div className="text-xs text-neutral-500 mt-0.5 flex items-center gap-1.5 flex-wrap tabular-nums">
                        <span className="font-mono">{c.customerId}</span>
                        <span>·</span>
                        <span>{c.totalPolicies} Policies</span>
                        <span>·</span>
                        <span
                          className={`font-semibold ${
                            c.status === 'Action Needed'
                              ? 'text-red-600'
                              : c.status === 'Renewal Due'
                              ? 'text-amber-700'
                              : 'text-[#059669]'
                          }`}
                        >
                          {c.status}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openCustomerProfile(c.customerId)}
                      className="h-9 px-3 rounded-lg border border-neutral-200 text-xs font-semibold text-[#064E3B] bg-emerald-50 shrink-0"
                    >
                      View Profile
                    </button>
                  </div>

                  <div className="text-xs font-mono font-semibold text-neutral-800 tabular-nums">
                    Mobile: {norm.valid ? norm.display : c.mobile || 'Missing'}
                  </div>

                  <CommunicationButtons
                    customerName={c.name}
                    mobile={c.mobile}
                    fallbackMobile={c.alternateMobile}
                    moduleLabel="Customer List (Mobile)"
                    defaultTemplateId={smartWa.defaultTemplateId}
                    policyOrClaimId={smartWa.policyOrClaimId}
                    variables={smartWa.variables}
                    size="md"
                    fullWidthOnMobile
                  />
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-neutral-600">
              <span>
                Page {page} of {totalPages} ({filteredCustomers.length} customers)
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
        </>
      )}
    </div>
  );
};

/* ============================================================
   CUSTOMER 360° PROFILE VIEW
   ============================================================ */
const Customer360ProfileView: React.FC<{
  customer: Customer360;
  onBack: () => void;
  commLogs: Array<{
    id: string;
    timestamp: string;
    channel: 'Call' | 'WhatsApp';
    module: string;
    templateTitle?: string;
    messagePreview?: string;
    staffUser: string;
  }>;
  canViewSensitive: boolean;
}> = ({ customer, onBack, commLogs, canViewSensitive }) => {
  const { openPolicyRenewal, permissions } = useCRM();
  const [activeTab, setActiveTab] = useState<
    'overview' | 'motor' | 'health' | 'life' | 'other' | 'claims' | 'kyc' | 'history'
  >('overview');

  const normPrimary = normalizeIndianMobileNumber(customer.mobile);
  const normAlt = normalizeIndianMobileNumber(customer.alternateMobile);
  const smartWa = useMemo(() => getCustomerSmartWhatsApp(customer), [customer]);

  return (
    <div className="space-y-5 pb-20 lg:pb-6">
      {/* Back Header */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="h-10 px-3.5 rounded-xl border border-neutral-300 bg-white text-sm font-semibold text-[#0A0F0D] hover:bg-neutral-50 inline-flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Customers</span>
        </button>
        <span className="font-mono text-xs text-neutral-500">{customer.customerId}</span>
      </div>

      {/* Prominent 360° Customer Header & Quick Communication Bar */}
      <div className="rounded-2xl bg-white border border-neutral-200 overflow-hidden">
        <div className="p-5 sm:p-6 bg-gradient-to-r from-[#064E3B] via-[#056048] to-[#0A0F0D] text-white">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="text-xs text-emerald-200 font-medium">
                360° Customer Profile · {customer.customerId} · {customer.status}
              </div>
              <h1 className="font-display text-2xl font-bold mt-1">{customer.name}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-emerald-100/90 tabular-nums">
                <span>{customer.totalPolicies} Total Policies</span>
                <span>·</span>
                <span>Portfolio Premium: {formatINR(customer.totalPremium)}</span>
                <span>·</span>
                <span>{customer.claims.length} Claims</span>
              </div>
            </div>

            {/* Prominent [ CALL CUSTOMER ] [ WHATSAPP CUSTOMER ] Bar */}
            <div className="bg-white/10 backdrop-blur-xs p-2 rounded-2xl border border-white/15">
              <CommunicationButtons
                customerName={customer.name}
                mobile={customer.mobile}
                fallbackMobile={customer.alternateMobile}
                moduleLabel="Customer 360° Profile"
                defaultTemplateId={smartWa.defaultTemplateId}
                policyOrClaimId={smartWa.policyOrClaimId}
                variables={smartWa.variables}
                size="lg"
                fullWidthOnMobile
              />
            </div>
          </div>
        </div>

        {/* Contact Details (Primary, Alternate with 1-Click Access, Email, Address, KYC Status) */}
        <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-4 border-b border-neutral-100">
          <div className="space-y-1">
            <div className="text-xs text-neutral-500">Registered Mobile Number</div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-sm font-bold text-[#0A0F0D] tabular-nums">
                {normPrimary.valid ? normPrimary.display : customer.mobile || 'Not Provided'}
              </span>
              {normPrimary.valid && (
                <CommunicationButtons
                  customerName={customer.name}
                  mobile={customer.mobile}
                  moduleLabel="360 Primary Mobile"
                  defaultTemplateId={smartWa.defaultTemplateId}
                  policyOrClaimId={smartWa.policyOrClaimId}
                  variables={smartWa.variables}
                  size="sm"
                />
              )}
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-xs text-neutral-500">Alternate Mobile Number</div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-sm font-semibold text-neutral-800 tabular-nums">
                {normAlt.valid ? normAlt.display : customer.alternateMobile || 'Not Provided'}
              </span>
              {normAlt.valid && (
                <CommunicationButtons
                  customerName={customer.name}
                  mobile={customer.alternateMobile}
                  moduleLabel="360 Alternate Mobile"
                  defaultTemplateId={smartWa.defaultTemplateId}
                  policyOrClaimId={smartWa.policyOrClaimId}
                  variables={smartWa.variables}
                  size="sm"
                />
              )}
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-xs text-neutral-500">Email & KYC Summary</div>
            <div className="flex items-center gap-2 text-sm text-[#0A0F0D]">
              <Mail className="w-4 h-4 text-[#059669] shrink-0" />
              <span className="truncate">{customer.email || 'Not Provided'}</span>
            </div>
            <div className="text-xs text-neutral-600">
              PAN: <strong>{customer.panStatus}</strong> · Aadhaar: <strong>{customer.aadhaarStatus}</strong>
            </div>
          </div>
        </div>

        {/* Additional Demographics */}
        <div className="px-5 py-3.5 bg-[#F8FAF9] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <span className="text-neutral-500 block">Date of Birth / Gender</span>
            <span className="font-medium text-[#0A0F0D]">
              {customer.dob ? formatIndianDate(customer.dob) : '—'} {customer.gender ? `· ${customer.gender}` : ''}
            </span>
          </div>
          <div>
            <span className="text-neutral-500 block">City / District</span>
            <span className="font-medium text-[#0A0F0D]">
              {[customer.city, customer.district].filter(Boolean).join(', ') || '—'}
            </span>
          </div>
          <div>
            <span className="text-neutral-500 block">State / PIN Code</span>
            <span className="font-medium text-[#0A0F0D]">
              {[customer.state, customer.pinCode].filter(Boolean).join(' - ') || '—'}
            </span>
          </div>
          <div>
            <span className="text-neutral-500 block">Registration Date</span>
            <span className="font-medium text-[#0A0F0D]">
              {customer.registrationDate ? formatIndianDate(customer.registrationDate) : '—'}
            </span>
          </div>
          {customer.address && (
            <div className="col-span-2 sm:col-span-4 flex items-center gap-1.5 text-neutral-700 pt-1">
              <MapPin className="w-3.5 h-3.5 text-[#059669] shrink-0" />
              <span>{customer.address}</span>
            </div>
          )}
        </div>
      </div>

      {/* 360° Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { id: 'overview', label: `All Policies (${customer.totalPolicies})` },
            { id: 'motor', label: `Motor (${customer.motorPolicies.length})` },
            { id: 'health', label: `Health (${customer.healthPolicies.length})` },
            { id: 'life', label: `Life (${customer.lifePolicies.length})` },
            { id: 'other', label: `Term & Other (${customer.termPolicies.length + customer.otherPolicies.length})` },
            { id: 'claims', label: `Claims (${customer.claims.length})` },
            { id: 'kyc', label: `KYC Docs (${customer.kycRecords.length})` },
            { id: 'history', label: `Comms & Renewals (${commLogs.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`h-9 px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              activeTab === tab.id
                ? 'bg-[#064E3B] text-white'
                : 'bg-white border border-neutral-200 text-neutral-700 hover:border-emerald-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="space-y-4">
        {(activeTab === 'overview' || activeTab === 'motor') && customer.motorPolicies.length > 0 && (
          <SectionBox title="Motor Insurance Policies" icon={Car}>
            <div className="divide-y divide-neutral-100">
              {customer.motorPolicies.map((m) => (
                <div key={m.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 text-xs">
                    <div className="font-display font-bold text-sm text-[#0A0F0D]">
                      {m.registrationNo || 'Vehicle'} · {m.insurer || 'Insurer'} ({m.productName || m.vertical || 'Motor'})
                    </div>
                    <div className="text-neutral-600 font-mono tabular-nums">
                      Policy: {m.policyNo || '—'} · Expiry: {formatIndianDate(m.expiryDate)} · Premium: {formatINR(m.renewalPremiumNumeric)}
                    </div>
                    <div className="flex flex-wrap gap-3 pt-1">
                      {normalizeUrl(m.paymentLink) && (
                        <a href={normalizeUrl(m.paymentLink)!} target="_blank" rel="noopener noreferrer" className="text-[#059669] font-semibold inline-flex items-center gap-1 hover:underline">
                          Payment Link <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {normalizeUrl(m.viewMoreQuote) && (
                        <a href={normalizeUrl(m.viewMoreQuote)!} target="_blank" rel="noopener noreferrer" className="text-[#064E3B] font-semibold inline-flex items-center gap-1 hover:underline">
                          View More Quote <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {normalizeUrl(m.renewalNoticeUrl) && (
                        <a href={normalizeUrl(m.renewalNoticeUrl)!} target="_blank" rel="noopener noreferrer" className="text-neutral-700 font-semibold inline-flex items-center gap-1 hover:underline">
                          Renewal Notice <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <CommunicationButtons
                      customerName={m.customerName}
                      mobile={m.customerMobile}
                      fallbackMobile={m.phone}
                      moduleLabel="360 Motor Policy"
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
                    {permissions.updatePolicies && (
                      <RenewPolicyButton
                        label="Renew"
                        onClick={() => openPolicyRenewal({ module: 'motor', policy: m })}
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </SectionBox>
        )}

        {(activeTab === 'overview' || activeTab === 'health') && customer.healthPolicies.length > 0 && (
          <SectionBox title="Health Insurance Policies" icon={HeartPulse}>
            <div className="divide-y divide-neutral-100">
              {customer.healthPolicies.map((h) => (
                <div key={h.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 text-xs">
                    <div className="font-display font-bold text-sm text-[#0A0F0D]">
                      {h.planName || h.planType || 'Health Plan'} · {h.company || 'Insurer'}
                    </div>
                    <div className="text-neutral-600 font-mono tabular-nums">
                      Policy: {h.policyNo || '—'} · Sum Insured: {h.sumInsured ? formatINR(h.sumInsuredNumeric) : '—'} · Premium: {formatINR(h.premiumNumeric)} · Expiry: {formatIndianDate(h.expiryDate || h.endDate)}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <CommunicationButtons
                      customerName={h.customerName}
                      mobile={h.proposerMobile}
                      fallbackMobile={h.customerPhone}
                      moduleLabel="360 Health Policy"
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
                    {permissions.updatePolicies && (
                      <RenewPolicyButton
                        label="Renew"
                        onClick={() => openPolicyRenewal({ module: 'health', policy: h })}
                      />
                    )}
                    <PaymentLinkButton url={h.paymentLink} />
                  </div>
                </div>
              ))}
            </div>
          </SectionBox>
        )}

        {(activeTab === 'overview' || activeTab === 'life') && customer.lifePolicies.length > 0 && (
          <SectionBox title="Life Insurance Policies" icon={Shield}>
            <div className="divide-y divide-neutral-100">
              {customer.lifePolicies.map((l) => (
                <div key={l.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 text-xs">
                    <div className="font-display font-bold text-sm text-[#0A0F0D]">
                      {l.productName || 'Life Policy'} · {l.policyNo || '—'} ({l.paidNotPaid || l.paymentStatusLabel})
                    </div>
                    <div className="text-neutral-600 font-mono tabular-nums">
                      Due: {formatIndianDate(l.dueDate)} · Grace: {formatIndianDate(l.graceDate)} · Premium: {formatINR(l.premiumNumeric)} · Mode: {l.billingFrequency || '—'}
                    </div>
                    {l.customerBankAccountNumber && (
                      <div className="text-neutral-500">
                        Bank: {l.customerBankName || '—'} · A/C:{' '}
                        <span className="font-mono">
                          {canViewSensitive
                            ? maskBankAccount(l.customerBankAccountNumber)
                            : 'Restricted (Masked)'}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <CommunicationButtons
                      customerName={l.clientName}
                      mobile={l.clientContact}
                      moduleLabel="360 Life Policy"
                      defaultTemplateId={getPolicyWhatsAppTemplateId(
                        'life',
                        l.paymentStatusLabel !== 'Paid' &&
                          (isPolicyRecordExpired(l.dueBucket, l.daysToDueDate) ||
                            l.paymentStatusLabel === 'Overdue')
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
                    {permissions.updatePolicies && (
                      <RenewPolicyButton
                        label="Renew"
                        onClick={() => openPolicyRenewal({ module: 'life', policy: l })}
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </SectionBox>
        )}

        {(activeTab === 'overview' || activeTab === 'other') &&
          (customer.termPolicies.length > 0 || customer.otherPolicies.length > 0) && (
            <SectionBox title="Term & Other Policies" icon={FileText}>
              <div className="divide-y divide-neutral-100">
                {[...customer.termPolicies, ...customer.otherPolicies].map((p) => (
                  <div key={p.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 text-xs">
                      <div className="font-display font-bold text-sm text-[#0A0F0D]">
                        {p.productName || p.module.toUpperCase()} · {p.insurer}
                      </div>
                      <div className="text-neutral-600 font-mono tabular-nums">
                        Policy: {p.policyNo} · Due: {formatIndianDate(p.dueDate)} · Premium: {formatINR(p.premiumNumeric)}
                      </div>
                    </div>
                    <CommunicationButtons
                      customerName={p.customerName}
                      mobile={p.mobile}
                      moduleLabel={`360 ${p.module} Policy`}
                      defaultTemplateId={getPolicyWhatsAppTemplateId(
                        p.module === 'term' ? 'term' : 'other',
                        isPolicyRecordExpired(p.expiryBucket, p.daysRemaining)
                      )}
                      policyOrClaimId={p.policyNo}
                      variables={{
                        CustomerName: p.customerName,
                        PolicyNumber: p.policyNo,
                        InsuranceCompany: p.insurer,
                        ExpiryDate: formatIndianDate(p.dueDate),
                        DueDate: formatIndianDate(p.dueDate),
                        PremiumAmount: formatINR(p.premiumNumeric),
                      }}
                    />
                  </div>
                ))}
              </div>
            </SectionBox>
          )}

        {(activeTab === 'overview' || activeTab === 'claims') && (
          <SectionBox title="Claim History" icon={FileText}>
            {customer.claims.length === 0 ? (
              <div className="p-5 text-xs text-neutral-500">No claims recorded for this customer.</div>
            ) : (
              <div className="divide-y divide-neutral-100">
                {customer.claims.map((cl) => (
                  <div key={cl.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 text-xs">
                      <div className="font-display font-bold text-sm text-[#0A0F0D]">
                        {cl.claimId} · {cl.claimType || 'Claim'} ({cl.claimStatus})
                      </div>
                      <div className="text-neutral-600 tabular-nums">
                        Policy: {cl.policyNumber} · Claim Amt: {formatINR(cl.claimAmountNumeric)} · Next Follow-up: {formatIndianDate(cl.nextFollowUpDate)}
                      </div>
                    </div>
                    <CommunicationButtons
                      customerName={cl.customerName}
                      mobile={cl.mobileNumber || customer.mobile}
                      moduleLabel="360 Claim"
                      defaultTemplateId="claim_followup"
                      policyOrClaimId={cl.claimId}
                      variables={{
                        CustomerName: cl.customerName,
                        ClaimID: cl.claimId,
                        PolicyNumber: cl.policyNumber,
                        InsuranceCompany: cl.insuranceCompany,
                      }}
                    />
                  </div>
                ))}
              </div>
            )}
          </SectionBox>
        )}

        {(activeTab === 'overview' || activeTab === 'kyc') && (
          <SectionBox title="KYC Documents (Masked by Default)" icon={UserCheck}>
            {customer.kycRecords.length === 0 ? (
              <div className="p-5 text-xs text-neutral-500">No KYC sheet records linked yet.</div>
            ) : (
              <div className="divide-y divide-neutral-100">
                {customer.kycRecords.map((k) => (
                  <div key={k.id} className="p-4 space-y-2 text-xs">
                    <div className="font-semibold text-[#0A0F0D]">
                      KYC Status: <span className="text-[#059669]">{k.kycStatus}</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-neutral-700">
                      <div>PAN: {maskPAN(k.panNumber)} ({k.panStatus || '—'})</div>
                      <div>Aadhaar: {maskAadhaar(k.aadhaarNumber)} ({k.aadhaarStatus || '—'})</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionBox>
        )}

        {(activeTab === 'overview' || activeTab === 'history') && (
          <SectionBox title="Customer Communication & Follow-up History" icon={Phone}>
            {commLogs.length === 0 ? (
              <div className="p-5 text-xs text-neutral-500">
                No Calls or WhatsApp interactions logged yet. Use Call or WhatsApp above to log automatically.
              </div>
            ) : (
              <div className="divide-y divide-neutral-100">
                {commLogs.map((log) => (
                  <div key={log.id} className="p-3.5 text-xs flex items-center justify-between gap-3">
                    <div>
                      <span className="font-semibold text-[#064E3B]">{log.channel}</span>
                      <span className="text-neutral-400 mx-1.5">·</span>
                      <span className="font-medium text-[#0A0F0D]">{log.templateTitle || log.module}</span>
                      {log.messagePreview && (
                        <p className="text-neutral-500 mt-0.5 line-clamp-1">{log.messagePreview}</p>
                      )}
                    </div>
                    <div className="text-right text-neutral-500 shrink-0 tabular-nums">
                      <div>{new Date(log.timestamp).toLocaleDateString('en-IN')}</div>
                      <div>{new Date(log.timestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionBox>
        )}
      </div>

      {/* Floating Communication Shortcut Bar inside Customer Profile on Mobile */}
      <div className="lg:hidden fixed bottom-[68px] left-3 right-3 z-30 rounded-2xl bg-white/95 backdrop-blur-md border border-emerald-200 shadow-lg p-2.5">
        <CommunicationButtons
          customerName={customer.name}
          mobile={customer.mobile}
          fallbackMobile={customer.alternateMobile}
          moduleLabel="360 Floating Bar"
          defaultTemplateId={smartWa.defaultTemplateId}
          policyOrClaimId={smartWa.policyOrClaimId}
          variables={smartWa.variables}
          size="md"
          fullWidthOnMobile
        />
      </div>
    </div>
  );
};

const SectionBox: React.FC<{
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}> = ({ title, icon: Icon, children }) => (
  <div className="rounded-2xl bg-white border border-neutral-200 overflow-hidden">
    <div className="px-4 py-3 bg-[#F6F9F7] border-b border-neutral-200 flex items-center gap-2">
      <Icon className="w-4 h-4 text-[#064E3B]" />
      <h3 className="font-display font-bold text-sm text-[#0A0F0D]">{title}</h3>
    </div>
    {children}
  </div>
);
