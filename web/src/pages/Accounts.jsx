import { useMemo, useState } from 'react';
import { useApp } from '../lib/AppState.jsx';
import { filterTrades, periodRange } from '../lib/filters.js';
import { summarize, cumulativeSeries, value, drawdownSeries } from '../lib/stats.js';
import { money, pct, num, dateTime, ago, tradeDay, toneOf, duration } from '../lib/format.js';
import { healthSummary } from '../lib/health.js';
import { href, go } from '../lib/router.js';
import { DATA_MODE } from '../lib/config.js';
import { saveAccount } from '../lib/data/live.js';
import LineChart from '../components/LineChart.jsx';
import Table from '../components/Table.jsx';
import { Card, Kpi, Pnl, SystemTag, Status, Badge } from '../components/ui.jsx';
import { PeriodBar, basisNote } from './common.jsx';

const KINDS = ['live', 'prop', 'demo', 'paper', 'contest', 'unknown'];

export function AccountsList() {
  const { model, basis, period } = useApp();
  const [showHidden, setShowHidden] = useState(false);
  const range = periodRange(period, model);
  const today = tradeDay(new Date());
  const health = healthSummary(model);
  const lvl = new Map(health.accounts.map((a) => [a.id, a.level]));
  const vpsName = new Map(model.vps.map((v) => [v.id, v.name || v.id]));

  const rows = useMemo(() => model.accounts.filter((a) => showHidden || !a.hidden).map((a) => {
    const tr = model.trades.filter((t) => t.account_id === a.id);
    const p = summarize(tr.filter((t) => t.day >= range.from && t.day <= range.to), basis);
    const d = summarize(tr.filter((t) => t.day === today), basis);
    const systems = [...new Set(tr.map((t) => t.system_id))];
    return { ...a, period: p, today: d, systems };
  }), [model, basis, range.from, range.to, today, showHidden]);

  return (
    <div className="page">
      <PeriodBar range={range} extra={
        <label className="check"><input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} /> Show hidden accounts</label>
      } />
      <p className="note">{basisNote(basis)} in the Today and Period columns. Balance and equity are in account dollars.</p>
      <Card>
        <Table rowKey={(a) => a.id} rows={rows} sortKey="equity" onRowClick={(a) => go(`/accounts/${encodeURIComponent(a.id)}`)}
          columns={[
            { key: 'display', label: 'Account', render: (a) => (<div><div className="strong">{a.display}</div><div className="muted small">{a.login} · {a.server}</div></div>) },
            { key: 'kind', label: 'Type', render: (a) => <Badge tone={a.kind === 'live' ? 'live' : a.kind === 'prop' ? 'prop' : 'plain'}>{a.kind}</Badge> },
            { key: 'systems', label: 'Systems', render: (a) => a.systems.map((s) => <SystemTag key={s} id={s} name={model.systems.find((x) => x.id === s)?.name} />), sort: (a) => a.systems.join() },
            { key: 'balance', label: 'Balance', num: true, render: (a) => money(a.balance) },
            { key: 'equity', label: 'Equity', num: true, render: (a) => money(a.equity) },
            { key: 'floating', label: 'Open P&L', num: true, render: (a) => <Pnl v={a.floating} /> },
            { key: 'today', label: 'Today', num: true, render: (a) => <Pnl v={a.today.net} />, sort: (a) => a.today.net },
            { key: 'period', label: 'Period', num: true, render: (a) => <Pnl v={a.period.net} />, sort: (a) => a.period.net },
            { key: 'trades', label: 'Trades', num: true, render: (a) => a.period.trades, sort: (a) => a.period.trades },
            { key: 'vps', label: 'VPS', render: (a) => vpsName.get(a.vps_id) || a.vps_id || '–' },
            { key: 'updated', label: 'Updated', render: (a) => <Status level={lvl.get(a.id) || 'off'} text={ago(a.updated_at)} />, sort: (a) => a.updated_at },
          ]} />
      </Card>
    </div>
  );
}

