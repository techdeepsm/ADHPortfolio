// Sample data so the app can be seen before the collector is installed.
// Every name here is made up and marked "sample".

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SYSTEMS = [
  { id: 'aztec', name: 'Aztec', market: 'XAUUSD', sort: 1 },
  { id: 'neuralith', name: 'Neuralith', market: 'NQ / MNQ', sort: 2 },
  { id: 'other', name: 'Other / manual', market: null, sort: 99 },
];

const ACCOUNTS = [
  { id: 'SampleBroker-Live:9001001', login: '9001001', server: 'SampleBroker-Live', broker: 'Sample Broker A', label: 'Gold live 50k (sample)', kind: 'live', start: 50000, vps: 'vps-a' },
  { id: 'SampleBroker-Demo:9001002', login: '9001002', server: 'SampleBroker-Demo', broker: 'Sample Broker B', label: 'Gold demo 100k (sample)', kind: 'demo', start: 100000, vps: 'vps-a' },
  { id: 'SampleProp-Server:9001003', login: '9001003', server: 'SampleProp-Server', broker: 'Sample Prop Firm', label: 'Prop 100k (sample)', kind: 'prop', start: 100000, vps: 'vps-b' },
  { id: 'SampleBroker-Live:9001004', login: '9001004', server: 'SampleBroker-Live', broker: 'Sample Broker A', label: 'Nasdaq live 25k (sample)', kind: 'live', start: 25000, vps: 'vps-b' },
];

// pWin, avgR win, R as % of balance, trades per day, symbol, hold minutes range
const STRATS = [
  { id: 'aztec:S1', system_id: 'aztec', key: 'S1', name: 'Aztec sample 1', magic: 77001, symbol: 'XAUUSD', p: 0.56, w: 1.3, r: 0.004, f: 0.9, hold: [6, 60], acc: [0, 1, 2] },
  { id: 'aztec:S2', system_id: 'aztec', key: 'S2', name: 'Aztec sample 2', magic: 77002, symbol: 'XAUUSD', p: 0.48, w: 1.8, r: 0.003, f: 0.7, hold: [10, 120], acc: [0, 1] },
  { id: 'aztec:S3', system_id: 'aztec', key: 'S3', name: 'Aztec sample 3', magic: 77003, symbol: 'XAUUSD', p: 0.62, w: 0.9, r: 0.003, f: 1.2, hold: [3, 25], acc: [1, 2] },
  { id: 'aztec:S4', system_id: 'aztec', key: 'S4', name: 'Aztec sample 4', magic: 77004, symbol: 'XAUUSD', p: 0.44, w: 1.6, r: 0.0035, f: 0.5, hold: [15, 180], acc: [1], status: 'shadow' },
  { id: 'neuralith:N1', system_id: 'neuralith', key: 'N1', name: 'Neuralith sample 1', magic: 880101, symbol: 'NAS100', p: 0.52, w: 1.5, r: 0.005, f: 0.8, hold: [10, 240], acc: [3, 2] },
  { id: 'neuralith:N2', system_id: 'neuralith', key: 'N2', name: 'Neuralith sample 2', magic: 880102, symbol: 'NAS100', p: 0.58, w: 1.1, r: 0.004, f: 0.6, hold: [5, 90], acc: [3] },
];

