import React, { useMemo } from 'react';
import { Check, Clock, X } from 'lucide-react';

interface MobileTimePickerProps {
  value: string; // 24-hour "HH:mm" or ""
  onChange: (next24h: string) => void;
  label?: string;
}

const HOURS_12 = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];
const MINUTES_ALL = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

function parse24h(val: string): { hour12: string; minute: string; period: 'AM' | 'PM' } | null {
  const m = String(val ?? '').trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  let h = Number(m[1]);
  const mins = Number(m[2]);
  if (h < 0 || h > 23 || mins < 0 || mins > 59) return null;
  const period: 'AM' | 'PM' = h >= 12 ? 'PM' : 'AM';
  if (h === 0) h = 12;
  else if (h > 12) h -= 12;
  return {
    hour12: String(h).padStart(2, '0'),
    minute: String(mins).padStart(2, '0'),
    period,
  };
}

function to24h(hour12: string, minute: string, period: 'AM' | 'PM'): string {
  let h = Number(hour12) % 12;
  if (period === 'PM') h += 12;
  return `${String(h).padStart(2, '0')}:${minute.padStart(2, '0')}`;
}

function addMinutesFromNow(minsToAdd: number): string {
  const d = new Date(Date.now() + minsToAdd * 60_000);
  // Round to nearest minute
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * Reliable mobile-first time selector that replaces the broken native Android Chrome
 * <input type="time"> clock popup inside iframes. Supports Hour/Minute/AM-PM selection
 * plus 1-tap quick callback presets and instant Clear, storing standard 24h "HH:mm".
 */
export const MobileTimePicker: React.FC<MobileTimePickerProps> = ({
  value,
  onChange,
  label,
}) => {
  const parsed = useMemo(() => parse24h(value), [value]);

  const currentHour = parsed?.hour12 ?? '';
  const currentMinute = parsed?.minute ?? '';
  const currentPeriod: 'AM' | 'PM' = parsed?.period ?? 'PM';

  const handleHourChange = (nextHour: string) => {
    if (!nextHour) {
      onChange('');
      return;
    }
    onChange(to24h(nextHour, currentMinute || '00', currentPeriod));
  };

  const handleMinuteChange = (nextMinute: string) => {
    onChange(to24h(currentHour || '10', nextMinute, currentPeriod));
  };

  const handlePeriodChange = (nextPeriod: 'AM' | 'PM') => {
    onChange(to24h(currentHour || '10', currentMinute || '00', nextPeriod));
  };

  const display12h = parsed
    ? `${parsed.hour12}:${parsed.minute} ${parsed.period}`
    : '';

  return (
    <div className="space-y-2">
      {label && (
        <div className="flex items-center justify-between gap-2">
          <label className="block text-[11px] font-semibold text-neutral-700">{label}</label>
          {display12h && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#059669] tabular-nums">
              <Check className="w-3 h-3" />
              <span>{display12h}</span>
            </span>
          )}
        </div>
      )}

      {/* Main Inline Hour : Minute + AM/PM Controls (Zero Clipped Native Clock!) */}
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1 min-w-0">
          <select
            aria-label="Select Hour"
            value={currentHour}
            onChange={(e) => handleHourChange(e.target.value)}
            className="w-full h-10 px-2.5 rounded-xl border border-neutral-200 bg-white text-sm font-bold text-[#0A0F0D] tabular-nums focus:outline-none focus:border-[#059669]"
          >
            <option value="">तास (Hr)</option>
            {HOURS_12.map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </select>
        </div>

        <span className="text-sm font-bold text-neutral-400">:</span>

        <div className="relative flex-1 min-w-0">
          <select
            aria-label="Select Minute"
            value={currentMinute}
            onChange={(e) => handleMinuteChange(e.target.value)}
            className="w-full h-10 px-2.5 rounded-xl border border-neutral-200 bg-white text-sm font-bold text-[#0A0F0D] tabular-nums focus:outline-none focus:border-[#059669]"
          >
            <option value="">मिनिट (Min)</option>
            {MINUTES_ALL.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        {/* AM / PM Tactile Toggle */}
        <div className="grid grid-cols-2 p-0.5 rounded-xl bg-neutral-100 border border-neutral-200 h-10 shrink-0">
          {(['AM', 'PM'] as const).map((mer) => {
            const active = Boolean(parsed) && currentPeriod === mer;
            return (
              <button
                key={mer}
                type="button"
                onClick={() => handlePeriodChange(mer)}
                className={`px-2.5 rounded-lg text-xs font-bold transition-colors ${
                  active
                    ? 'bg-[#064E3B] text-white'
                    : 'text-neutral-600 hover:text-[#0A0F0D]'
                }`}
              >
                {mer}
              </button>
            );
          })}
        </div>

        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label="Clear time"
            title="Clear time"
            className="w-9 h-10 rounded-xl border border-neutral-200 bg-white text-neutral-500 hover:text-red-600 hover:border-red-200 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* 1-Tap Quick Callback Time Presets */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="text-[10px] font-semibold text-neutral-500 inline-flex items-center gap-0.5 mr-0.5">
          <Clock className="w-3 h-3" />
          <span>Quick:</span>
        </span>
        {(
          [
            { label: '+15m', getVal: () => addMinutesFromNow(15) },
            { label: '+30m', getVal: () => addMinutesFromNow(30) },
            { label: '+1 Hr', getVal: () => addMinutesFromNow(60) },
            { label: '10:30 AM', getVal: () => '10:30' },
            { label: '4:00 PM', getVal: () => '16:00' },
            { label: '6:30 PM', getVal: () => '18:30' },
          ] as const
        ).map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => onChange(preset.getVal())}
            className="h-7 px-2 rounded-lg bg-white border border-emerald-200 text-[#064E3B] hover:bg-emerald-100 text-[11px] font-semibold tabular-nums"
          >
            {preset.label}
          </button>
        ))}
      </div>
    </div>
  );
};
