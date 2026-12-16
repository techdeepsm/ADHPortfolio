import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../lib/AppState.jsx';
import { filterTrades, periodRange } from '../lib/filters.js';
import { summarize, cumulativeSeries, byDay, byMonth, drawdownSeries, value } from '../lib/stats.js';
import { money, pct, num, dateTime, ago, duration, toneOf, monthLabel, lots } from '../lib/format.js';
import { systemColor } from '../lib/colors.js';
import { href, go } from '../lib/router.js';
import { DATA_MODE } from '../lib/config.js';
import { saveStrategy } from '../lib/data/live.js';
import LineChart from '../components/LineChart.jsx';
import BarChart from '../components/BarChart.jsx';
import Table from '../components/Table.jsx';
import { Card, Kpi, Pnl, SystemTag, Badge } from '../components/ui.jsx';
import { PeriodBar, SystemFilter, basisNote } from './common.jsx';

const pf = (v) => (v === Infinity ? '∞' : num(v));

export function StrategiesList({ query }) {
  const { model, basis, period, system, setSystem } = useApp();
  useEffect(() => { if (query.system) setSystem(query.system); }, [query.system, setSystem]);
  const range = periodRange(period, model);
  const rows = useMemo(() => model.strategies
    .filter((s) => system === 'all' || s.system_id === system)
    .map((s) => {
      const all = model.trades.filter((t) => t.strategy_id === s.id);
      const tr = all.filter((t) => t.day >= range.from && t.day <= range.to);
      const accounts = new Set(all.map((t) => t.account_id));
      for (const sa of model.strategyAccounts) if (sa.strategy_id === s.id) accounts.add(sa.account_id);
      return { ...s, s: summarize(tr, basis), accounts: accounts.size, last: all.length ? all[all.length - 1].close_time : null };
    })
    .filter((r) => r.s.trades > 0 || !r.placeholder), [model, basis, system, range.from, range.to]);

  return (
    <div className="page">
      <PeriodBar range={range} extra={<SystemFilter />} />
      <p className="note">{basisNote(basis)}. Each strategy is matched to its trades by its MT5 magic number.</p>
      <Card>
        <Table rowKey={(r) => r.id} rows={rows} sortKey="net" onRowClick={(r) => go(`/strategies/${encodeURIComponent(r.id)}`)}
          columns={[
            { key: 'name', label: 'Strategy', render: (r) => <SystemTag id={r.system_id} name={r.name} /> },
            { key: 'magic', label: 'Magic', num: true, render: (r) => r.magic ?? '–' },
            { key: 'status', label: 'Status', render: (r) => <Badge tone={r.status === 'active' ? 'live' : 'plain'}>{r.status || '–'}</Badge> },
            { key: 'accounts', label: 'Accounts', num: true },
            { key: 'trades', label: 'Trades', num: true, render: (r) => r.s.trades, sort: (r) => r.s.trades },
            { key: 'win', label: 'Won', num: true, render: (r) => pct(r.s.winRate, 0), sort: (r) => r.s.winRate },
            { key: 'pf', label: 'Profit factor', num: true, render: (r) => pf(r.s.profitFactor), sort: (r) => (r.s.profitFactor === Infinity ? 1e9 : r.s.profitFactor) },
            { key: 'avg', label: 'Per trade', num: true, render: (r) => <Pnl v={r.s.avg} />, sort: (r) => r.s.avg },
            { key: 'dd', label: 'Worst run down', num: true, render: (r) => money(r.s.maxDrawdown), sort: (r) => r.s.maxDrawdown },
            { key: 'net', label: 'Net', num: true, render: (r) => <Pnl v={r.s.net} />, sort: (r) => r.s.net },
            { key: 'last', label: 'Last trade', render: (r) => ago(r.last), sort: (r) => r.last },
          ]} />
      </Card>
    </div>
  );
}

