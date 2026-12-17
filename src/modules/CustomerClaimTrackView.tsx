import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Car,
  CheckCircle2,
  Clock,
  FileText,
  HeartPulse,
  Loader2,
  MessageCircle,
  Phone,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  CLAIM_STATUSES,
  HEALTH_CLAIM_STATUSES,
  MOTOR_CLAIM_STATUSES,
} from '../types/crm';
import {
  fetchPublicClaimTrack,
  PublicClaimTrackRecord,
} from '../services/claimTracking';
import { DEFAULT_BRAND_EMBLEM } from '../components/PolicyGurujiLogo';
import { formatIndianDate } from '../utils/formatters';

type TrackLang = 'mr' | 'hi' | 'en';

const COPY: Record<
  TrackLang,
  {
    title: string;
    subtitle: string;
    claimIdLabel: string;
    mobileLabel: string;
    mobileHint: string;
    checkBtn: string;
    checking: string;
    notFound: string;
    invalidInput: string;
    currentStatus: string;
    timeline: string;
    details: string;
    pendingDocsTitle: string;
    noPendingDocs: string;
    sendDocsWa: string;
    callAdvisor: string;
    remarksTitle: string;
    nextFollowUp: string;
    claimedAmt: string;
    settledAmt: string;
    insurer: string;
    policyNo: string;
    claimType: string;
    incidentDate: string;
  }
> = {
  mr: {
    title: 'लाईव्ह क्लेम स्टेटस ट्रॅकर',
    subtitle: 'तुमचा Claim ID आणि मोबाईलचे शेवटचे ४ अंक टाकून तात्काळ क्लेमची स्थिती पहा',
    claimIdLabel: 'Claim ID (क्लेम क्रमांक)',
    mobileLabel: 'मोबाईल नंबरचे शेवटचे ४ अंक (किंवा पूर्ण नंबर)',
    mobileHint: 'उदा. 1875',
    checkBtn: 'क्लेम स्टेटस पहा',
    checking: 'तपासत आहे...',
    notFound: 'या Claim ID आणि मोबाईल नंबरशी जुळणारा क्लेम सापडला नाही. कृपया माहिती तपासा किंवा आमच्या टीमला कॉल करा.',
    invalidInput: 'कृपया योग्य Claim ID आणि मोबाईल नंबरचे किमान शेवटचे ४ अंक टाका.',
    currentStatus: 'सद्यस्थिती (Current Status)',
    timeline: 'क्लेम प्रगती (Stage Timeline)',
    details: 'क्लेम तपशील',
    pendingDocsTitle: 'प्रलंबित कागदपत्रे (Pending Documents)',
    noPendingDocs: 'सर्व आवश्यक कागदपत्रे जमा आहेत.',
    sendDocsWa: 'कागदपत्रे WhatsApp वर पाठवा',
    callAdvisor: 'सल्लागाराशी बोला',
    remarksTitle: 'क्लेम अपडेट नोट',
    nextFollowUp: 'पुढील फॉलो-अप तारीख',
    claimedAmt: 'क्लेम रक्कम',
    settledAmt: 'मंजूर / सेटल रक्कम',
    insurer: 'विमा कंपनी',
    policyNo: 'पॉलिसी क्र.',
    claimType: 'क्लेम प्रकार',
    incidentDate: 'घटना / अ‍ॅडमिशन तारीख',
  },
  hi: {
    title: 'लाइव क्लेम स्टेटस ट्रैकर',
    subtitle: 'अपना Claim ID और मोबाइल के अंतिम 4 अंक दर्ज कर तुरंत क्लेम की स्थिति देखें',
    claimIdLabel: 'Claim ID (क्लेम नंबर)',
    mobileLabel: 'मोबाइल नंबर के अंतिम 4 अंक (या पूरा नंबर)',
    mobileHint: 'उदा. 1875',
    checkBtn: 'क्लेम स्टेटस देखें',
    checking: 'जाँच हो रही है...',
    notFound: 'इस Claim ID और मोबाइल नंबर से कोई क्लेम नहीं मिला। कृपया विवरण जाँचें या हमारी टीम को कॉल करें।',
    invalidInput: 'कृपया सही Claim ID और मोबाइल के कम से कम अंतिम 4 अंक दर्ज करें।',
    currentStatus: 'वर्तमान स्थिति (Current Status)',
    timeline: 'क्लेम प्रगति (Stage Timeline)',
    details: 'क्लेम विवरण',
    pendingDocsTitle: 'लंबित दस्तावेज़ (Pending Documents)',
    noPendingDocs: 'सभी आवश्यक दस्तावेज़ प्राप्त हो चुके हैं।',
    sendDocsWa: 'दस्तावेज़ WhatsApp पर भेजें',
    callAdvisor: 'सलाहकार से बात करें',
    remarksTitle: 'क्लेम अपडेट नोट',
    nextFollowUp: 'अगली फॉलो-अप तिथि',
    claimedAmt: 'क्लेम राशि',
    settledAmt: 'स्वीकृत / सेटल राशि',
    insurer: 'बीमा कंपनी',
    policyNo: 'पॉलिसी नं.',
    claimType: 'क्लेम प्रकार',
    incidentDate: 'घटना / भर्ती तिथि',
  },
  en: {
    title: 'Live Claim Status Tracker',
    subtitle: 'Enter your Claim ID & last 4 digits of your registered mobile to view live progress',
    claimIdLabel: 'Claim ID',
    mobileLabel: 'Registered Mobile (Last 4 digits or full 10 digits)',
    mobileHint: 'e.g. 1875',
    checkBtn: 'Check Claim Status',
    checking: 'Checking...',
    notFound: 'No matching claim found for this Claim ID and Mobile suffix. Please re-check or call our claim desk.',
    invalidInput: 'Please enter a valid Claim ID and at least the last 4 digits of your mobile number.',
    currentStatus: 'Current Status',
    timeline: 'Claim Progress Timeline',
    details: 'Claim Details',
    pendingDocsTitle: 'Pending Documents',
    noPendingDocs: 'All required documents received.',
    sendDocsWa: 'Send Documents on WhatsApp',
    callAdvisor: 'Call Claim Desk',
    remarksTitle: 'Advisor Status Note',
    nextFollowUp: 'Next Follow-up Date',
    claimedAmt: 'Estimated Claim Amount',
    settledAmt: 'Approved / Settled Amount',
    insurer: 'Insurance Company',
    policyNo: 'Policy No.',
    claimType: 'Claim Type',
    incidentDate: 'Incident / Admission Date',
  },
};

