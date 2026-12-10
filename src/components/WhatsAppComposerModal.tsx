import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Eye,
  Globe,
  MessageSquare,
  Pencil,
  Phone,
  Send,
  X,
} from 'lucide-react';
import { MessageLanguage, MessageTemplateId } from '../types/crm';
import {
  generateWhatsAppMessage,
  normalizeIndianMobileNumber,
  openCustomerDialer,
  openCustomerWhatsApp,
} from '../utils/communication';
import { useCRM } from '../context/CRMContext';
import { WhatsAppIcon } from './CommunicationButtons';
import { WhatsAppPreviewBubble } from './WhatsAppPreviewBubble';

export const WhatsAppComposerModal: React.FC = () => {
  const {
    whatsappRequest,
    closeWhatsAppComposer,
    templates,
    logCommunication,
    pushToast,
  } = useCRM();

  const [selectedTemplateId, setSelectedTemplateId] = useState<MessageTemplateId>('motor_renewal');
  const [language, setLanguage] = useState<MessageLanguage>('en');
  const [messageText, setMessageText] = useState('');
  const [previewMode, setPreviewMode] = useState<'preview' | 'edit'>('preview');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!whatsappRequest) return;
    const defaultId = whatsappRequest.defaultTemplateId || 'policy_expiry';
    const defaultLang = whatsappRequest.defaultLanguage || 'en';
    setSelectedTemplateId(defaultId);
    setLanguage(defaultLang);
    setMessageText(
      generateWhatsAppMessage(defaultId, defaultLang, whatsappRequest.variables, templates)
    );
  }, [whatsappRequest, templates]);

  if (!whatsappRequest) return null;

  const norm = normalizeIndianMobileNumber(whatsappRequest.mobile);
  const isExpiredTemplate = selectedTemplateId.endsWith('_expired');

  const handleTemplateOrLangChange = (tplId: MessageTemplateId, lang: MessageLanguage) => {
    setSelectedTemplateId(tplId);
    setLanguage(lang);
    setMessageText(
      generateWhatsAppMessage(tplId, lang, whatsappRequest.variables, templates)
    );
  };

  const handleOpenBlankChat = () => {
    const res = openCustomerWhatsApp(whatsappRequest.mobile, '');
    if (!res.ok) {
      pushToast('error', res.error || 'Invalid mobile number');
      return;
    }
    logCommunication({
      channel: 'WhatsApp',
      customerName: whatsappRequest.customerName,
      mobileNumber: norm.display,
      module: whatsappRequest.moduleLabel,
      policyOrClaimId: whatsappRequest.policyOrClaimId,
      templateTitle: 'Direct Blank Chat',
      messagePreview: 'Opened direct WhatsApp chat',
    });
    closeWhatsAppComposer();
  };

  const handleOpenWithTemplate = (mode: 'default' | 'web' = 'default') => {
    const res = openCustomerWhatsApp(whatsappRequest.mobile, messageText, mode);
    if (!res.ok) {
      pushToast('error', res.error || 'Invalid mobile number');
      return;
    }
    const tpl = templates.find((t) => t.id === selectedTemplateId);
    logCommunication({
      channel: 'WhatsApp',
      customerName: whatsappRequest.customerName,
      mobileNumber: norm.display,
      module: whatsappRequest.moduleLabel,
      policyOrClaimId: whatsappRequest.policyOrClaimId,
      templateTitle: tpl?.title || 'Custom Message',
      messagePreview: messageText.slice(0, 140),
    });
    closeWhatsAppComposer();
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(messageText);
      setCopied(true);
      pushToast('success', 'Message copied with all emojis! Paste in WhatsApp if needed.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      pushToast('error', 'Unable to copy automatically. Switch to Edit and copy manually.');
    }
  };

  const handleQuickCall = () => {
    const res = openCustomerDialer(whatsappRequest.mobile);
    if (!res.ok) {
      pushToast('error', res.error || 'Invalid mobile number');
      return;
    }
    logCommunication({
      channel: 'Call',
      customerName: whatsappRequest.customerName,
      mobileNumber: norm.display,
      module: whatsappRequest.moduleLabel,
      policyOrClaimId: whatsappRequest.policyOrClaimId,
    });
  };

  return (
    <div className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-xl rounded-t-3xl sm:rounded-2xl bg-white border border-neutral-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#16A34A] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <WhatsAppIcon className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display font-bold text-base truncate">
                WhatsApp · {whatsappRequest.customerName}
              </h3>
              <p className="text-xs text-emerald-100 font-mono tabular-nums truncate">
                {norm.valid ? norm.display : whatsappRequest.mobile} · {whatsappRequest.moduleLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeWhatsAppComposer}
            className="p-2 rounded-lg text-white/85 hover:text-white hover:bg-white/10"
            aria-label="Close WhatsApp composer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {!norm.valid && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700 font-medium">
              {norm.error}
            </div>
          )}

          {isExpiredTemplate && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-red-800">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">EXPIRED POLICY ALERT:</span>{' '}
                <span>
                  Urgent expired-policy renewal template auto-selected so the customer calls back immediately.
                </span>
              </div>
            </div>
          )}

          {/* Direct actions bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-100">
            <span className="text-xs text-neutral-600">
              Choose a smart template or open an instant blank chat.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleQuickCall}
                disabled={!norm.valid}
                className="h-9 px-3 rounded-lg border border-emerald-200 bg-emerald-50 text-[#064E3B] text-xs font-semibold hover:bg-emerald-100 inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Dial</span>
              </button>
              <button
                type="button"
                onClick={handleOpenBlankChat}
                disabled={!norm.valid}
                className="h-9 px-3 rounded-lg border border-neutral-300 bg-white text-[#0A0F0D] text-xs font-semibold hover:bg-neutral-50 inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Direct Blank Chat</span>
              </button>
            </div>
          </div>

          {/* Template & Language Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Message Template
              </label>
              <select
                value={selectedTemplateId}
                onChange={(e) =>
                  handleTemplateOrLangChange(e.target.value as MessageTemplateId, language)
                }
                className="w-full h-10 px-3 rounded-xl border border-neutral-300 bg-white text-sm text-[#0A0F0D] focus:outline-none focus:border-[#059669]"
              >
                {templates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.title} ({tpl.category})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Language
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 bg-neutral-100 rounded-xl h-10">
                {(
                  [
                    { id: 'en', label: 'EN' },
                    { id: 'hi', label: 'हिंदी' },
                    { id: 'mr', label: 'मराठी' },
                  ] as const
                ).map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => handleTemplateOrLangChange(selectedTemplateId, l.id)}
                    className={`rounded-lg text-xs font-semibold transition-colors ${
                      language === l.id
                        ? 'bg-white text-[#064E3B] shadow-xs'
                        : 'text-neutral-600 hover:text-neutral-900'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Live WhatsApp Formatted Preview / Editable Message */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <label className="text-xs font-semibold text-neutral-700">
                {previewMode === 'preview' ? 'WhatsApp Live Preview' : 'Edit Message (*bold*, _italic_)'}
              </label>
              <div className="inline-flex items-center p-0.5 rounded-lg bg-neutral-100 border border-neutral-200">
                <button
                  type="button"
                  onClick={() => setPreviewMode('preview')}
                  className={`h-7 px-2.5 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                    previewMode === 'preview'
                      ? 'bg-white text-[#064E3B] shadow-xs'
                      : 'text-neutral-600 hover:text-[#0A0F0D]'
                  }`}
                >
                  <Eye className="w-3 h-3" />
                  <span>Preview</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('edit')}
                  className={`h-7 px-2.5 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                    previewMode === 'edit'
                      ? 'bg-white text-[#064E3B] shadow-xs'
                      : 'text-neutral-600 hover:text-[#0A0F0D]'
                  }`}
                >
                  <Pencil className="w-3 h-3" />
                  <span>Edit</span>
                </button>
              </div>
            </div>

            {previewMode === 'preview' ? (
              <WhatsAppPreviewBubble text={messageText} />
            ) : (
              <textarea
                rows={8}
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                className="w-full rounded-xl border border-neutral-300 p-3.5 text-sm text-[#0A0F0D] leading-relaxed focus:outline-none focus:border-[#059669] bg-[#F8FAF9]"
              />
            )}

            <p className="mt-1.5 text-xs text-neutral-500">
              PolicyGuruji never auto-sends messages. WhatsApp opens with this draft so you can confirm and press Send.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-4 bg-neutral-50 border-t border-neutral-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={closeWhatsAppComposer}
              className="h-11 px-3.5 rounded-xl border border-neutral-300 bg-white text-sm font-semibold text-neutral-700 hover:bg-neutral-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleCopyMessage}
              className="h-11 px-3.5 rounded-xl border border-neutral-300 bg-white text-xs sm:text-sm font-semibold text-[#0A0F0D] hover:bg-neutral-50 inline-flex items-center gap-1.5"
              title="Copy formatted message with emojis"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-[#059669]" />
                  <span className="text-[#059669]">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-neutral-600" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleOpenWithTemplate('web')}
              disabled={!norm.valid}
              className="hidden sm:inline-flex h-11 px-3.5 rounded-xl border border-emerald-300 bg-emerald-50 text-[#064E3B] text-xs font-semibold hover:bg-emerald-100 items-center gap-1.5 disabled:opacity-50"
              title="Open directly in WhatsApp Web (Chrome/Edge) with 100% crisp emojis"
            >
              <Globe className="w-4 h-4" />
              <span>WhatsApp Web</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenWithTemplate('default')}
              disabled={!norm.valid}
              className="h-11 px-5 rounded-xl bg-[#16A34A] text-white text-sm font-semibold hover:bg-[#15803D] active:scale-[0.98] transition-all inline-flex items-center gap-2 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>Open in WhatsApp</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-80" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
