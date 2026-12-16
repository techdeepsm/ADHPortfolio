// Feeds rows read from a real copy of the database schema through the app's model builder.
import { readFileSync } from 'node:fs';
import { buildModel } from '../src/lib/data/normalize.js';
import { summarize } from '../src/lib/stats.js';
const raw = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const m = buildModel(raw);
const t = m.trades[0];
console.log('accounts', m.accounts.map((a) => `${a.display} ${a.kind} bal=${a.balance}`));
console.log('trade', { strategy: t.strategy_name, system: t.system_id, day: t.day, net: t.net, net_50k: t.net_50k, lots_50k: t.lots_50k, hold: t.hold_seconds });
console.log('positions', m.positions.map((p) => `${p.symbol} ${p.side} ${p.strategy_name} ${p.system_id}`));
console.log('strategies', m.strategies.map((s) => `${s.id}=${s.name}`));
console.log('summary', summarize(m.trades, '50k').net);
