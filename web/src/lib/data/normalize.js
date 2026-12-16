// Shapes rows from either source (sample data or Supabase) into one model.
import { tradeDay } from '../format.js';
import { BASIS_BALANCE } from '../config.js';

const n = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
const d = (v) => (v ? new Date(v) : null);

export function normalizeTrade(r, strategiesByMagic) {
  const open_time = d(r.open_time);
  const close_time = d(r.close_time);
  const net = n(r.net) ?? (n(r.profit) + n(r.commission) + n(r.swap) + n(r.fee));
  const bal = n(r.balance_at_open);
  const s = r.magic !== null && r.magic !== undefined ? strategiesByMagic.get(Number(r.magic)) : null;
  return {
    account_id: r.account_id,
    position_id: n(r.position_id),
    open_time,
    close_time,
    day: tradeDay(close_time),
    magic: n(r.magic),
    symbol: r.symbol,
    side: r.side,
    volume: n(r.volume),
    entry_price: n(r.entry_price),
    exit_price: n(r.exit_price),
    sl_at_entry: n(r.sl_at_entry),
    profit: n(r.profit),
    commission: n(r.commission),
    swap: n(r.swap),
    fee: n(r.fee),
    net,
    balance_at_open: bal,
    net_pct: n(r.net_pct) ?? (bal > 0 ? net / bal : null),
    net_50k: n(r.net_50k) ?? (bal > 0 ? (BASIS_BALANCE * net) / bal : null),
    lots_50k: n(r.lots_50k) ?? (bal > 0 ? (n(r.volume) * BASIS_BALANCE) / bal : null),
    hold_seconds: n(r.hold_seconds) ?? (open_time && close_time ? (close_time - open_time) / 1000 : null),
    comment: r.comment,
    system_id: s?.system_id || r.system_id || 'other',
    strategy_id: s?.id || r.strategy_id || `magic:${r.magic ?? 'none'}`,
    strategy_name: s?.name || r.strategy_name || (r.magic ? `Magic ${r.magic}` : 'Manual trades'),
  };
}

export function normalizePosition(r, strategiesByMagic) {
  const s = r.magic !== null && r.magic !== undefined ? strategiesByMagic.get(Number(r.magic)) : null;
  return {
    account_id: r.account_id,
    ticket: n(r.ticket),
    symbol: r.symbol,
    side: Number(r.type) === 1 ? 'sell' : 'buy',
    volume: n(r.volume),
    price_open: n(r.price_open),
    price_current: n(r.price_current),
    sl: n(r.sl),
    tp: n(r.tp),
    swap: n(r.swap),
    profit: n(r.profit),
    magic: n(r.magic),
    comment: r.comment,
    time: d(r.time_utc),
    updated_at: d(r.updated_at),
    system_id: s?.system_id || 'other',
    strategy_id: s?.id || `magic:${r.magic ?? 'none'}`,
    strategy_name: s?.name || (r.magic ? `Magic ${r.magic}` : 'Manual trades'),
  };
}

export function buildModel(raw) {
  const strategies = (raw.strategies || []).map((s) => ({ ...s, magic: n(s.magic) }));
  const byMagic = new Map(strategies.filter((s) => s.magic !== null).map((s) => [s.magic, s]));
  const accounts = (raw.accounts || []).map((a) => ({
    ...a,
    balance: n(a.balance), equity: n(a.equity), margin: n(a.margin), free_margin: n(a.free_margin),
    floating: n(a.floating), day_start_balance: n(a.day_start_balance), leverage: n(a.leverage),
    updated_at: d(a.updated_at),
    display: a.label || a.name || `${a.login} ${a.server || ''}`.trim(),
  }));
  const trades = (raw.trades || []).map((t) => normalizeTrade(t, byMagic)).filter((t) => t.close_time);
  trades.sort((a, b) => a.close_time - b.close_time);

  // Strategies seen in trades but missing from the registry still get a row.
  const known = new Set(strategies.map((s) => s.id));
  for (const t of trades) {
    if (!known.has(t.strategy_id)) {
      known.add(t.strategy_id);
      strategies.push({ id: t.strategy_id, system_id: t.system_id, key: t.strategy_id, name: t.strategy_name, magic: t.magic, status: 'unknown', placeholder: true });
    }
  }
  return {
    systems: [...(raw.systems || [])].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)),
    vps: (raw.vps || []).map((v) => ({ ...v, last_seen: d(v.last_seen) })),
    accounts,
    strategies,
    strategyAccounts: raw.strategyAccounts || [],
    trades,
    positions: (raw.positions || []).map((p) => normalizePosition(p, byMagic)),
    heartbeats: (raw.heartbeats || []).map((h) => ({ ...h, file_time: d(h.file_time), seen_at: d(h.seen_at) })),
    loadedAt: new Date(),
    historyFrom: raw.historyFrom ? new Date(raw.historyFrom) : null,
  };
}
