import { ExpiryBucket } from '../types/crm';

const MONTH_MAP: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

/**
 * Parses dates commonly used in Indian Google Sheets:
 * - DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY
 * - DD-MMM-YYYY, DD MMM YYYY, DD-MMM-YY (e.g., 15-Mar-2026, 05 Apr 26)
 * - YYYY-MM-DD, ISO timestamps
 * - Google Sheets / Excel serial date numbers (e.g., 46095)
 */
export function parseIndianDate(raw?: string | number | null): Date | null {
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (!str || str === '-' || str.toLowerCase() === 'na' || str.toLowerCase() === 'n/a') {
    return null;
  }

  // Serial date number (typical range 25000..75000 -> years 1968..2105)
  if (/^\d{5}(\.\d+)?$/.test(str)) {
    const serial = Number(str);
    if (serial > 25000 && serial < 75000) {
      const utcDays = Math.floor(serial - 25569);
      const d = new Date(utcDays * 86400 * 1000);
      if (!Number.isNaN(d.getTime())) {
        return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
      }
    }
  }

  // ISO YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]) - 1;
    const d = Number(isoMatch[3]);
    if (m >= 0 && m <= 11 && d >= 1 && d <= 31) {
      return new Date(y, m, d);
    }
  }

  // DD-MMM-YYYY or DD MMM YY (e.g. 12-Aug-2026 or 12 Aug 26)
  const dmyText = str.match(/^(\d{1,2})[\s\-/.,]+([A-Za-z]{3,9})[\s\-/.,]+(\d{2,4})/);
  if (dmyText) {
    const day = Number(dmyText[1]);
    const mon = MONTH_MAP[dmyText[2].toLowerCase()];
    let year = Number(dmyText[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    if (mon !== undefined && day >= 1 && day <= 31) {
      return new Date(year, mon, day);
    }
  }

  // MMM DD, YYYY (e.g. Mar 15, 2026)
  const mdyText = str.match(/^([A-Za-z]{3,9})[\s]+(\d{1,2}),?[\s]+(\d{2,4})/);
  if (mdyText) {
    const mon = MONTH_MAP[mdyText[1].toLowerCase()];
    const day = Number(mdyText[2]);
    let year = Number(mdyText[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    if (mon !== undefined && day >= 1 && day <= 31) {
      return new Date(year, mon, day);
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY (Indian standard)
  const dmyNum = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (dmyNum) {
    let first = Number(dmyNum[1]);
    let second = Number(dmyNum[2]);
    let year = Number(dmyNum[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    // Standard Indian DD/MM/YYYY; if second > 12 and first <= 12, gracefully interpret MM/DD/YYYY
    if (second > 12 && first <= 12) {
      const tmp = first;
      first = second;
      second = tmp;
    }
    if (second >= 1 && second <= 12 && first >= 1 && first <= 31) {
      return new Date(year, second - 1, first);
    }
  }

  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  }
  return null;
}

export function formatIndianDate(raw?: string | Date | null): string {
  if (!raw) return '—';
  const d = raw instanceof Date ? raw : parseIndianDate(raw);
  if (!d) return String(raw);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function calculateDaysRemaining(rawDate?: string | null): number | null {
  const target = parseIndianDate(rawDate);
  if (!target) return null;
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targetMidnight = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  const diffMs = targetMidnight.getTime() - todayMidnight.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function classifyExpiryBucket(daysRemaining: number | null): ExpiryBucket {
  if (daysRemaining === null) return 'unknown';
  if (daysRemaining < 0) return 'expired';
  if (daysRemaining === 0) return 'today';
  if (daysRemaining <= 7) return 'next7';
  if (daysRemaining <= 15) return 'next15';
  if (daysRemaining <= 30) return 'next30';
  return 'future';
}

export function getPolicyStatusFromDays(
  daysRemaining: number | null
): 'Expired' | 'Expires Today' | 'Expiring Soon' | 'Active' | 'Unknown' {
  if (daysRemaining === null) return 'Unknown';
  if (daysRemaining < 0) return 'Expired';
  if (daysRemaining === 0) return 'Expires Today';
  if (daysRemaining <= 30) return 'Expiring Soon';
  return 'Active';
}

export function parseCurrencyNumber(raw?: string | number | null): number {
  if (raw === null || raw === undefined) return 0;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  const cleaned = String(raw)
    .replace(/[₹,\s]/g, '')
    .replace(/rs\.?/gi, '')
    .replace(/inr/gi, '')
    .trim();
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

export function formatINR(amount: number | string | null | undefined, compact = false): string {
  const num = typeof amount === 'number' ? amount : parseCurrencyNumber(amount);
  if (!Number.isFinite(num)) return '₹0';
  if (compact) {
    if (Math.abs(num) >= 1_00_00_000) {
      return `₹${(num / 1_00_00_000).toFixed(2)} Cr`;
    }
    if (Math.abs(num) >= 1_00_000) {
      return `₹${(num / 1_00_000).toFixed(2)} L`;
    }
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export function getIndianFinancialYear(date: Date): string {
  const year = date.getFullYear();
  const month = date.getMonth(); // 0 = Jan, 3 = Apr
  if (month >= 3) {
    return `FY ${year}-${String(year + 1).slice(-2)}`;
  }
  return `FY ${year - 1}-${String(year).slice(-2)}`;
}

export function maskPAN(pan?: string | null): string {
  if (!pan) return 'Not Provided';
  const clean = pan.trim().toUpperCase();
  if (clean.length < 6) return '••••••';
  return `${clean.slice(0, 2)}••••${clean.slice(-3)}`;
}

export function maskAadhaar(aadhaar?: string | null): string {
  if (!aadhaar) return 'Not Provided';
  const digits = aadhaar.replace(/\D/g, '');
  if (digits.length < 4) return 'XXXX XXXX XXXX';
  return `XXXX XXXX ${digits.slice(-4)}`;
}

export function maskBankAccount(account?: string | null): string {
  if (!account) return 'Not Provided';
  const clean = account.replace(/\s+/g, '');
  if (clean.length <= 4) return '••••';
  return `${'X'.repeat(Math.max(4, clean.length - 4))}${clean.slice(-4)}`;
}

export function isValidHttpUrl(raw?: string | null): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const url = new URL(trimmed.startsWith('www.') ? `https://${trimmed}` : trimmed);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function normalizeUrl(raw?: string | null): string | null {
  if (!raw) return null;
  let trimmed = raw.trim();
  if (!trimmed) return null;

  // Handle Google Sheets =HYPERLINK("https://...", "Label") if present
  const hyperlinkMatch = trimmed.match(/^=\s*HYPERLINK\s*\(\s*["']([^"']+)["']/i);
  if (hyperlinkMatch?.[1]) {
    trimmed = hyperlinkMatch[1].trim();
  }

  let candidate = trimmed;
  if (candidate.startsWith('www.')) {
    candidate = `https://${candidate}`;
  } else if (
    !/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(candidate) &&
    !/\s/.test(candidate) &&
    /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/.*)?$/.test(candidate)
  ) {
    candidate = `https://${candidate}`;
  }

  try {
    const url = new URL(candidate);
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      return url.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function formatRelativeSyncTime(iso?: string | null): string {
  if (!iso) return 'Never synced';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Never synced';
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diffSec < 15) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}
