// Performance maths. "basis" is 'actual' (account dollars) or '50k'
// (each trade rescaled to a $50,000 account by its balance at open).
import { addDays } from './format.js';

export function value(t, basis) {
  return basis === '50k' ? (t.net_50k ?? 0) : (t.net ?? 0);
}

export function summarize(trades, basis = 'actual') {
  const sorted = [...trades].sort((a, b) => a.close_time - b.close_time);
  let net = 0, grossWin = 0, grossLoss = 0, wins = 0, losses = 0;
  let best = null, worst = null, peak = 0, maxDD = 0, holdSum = 0;
  let streak = 0, worstStreak = 0;
  for (const t of sorted) {
    const v = value(t, basis);
    net += v;
    if (v > 0) { wins++; grossWin += v; streak = 0; }
    else if (v < 0) { losses++; grossLoss += v; streak++; worstStreak = Math.max(worstStreak, streak); }
    if (best === null || v > best) best = v;
    if (worst === null || v < worst) worst = v;
    peak = Math.max(peak, net);
    maxDD = Math.min(maxDD, net - peak);
    holdSum += t.hold_seconds || 0;
  }
  const n = sorted.length;
  return {
    trades: n,
    wins,
    losses,
    winRate: n ? wins / n : null,
    net,
    grossWin,
    grossLoss,
    profitFactor: grossLoss < 0 ? grossWin / -grossLoss : grossWin > 0 ? Infinity : null,
    avg: n ? net / n : null,
    avgWin: wins ? grossWin / wins : null,
    avgLoss: losses ? grossLoss / losses : null,
    best,
    worst,
    maxDrawdown: maxDD,
    worstLosingStreak: worstStreak,
    avgHold: n ? holdSum / n : null,
    lastClose: n ? sorted[n - 1].close_time : null,
  };
}

// { day -> { net, trades, wins } }
export function byDay(trades, basis = 'actual') {
  const m = new Map();
  for (const t of trades) {
    const r = m.get(t.day) || { day: t.day, net: 0, trades: 0, wins: 0 };
    const v = value(t, basis);
    r.net += v; r.trades++; if (v > 0) r.wins++;
    m.set(t.day, r);
  }
  return m;
}

export function byMonth(trades, basis = 'actual') {
  const m = new Map();
  for (const t of trades) {
    const k = t.day.slice(0, 7);
    const r = m.get(k) || { month: k, net: 0, trades: 0, wins: 0 };
    const v = value(t, basis);
    r.net += v; r.trades++; if (v > 0) r.wins++;
    m.set(k, r);
  }
  return m;
}

// Every trading day from first to last (weekends left out), so lines don't jump.
export function dayRange(fromDay, toDay) {
  const out = [];
  for (let d = fromDay; d <= toDay; d = addDays(d, 1)) {
    const wd = new Date(`${d}T00:00:00Z`).getUTCDay();
    if (wd !== 0 && wd !== 6) out.push(d);
  }
  return out;
}

// Cumulative net per group, one point per trading day.
export function cumulativeSeries(trades, basis, groupOf, fromDay, toDay) {
  const days = dayRange(fromDay, toDay);
  const groups = new Map();
  for (const t of trades) {
    if (t.day < fromDay || t.day > toDay) continue;
    const g = groupOf(t);
    if (!groups.has(g)) groups.set(g, new Map());
    const dm = groups.get(g);
    dm.set(t.day, (dm.get(t.day) || 0) + value(t, basis));
  }
  const out = new Map();
  for (const [g, dm] of groups) {
    let run = 0;
    out.set(g, days.map((d) => { run += dm.get(d) || 0; return { x: d, y: run }; }));
  }
  return { days, series: out };
}

// Drawdown from the running peak of the cumulative curve.
export function drawdownSeries(points) {
  let peak = 0;
  return points.map((p) => { peak = Math.max(peak, p.y); return { x: p.x, y: p.y - peak }; });
}

export function inPeriod(trades, fromDay, toDay) {
  return trades.filter((t) => t.day >= fromDay && t.day <= toDay);
}