export function StrategyDetail({ id }) {
  const { model, basis, period, reload } = useApp();
  const st = model.strategies.find((x) => x.id === id);
  const range = periodRange(period, model);
  const trades = useMemo(() => filterTrades(model.trades, { strategy: id, from: range.from, to: range.to }), [model, id, range.from, range.to]);
  const s = summarize(trades, basis);
  const curve = useMemo(() => cumulativeSeries(trades, basis, () => 'c', range.from, range.to).series.get('c'), [trades, basis, range.from, range.to]);
  const days = useMemo(() => [...byDay(trades, basis).values()].sort((a, b) => (a.day < b.day ? -1 : 1)).map((d) => ({ x: d.day, y: d.net, detail: `${d.trades} trades, ${d.wins} won` })), [trades, basis]);
  const months = useMemo(() => [...byMonth(trades, basis).values()], [trades, basis]);
  const accById = new Map(model.accounts.map((a) => [a.id, a]));
  const perAccount = useMemo(() => {
    const m = new Map();
    for (const t of trades) { if (!m.has(t.account_id)) m.set(t.account_id, []); m.get(t.account_id).push(t); }
    return [...m.entries()].map(([acc, tr]) => ({ acc, s: summarize(tr, basis), lots50: tr.reduce((x, t) => x + (t.lots_50k || 0), 0) / tr.length }));
  }, [trades, basis]);

  if (!st) return <div className="page"><Card><div className="empty">That strategy isn't in the data. <a className="link" href={href('/strategies')}>Back to strategies</a></div></Card></div>;
  const bt = st.backtest || null;

  return (
    <div className="page">
      <a className="back" href={href('/strategies')}>← Strategies</a>
      <h1 className="page-title"><SystemTag id={st.system_id} name={st.name} /> <Badge>{st.status || 'unknown'}</Badge></h1>
      <p className="muted">Magic {st.magic ?? 'not set'}{st.symbol ? ` · ${st.symbol}` : ''}{st.placeholder ? ' · not in your strategy list yet, named by its magic number' : ''}</p>
      <PeriodBar range={range} />
      <div className="kpis">
        <Kpi label="Net" value={money(s.net, { sign: true })} tone={toneOf(s.net)} sub={`${s.trades} trades`} />
        <Kpi label="Won" value={pct(s.winRate, 0)} sub={bt?.win_rate != null ? `Backtest ${pct(bt.win_rate, 0)}` : `${s.wins} of ${s.trades}`} />
        <Kpi label="Profit factor" value={pf(s.profitFactor)} sub={bt?.profit_factor != null ? `Backtest ${num(bt.profit_factor)}` : 'won ÷ lost'} />
        <Kpi label="Average win / loss" value={`${money(s.avgWin)} / ${money(s.avgLoss)}`} sub={`Per trade ${money(s.avg, { sign: true })}`} />
        <Kpi label="Worst run down" value={money(s.maxDrawdown)} sub={`Longest losing run ${s.worstLosingStreak}`} />
        <Kpi label="Average hold" value={duration(s.avgHold)} sub={`Best ${money(s.best, { sign: true })}, worst ${money(s.worst, { sign: true })}`} />
      </div>
      <p className="note">{basisNote(basis)}.</p>
      <Card title="Running profit">
        {curve ? <LineChart series={[{ id: 'c', name: st.name, color: systemColor(st.system_id), points: curve }]} area label="Running profit for this strategy" /> : <div className="empty">No trades in this period.</div>}
      </Card>
      {curve && (
        <div className="grid-2">
          <Card title="Each day"><BarChart points={days} label="Profit each trading day" /></Card>
          <Card title="Drop from high point"><LineChart series={[{ id: 'dd', name: 'Drop', color: 'var(--series-8)', points: drawdownSeries(curve) }]} area height={220} label="Drawdown" /></Card>
        </div>
      )}
      <div className="grid-2">
        <Card title="By account">
          <Table rowKey={(r) => r.acc} rows={perAccount} sortKey="net" onRowClick={(r) => go(`/accounts/${encodeURIComponent(r.acc)}`)}
            columns={[
              { key: 'acc', label: 'Account', render: (r) => accById.get(r.acc)?.display || r.acc },
              { key: 'trades', label: 'Trades', num: true, render: (r) => r.s.trades, sort: (r) => r.s.trades },
              { key: 'lots', label: 'Lots on $50k', num: true, render: (r) => lots(r.lots50), sort: (r) => r.lots50, title: 'Average lot size rescaled to a $50,000 account' },
              { key: 'net', label: 'Net', num: true, render: (r) => <Pnl v={r.s.net} />, sort: (r) => r.s.net },
            ]} />
        </Card>
        <Card title="By month">
          <Table rowKey={(r) => r.month} rows={months} sortKey="month"
            columns={[
              { key: 'month', label: 'Month', render: (r) => monthLabel(r.month) },
              { key: 'trades', label: 'Trades', num: true },
              { key: 'won', label: 'Won', num: true, render: (r) => pct(r.wins / r.trades, 0), sort: (r) => r.wins / r.trades },
              { key: 'net', label: 'Net', num: true, render: (r) => <Pnl v={r.net} /> },
            ]} />
        </Card>
      </div>
      <Card title="Trades" right={<a className="link" href={href('/trades', { strategy: id })}>Open in Trades</a>}>
        <Table rowKey={(t) => `${t.account_id}:${t.position_id}`} rows={trades} sortKey="close" pageSize={20}
          columns={[
            { key: 'close', label: 'Closed', render: (t) => dateTime(t.close_time), sort: (t) => t.close_time },
            { key: 'account', label: 'Account', render: (t) => accById.get(t.account_id)?.display || t.account_id },
            { key: 'side', label: 'Side' },
            { key: 'hold', label: 'Held', num: true, render: (t) => duration(t.hold_seconds), sort: (t) => t.hold_seconds },
            { key: 'net', label: basis === '50k' ? 'Net on $50k' : 'Net', num: true, render: (t) => <Pnl v={value(t, basis)} />, sort: (t) => value(t, basis) },
          ]} />
      </Card>
      {!st.placeholder && <StrategySettings st={st} onSaved={reload} />}
    </div>
  );
}

function StrategySettings({ st, onSaved }) {
  const [name, setName] = useState(st.name || '');
  const [status, setStatus] = useState(st.status || 'active');
  const [notes, setNotes] = useState(st.notes || '');
  const [msg, setMsg] = useState('');
  const live = DATA_MODE === 'live';
  const save = async (e) => {
    e.preventDefault();
    setMsg('Saving…');
    try { await saveStrategy(st.id, { name, status, notes: notes || null }); setMsg('Saved.'); onSaved(); }
    catch (err) { setMsg(`Couldn't save: ${err.message}`); }
  };
  return (
    <Card title="Your notes for this strategy">
      <form className="form" onSubmit={save}>
        <label>Name<input value={name} onChange={(e) => setName(e.target.value)} disabled={!live} /></label>
        <label>Status<select value={status} onChange={(e) => setStatus(e.target.value)} disabled={!live}>{['active', 'shadow', 'paused', 'retired'].map((k) => <option key={k}>{k}</option>)}</select></label>
        <label className="wide">Notes<textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} disabled={!live} /></label>
        <button type="submit" disabled={!live}>Save</button>
        <span className="muted small">{live ? msg : 'Notes save once the app is connected to your live data.'}</span>
      </form>
      <p className="muted small">Status here is only a label in this app. It doesn't switch the strategy on or off; that stays in Aztec Control and the Neuralith dashboard.</p>
    </Card>
  );
}
