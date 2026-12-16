// Formatting helpers. Times are shown in Asia/Kolkata; the trading day
// starts 17:00 New York, the same as Aztec Control and the Neuralith dashboard.
export const TZ = 'Asia/Kolkata';

const moneyFmt = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money0Fmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export function money(v, { sign = false, whole = false } = {}) {
  if (v === null || v === undefined || Number.isNaN(v)) return '–';
  const abs = (whole ? money0Fmt : moneyFmt).format(Math.abs(v));
  const s = v < 0 ? '−' : sign && v > 0 ? '+' : '';
  return `${s}$${abs}`;
}

export function num(v, digits = 2) {
  if (v === null || v === undefined || Number.isNaN(v)) return '–';
  return Number(v).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function pct(v, digits = 1, { sign = false } = {}) {
  if (v === null || v === undefined || !Number.isFinite(v)) return '–';
  const s = v < 0 ? '−' : sign && v > 0 ? '+' : '';
  return `${s}${Math.abs(v * 100).toFixed(digits)}%`;
}

export function lots(v) {
  if (v === null || v === undefined || Number.isNaN(v)) return '–';
  return Number(v).toFixed(2);
}

const dtFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false,
});
const dFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric' });
const dShortFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short' });

export function dateTime(d) {
  if (!d) return '–';
  return dtFmt.format(d instanceof Date ? d : new Date(d));
}

// dayKey is 'YYYY-MM-DD' (a trading day)
export function dayLabel(dayKey, { year = false } = {}) {
  if (!dayKey) return '–';
  const d = new Date(`${dayKey}T00:00:00Z`);
  return (year ? dFmt : dShortFmt).format(d);
}

export function monthLabel(monthKey) {
  const d = new Date(`${monthKey}-01T00:00:00Z`);
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'short', year: 'numeric' }).format(d);
}

const nyDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
});

// Trading day: 17:00 New York starts the next day.
export function tradeDay(d) {
  const t = d instanceof Date ? d.getTime() : new Date(d).getTime();
  return nyDay.format(new Date(t + 7 * 3600 * 1000));
}

export function addDays(dayKey, n) {
  const d = new Date(`${dayKey}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function duration(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '–';
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}h ${m % 60}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

export function ago(d, now = new Date()) {
  if (!d) return 'never';
  const s = (now.getTime() - (d instanceof Date ? d : new Date(d)).getTime()) / 1000;
  if (s < 0) return 'just now';
  return `${duration(s)} ago`;
}

export function toneOf(v) {
  if (v === null || v === undefined || Number.isNaN(v) || v === 0) return 'flat';
  return v > 0 ? 'pos' : 'neg';
}
