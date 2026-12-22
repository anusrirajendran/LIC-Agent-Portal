const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

export function formatCurrency(amount: number | null | undefined): string {
  if (amount == null || !Number.isFinite(amount)) return '₹0';
  return inrFormatter.format(amount);
}

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return dateFormatter.format(parsed);
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addYearsToDate(dateStr: string, years: number): string {
  if (!dateStr || !Number.isFinite(years) || years <= 0) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return '';
  const targetYear = Number(match[1]) + Math.round(years);
  return `${targetYear}-${match[2]}-${match[3]}`;
}

export function calculateCommission(premiumAmount: number, percentage: number): number {
  if (!Number.isFinite(premiumAmount) || !Number.isFinite(percentage)) return 0;
  if (premiumAmount <= 0 || percentage <= 0) return 0;
  return Math.round(premiumAmount * percentage) / 100;
}

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const PHONE_REGEX = /^[0-9+\-\s()]{7,18}$/;

export function isValidPhone(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  return PHONE_REGEX.test(value.trim()) && digits.length >= 10 && digits.length <= 15;
}
