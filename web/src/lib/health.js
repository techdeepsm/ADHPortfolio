import { STALE } from './config.js';

export function ageSeconds(d, now = new Date()) {
  return d ? (now.getTime() - d.getTime()) / 1000 : Infinity;
}

export function level(d, limit, now) {
  const a = ageSeconds(d, now);
  if (a === Infinity) return 'off';
  if (a <= limit) return 'ok';
  if (a <= limit * 10) return 'warn';
  return 'bad';
}

export function healthSummary(model, now = new Date()) {
  const vps = model.vps.map((v) => ({ ...v, level: level(v.last_seen, STALE.vps, now) }));
  const accounts = model.accounts.filter((a) => !a.hidden).map((a) => ({
    ...a, level: a.connected === false ? 'bad' : level(a.updated_at, STALE.account, now),
  }));
  const heartbeats = model.heartbeats.map((h) => ({ ...h, level: level(h.file_time, STALE.heartbeat, now) }));
  const problems = [...vps, ...accounts, ...heartbeats].filter((x) => x.level !== 'ok').length;
  return { vps, accounts, heartbeats, problems };
}