export function AccountDetail({ id }) {
  const { model, basis, period, reload } = useApp();
  const a = model.accounts.find((x) => x.id === id);
  const range = periodRange(period, model);
  const trades = useMemo(() => filterTrades(model.trades, { account: id, from: range.from, to: range.to }), [model, id, range.from, range.to]);
  const s = summarize(trades, basis);
  const today = summarize(filterTrades(model.trades, { account: id, from: tradeDay(new Date()), to: tradeDay(new Date()) }), basis);
  const series = useMemo(() => cumulativeSeries(trades, basis, () => 'acc', range.from, range.to).series.get('acc'), [trades, basis, range.from, range.to]);
  const byStrategy = useMemo(() => {
    const m = new Map();
    for (const t of trades) {
      if (!m.has(t.strategy_id)) m.set(t.strategy_id, { id: t.strategy_id, name: t.strategy_name, system_id: t.system_id, magic: t.magic, trades: [] });
      m.get(t.strategy_id).trades.push(t);
    }
    return [...m.values()].map((r) => ({ ...r, s: summarize(r.trades, basis) }));
  }, [trades, basis]);
  const positions = model.positions.filter((p) => p.account_id === id);

  if (!a) return <div className="page"><Card><div className="empty">That account isn't in the data. <a className="link" href={href('/accounts')}>Back to accounts</a></div></Card></div>;

  return (
    <div className="page">
      <a className="back" href={href('/accounts')}>← Accounts</a>
      <h1 className="page-title">{a.display} <Badge tone={a.kind === 'live' ? 'live' : a.kind === 'prop' ? 'prop' : 'plain'}>{a.kind}</Badge></h1>
      <p className="muted">{a.login} · {a.server} · {a.broker || 'broker unknown'} · {a.currency || 'USD'}{a.leverage ? ` · 1:${a.leverage}` : ''} · MT5 reports {a.detected_mode || 'unknown'}</p>
      <PeriodBar range={range} />
      <div className="kpis">
        <Kpi label="Balance" value={money(a.balance)} sub="account dollars" />
        <Kpi label="Equity" value={money(a.equity)} sub={`Open P&L ${money(a.floating, { sign: true })}`} />
        <Kpi label="Today" value={money(today.net, { sign: true })} tone={toneOf(today.net)} sub={`${today.trades} trades`} />
        <Kpi label="This period" value={money(s.net, { sign: true })} tone={toneOf(s.net)} sub={`${s.trades} trades, ${pct(s.winRate, 0)} won`} />
        <Kpi label="Worst run down" value={money(s.maxDrawdown)} sub="from the period's high point" />
      </div>
      <p className="note">{basisNote(basis)}.</p>
      <Card title="Running profit">
        {series ? <LineChart series={[{ id: 'acc', name: a.display, color: 'var(--series-1)', points: series }]} area label="Running profit for this account" /> : <div className="empty">No trades in this period.</div>}
      </Card>
      {series && (
        <Card title="Drop from high point">
          <LineChart series={[{ id: 'dd', name: 'Drop', color: 'var(--series-8)', points: drawdownSeries(series) }]} area height={160} label="Drawdown" />
        </Card>
      )}
      <Card title="Strategies on this account">
        <Table rowKey={(r) => r.id} rows={byStrategy} sortKey="net" onRowClick={(r) => go(`/strategies/${encodeURIComponent(r.id)}`)}
          columns={[
            { key: 'name', label: 'Strategy', render: (r) => <SystemTag id={r.system_id} name={r.name} /> },
            { key: 'magic', label: 'Magic', num: true, render: (r) => r.magic ?? '–' },
            { key: 'trades', label: 'Trades', num: true, render: (r) => r.s.trades, sort: (r) => r.s.trades },
            { key: 'win', label: 'Won', num: true, render: (r) => pct(r.s.winRate, 0), sort: (r) => r.s.winRate },
            { key: 'pf', label: 'Profit factor', num: true, render: (r) => (r.s.profitFactor === Infinity ? '∞' : num(r.s.profitFactor)), sort: (r) => r.s.profitFactor },
            { key: 'net', label: 'Net', num: true, render: (r) => <Pnl v={r.s.net} />, sort: (r) => r.s.net },
          ]} />
      </Card>
      <Card title={`Open trades (${positions.length})`}>
        <Table rowKey={(p) => p.ticket} rows={positions} sortKey="time" empty="No open trades."
          columns={[
            { key: 'time', label: 'Opened', render: (p) => dateTime(p.time), sort: (p) => p.time },
            { key: 'strategy', label: 'Strategy', render: (p) => <SystemTag id={p.system_id} name={p.strategy_name} /> },
            { key: 'side', label: 'Side' },
            { key: 'volume', label: 'Lots', num: true, render: (p) => num(p.volume) },
            { key: 'profit', label: 'Open P&L', num: true, render: (p) => <Pnl v={(p.profit || 0) + (p.swap || 0)} /> },
            { key: 'age', label: 'For', num: true, render: (p) => duration((Date.now() - p.time) / 1000), sort: (p) => p.time },
          ]} />
      </Card>
      <Card title="Trades" right={<a className="link" href={href('/trades', { account: id })}>Open in Trades</a>}>
        <Table rowKey={(t) => t.position_id} rows={trades} sortKey="close" pageSize={20}
          columns={[
            { key: 'close', label: 'Closed', render: (t) => dateTime(t.close_time), sort: (t) => t.close_time },
            { key: 'strategy', label: 'Strategy', render: (t) => <SystemTag id={t.system_id} name={t.strategy_name} />, sort: (t) => t.strategy_name },
            { key: 'side', label: 'Side' },
            { key: 'volume', label: 'Lots', num: true, render: (t) => num(t.volume) },
            { key: 'net', label: 'Net', num: true, render: (t) => <Pnl v={t.net} /> },
            { key: 'net50', label: 'Net on $50k', num: true, render: (t) => <Pnl v={t.net_50k} />, sort: (t) => t.net_50k },
          ]} />
      </Card>
      <AccountSettings a={a} onSaved={reload} />
    </div>
  );
}

function AccountSettings({ a, onSaved }) {
  const [label, setLabel] = useState(a.label || '');
  const [kind, setKind] = useState(a.kind || 'unknown');
  const [hidden, setHidden] = useState(!!a.hidden);
  const [msg, setMsg] = useState('');
  const live = DATA_MODE === 'live';
  const save = async (e) => {
    e.preventDefault();
    setMsg('Saving…');
    try { await saveAccount(a.id, { label: label || null, kind, hidden }); setMsg('Saved.'); onSaved(); }
    catch (err) { setMsg(`Couldn't save: ${err.message}`); }
  };
  return (
    <Card title="Your settings for this account">
      <form className="form" onSubmit={save}>
        <label>Name in this app<input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={a.name || a.login} disabled={!live} /></label>
        <label>Type<select value={kind} onChange={(e) => setKind(e.target.value)} disabled={!live}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select></label>
        <label className="check"><input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} disabled={!live} /> Hide this account</label>
        <button type="submit" disabled={!live}>Save</button>
        <span className="muted small">{live ? msg : 'Settings save once the app is connected to your live data.'}</span>
      </form>
      <p className="muted small">These only change how the app shows the account. Nothing here reaches MT5, the EAs or the panels.</p>
    </Card>
  );
}
