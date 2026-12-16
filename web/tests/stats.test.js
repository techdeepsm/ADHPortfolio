import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize, byDay, dayRange, cumulativeSeries, drawdownSeries } from '../src/lib/stats.js';
import { tradeDay, money, pct } from '../src/lib/format.js';

const T = (day, net, net50, h = 0) => ({ day, net, net_50k: net50, close_time: new Date(`${day}T10:00:${String(h).padStart(2, '0')}Z`), hold_seconds: 60 });

test('summary on actual and 50k basis', () => {
  const tr = [T('2026-12-01', 100, 50), T('2026-12-01', -40, -20, 1), T('2026-12-02', -60, -30), T('2026-12-03', 200, 100)];
  const a = summarize(tr, 'actual');
  assert.equal(a.trades, 4);
  assert.equal(a.wins, 2);
  assert.equal(a.net, 200);
  assert.equal(a.winRate, 0.5);
  assert.equal(a.profitFactor, 300 / 100);
  assert.equal(a.maxDrawdown, -100);
  assert.equal(a.worstLosingStreak, 2);
  const b = summarize(tr, '50k');
  assert.equal(b.net, 100);
  assert.equal(b.maxDrawdown, -50);
});

test('trading day starts 17:00 New York', () => {
  assert.equal(tradeDay(new Date('2026-12-15T21:59:00Z')), '2026-12-15'); // 16:59 NY
  assert.equal(tradeDay(new Date('2026-12-15T22:00:00Z')), '2026-12-16'); // 17:00 NY
  assert.equal(tradeDay(new Date('2026-07-15T21:00:00Z')), '2026-07-16'); // 17:00 NY in summer
});

test('day range skips weekends and cumulative fills gaps', () => {
  assert.deepEqual(dayRange('2026-12-11', '2026-12-15'), ['2026-12-11', '2026-12-14', '2026-12-15']);
  const tr = [T('2026-12-11', 10, 10), T('2026-12-15', -30, -30)];
  const { series } = cumulativeSeries(tr, 'actual', () => 'all', '2026-12-11', '2026-12-15');
  assert.deepEqual(series.get('all').map((p) => p.y), [10, 10, -20]);
  assert.deepEqual(drawdownSeries(series.get('all')).map((p) => p.y), [0, 0, -30]);
  assert.equal(byDay(tr).get('2026-12-15').net, -30);
});

test('formatting', () => {
  assert.equal(money(-1234.5), '−$1,234.50');
  assert.equal(money(12, { sign: true }), '+$12.00');
  assert.equal(pct(0.1234), '12.3%');
});
