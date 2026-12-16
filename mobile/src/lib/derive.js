// Figures the screens share, worked out once per data load.
import { summarize, cumulativeSeries, value, byDay } from './stats.js';
import { filterTrades, periodRange } from './filters.js';
import { tradeDay } from './format.js';

export const PERIODS = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: '1W' },
  { value: '30d', label: '1M' },
  { value: '90d', label: '3M' },
  { value: 'ytd', label: 'YTD' },
  { value: 'all', label: 'All' },
];

export const PERIOD_NAMES = { today: 'today', '7d': 'past week', '30d': 'past 30 days', '90d': 'past 3 months', ytd: 'this year', all: 'all loaded history', mtd: 'this month' };

export function isRealMoney(a) {
  return a.kind !== 'demo' && a.kind !== 'paper' && a.kind !== 'contest';
}

export function accountStats(model, account, basis, range) {
  const all = model.trades.filter((t) => t.account_id === account.id);
  const inRange = range ? filterTrades(all, range) : all;
  const today = tradeDay(new Date());
  const todays = all.filter((t) => t.day === today);
  const pos = model.positions.filter((p) => p.account_id === account.id);
  const floating = pos.reduce((s, p) => s + (p.profit || 0) + (p.swap || 0), 0);
  const curve = cumulativeSeries(all.filter((t) => t.day >= (range?.from || '0000')), basis, () => 'a', range?.from || all[0]?.day || today, range?.to || today).series.get('a') || [];
  return { trades: inRange, sum: summarize(inRange, basis), todayNet: todays.reduce((s, t) => s + value(t, basis), 0), positions: pos, floating, curve };
}

export function strategyStats(model, strategy, basis, range) {
  const all = model.trades.filter((t) => t.strategy_id === strategy.id);
  const inRange = range ? filterTrades(all, range) : all;
  const from = range?.from || all[0]?.day || tradeDay(new Date());
  const to = range?.to || tradeDay(new Date());
  const curve = cumulativeSeries(inRange, basis, () => 's', from, to).series.get('s') || [];
  const accounts = [...new Set(all.map((t) => t.account_id))];
  return { trades: inRange, all, sum: summarize(inRange, basis), curve, accounts, days: byDay(inRange, basis) };
}

export function rangeFor(period, model) {
  return periodRange(period, model);
}
