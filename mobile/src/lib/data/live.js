// Reads everything from Supabase with the signed-in user's rights (row level security).
import { HISTORY_DAYS } from '../config.js';

const PAGE = 1000;

async function all(sb, table, build) {
  const out = [];
  for (let from = 0; ; from += PAGE) {
    let q = sb.from(table).select('*');
    if (build) q = build(q);
    const { data, error } = await q.range(from, from + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...data);
    if (data.length < PAGE) break;
  }
  return out;
}

export async function accessCheck(sb, userId) {
  const { data, error } = await sb.from('app_users').select('user_id').eq('user_id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  return !!data;
}

export async function liveRaw(sb) {
  const since = new Date(Date.now() - HISTORY_DAYS * 86400e3).toISOString();
  const [systems, vps, accounts, strategies, strategyAccounts, positions, heartbeats, trades] = await Promise.all([
    all(sb, 'systems'),
    all(sb, 'vps_hosts'),
    all(sb, 'accounts'),
    all(sb, 'strategies'),
    all(sb, 'strategy_accounts'),
    all(sb, 'open_positions'),
    all(sb, 'heartbeats'),
    all(sb, 'closed_trades', (q) => q.gte('close_time', since).order('close_time', { ascending: true })),
  ]);
  return { systems, vps, accounts, strategies, strategyAccounts, positions, heartbeats, trades, historyFrom: since };
}

// The only edits the database allows from the app: your own names, labels and notes.
export async function saveAccount(sb, id, patch) {
  const { label, kind, hidden } = patch;
  const { error } = await sb.from('accounts').update({ label, kind, hidden }).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function saveStrategy(sb, id, patch) {
  const { name, status, notes } = patch;
  const { error } = await sb.from('strategies').update({ name, status, notes }).eq('id', id);
  if (error) throw new Error(error.message);
}

// ---------- Real time ----------
// The collector on each VPS keeps one row in live_state (account figures and open positions,
// about once a second) while someone has the app open. touch_viewer() tells it we're looking.
export async function touchViewer(sb) {
  const { error } = await sb.rpc('touch_viewer');
  if (error) throw new Error(error.message);
}

export async function liveStates(sb) {
  const { data, error } = await sb.from('live_state').select('vps_id, payload, updated_at');
  if (error) throw new Error(error.message);
  return data || [];
}

// Calls onRow(row) for every change and onStatus('connected' | 'connecting' | 'error').
export function subscribeLive(sb, onRow, onStatus) {
  const ch = sb
    .channel('adh-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'live_state' }, (msg) => {
      if (msg.new && msg.new.vps_id) onRow(msg.new);
    })
    .subscribe((status) => {
      onStatus(status === 'SUBSCRIBED' ? 'connected' : status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' ? 'error' : 'connecting');
    });
  return () => { sb.removeChannel(ch); };
}

// Put the newest live figures over what was loaded from the tables.
// Rows older than maxAgeS are ignored (the collector stopped sending; the tables are then newer).
export function mergeLive(raw, rows, maxAgeS = 60, now = Date.now()) {
  const fresh = Object.values(rows).filter((r) => r && r.payload && now - new Date(r.updated_at).getTime() < maxAgeS * 1000);
  if (!fresh.length) return raw;
  const accounts = (raw.accounts || []).map((a) => ({ ...a }));
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const replaced = new Set();
  const positions = [];
  for (const r of fresh) {
    for (const x of r.payload.accounts || []) {
      const a = byId.get(x.id);
      if (!a) continue;
      Object.assign(a, {
        balance: x.balance, equity: x.equity, margin: x.margin, free_margin: x.free_margin, floating: x.floating,
        connected: x.connected, trade_allowed: x.trade_allowed, updated_at: x.read_at || r.updated_at,
      });
      replaced.add(x.id);
    }
    for (const p of r.payload.positions || []) positions.push({ ...p, updated_at: r.updated_at });
  }
  return {
    ...raw,
    accounts,
    positions: [...(raw.positions || []).filter((p) => !replaced.has(p.account_id)), ...positions.filter((p) => byId.has(p.account_id))],
  };
}
