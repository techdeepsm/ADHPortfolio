import test from 'node:test';
import assert from 'node:assert/strict';
import { demoRaw } from '../src/lib/data/demo.js';
import { buildModel } from '../src/lib/data/normalize.js';
import { summarize } from '../src/lib/stats.js';

test('sample data builds a full model', () => {
  const m = buildModel(demoRaw(new Date('2026-12-16T09:00:00Z')));
  assert.equal(m.accounts.length, 4);
  assert.ok(m.trades.length > 300, `trades ${m.trades.length}`);
  assert.ok(m.trades.every((t) => t.strategy_id && t.day && Number.isFinite(t.net_50k)));
  assert.ok(m.trades.every((t) => t.system_id === 'aztec' || t.system_id === 'neuralith'));
  // 50k basis: a 100k account's trade is halved
  const t = m.trades.find((x) => x.account_id.endsWith('9001002'));
  assert.ok(Math.abs(t.net_50k - (t.net * 50000) / t.balance_at_open) < 1e-6);
  const s = summarize(m.trades, '50k');
  assert.ok(s.trades === m.trades.length && s.winRate > 0.3 && s.winRate < 0.8);
});
