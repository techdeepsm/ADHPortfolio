// Formatting helpers. They avoid Intl time zones so they behave the same on
// every phone. Times are shown in India time (UTC+05:30, no daylight saving).
// The trading day starts 17:00 New York, the same as Aztec Control and the
// Neuralith dashboard.
const IST_OFFSET_MIN = 330;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const pad = (n) => String(n).padStart(2, '0');

function group(intStr) {
  return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function fixed(v, digits) {
  const [i, f] = Math.abs(v).toFixed(digits).split('.');
  return f ? `${group(i)}.${f}` : group(i);
}

export function money(v, { sign = false, whole = false, compact = false } = {}) {
  if (v === null || v === undefined || Number.isNaN(v)) return '–';
  const s = v < 0 ? '−' : sign && v > 0 ? '+' : '';
  const a = Math.abs(v);
  if (compact && a >= 10000) {
    const [n, u] = a >= 1e6 ? [a / 1e6, 'M'] : [a / 1e3, 'k'];
    return `${s}$${n.toFixed(n >= 100 ? 0 : 1)}${u}`;
  }
  return `${s}$${fixed(a, whole ? 0 : 2)}`;
}

export function num(v, digits = 2) {
  if (v === null || v === undefined || Number.isNaN(v)) return '–';
  return `${v < 0 ? '−' : ''}${fixed(v, digits)}`;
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

export function pf(v) {
  if (v === null || v === undefined || Number.isNaN(v)) return '–';
  if (v === Infinity) return '∞';
  return v.toFixed(2);
}

function ist(d) {
  const t = (d instanceof Date ? d : new Date(d)).getTime();
  return new Date(t + IST_OFFSET_MIN * 60e3); // read with getUTC*
}

export function time(d) {
  if (!d) return '–';
  const x = ist(d);
  return `${pad(x.getUTCHours())}:${pad(x.getUTCMinutes())}`;
}

export function dateTime(d) {
  if (!d) return '–';
  const x = ist(d);
  return `${pad(x.getUTCDate())} ${MONTHS[x.getUTCMonth()]}, ${pad(x.getUTCHours())}:${pad(x.getUTCMinutes())}`;
}

export function istHour(d) {
  return ist(d).getUTCHours();
}

// dayKey is 'YYYY-MM-DD' (a trading day)
export function dayLabel(dayKey, { year = false, weekday = false } = {}) {
  if (!dayKey) return '–';
  const d = new Date(`${dayKey}T00:00:00Z`);
  const base = `${pad(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]}${year ? ` ${d.getUTCFullYear()}` : ''}`;
  return weekday ? `${WEEKDAYS[d.getUTCDay()]}, ${base}` : base;
}

export function monthLabel(monthKey, { short = false } = {}) {
  const [y, m] = monthKey.split('-').map(Number);
  return short ? MONTHS[m - 1] : `${MONTHS[m - 1]} ${y}`;
}

// US daylight saving: second Sunday of March 02:00 to first Sunday of November 02:00 (local).
function nthSunday(year, month, n) {
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
  return 1 + ((7 - first) % 7) + (n - 1) * 7;
}
function nyOffsetHours(utcMs) {
  const y = new Date(utcMs).getUTCFullYear();
  const start = Date.UTC(y, 2, nthSunday(y, 2, 2), 7); // 02:00 EST = 07:00 UTC
  const end = Date.UTC(y, 10, nthSunday(y, 10, 1), 6); // 02:00 EDT = 06:00 UTC
  return utcMs >= start && utcMs < end ? -4 : -5;
}

// Trading day: 17:00 New York starts the next day.
export function tradeDay(d) {
  const t = d instanceof Date ? d.getTime() : new Date(d).getTime();
  const ny = t + nyOffsetHours(t) * 3600e3;
  return new Date(ny + 7 * 3600e3).toISOString().slice(0, 10);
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
  if (s < 5) return 'just now';
  return `${duration(s)} ago`;
}

export function toneOf(v) {
  if (v === null || v === undefined || Number.isNaN(v) || Math.abs(v) < 0.005) return 'flat';
  return v > 0 ? 'pos' : 'neg';
}
