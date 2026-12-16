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
