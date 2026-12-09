import React, { useState } from 'react';
import { History, MessageSquareText, RotateCcw, Save, Search } from 'lucide-react';
import { MessageLanguage, WhatsAppTemplate } from '../types/crm';
import { useCRM } from '../context/CRMContext';
import { CommunicationButtons } from '../components/CommunicationButtons';
import { WhatsAppPreviewBubble } from '../components/WhatsAppPreviewBubble';
import {
  DEFAULT_WHATSAPP_TEMPLATES,
  getPolicyWhatsAppTemplateId,
  isPolicyRecordExpired,
} from '../utils/communication';

export const CommunicationView: React.FC = () => {
  const {
    templates,
    updateTemplate,
    resetTemplates,
    customers360,
    commLogs,
    pushToast,
  } = useCRM();

  const [tab, setTab] = useState<'followup' | 'templates' | 'history'>('followup');
  const [selectedTplId, setSelectedTplId] = useState(templates[0]?.id || 'motor_renewal');
  const [lang, setLang] = useState<MessageLanguage>('en');
  const [search, setSearch] = useState('');

  const selectedTpl = templates.find((t) => t.id === selectedTplId) || templates[0];
  const [draftBody, setDraftBody] = useState<string>(selectedTpl?.body[lang] || '');

  const selectTemplateAndLang = (tpl: WhatsAppTemplate, nextLang: MessageLanguage) => {
    setSelectedTplId(tpl.id);
    setLang(nextLang);
    setDraftBody(tpl.body[nextLang] || '');
  };

  const handleSaveTemplate = () => {
    if (!selectedTpl) return;
    updateTemplate({
      ...selectedTpl,
      body: {
        ...selectedTpl.body,
        [lang]: draftBody,
      },
    });
    pushToast('success', `Saved "${selectedTpl.title}" (${lang.toUpperCase()}) template.`);
  };

  const filteredCustomers = customers360.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.mobile.toLowerCase().includes(q) ||
      c.customerId.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-white border border-neutral-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-[#0A0F0D]">
            Customer Communication Centre
          </h1>
          <p className="text-xs text-neutral-500 mt-0.5">
            One-click calling, official WhatsApp Click-to-Chat, and editable Marathi / Hindi / English templates
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-neutral-100 rounded-xl self-start">
          {(
            [
              { id: 'followup', label: 'Follow-up Queue' },
              { id: 'templates', label: 'Templates (MR / HI / EN)' },
              { id: 'history', label: `History (${commLogs.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                tab === t.id ? 'bg-white text-[#064E3B] shadow-xs' : 'text-neutral-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'followup' && (
        <div className="rounded-2xl bg-white border border-neutral-200 overflow-hidden">
          <div className="p-4 border-b border-neutral-100">
            <div className="relative">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer to call or message on WhatsApp..."
                className="w-full h-10 pl-10 pr-3 rounded-xl border border-neutral-300 bg-[#F8FAF9] text-sm focus:outline-none focus:border-[#059669]"
              />
            </div>
          </div>

          {filteredCustomers.length === 0 ? (
            <div className="p-8 text-center text-sm text-neutral-500">
              Connect your Google Sheets to populate your live Customer Follow-up Queue.
            </div>
          ) : (
            <div className="divide-y divide-neutral-100">
              {filteredCustomers.slice(0, 40).map((c) => {
                const expiredMotor = c.motorPolicies.find((m) =>
                  isPolicyRecordExpired(m.expiryBucket, m.daysRemaining)
                );
                const expiredHealth = c.healthPolicies.find((h) =>
                  isPolicyRecordExpired(h.expiryBucket, h.daysRemaining)
                );
                const expiredLife = c.lifePolicies.find(
                  (l) =>
                    l.paymentStatusLabel !== 'Paid' &&
                    (isPolicyRecordExpired(l.dueBucket, l.daysToDueDate) ||
                      l.paymentStatusLabel === 'Overdue')
                );
                const targetMotor = expiredMotor || c.motorPolicies[0];
                const targetHealth = expiredHealth || c.healthPolicies[0];
                const targetLife = expiredLife || c.lifePolicies[0];
                const activeType: 'motor' | 'health' | 'life' | 'other' = expiredMotor
                  ? 'motor'
                  : expiredHealth
                  ? 'health'
                  : expiredLife
                  ? 'life'
                  : targetMotor
                  ? 'motor'
                  : targetHealth
                  ? 'health'
                  : targetLife
                  ? 'life'
                  : 'other';
                const isExp =
                  activeType === 'motor'
                    ? Boolean(expiredMotor)
                    : activeType === 'health'
                    ? Boolean(expiredHealth)
                    : activeType === 'life'
                    ? Boolean(expiredLife)
                    : false;
                return (
                  <div
                    key={c.customerId}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F8FAF9]"
                  >
                    <div>
                      <div className="font-display font-bold text-sm text-[#0A0F0D]">
                        {c.name}{' '}
                        <span className="font-mono text-xs font-normal text-neutral-500">
                          · {c.mobile || 'No mobile'}
                        </span>
                      </div>
                      <div className="text-xs text-neutral-500 mt-0.5">
                        {c.customerId} · {c.totalPolicies} Policies · Status: <strong>{c.status}</strong>
                      </div>
                    </div>
                    <CommunicationButtons
                      customerName={c.name}
                      mobile={c.mobile}
                      fallbackMobile={c.alternateMobile}
                      moduleLabel="Communication Follow-up Queue"
                      defaultTemplateId={getPolicyWhatsAppTemplateId(activeType, isExp)}
                      variables={{
                        CustomerName: c.name,
                        VehicleNumber: activeType === 'motor' ? targetMotor?.registrationNo : undefined,
                        PolicyNumber:
                          activeType === 'motor'
                            ? targetMotor?.policyNo
                            : activeType === 'health'
                            ? targetHealth?.policyNo
                            : targetLife?.policyNo,
                        InsuranceCompany:
                          activeType === 'motor'
                            ? targetMotor?.insurer
                            : activeType === 'health'
                            ? targetHealth?.company
                            : targetLife?.productName,
                        ExpiryDate:
                          activeType === 'motor'
                            ? targetMotor?.expiryDate
                            : activeType === 'health'
                            ? targetHealth?.expiryDate || targetHealth?.endDate
                            : targetLife?.dueDate,
                        DueDate: activeType === 'life' ? targetLife?.dueDate : undefined,
                        GraceDate: activeType === 'life' ? targetLife?.graceDate : undefined,
                      }}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'templates' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 rounded-2xl bg-white border border-neutral-200 overflow-hidden">
            <div className="px-4 py-3 bg-[#F6F9F7] border-b border-neutral-200 flex items-center justify-between">
              <span className="text-xs font-bold text-[#0A0F0D]">{templates.length} Smart Templates</span>
              <button
                type="button"
                onClick={() => {
                  resetTemplates();
                  const fresh = DEFAULT_WHATSAPP_TEMPLATES.find((t) => t.id === selectedTplId) || DEFAULT_WHATSAPP_TEMPLATES[0];
                  if (fresh) selectTemplateAndLang(fresh, lang);
                }}
                className="text-xs font-semibold text-neutral-600 hover:text-[#064E3B] inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>
            <div className="divide-y divide-neutral-100 max-h-[520px] overflow-y-auto">
              {templates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => selectTemplateAndLang(tpl, lang)}
                  className={`w-full px-4 py-3 text-left transition-colors ${
                    tpl.id === selectedTpl?.id
                      ? 'bg-emerald-50 text-[#064E3B]'
                      : 'bg-white hover:bg-neutral-50 text-[#0A0F0D]'
                  }`}
                >
                  <div className="text-sm font-semibold">{tpl.title}</div>
                  <div className="text-xs text-neutral-500 mt-0.5">{tpl.category} · EN / HI / MR</div>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-8 rounded-2xl bg-white border border-neutral-200 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <MessageSquareText className="w-5 h-5 text-[#059669]" />
                <h2 className="font-display font-bold text-base text-[#0A0F0D]">
                  {selectedTpl?.title}
                </h2>
              </div>

              <div className="flex items-center gap-1 p-1 bg-neutral-100 rounded-xl self-start">
                {(
                  [
                    { id: 'en', label: 'English' },
                    { id: 'hi', label: 'हिन्दी' },
                    { id: 'mr', label: 'मराठी' },
                  ] as const
                ).map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => selectedTpl && selectTemplateAndLang(selectedTpl, l.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                      lang === l.id ? 'bg-white text-[#064E3B] shadow-xs' : 'text-neutral-600'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="text-xs text-neutral-600 bg-[#F8FAF9] border border-neutral-200 rounded-xl p-3">
              <div className="font-semibold text-[#0A0F0D] mb-1">Auto-Populated Variables:</div>
              <div className="font-mono text-[11px] flex flex-wrap gap-x-3 gap-y-1 text-[#064E3B]">
                <span>{'{{CustomerName}}'}</span>
                <span>{'{{MobileNumber}}'}</span>
                <span>{'{{VehicleNumber}}'}</span>
                <span>{'{{PolicyNumber}}'}</span>
                <span>{'{{InsuranceCompany}}'}</span>
                <span>{'{{ExpiryDate}}'}</span>
                <span>{'{{DueDate}}'}</span>
                <span>{'{{GraceDate}}'}</span>
                <span>{'{{PremiumAmount}}'}</span>
                <span>{'{{ClaimID}}'}</span>
                <span>{'{{PaymentLink}}'}</span>
              </div>
            </div>

            <textarea
              rows={8}
              value={draftBody}
              onChange={(e) => setDraftBody(e.target.value)}
              className="w-full rounded-xl border border-neutral-300 p-3.5 text-sm leading-relaxed focus:outline-none focus:border-[#059669]"
            />

            <div>
              <div className="text-xs font-semibold text-neutral-600 mb-1.5">
                WhatsApp Live Preview (*bold* व _italic_ फॉरमॅटसह):
              </div>
              <WhatsAppPreviewBubble text={draftBody} />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveTemplate}
                className="h-10 px-5 rounded-xl bg-[#059669] text-white text-sm font-semibold hover:bg-[#047857] inline-flex items-center gap-2"
              >
                <Save className="w-4 h-4" />
                <span>Save Template Changes</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="rounded-2xl bg-white border border-neutral-200 overflow-hidden">
          {commLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-neutral-500">
              <History className="w-8 h-8 text-neutral-300 mx-auto mb-2" />
              No Call or WhatsApp interactions logged yet.
            </div>
          ) : (
            <div className="divide-y divide-neutral-100">
              {commLogs.map((log) => (
                <div key={log.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-[#0A0F0D]">
                      <span className={log.channel === 'WhatsApp' ? 'text-[#16A34A]' : 'text-[#064E3B]'}>
                        {log.channel}
                      </span>{' '}
                      · {log.customerName} ({log.mobileNumber})
                    </div>
                    <div className="text-neutral-500 mt-0.5">
                      {log.module} {log.templateTitle ? `· ${log.templateTitle}` : ''} · by {log.staffUser}
                    </div>
                    {log.messagePreview && (
                      <div className="text-neutral-600 mt-1 line-clamp-1">{log.messagePreview}</div>
                    )}
                  </div>
                  <div className="text-neutral-500 font-mono tabular-nums shrink-0">
                    {new Date(log.timestamp).toLocaleString('en-IN')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