export const CustomerClaimTrackView: React.FC<{
  initialClaimId?: string;
  onExitToCrm?: () => void;
}> = ({ initialClaimId = '', onExitToCrm }) => {
  const [lang, setLang] = useState<TrackLang>('mr');
  const [claimIdInput, setClaimIdInput] = useState(initialClaimId);
  const [mobileInput, setMobileInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [record, setRecord] = useState<PublicClaimTrackRecord | null>(null);

  useEffect(() => {
    if (initialClaimId) {
      setClaimIdInput(initialClaimId);
    }
  }, [initialClaimId]);

  const t = COPY[lang];

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanId = claimIdInput.trim();
    const digits = mobileInput.replace(/\D/g, '');
    if (!cleanId || digits.length < 4) {
      setError(t.invalidInput);
      return;
    }

    setLoading(true);
    try {
      const found = await fetchPublicClaimTrack(cleanId, digits);
      if (!found) {
        setRecord(null);
        setError(t.notFound);
      } else {
        setRecord(found);
      }
    } catch {
      setRecord(null);
      setError(t.notFound);
    } finally {
      setLoading(false);
    }
  };

  const timelineStages = useMemo(() => {
    if (!record) return CLAIM_STATUSES;
    if (record.claimCategory === 'motor') return MOTOR_CLAIM_STATUSES;
    if (record.claimCategory === 'health') return HEALTH_CLAIM_STATUSES;
    return CLAIM_STATUSES;
  }, [record]);

  const stageIdx = useMemo(() => {
    if (!record) return 0;
    const idx = timelineStages.findIndex(
      (s) => s.toLowerCase() === record.claimStatus.toLowerCase()
    );
    return idx >= 0 ? idx : 0;
  }, [record, timelineStages]);

  const pendingList = useMemo(() => {
    if (!record?.pendingDocuments) return [];
    return record.pendingDocuments
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }, [record]);

  const advisorTel = (record?.advisorPhone || '+917588191875').replace(/[^\d+]/g, '');
  const advisorWaDigits = (record?.advisorPhone || '917588191875').replace(/\D/g, '');
  const waNum = advisorWaDigits.length === 10 ? `91${advisorWaDigits}` : advisorWaDigits;

  return (
    <div className="min-h-screen bg-[#F4F7F5] text-[#0A0F0D] flex flex-col">
      {/* Brand Top Bar */}
      <header className="bg-[#064E3B] text-white px-4 py-3.5 shadow-sm">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={DEFAULT_BRAND_EMBLEM}
              alt="PolicyGuruji Logo"
              className="w-9 h-9 rounded-xl bg-white p-1 object-contain shrink-0"
            />
            <div className="min-w-0">
              <div className="font-display font-bold text-sm sm:text-base truncate">
                PolicyGuruji Insurance
              </div>
              <div className="text-[11px] text-emerald-200 truncate">
                Insurance Ki Sanjivani · Claim Desk
              </div>
            </div>
          </div>

          <div className="flex items-center bg-white/10 rounded-lg p-0.5 text-[11px] font-semibold shrink-0">
            {(
              [
                ['mr', 'मराठी'],
                ['hi', 'हिंदी'],
                ['en', 'EN'],
              ] as const
            ).map(([code, label]) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                className={`px-2 py-1 rounded-md transition-colors ${
                  lang === code ? 'bg-white text-[#064E3B]' : 'text-emerald-100 hover:bg-white/10'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="flex-1 px-4 py-6 max-w-2xl w-full mx-auto space-y-5">
        {/* Lookup Card */}
        <div className="rounded-2xl bg-white border border-neutral-200 p-5 shadow-xs space-y-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#059669]">
              <ShieldCheck className="w-4 h-4" />
              <span>24×7 Customer Claim Portal</span>
            </div>
            <h1 className="font-display font-bold text-lg sm:text-xl text-[#0A0F0D]">
              {t.title}
            </h1>
            <p className="text-xs text-neutral-600">{t.subtitle}</p>
          </div>

          <form onSubmit={handleLookup} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                {t.claimIdLabel}
              </label>
              <input
                type="text"
                value={claimIdInput}
                onChange={(e) => setClaimIdInput(e.target.value)}
                placeholder="e.g. MTR-123456"
                className="w-full h-11 px-3 rounded-xl border border-neutral-300 font-mono text-sm focus:outline-none focus:border-[#059669]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                {t.mobileLabel}
              </label>
              <input
                type="tel"
                inputMode="numeric"
                value={mobileInput}
                onChange={(e) => setMobileInput(e.target.value)}
                placeholder={t.mobileHint}
                className="w-full h-11 px-3 rounded-xl border border-neutral-300 font-mono text-sm focus:outline-none focus:border-[#059669]"
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t.checking}</span>
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" />
                    <span>{t.checkBtn}</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 flex items-start gap-2 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Live Claim Status Result Card */}
        {record && (
          <div className="rounded-2xl bg-white border border-emerald-200 shadow-sm overflow-hidden">
            {/* Status Banner */}
            <div className="bg-gradient-to-r from-[#064E3B] to-[#047857] text-white p-5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/15 text-xs font-bold">
                  {record.claimCategory === 'motor' ? (
                    <Car className="w-3.5 h-3.5" />
                  ) : (
                    <HeartPulse className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {record.claimCategory === 'motor'
                      ? 'Motor Claim'
                      : record.claimCategory === 'health'
                      ? 'Health Claim'
                      : 'Insurance Claim'}
                  </span>
                </div>
                <span className="font-mono text-xs font-bold text-emerald-100">
                  {record.claimId}
                </span>
              </div>

              <div className="pt-1">
                <div className="text-[11px] uppercase tracking-wider text-emerald-200 font-semibold">
                  {t.currentStatus}
                </div>
                <div className="font-display font-bold text-xl sm:text-2xl mt-0.5">
                  {record.claimStatus}
                </div>
                <div className="text-xs text-emerald-100 mt-1">
                  {record.customerFirstName}
                  {record.vehicleOrHospital ? ` · ${record.vehicleOrHospital}` : ''}
                </div>
              </div>
            </div>

            <div className="p-5 space-y-5">
              {/* Stage Timeline */}
              <div>
                <div className="text-xs font-bold text-neutral-700 mb-3">{t.timeline}</div>
                <div className="overflow-x-auto pb-2">
                  <div className="flex items-start min-w-[560px] gap-1">
                    {timelineStages.map((stage, idx) => {
                      const done = idx < stageIdx;
                      const current = idx === stageIdx;
                      return (
                        <div key={stage} className="flex-1 flex flex-col items-center text-center">
                          <div className="w-full flex items-center">
                            <div
                              className={`h-0.5 flex-1 ${
                                idx === 0
                                  ? 'bg-transparent'
                                  : done || current
                                  ? 'bg-[#059669]'
                                  : 'bg-neutral-200'
                              }`}
                            />
                            <div
                              className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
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
                                idx === timelineStages.length - 1
                                  ? 'bg-transparent'
                                  : done
                                  ? 'bg-[#059669]'
                                  : 'bg-neutral-200'
                              }`}
                            />
                          </div>
                          <span
                            className={`mt-1.5 text-[10px] leading-tight px-0.5 ${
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
              </div>

              {/* Claim Metadata Grid */}
              <div className="space-y-2.5">
                <div className="text-xs font-bold text-neutral-700">{t.details}</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-xl bg-[#F8FAF9] border border-neutral-200 p-3.5 text-xs">
                  <div>
                    <div className="text-neutral-500">{t.insurer}</div>
                    <div className="font-semibold text-[#0A0F0D] mt-0.5">
                      {record.insuranceCompany || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-neutral-500">{t.policyNo}</div>
                    <div className="font-mono font-semibold text-[#0A0F0D] mt-0.5">
                      {record.policyMasked || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-neutral-500">{t.claimType}</div>
                    <div className="font-semibold text-[#0A0F0D] mt-0.5">
                      {record.claimType || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-neutral-500">{t.incidentDate}</div>
                    <div className="font-semibold text-[#0A0F0D] mt-0.5">
                      {record.dateOfIncident ? formatIndianDate(record.dateOfIncident) : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-neutral-500">{t.claimedAmt}</div>
                    <div className="font-mono font-semibold text-[#0A0F0D] mt-0.5">
                      {record.claimAmount || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-neutral-500">{t.settledAmt}</div>
                    <div className="font-mono font-bold text-[#059669] mt-0.5">
                      {record.settlementAmount || '—'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Pending Documents Box */}
              <div
                className={`rounded-xl border p-3.5 space-y-2 ${
                  pendingList.length > 0
                    ? 'bg-amber-50 border-amber-200'
                    : 'bg-emerald-50 border-emerald-200'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-bold">
                  <FileText
                    className={`w-4 h-4 ${
                      pendingList.length > 0 ? 'text-amber-700' : 'text-[#059669]'
                    }`}
                  />
                  <span className={pendingList.length > 0 ? 'text-amber-900' : 'text-[#064E3B]'}>
                    {t.pendingDocsTitle}
                  </span>
                </div>

                {pendingList.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {pendingList.map((docItem) => (
                      <span
                        key={docItem}
                        className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-xs font-semibold text-amber-900"
                      >
                        {docItem}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#064E3B] font-medium">{t.noPendingDocs}</p>
                )}
              </div>

              {/* Next Follow-up & Remarks */}
              {(record.nextFollowUpDate || record.claimRemarks) && (
                <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-3.5 space-y-2 text-xs">
                  {record.nextFollowUpDate && (
                    <div className="flex items-center gap-1.5 text-neutral-700">
                      <Clock className="w-3.5 h-3.5 text-[#059669]" />
                      <span className="font-semibold">{t.nextFollowUp}:</span>
                      <span className="font-bold text-[#0A0F0D]">
                        {formatIndianDate(record.nextFollowUpDate)}
                      </span>
                    </div>
                  )}
                  {record.claimRemarks && (
                    <div className="text-neutral-700">
                      <span className="font-semibold">{t.remarksTitle}: </span>
                      {record.claimRemarks}
                    </div>
                  )}
                </div>
              )}

              {/* Direct Call & WhatsApp Support Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <a
                  href={`tel:${advisorTel}`}
                  className="h-11 rounded-xl bg-[#064E3B] hover:bg-[#043d2e] text-white text-xs font-bold inline-flex items-center justify-center gap-2"
                >
                  <Phone className="w-4 h-4" />
                  <span>{t.callAdvisor}</span>
                </a>
                <a
                  href={`https://api.whatsapp.com/send?phone=${waNum}&text=${encodeURIComponent(
                    `Namaste PolicyGuruji Team, regarding Claim ID *${record.claimId}* (${record.customerFirstName}), sharing my details/documents.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-11 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold inline-flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{t.sendDocsWa}</span>
                </a>
              </div>
            </div>
          </div>
        )}
      </main>

      <footer className="py-4 px-4 text-center text-[11px] text-neutral-500 space-y-1">
        <div>PolicyGuruji Insurance · Insurance Ki Sanjivani · https://policyguruji.com</div>
        {onExitToCrm && (
          <button
            type="button"
            onClick={onExitToCrm}
            className="text-[#064E3B] font-semibold hover:underline"
          >
            Advisor CRM Login →
          </button>
        )}
      </footer>
    </div>
  );
};
