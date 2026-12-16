import { addDays, tradeDay } from './format.js';

export const PERIODS = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: 'mtd', label: 'This month' },
  { value: '90d', label: '90 days' },
  { value: 'ytd', label: 'This year' },
  { value: 'all', label: 'All loaded' },
];

export function periodRange(period, model, now = new Date()) {
  const today = tradeDay(now);
  const first = model?.trades[0]?.day || today;
  switch (period) {
    case 'today': return { from: today, to: today };
    case '7d': return { from: addDays(today, -6), to: today };
    case '30d': return { from: addDays(today, -29), to: today };
    case '90d': return { from: addDays(today, -89), to: today };
    case 'mtd': return { from: `${today.slice(0, 7)}-01`, to: today };
    case 'ytd': return { from: `${today.slice(0, 4)}-01-01`, to: today };
    default: return { from: first < today ? first : today, to: today };
  }
}

export function filterTrades(trades, f) {
  return trades.filter((t) =>
    (!f.system || f.system === 'all' || t.system_id === f.system) &&
    (!f.account || t.account_id === f.account) &&
    (!f.strategy || t.strategy_id === f.strategy) &&
    (!f.side || t.side === f.side) &&
    (!f.from || t.day >= f.from) &&
    (!f.to || t.day <= f.to));
}

export function visibleAccounts(model) {
  return model.accounts.filter((a) => !a.hidden);
}
