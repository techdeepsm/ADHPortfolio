// Reads everything from Supabase with the signed-in user's rights (row level security).
import { supabase } from '../supabase.js';
import { HISTORY_DAYS } from '../config.js';

const PAGE = 1000;

async function all(table, build) {
  const out = [];
  for (let from = 0; ; from += PAGE) {
    let q = supabase.from(table).select('*');
    if (build) q = build(q);
    const { data, error } = await q.range(from, from + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...data);
    if (data.length < PAGE) break;
  }
  return out;
}

export async function accessCheck(userId) {
  const { data, error } = await supabase.from('app_users').select('user_id').eq('user_id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  return !!data;
}

export async function liveRaw() {
  const since = new Date(Date.now() - HISTORY_DAYS * 86400e3).toISOString();
  const [systems, vps, accounts, strategies, strategyAccounts, positions, heartbeats, trades] = await Promise.all([
    all('systems'),
    all('vps_hosts'),
    all('accounts'),
    all('strategies'),
    all('strategy_accounts'),
    all('open_positions'),
    all('heartbeats'),
    all('closed_trades', (q) => q.gte('close_time', since).order('close_time', { ascending: true })),
  ]);
  return { systems, vps, accounts, strategies, strategyAccounts, positions, heartbeats, trades, historyFrom: since };
}

// The only edits the database allows from the app: your own names and labels.
export async function saveAccount(id, patch) {
  const { label, kind, hidden } = patch;
  const { error } = await supabase.from('accounts').update({ label, kind, hidden }).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function saveStrategy(id, patch) {
  const { name, status, notes } = patch;
  const { error } = await supabase.from('strategies').update({ name, status, notes }).eq('id', id);
  if (error) throw new Error(error.message);
}
