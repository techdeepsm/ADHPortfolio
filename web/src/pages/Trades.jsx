import { useMemo, useState } from 'react';
import { useApp } from '../lib/AppState.jsx';
import { filterTrades, periodRange } from '../lib/filters.js';
import { summarize } from '../lib/stats.js';
import { money, pct, num, dateTime, duration, lots, toneOf } from '../lib/format.js';
import Table from '../components/Table.jsx';
import { Card, Kpi, Pnl, SystemTag, Select } from '../components/ui.jsx';
import { PeriodBar, SystemFilter, basisNote } from './common.jsx';

function csv(rows, accById) {
  const head = ['closed_utc', 'opened_utc', 'trading_day', 'system', 'strategy', 'magic', 'account', 'login', 'symbol', 'side', 'lots', 'entry', 'exit', 'profit', 'commission', 'swap', 'fee', 'net', 'balance_at_open', 'net_on_50k', 'lots_on_50k', 'hold_seconds', 'position_id'];
  const q = (v) => (v === null || v === undefined ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const lines = rows.map((t) => [t.close_time?.toISOString(), t.open_time?.toISOString(), t.day, t.system_id, t.strategy_name, t.magic, accById.get(t.account_id)?.display, accById.get(t.account_id)?.login, t.symbol, t.side, t.volume, t.entry_price, t.exit_price, t.profit, t.commission, t.swap, t.fee, t.net, t.balance_at_open, t.net_50k?.toFixed(2), t.lots_50k?.toFixed(3), Math.round(t.hold_seconds || 0), t.position_id].map(q).join(','));
  return [head.join(','), ...lines].join('\n');
}

export default function Trades({ query }) {
  const { model, basis, period, system } = useApp();
  const range = periodRange(period, model);
  const [account, setAccount] = useState(query.account || '');
  const [strategy, setStrategy] = useState(query.strategy || '');
  const [side, setSide] = useState('');
  const accById = new Map(model.accounts.map((a) => [a.id, a]));

  const rows = useMemo(() => filterTrades(model.trades, { system, account, strategy, side, from: range.from, to: range.to }), [model, system, account, strategy, side, range.from, range.to]);
  const s = summarize(rows, basis);

  const download = () => {
    const blob = new Blob([csv(rows, accById)], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `adh-trades-${range.from}-to-${range.to}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const stratOpts = model.strategies.filter((x) => system === 'all' || x.system_id === system).map((x) => ({ value: x.id, label: x.name }));

  return (
    <div className="page">
      <PeriodBar range={range} extra={<>
        <SystemFilter />
        <Select label="Account" value={account} onChange={setAccount} options={[{ value: '', label: 'All accounts' }, ...model.accounts.map((a) => ({ value: a.id, label: a.display }))]} />
        <Select label="Strategy" value={strategy} onChange={setStrategy} options={[{ value: '', label: 'All strategies' }, ...stratOpts]} />
        <Select label="Side" value={side} onChange={setSide} options={[{ value: '', label: 'Both' }, { value: 'buy', label: 'Buy' }, { value: 'sell', label: 'Sell' }]} />
      </>} />
      <div className="kpis">
        <Kpi label="Net" value={money(s.net, { sign: true })} tone={toneOf(s.net)} sub={basisNote(basis)} />
        <Kpi label="Trades" value={s.trades} sub={`${s.wins} won, ${s.losses} lost`} />
        <Kpi label="Won" value={pct(s.winRate, 0)} sub={`Average ${money(s.avg, { sign: true })}`} />
      </div>
      <Card title={`${rows.length} closed trades`} right={<button type="button" className="btn" onClick={download} disabled={!rows.length}>Download CSV</button>}>
        <Table rowKey={(t) => `${t.account_id}:${t.position_id}`} rows={rows} sortKey="close" pageSize={100}
          columns={[
            { key: 'close', label: 'Closed (IST)', render: (t) => dateTime(t.close_time), sort: (t) => t.close_time },
            { key: 'strategy', label: 'Strategy', render: (t) => <SystemTag id={t.system_id} name={t.strategy_name} />, sort: (t) => t.strategy_name },
            { key: 'account', label: 'Account', render: (t) => accById.get(t.account_id)?.display || t.account_id, sort: (t) => accById.get(t.account_id)?.display },
            { key: 'symbol', label: 'Symbol' },
            { key: 'side', label: 'Side' },
            { key: 'volume', label: 'Lots', num: true, render: (t) => num(t.volume) },
            { key: 'lots_50k', label: 'Lots on $50k', num: true, render: (t) => lots(t.lots_50k) },
            { key: 'entry', label: 'Entry', num: true, render: (t) => num(t.entry_price), sort: (t) => t.entry_price },
            { key: 'exit', label: 'Exit', num: true, render: (t) => num(t.exit_price), sort: (t) => t.exit_price },
            { key: 'hold', label: 'Held', num: true, render: (t) => duration(t.hold_seconds), sort: (t) => t.hold_seconds },
            { key: 'net', label: 'Net', num: true, render: (t) => <Pnl v={t.net} /> },
            { key: 'pct', label: '% of balance', num: true, render: (t) => pct(t.net_pct, 2, { sign: true }), sort: (t) => t.net_pct },
            { key: 'net_50k', label: 'Net on $50k', num: true, render: (t) => <Pnl v={t.net_50k} /> },
          ]} />
      </Card>
      <p className="note">Net counts profit, commission, swap and fees. A trade you closed by hand still counts for the strategy that opened it.</p>
    </div>
  );
}