export function demoRaw(now = new Date(), days = 150) {
  const rand = rng(20261216);
  const trades = [];
  const balances = ACCOUNTS.map((a) => a.start);
  const events = [];
  const start = new Date(now.getTime() - days * 86400e3);

  // Build trade events first, then settle them in close-time order so balance-at-open is right.
  for (let day = 0; day <= days; day++) {
    const base = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + day));
    const wd = base.getUTCDay();
    if (wd === 0 || wd === 6) continue;
    for (const s of STRATS) {
      for (const ai of s.acc) {
        let k = s.f + (rand() - 0.5);
        while (k > 0) {
          if (rand() < k) {
            const openMin = 60 + Math.floor(rand() * 1140); // 01:00 to 20:00 UTC
            const open = new Date(base.getTime() + openMin * 60e3);
            const hold = (s.hold[0] + rand() * (s.hold[1] - s.hold[0])) * 60e3;
            const close = new Date(open.getTime() + hold);
            if (close < now) events.push({ s, ai, open, close, u: rand(), u2: rand(), side: rand() < 0.5 ? 0 : 1 });
          }
          k -= 1;
        }
      }
    }
  }
  events.sort((a, b) => a.open - b.open);
  let pos = 500000;
  for (const e of events) {
    const a = ACCOUNTS[e.ai];
    const bal = balances[e.ai];
    const risk = bal * e.s.r;
    const win = e.u < e.s.p;
    const r = win ? e.s.w * (0.4 + e.u2 * 1.2) : -(0.6 + e.u2 * 0.45);
    const gold = e.s.symbol === 'XAUUSD';
    const volume = Math.max(0.01, Math.round(((bal / 50000) * (gold ? 0.2 : 2)) * 100) / 100);
    const commission = -(gold ? 7 : 3) * volume;
    const profit = Math.round(risk * r * 100) / 100;
    const entry = gold ? 2600 + 120 * Math.sin(e.open.getTime() / 9e8) + e.u * 20 : 21000 + 900 * Math.sin(e.open.getTime() / 1.1e9) + e.u * 80;
    const contract = gold ? 100 : 1;
    const dir = e.side === 0 ? 1 : -1;
    const exit = entry + (dir * profit) / (volume * contract);
    const net = profit + commission;
    trades.push({
      account_id: a.id,
      position_id: pos++,
      open_time: e.open.toISOString(),
      close_time: e.close.toISOString(),
      magic: e.s.magic,
      symbol: e.s.symbol,
      side: e.side === 0 ? 'buy' : 'sell',
      volume,
      entry_price: Math.round(entry * 100) / 100,
      exit_price: Math.round(exit * 100) / 100,
      profit,
      commission: Math.round(commission * 100) / 100,
      swap: 0,
      fee: 0,
      net: Math.round(net * 100) / 100,
      balance_at_open: Math.round(bal * 100) / 100,
      hold_seconds: (e.close - e.open) / 1000,
    });
    balances[e.ai] += net; // settled on close; good enough for sample data
  }

  const positions = [
    { account_id: ACCOUNTS[0].id, ticket: 990001, symbol: 'XAUUSD', type: 0, volume: 0.2, price_open: 2655.3, price_current: 2658.1, sl: 2648.0, tp: 2667.0, swap: 0, profit: 56.0, magic: 77001, time_utc: new Date(now - 22 * 60e3).toISOString() },
    { account_id: ACCOUNTS[2].id, ticket: 990002, symbol: 'XAUUSD', type: 1, volume: 0.4, price_open: 2660.0, price_current: 2661.2, sl: 2668.0, tp: 2645.0, swap: 0, profit: -48.0, magic: 77003, time_utc: new Date(now - 7 * 60e3).toISOString() },
    { account_id: ACCOUNTS[3].id, ticket: 990003, symbol: 'NAS100', type: 0, volume: 1.0, price_open: 21420.5, price_current: 21455.0, sl: 21380.0, tp: 21520.0, swap: -1.2, profit: 34.5, magic: 880101, time_utc: new Date(now - 95 * 60e3).toISOString() },
  ];

  const accounts = ACCOUNTS.map((a, i) => {
    const floating = positions.filter((p) => p.account_id === a.id).reduce((s, p) => s + p.profit + p.swap, 0);
    const bal = Math.round(balances[i] * 100) / 100;
    return {
      id: a.id, login: a.login, server: a.server, broker: a.broker, name: `Sample ${a.login}`, label: a.label,
      kind: a.kind, detected_mode: a.kind === 'demo' ? 'demo' : 'real', currency: 'USD', leverage: 500,
      balance: bal, equity: bal + floating, margin: 0, free_margin: bal + floating, floating,
      day_start_balance: null, server_gmt_offset_h: 2, vps_id: a.vps, connected: true, trade_allowed: true,
      hidden: false, updated_at: new Date(now - 8e3).toISOString(),
    };
  });

  const heartbeats = [];
  for (const s of STRATS) {
    for (const ai of s.acc) {
      const a = ACCOUNTS[ai];
      const stale = s.key === 'S4';
      heartbeats.push({
        source: `${s.system_id}:hb_${a.login}_${s.magic}`,
        system_id: s.system_id, vps_id: a.vps, login: a.login, magic: s.magic, strategy_key: s.key,
        payload: { state: stale ? 'idle' : 'running', symbol: s.symbol, spread: s.system_id === 'aztec' ? 18 : 2, note: 'sample' },
        file_time: new Date(now - (stale ? 14 * 60e3 : 3e3)).toISOString(),
        seen_at: new Date(now - 8e3).toISOString(),
      });
    }
  }

  return {
    systems: SYSTEMS,
    vps: [
      { id: 'vps-a', name: 'Sample VPS A', collector_version: '0.1.0', last_seen: new Date(now - 9e3).toISOString() },
      { id: 'vps-b', name: 'Sample VPS B', collector_version: '0.1.0', last_seen: new Date(now - 14e3).toISOString() },
    ],
    accounts,
    strategies: STRATS.map((s) => ({
      id: s.id, system_id: s.system_id, key: s.key, name: s.name, magic: s.magic, symbol: s.symbol,
      status: s.status || 'active', notes: null,
      backtest: { win_rate: s.p, profit_factor: Math.round(((s.p * s.w * 0.9) / ((1 - s.p) * 0.82)) * 100) / 100, period: 'sample' },
    })),
    strategyAccounts: STRATS.flatMap((s) => s.acc.map((ai) => ({ strategy_id: s.id, account_id: ACCOUNTS[ai].id, enabled: true }))),
    trades,
    positions,
    heartbeats,
    historyFrom: start.toISOString(),
  };
}
