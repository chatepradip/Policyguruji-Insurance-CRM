import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Cake,
  CalendarClock,
  Car,
  CheckCircle2,
  FileCheck2,
  FileWarning,
  HeartPulse,
  IndianRupee,
  RefreshCw,
  Send,
  Shield,
  ShieldAlert,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RenewalBucketFilter, useCRM } from '../context/CRMContext';
import {
  formatIndianDate,
  formatINR,
  getIndianFinancialYear,
  parseIndianDate,
} from '../utils/formatters';
import { CommunicationButtons } from '../components/CommunicationButtons';
import { SheetConnectionWizard } from '../components/SheetConnectionWizard';
import { getPolicyWhatsAppTemplateId } from '../utils/communication';

const CHART_COLORS = ['#064E3B', '#059669', '#10B981', '#0A0F0D', '#0D9488', '#D97706', '#2563EB'];

export const DashboardView: React.FC = () => {
  const {
    isAuthInitializing,
    isSignedIn,
    hasAnyConnectedSheet,
    motorPolicies,
    healthPolicies,
    lifePolicies,
    termPolicies,
    otherPolicies,
    claims,
    kycRecords,
    leads,
    upcomingCallbacksCount,
    birthdayRecords,
    todayBirthdaysCount,
    mappings,
    customers360,
    setActiveSection,
    setActivePolicyTab,
    setPolicyBucketFilter,
    setRenewalBucketFilter,
    openCustomerProfile,
    openWhatsAppComposer,
    isSyncing,
    syncAllMappedSheets,
  } = useCRM();

  const openExpiryWindow = (bucket: RenewalBucketFilter) => {
    setRenewalBucketFilter(bucket);
    setPolicyBucketFilter(bucket);
    setActiveSection('renewals');
  };

  const [productFilter, setProductFilter] = useState<'all' | 'motor' | 'health' | 'life' | 'term'>('all');
  const [fyFilter, setFyFilter] = useState<string>('all');
  const [dateRangeDays, setDateRangeDays] = useState<'all' | '30' | '90' | '365'>('all');
  const [showSetupWizard, setShowSetupWizard] = useState(false);

  const availableFYs = useMemo(() => {
    const fySet = new Set<string>();
    const addDate = (raw?: string) => {
      const d = parseIndianDate(raw);
      if (d) fySet.add(getIndianFinancialYear(d));
    };
    motorPolicies.forEach((p) => addDate(p.expiryDate));
    healthPolicies.forEach((p) => addDate(p.expiryDate || p.endDate));
    lifePolicies.forEach((p) => addDate(p.dueDate || p.policyCommencementDate));
    termPolicies.forEach((p) => addDate(p.dueDate || p.startDate));
    return Array.from(fySet).sort().reverse();
  }, [motorPolicies, healthPolicies, lifePolicies, termPolicies]);

  const matchesFilters = (rawDate?: string) => {
    if (fyFilter === 'all' && dateRangeDays === 'all') return true;
    const d = parseIndianDate(rawDate);
    if (!d) return fyFilter === 'all' && dateRangeDays === 'all';
    if (fyFilter !== 'all' && getIndianFinancialYear(d) !== fyFilter) return false;
    if (dateRangeDays !== 'all') {
      const days = Number(dateRangeDays);
      const diff = Math.abs((d.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
      if (diff > days) return false;
    }
    return true;
  };

  const filteredMotor = useMemo(
    () => (productFilter === 'all' || productFilter === 'motor' ? motorPolicies.filter((p) => matchesFilters(p.expiryDate)) : []),
    [motorPolicies, productFilter, fyFilter, dateRangeDays]
  );
  const filteredHealth = useMemo(
    () => (productFilter === 'all' || productFilter === 'health' ? healthPolicies.filter((p) => matchesFilters(p.expiryDate || p.endDate)) : []),
    [healthPolicies, productFilter, fyFilter, dateRangeDays]
  );
  const filteredLife = useMemo(
    () => (productFilter === 'all' || productFilter === 'life' ? lifePolicies.filter((p) => matchesFilters(p.dueDate || p.policyCommencementDate)) : []),
    [lifePolicies, productFilter, fyFilter, dateRangeDays]
  );
  const filteredTerm = useMemo(
    () => (productFilter === 'all' || productFilter === 'term' ? termPolicies.filter((p) => matchesFilters(p.dueDate || p.startDate)) : []),
    [termPolicies, productFilter, fyFilter, dateRangeDays]
  );

  // Executive KPIs (100% live calculation from synced spreadsheets)
  const kpis = useMemo(() => {
    const allBuckets = [
      ...filteredMotor.map((p) => ({
        bucket: p.expiryBucket,
        days: p.daysRemaining,
        premium: p.renewalPremiumNumeric,
      })),
      ...filteredHealth.map((p) => ({
        bucket: p.expiryBucket,
        days: p.daysRemaining,
        premium: p.premiumNumeric,
      })),
      ...filteredLife.map((p) => ({
        bucket: p.paymentStatusLabel === 'Paid' ? 'future' : p.dueBucket,
        days: p.paymentStatusLabel === 'Paid' ? null : p.daysToDueDate,
        premium: p.premiumNumeric,
      })),
      ...filteredTerm.map((p) => ({
        bucket: p.expiryBucket,
        days: p.daysRemaining,
        premium: p.premiumNumeric,
      })),
      ...(productFilter === 'all'
        ? otherPolicies.map((p) => ({
            bucket: p.expiryBucket,
            days: p.daysRemaining,
            premium: p.premiumNumeric,
          }))
        : []),
    ];

    const expired = allBuckets.filter((b) => b.bucket === 'expired').length;
    const expiredLast7 = allBuckets.filter(
      (b) => b.days !== null && b.days >= -7 && b.days <= -1
    ).length;
    const expiredLast15 = allBuckets.filter(
      (b) => b.days !== null && b.days >= -15 && b.days <= -1
    ).length;
    const today = allBuckets.filter((b) => b.bucket === 'today').length;
    const next7 = allBuckets.filter((b) => b.bucket === 'next7').length;
    const next15 = allBuckets.filter((b) => b.bucket === 'next15').length;
    const next30 = allBuckets.filter((b) => b.bucket === 'next30').length;
    const next30Cumulative = allBuckets.filter((b) =>
      ['today', 'next7', 'next15', 'next30'].includes(b.bucket)
    ).length;
    const active = allBuckets.filter((b) => b.bucket !== 'expired').length;
    const totalRenewalPremium = allBuckets.reduce((sum, b) => sum + b.premium, 0);

    const openClaims = claims.filter(
      (c) => !['settled', 'closed', 'rejected'].includes(c.claimStatus.toLowerCase())
    ).length;
    const underProcessClaims = claims.filter((c) =>
      ['under process', 'survey scheduled', 'query raised', 'documents pending'].includes(
        c.claimStatus.toLowerCase()
      )
    ).length;
    const settledClaims = claims.filter((c) =>
      ['settled', 'closed', 'approved'].includes(c.claimStatus.toLowerCase())
    ).length;

    const completedKyc = kycRecords.filter(
      (k) => k.kycStatus.toLowerCase() === 'verified'
    ).length;
    const pendingKyc = kycRecords.length - completedKyc;

    // Current month summary
    const now = new Date();
    const monthlyCount = [
      ...filteredMotor.map((p) => ({ date: parseIndianDate(p.expiryDate), amt: p.renewalPremiumNumeric })),
      ...filteredHealth.map((p) => ({ date: parseIndianDate(p.expiryDate || p.endDate), amt: p.premiumNumeric })),
      ...filteredLife.map((p) => ({ date: parseIndianDate(p.dueDate), amt: p.premiumNumeric })),
    ].filter((x) => x.date && x.date.getMonth() === now.getMonth() && x.date.getFullYear() === now.getFullYear());

    return {
      totalCustomers: customers360.length,
      totalActive: active,
      totalExpired: expired,
      expiredLast7,
      expiredLast15,
      expiringToday: today,
      expiringNext7: next7,
      expiringNext15: next15,
      expiringNext30: next30,
      expiringNext30Cumulative: next30Cumulative,
      motorCount: filteredMotor.length,
      healthCount: filteredHealth.length,
      lifeCount: filteredLife.length,
      termCount: filteredTerm.length,
      openClaims,
      underProcessClaims,
      settledClaims,
      pendingKyc,
      completedKyc,
      totalRenewalPremium,
      monthlyPolicyCount: monthlyCount.length,
      monthlyPremium: monthlyCount.reduce((s, x) => s + x.amt, 0),
    };
  }, [filteredMotor, filteredHealth, filteredLife, filteredTerm, otherPolicies, productFilter, claims, kycRecords, customers360.length]);

  // 7 Chart Datasets (strictly live data)
  const policyDistributionData = useMemo(
    () =>
      [
        { name: 'Motor', value: filteredMotor.length },
        { name: 'Health', value: filteredHealth.length },
        { name: 'Life', value: filteredLife.length },
        { name: 'Term', value: filteredTerm.length },
        { name: 'Other', value: productFilter === 'all' ? otherPolicies.length : 0 },
      ].filter((d) => d.value > 0),
    [filteredMotor.length, filteredHealth.length, filteredLife.length, filteredTerm.length, otherPolicies.length, productFilter]
  );

  const insurerDistributionData = useMemo(() => {
    const counts = new Map<string, number>();
    filteredMotor.forEach((p) => {
      const k = p.insurer || 'Unspecified';
      counts.set(k, (counts.get(k) || 0) + 1);
    });
    filteredHealth.forEach((p) => {
      const k = p.company || 'Unspecified';
      counts.set(k, (counts.get(k) || 0) + 1);
    });
    filteredLife.forEach((p) => {
      const k = p.src || p.productName || 'Life Insurer';
      counts.set(k, (counts.get(k) || 0) + 1);
    });
    filteredTerm.forEach((p) => {
      const k = p.insurer || 'Unspecified';
      counts.set(k, (counts.get(k) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([name, policies]) => ({ name: name.slice(0, 18), policies }))
      .sort((a, b) => b.policies - a.policies)
      .slice(0, 7);
  }, [filteredMotor, filteredHealth, filteredLife, filteredTerm]);

  const monthlySeriesData = useMemo(() => {
    const buckets = new Map<string, { label: string; sortKey: number; policies: number; premium: number; customers: number }>();
    const pushItem = (rawDate: string | undefined, premium: number) => {
      const d = parseIndianDate(rawDate);
      if (!d) return;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
      const prev = buckets.get(key) || { label, sortKey: d.getFullYear() * 100 + d.getMonth(), policies: 0, premium: 0, customers: 0 };
      prev.policies += 1;
      prev.premium += premium;
      buckets.set(key, prev);
    };
    filteredMotor.forEach((p) => pushItem(p.expiryDate, p.renewalPremiumNumeric));
    filteredHealth.forEach((p) => pushItem(p.expiryDate || p.endDate, p.premiumNumeric));
    filteredLife.forEach((p) => pushItem(p.dueDate, p.premiumNumeric));
    filteredTerm.forEach((p) => pushItem(p.dueDate, p.premiumNumeric));

    let cumulative = 0;
    return Array.from(buckets.values())
      .sort((a, b) => a.sortKey - b.sortKey)
      .slice(-8)
      .map((item) => {
        cumulative += item.policies;
        return { ...item, customers: cumulative };
      });
  }, [filteredMotor, filteredHealth, filteredLife, filteredTerm]);

  const renewalPerformanceData = useMemo(
    () => [
      { stage: 'Last 15d Exp', count: kpis.expiredLast15 },
      { stage: 'Last 7d Exp', count: kpis.expiredLast7 },
      { stage: 'Today', count: kpis.expiringToday },
      { stage: 'Next 7d', count: kpis.expiringNext7 },
      { stage: 'Next 15d', count: kpis.expiringNext15 },
      { stage: 'Next 30d', count: kpis.expiringNext30 },
      { stage: 'Active', count: Math.max(0, kpis.totalActive - kpis.expiringNext30Cumulative) },
    ],
    [kpis]
  );

  const claimsAnalysisData = useMemo(() => {
    const map = new Map<string, number>();
    claims.forEach((c) => {
      const st = c.claimStatus || 'New Claim';
      map.set(st, (map.get(st) || 0) + 1);
    });
    return Array.from(map.entries()).map(([status, count]) => ({ status, count }));
  }, [claims]);

  // Urgent Action Queue (Due Today / Expiring within 7 days)
  const urgentRenewals = useMemo(() => {
    const list: Array<{
      id: string;
      customerName: string;
      mobile: string;
      fallbackMobile?: string;
      policyNo: string;
      insurer: string;
      vehicleNo?: string;
      dateLabel: string;
      days: number | null;
      premium: string;
      type: 'Motor' | 'Health' | 'Life';
      paymentLink?: string;
    }> = [];

    motorPolicies
      .filter((p) => ['expired', 'today', 'next7'].includes(p.expiryBucket))
      .slice(0, 6)
      .forEach((p) =>
        list.push({
          id: p.id,
          customerName: p.customerName,
          mobile: p.customerMobile,
          fallbackMobile: p.phone,
          policyNo: p.policyNo,
          insurer: p.insurer,
          vehicleNo: p.registrationNo,
          dateLabel: formatIndianDate(p.expiryDate),
          days: p.daysRemaining,
          premium: p.renewalPremium ? formatINR(p.renewalPremiumNumeric) : '—',
          type: 'Motor',
          paymentLink: p.paymentLink,
        })
      );

    healthPolicies
      .filter((p) => ['expired', 'today', 'next7'].includes(p.expiryBucket))
      .slice(0, 5)
      .forEach((p) =>
        list.push({
          id: p.id,
          customerName: p.customerName,
          mobile: p.proposerMobile,
          fallbackMobile: p.customerPhone,
          policyNo: p.policyNo,
          insurer: p.company,
          dateLabel: formatIndianDate(p.expiryDate || p.endDate),
          days: p.daysRemaining,
          premium: p.premium ? formatINR(p.premiumNumeric) : '—',
          type: 'Health',
          paymentLink: p.paymentLink,
        })
      );

    lifePolicies
      .filter((p) => p.paymentStatusLabel !== 'Paid' && ['expired', 'today', 'next7'].includes(p.dueBucket))
      .slice(0, 5)
      .forEach((p) =>
        list.push({
          id: p.id,
          customerName: p.clientName,
          mobile: p.clientContact,
          policyNo: p.policyNo,
          insurer: p.productName || p.src,
          dateLabel: `Due ${formatIndianDate(p.dueDate)}`,
          days: p.daysToDueDate,
          premium: p.premiumAmountWithTax ? formatINR(p.premiumNumeric) : '—',
          type: 'Life',
          paymentLink: p.renewalLink,
        })
      );

    return list.sort((a, b) => (a.days ?? 999) - (b.days ?? 999)).slice(0, 8);
  }, [motorPolicies, healthPolicies, lifePolicies]);

  // Wait for Firebase Auth persistence restore before deciding whether to show Setup Wizard
  if (isAuthInitializing) {
    return (
      <div className="rounded-2xl bg-white border border-neutral-200 p-10 text-center space-y-2">
        <div className="w-8 h-8 rounded-full border-2 border-[#059669] border-t-transparent animate-spin mx-auto" />
        <p className="text-xs font-semibold text-neutral-600">
          Restoring your PolicyGuruji session...
        </p>
      </div>
    );
  }

  // If not connected or no sheets mapped yet, show honest Connection Setup Screen first
  if (!isSignedIn || !hasAnyConnectedSheet || showSetupWizard) {
    return (
      <div className="space-y-6">
        {showSetupWizard && hasAnyConnectedSheet && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowSetupWizard(false)}
              className="h-9 px-3.5 rounded-lg border border-neutral-300 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
            >
              Back to Executive Dashboard
            </button>
          </div>
        )}
        <SheetConnectionWizard onDone={hasAnyConnectedSheet ? () => setShowSetupWizard(false) : undefined} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Executive Header Banner with PolicyGuruji Green Gradient */}
      <div className="rounded-2xl bg-gradient-to-br from-[#064E3B] via-[#046449] to-[#0A0F0D] text-white p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-emerald-200">
              PolicyGuruji Executive Overview · Live Google Sheets Portfolio
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold mt-1">
              {formatINR(kpis.totalRenewalPremium)}
              <span className="text-sm font-normal text-emerald-200 ml-2">
                Total Renewal & Due Premium
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-emerald-100/85 mt-1.5 tabular-nums">
              This Month Summary: {kpis.monthlyPolicyCount} policies due · {formatINR(kpis.monthlyPremium)} premium value
            </p>
          </div>

          {/* Dashboard Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by product"
              value={productFilter}
              onChange={(e) => setProductFilter(e.target.value as typeof productFilter)}
              className="h-9 px-3 rounded-lg bg-white/10 border border-white/20 text-xs font-semibold text-white focus:outline-none"
            >
              <option value="all" className="text-[#0A0F0D]">All Products</option>
              <option value="motor" className="text-[#0A0F0D]">Motor Insurance</option>
              <option value="health" className="text-[#0A0F0D]">Health Insurance</option>
              <option value="life" className="text-[#0A0F0D]">Life Insurance</option>
              <option value="term" className="text-[#0A0F0D]">Term Insurance</option>
            </select>

            <select
              aria-label="Filter by financial year"
              value={fyFilter}
              onChange={(e) => setFyFilter(e.target.value)}
              className="h-9 px-3 rounded-lg bg-white/10 border border-white/20 text-xs font-semibold text-white focus:outline-none"
            >
              <option value="all" className="text-[#0A0F0D]">All Financial Years</option>
              {availableFYs.map((fy) => (
                <option key={fy} value={fy} className="text-[#0A0F0D]">
                  {fy}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by date range"
              value={dateRangeDays}
              onChange={(e) => setDateRangeDays(e.target.value as typeof dateRangeDays)}
              className="h-9 px-3 rounded-lg bg-white/10 border border-white/20 text-xs font-semibold text-white focus:outline-none"
            >
              <option value="all" className="text-[#0A0F0D]">All Dates</option>
              <option value="30" className="text-[#0A0F0D]">±30 Days</option>
              <option value="90" className="text-[#0A0F0D]">±90 Days</option>
              <option value="365" className="text-[#0A0F0D]">±12 Months</option>
            </select>

            <button
              type="button"
              onClick={() => syncAllMappedSheets()}
              disabled={isSyncing}
              className="h-9 px-3.5 rounded-lg bg-emerald-400 text-[#0A0F0D] text-xs font-bold hover:bg-emerald-300 inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>Sync Now</span>
            </button>
          </div>
        </div>
      </div>

      {/* Quick Action Row: Lead Management & Birthday Wishes */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        {/* Lead Management & 5-Min Callback Banner */}
        <div className="rounded-2xl bg-white border border-emerald-200 p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#059669] flex items-center justify-center shrink-0">
              <UserPlus className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-display font-bold text-sm sm:text-base text-[#0A0F0D] flex items-center gap-2 flex-wrap">
                <span>लीड मॅनेजमेंट (Lead Pipeline)</span>
                {upcomingCallbacksCount > 0 && (
                  <span className="text-xs font-bold text-amber-700 tabular-nums">
                    · आज {upcomingCallbacksCount} कॉलबॅक
                  </span>
                )}
              </div>
              <p className="text-xs text-neutral-600 mt-0.5 truncate">
                {mappings.leads?.enabled && mappings.leads?.spreadsheetId
                  ? `${leads.length} total leads · Motor, Health, Life & Mutual Fund stage tracking`
                  : 'फॉर्म भरताच Google Sheet आपोआप तयार होईल + 5 मिनिटे आधी कॉल अलर्ट'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveSection('leads')}
            className="h-9 px-3.5 rounded-xl bg-[#064E3B] hover:bg-[#053F30] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{leads.length > 0 ? 'Open Leads' : 'Add New Lead'}</span>
          </button>
        </div>

        {/* Birthday Wishes Quick Banner */}
        <div className="rounded-2xl bg-white border border-emerald-200 p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#059669] flex items-center justify-center shrink-0">
              <Cake className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-display font-bold text-sm sm:text-base text-[#0A0F0D] flex items-center gap-2 flex-wrap">
                <span>वाढदिवसाच्या शुभेच्छा (Birthdays)</span>
                {todayBirthdaysCount > 0 && (
                  <span className="text-xs font-bold text-[#059669] tabular-nums">
                    · आज {todayBirthdaysCount} वाढदिवस
                  </span>
                )}
              </div>
              <p className="text-xs text-neutral-600 mt-0.5 truncate">
                {mappings.birthdays?.enabled && mappings.birthdays?.spreadsheetId
                  ? todayBirthdaysCount > 0
                    ? `Today: ${birthdayRecords
                        .filter((b) => b.isToday)
                        .slice(0, 3)
                        .map((b) => b.customerName)
                        .join(', ')}${todayBirthdaysCount > 3 ? ` +${todayBirthdaysCount - 3} more` : ''}`
                    : `Connected to "${mappings.birthdays.spreadsheetName}" (${birthdayRecords.length} records)`
                  : 'तुमच्या Google Drive मधील Birthday Google Sheet जोडा आणि शुभेच्छा पाठवा'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {todayBirthdaysCount === 1 && (() => {
              const single = birthdayRecords.find((b) => b.isToday);
              const contact = single?.mobileNumber || single?.alternateMobile || '';
              if (!single || !contact) return null;
              return (
                <button
                  type="button"
                  onClick={() =>
                    openWhatsAppComposer({
                      customerName: single.customerName,
                      mobile: contact,
                      moduleLabel: 'Dashboard Birthday Wishes',
                      defaultTemplateId: 'birthday_wishes',
                      defaultLanguage: 'mr',
                      variables: { CustomerName: single.customerName, MobileNumber: contact },
                      policyOrClaimId: single.dob ? `DOB ${single.dob}` : 'Birthday',
                    })
                  }
                  className="h-9 px-3.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Wish {single.customerName.split(' ')[0]}</span>
                </button>
              );
            })()}

            <button
              type="button"
              onClick={() => setActiveSection('birthdays')}
              className="h-9 px-3.5 rounded-xl bg-[#064E3B] hover:bg-[#053F30] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Cake className="w-3.5 h-3.5" />
              <span>
                {mappings.birthdays?.enabled && mappings.birthdays?.spreadsheetId
                  ? 'Open Birthdays'
                  : 'Connect Sheet'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Primary Portfolio Overview Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Total Customers"
          value={kpis.totalCustomers}
          icon={Users}
          onClick={() => setActiveSection('customers')}
        />
        <KpiCard
          label="Active Policies"
          value={kpis.totalActive}
          icon={CheckCircle2}
          accent="emerald"
          onClick={() => {
            setPolicyBucketFilter('future');
            setActiveSection('policies');
          }}
        />
        <KpiCard
          label="All Expired Policies"
          value={kpis.totalExpired}
          icon={AlertCircle}
          accent="red"
          onClick={() => openExpiryWindow('expired')}
        />
        <KpiCard
          label="Renewal Premium"
          value={formatINR(kpis.totalRenewalPremium, true)}
          icon={IndianRupee}
          accent="emerald"
          onClick={() => openExpiryWindow('expired7')}
        />
      </div>

      {/* Expiry & Renewal Windows: Past Expired (Last 7d / 15d) & Upcoming (Today / Next 7d / 15d / 30d) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
            Expiry & Renewal Windows (मागील व आगामी एक्सपायरी)
          </h2>
          <button
            type="button"
            onClick={() => setActiveSection('policies')}
            className="text-xs font-semibold text-[#059669] hover:text-[#064E3B]"
          >
            All Policies →
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <KpiCard
            label="Last 7d Expired"
            value={kpis.expiredLast7}
            icon={AlertCircle}
            accent="red"
            onClick={() => openExpiryWindow('expired7')}
          />
          <KpiCard
            label="Last 15d Expired"
            value={kpis.expiredLast15}
            icon={AlertCircle}
            accent="red"
            onClick={() => openExpiryWindow('expired15')}
          />
          <KpiCard
            label="Expiring Today"
            value={kpis.expiringToday}
            icon={CalendarClock}
            accent="blue"
            onClick={() => openExpiryWindow('today')}
          />
          <KpiCard
            label="Next 7 Days"
            value={kpis.expiringNext7}
            icon={CalendarClock}
            accent="amber"
            onClick={() => openExpiryWindow('next7')}
          />
          <KpiCard
            label="Next 15 Days"
            value={kpis.expiringNext15}
            icon={CalendarClock}
            accent="amber"
            onClick={() => openExpiryWindow('next15')}
          />
          <KpiCard
            label="Next 30 Days"
            value={kpis.expiringNext30}
            icon={TrendingUp}
            accent="amber"
            onClick={() => openExpiryWindow('next30')}
          />
        </div>
      </div>

      {/* Product Breakdown Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Motor Policies"
          value={kpis.motorCount}
          icon={Car}
          onClick={() => {
            setActivePolicyTab('motor');
            setPolicyBucketFilter('all');
            setActiveSection('policies');
          }}
        />
        <KpiCard
          label="Health Policies"
          value={kpis.healthCount}
          icon={HeartPulse}
          onClick={() => {
            setActivePolicyTab('health');
            setPolicyBucketFilter('all');
            setActiveSection('policies');
          }}
        />
        <KpiCard
          label="Life Policies"
          value={kpis.lifeCount}
          icon={Shield}
          onClick={() => {
            setActivePolicyTab('life');
            setPolicyBucketFilter('all');
            setActiveSection('policies');
          }}
        />
        <KpiCard
          label="Term Policies"
          value={kpis.termCount}
          icon={ShieldAlert}
          onClick={() => {
            setActivePolicyTab('term');
            setPolicyBucketFilter('all');
            setActiveSection('policies');
          }}
        />
      </div>

      {/* Claims & KYC Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <KpiCard
          label="Open Claims"
          value={kpis.openClaims}
          icon={FileWarning}
          accent="amber"
          onClick={() => setActiveSection('claims')}
        />
        <KpiCard
          label="Claims Under Process"
          value={kpis.underProcessClaims}
          icon={FileWarning}
          onClick={() => setActiveSection('claims')}
        />
        <KpiCard
          label="Claims Settled"
          value={kpis.settledClaims}
          icon={FileCheck2}
          accent="emerald"
          onClick={() => setActiveSection('claims')}
        />
        <KpiCard
          label="Pending KYC"
          value={kpis.pendingKyc}
          icon={AlertCircle}
          accent="red"
          onClick={() => setActiveSection('kyc')}
        />
        <KpiCard
          label="Completed KYC"
          value={kpis.completedKyc}
          icon={CheckCircle2}
          accent="emerald"
          onClick={() => setActiveSection('kyc')}
        />
      </div>

      {/* Urgent Renewals & Quick Call/WhatsApp Action Queue */}
      <div className="rounded-2xl bg-white border border-neutral-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-100 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-base text-[#0A0F0D]">
              Immediate Renewal & Due Follow-ups
            </h2>
            <p className="text-xs text-neutral-500">
              Expired, today's expiries, and next 7 days — direct one-click Call & WhatsApp
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveSection('renewals')}
            className="text-xs font-semibold text-[#059669] hover:text-[#064E3B] whitespace-nowrap"
          >
            Open Renewal Centre →
          </button>
        </div>

        {urgentRenewals.length === 0 ? (
          <div className="p-6 text-center text-sm text-neutral-500">
            No policies expired or expiring within the next 7 days across your connected sheets.
          </div>
        ) : (
          <div className="divide-y divide-neutral-100">
            {urgentRenewals.map((item) => {
              const matchingCust = customers360.find(
                (c) => c.name.toLowerCase() === item.customerName.toLowerCase()
              );
              return (
                <div
                  key={item.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F8FAF9] transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => matchingCust && openCustomerProfile(matchingCust.customerId)}
                        className="font-display font-semibold text-sm text-[#0A0F0D] hover:text-[#059669] text-left truncate"
                      >
                        {item.customerName}
                      </button>
                      <span className="text-xs text-neutral-400">·</span>
                      <span className="text-xs font-medium text-neutral-600">{item.type}</span>
                      <span className="text-xs text-neutral-400">·</span>
                      <span className="text-xs font-mono text-neutral-700">{item.policyNo || '—'}</span>
                    </div>
                    <div className="text-xs text-neutral-600 flex flex-wrap items-center gap-2 tabular-nums">
                      <span>{item.insurer || 'Insurer N/A'}</span>
                      {item.vehicleNo && (
                        <>
                          <span>·</span>
                          <span className="font-mono font-medium text-[#0A0F0D]">{item.vehicleNo}</span>
                        </>
                      )}
                      <span>·</span>
                      <span
                        className={`font-semibold ${
                          item.days !== null && item.days < 0
                            ? 'text-red-600'
                            : item.days === 0
                            ? 'text-blue-600'
                            : 'text-amber-600'
                        }`}
                      >
                        {item.dateLabel}{' '}
                        {item.days !== null
                          ? item.days < 0
                            ? `(${Math.abs(item.days)}d overdue)`
                            : item.days === 0
                            ? '(Today)'
                            : `(in ${item.days}d)`
                          : ''}
                      </span>
                      <span>·</span>
                      <span className="font-semibold text-[#0A0F0D]">{item.premium}</span>
                    </div>
                  </div>

                  <CommunicationButtons
                    customerName={item.customerName}
                    mobile={item.mobile}
                    fallbackMobile={item.fallbackMobile}
                    moduleLabel={`Dashboard ${item.type} Renewal`}
                    defaultTemplateId={getPolicyWhatsAppTemplateId(
                      item.type === 'Motor'
                        ? 'motor'
                        : item.type === 'Health'
                        ? 'health'
                        : 'life',
                      item.days !== null && item.days < 0
                    )}
                    policyOrClaimId={item.policyNo}
                    variables={{
                      CustomerName: item.customerName,
                      PolicyNumber: item.policyNo,
                      VehicleNumber: item.vehicleNo,
                      InsuranceCompany: item.insurer,
                      ExpiryDate: item.dateLabel,
                      DueDate: item.dateLabel,
                      PremiumAmount: item.premium,
                      PaymentLink: item.paymentLink,
                    }}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Interactive Executive Charts (7 Charts computed strictly from live Sheets data) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 1. Policy Distribution by Insurance Type */}
        <ChartCard
          title="Policy Distribution by Insurance Type"
          subtitle="Live portfolio mix across connected Google Sheets"
        >
          {policyDistributionData.length === 0 ? (
            <ChartEmpty />
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <PieChart>
                <Pie
                  data={policyDistributionData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={90}
                  paddingAngle={3}
                >
                  {policyDistributionData.map((_, i) => (
                    <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        {/* 2. Insurance Company-wise Policy Distribution */}
        <ChartCard
          title="Insurance Company-wise Distribution"
          subtitle="Top insurers by policy volume"
        >
          {insurerDistributionData.length === 0 ? (
            <ChartEmpty />
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={insurerDistributionData} layout="vertical" margin={{ left: 10, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="policies" fill="#059669" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        {/* 3. Monthly Policy Sales / Renewal Volume */}
        <ChartCard title="Monthly Policy Volume" subtitle="Policies grouped by month">
          {monthlySeriesData.length === 0 ? (
            <ChartEmpty />
          ) : (
            <ResponsiveContainer width="100%" height={230}>
              <BarChart data={monthlySeriesData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="policies" fill="#064E3B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        {/* 4. Monthly Premium Collection */}
        <ChartCard title="Monthly Premium Collection (₹)" subtitle="Aggregate premium value by month">
          {monthlySeriesData.length === 0 ? (
            <ChartEmpty />
          ) : (
            <ResponsiveContainer width="100%" height={230}>
              <AreaChart data={monthlySeriesData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => formatINR(v, true)} />
                <Tooltip formatter={(val) => formatINR(Number(val ?? 0))} />
                <Area
                  type="monotone"
                  dataKey="premium"
                  stroke="#059669"
                  fill="#059669"
                  fillOpacity={0.16}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        {/* 5. Renewal Performance */}
        <ChartCard title="Renewal Performance & Urgency" subtitle="Current policy status distribution">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={renewalPerformanceData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
              <XAxis dataKey="stage" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                {renewalPerformanceData.map((entry, idx) => (
                  <Cell
                    key={idx}
                    fill={
                      entry.stage.includes('Exp')
                        ? '#DC2626'
                        : entry.stage === 'Today'
                        ? '#2563EB'
                        : entry.stage.startsWith('Next')
                        ? '#D97706'
                        : '#059669'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* 6. Claims Status Analysis & 7. Customer Growth */}
        <ChartCard
          title={claimsAnalysisData.length > 0 ? 'Claims Status Analysis' : 'Cumulative Policy & Customer Growth'}
          subtitle={
            claimsAnalysisData.length > 0
              ? 'Live breakdown across claim workflow stages'
              : 'Connect your Claims sheet in Settings for claim analytics'
          }
        >
          {claimsAnalysisData.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={claimsAnalysisData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                <XAxis dataKey="status" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0A0F0D" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : monthlySeriesData.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={monthlySeriesData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="customers"
                  stroke="#064E3B"
                  fill="#10B981"
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <ChartEmpty />
          )}
        </ChartCard>
      </div>
    </div>
  );
};

const KpiCard: React.FC<{
  label: string;
  value: number | string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: 'neutral' | 'emerald' | 'red' | 'amber' | 'blue';
  onClick?: () => void;
}> = ({ label, value, icon: Icon, accent = 'neutral', onClick }) => {
  const iconTone =
    accent === 'emerald'
      ? 'bg-emerald-50 text-[#059669]'
      : accent === 'red'
      ? 'bg-red-50 text-red-600'
      : accent === 'amber'
      ? 'bg-amber-50 text-amber-600'
      : accent === 'blue'
      ? 'bg-blue-50 text-blue-600'
      : 'bg-neutral-100 text-[#0A0F0D]';

  const valTone =
    accent === 'red'
      ? 'text-red-700'
      : accent === 'blue'
      ? 'text-blue-700'
      : accent === 'amber'
      ? 'text-amber-700'
      : accent === 'emerald'
      ? 'text-[#064E3B]'
      : 'text-[#0A0F0D]';

  return (
    <button
      type="button"
      onClick={onClick}
      className="text-left p-4 rounded-2xl bg-white border border-neutral-200 hover:border-emerald-400 transition-colors flex flex-col justify-between gap-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-neutral-600 leading-snug">{label}</span>
        <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${iconTone}`}>
          <Icon className="w-4 h-4" />
        </div>
      </div>
      <div className={`font-display text-xl sm:text-2xl font-bold tabular-nums ${valTone}`}>
        {value}
      </div>
    </button>
  );
};

const ChartCard: React.FC<{
  title: string;
  subtitle: string;
  children: React.ReactNode;
}> = ({ title, subtitle, children }) => (
  <div className="rounded-2xl bg-white border border-neutral-200 p-5">
    <div className="mb-4">
      <h3 className="font-display font-bold text-sm sm:text-base text-[#0A0F0D]">{title}</h3>
      <p className="text-xs text-neutral-500">{subtitle}</p>
    </div>
    {children}
  </div>
);

const ChartEmpty: React.FC = () => (
  <div className="h-[220px] flex items-center justify-center text-xs text-neutral-400 text-center px-4">
    No matching dated records in connected Google Sheets for this filter.
  </div>
);
