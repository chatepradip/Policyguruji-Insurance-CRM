import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Loader2, X } from 'lucide-react';
import { PendingMutation } from '../types/crm';

interface ConfirmMutationModalProps {
  mutation: PendingMutation | null;
  onClose: () => void;
}

export const ConfirmMutationModal: React.FC<ConfirmMutationModalProps> = ({
  mutation,
  onClose,
}) => {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!mutation) return null;

  const handleConfirm = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await mutation.onConfirm();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save changes to Google Sheets.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white border border-neutral-200 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-[#064E3B] to-[#047857] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileSpreadsheet className="w-5 h-5 shrink-0 text-emerald-200" />
            <h3 className="font-display font-bold text-base truncate">{mutation.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10"
            aria-label="Cancel confirmation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          <p className="text-sm text-neutral-700 leading-relaxed">{mutation.description}</p>

          <div className="rounded-xl bg-[#F6F9F7] border border-emerald-900/10 p-3.5 space-y-1.5 text-xs">
            <div className="flex justify-between gap-3">
              <span className="text-neutral-500">Target Spreadsheet</span>
              <span className="font-semibold text-[#0A0F0D] text-right truncate">
                {mutation.spreadsheetName}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-neutral-500">Worksheet Tab</span>
              <span className="font-mono font-medium text-[#064E3B]">{mutation.sheetName}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-neutral-500">Record</span>
              <span className="font-semibold text-[#0A0F0D] text-right">{mutation.recordLabel}</span>
            </div>
          </div>

          {mutation.changes.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-neutral-600">
                Exact Sheet Columns to Update ({mutation.changes.length})
              </div>
              <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 overflow-hidden">
                {mutation.changes.map((c, idx) => (
                  <div key={`${c.field}-${idx}`} className="px-3.5 py-2.5 text-xs bg-white">
                    <div className="font-semibold text-[#0A0F0D]">{c.field}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="text-neutral-500 line-through">
                        {c.oldValue || '(empty)'}
                      </span>
                      <span className="text-neutral-400">→</span>
                      <span className="font-medium text-[#059669]">
                        {c.newValue || '(empty)'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
            <span>
              Formula columns (such as DAYS) and unmodified columns are strictly preserved. Your original Google Sheet headers remain unchanged.
            </span>
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700 font-medium">
              {error}
            </div>
          )}
        </div>

        <div className="px-5 py-4 bg-neutral-50 border-t border-neutral-200 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="h-11 px-4 rounded-xl border border-neutral-300 bg-white text-sm font-semibold text-neutral-700 hover:bg-neutral-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting}
            className="h-11 px-5 rounded-xl bg-[#059669] text-white text-sm font-semibold hover:bg-[#047857] active:scale-[0.98] transition-all inline-flex items-center gap-2 disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Syncing...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>{mutation.confirmLabel || 'Confirm & Save to Sheet'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
