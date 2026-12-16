import { useMemo } from 'react';
import { useApp } from '../lib/AppState.jsx';
import { filterTrades, periodRange, visibleAccounts } from '../lib/filters.js';
import { summarize, cumulativeSeries, value } from '../lib/stats.js';
import { money, pct, num, dateTime, duration, tradeDay, toneOf } from '../lib/format.js';
import { systemColor, TOTAL_COLOR } from '../lib/colors.js';
import { healthSummary } from '../lib/health.js';
import { href } from '../lib/router.js';
import LineChart from '../components/LineChart.jsx';
import Table from '../components/Table.jsx';
import { Card, Kpi, Pnl, SystemTag, Status } from '../components/ui.jsx';
import { PeriodBar, basisNote } from './common.jsx';

export default function Overview() {
  const { model, basis, system, period } = useApp();
  const range = periodRange(period, model);
  const today = tradeDay(new Date());
  const sys = system;

  const trades = useMemo(() => filterTrades(model.trades, { system: sys, from: range.from, to: range.to }), [model, sys, range.from, range.to]);
  const todayTrades = useMemo(() => filterTrades(model.trades, { system: sys, from: today, to: today }), [model, sys, today]);
  const s = summarize(trades, basis);
  const sToday = summarize(todayTrades, basis);
  const accounts = visibleAccounts(model);
  const positions = model.positions.filter((p) => sys === 'all' || p.system_id === sys)
    .filter((p) => accounts.some((a) => a.id === p.account_id));
  const floating = positions.reduce((t, p) => t + (p.profit || 0) + (p.swap || 0), 0);
  const realMoney = accounts.filter((a) => a.kind !== 'demo' && a.kind !== 'paper' && a.kind !== 'contest');
  const equity = realMoney.reduce((t, a) => t + (a.equity || 0), 0);
  const health = healthSummary(model);
  const accById = new Map(model.accounts.map((a) => [a.id, a]));

  const systems = model.systems.filter((x) => (sys === 'all' || x.id === sys) && (x.id !== 'other' || model.trades.some((t) => t.system_id === 'other')));

  const chart = useMemo(() => {
    const { series } = cumulativeSeries(trades, basis, (t) => t.system_id, range.from, range.to);
    const tot = cumulativeSeries(trades, basis, () => 'total', range.from, range.to).series.get('total');
    const out = systems.filter((x) => series.has(x.id)).map((x) => ({ id: x.id, name: x.name, color: systemColor(x.id), points: series.get(x.id) }));
    if (out.length > 1 && tot) out.push({ id: 'total', name: 'All systems', color: TOTAL_COLOR, points: tot, strong: true });
    return out;
  }, [trades, basis, range.from, range.to, systems]);

  return (
    <div className="page">
      <PeriodBar range={range} />
      <div className="kpis">
        <Kpi label="Today" value={money(sToday.net, { sign: true })} tone={toneOf(sToday.net)} sub={`${sToday.trades} trades`} />
        <Kpi label="This period" value={money(s.net, { sign: true })} tone={toneOf(s.net)} sub={`${s.trades} trades, ${pct(s.winRate, 0)} won`} />
        <Kpi label="Profit factor" value={s.profitFactor === Infinity ? 'No losses' : num(s.profitFactor)} sub={`Worst run down ${money(s.maxDrawdown)}`} />
        <Kpi label="Open trades" value={money(floating, { sign: true })} tone={toneOf(floating)} sub={`${positions.length} open, account dollars`} />
        <Kpi label="Live and prop equity" value={money(equity, { whole: true })} sub={`${realMoney.length} of ${accounts.length} accounts; demo left out`} />
      </div>
      <p className="note">{basisNote(basis)}. Balances and open trades are always in account dollars.</p>

      <Card title="Running profit">
        <LineChart series={chart} label="Running profit by system" />
      </Card>

      <div className="grid-2">
        {systems.map((x) => {
          const st = trades.filter((t) => t.system_id === x.id);
          const sm = summarize(st, basis);
          const td = summarize(todayTrades.filter((t) => t.system_id === x.id), basis);
          const hb = health.heartbeats.filter((h) => h.system_id === x.id);
          const late = hb.filter((h) => h.level !== 'ok').length;
          const open = positions.filter((p) => p.system_id === x.id);
          return (
            <Card key={x.id} title={<SystemTag id={x.id} name={x.name} />} right={x.market && <span className="muted">{x.market}</span>}>
              <dl className="facts">
                <div><dt>Today</dt><dd><Pnl v={td.net} /></dd></div>
                <div><dt>This period</dt><dd><Pnl v={sm.net} /></dd></div>
                <div><dt>Trades</dt><dd>{sm.trades}</dd></div>
                <div><dt>Won</dt><dd>{pct(sm.winRate, 0)}</dd></div>
                <div><dt>Open</dt><dd>{open.length}</dd></div>
                <div><dt>Live status</dt><dd>{hb.length ? <Status level={late ? 'warn' : 'ok'} text={late ? `${late} of ${hb.length} late` : `${hb.length} running`} /> : <span className="muted">No status files</span>}</dd></div>
              </dl>
              <a className="link" href={href('/strategies', { system: x.id })}>See {x.name} strategies</a>
            </Card>
          );
        })}
      </div>

      <Card title={`Open trades (${positions.length})`}>
        <Table rowKey={(p) => `${p.account_id}:${p.ticket}`} rows={positions} sortKey="time" empty="No open trades."
          columns={[
            { key: 'time', label: 'Opened', render: (p) => dateTime(p.time), sort: (p) => p.time },
            { key: 'strategy', label: 'Strategy', render: (p) => <SystemTag id={p.system_id} name={p.strategy_name} />, sort: (p) => p.strategy_name },
            { key: 'account', label: 'Account', render: (p) => accById.get(p.account_id)?.display, sort: (p) => accById.get(p.account_id)?.display },
            { key: 'side', label: 'Side', render: (p) => p.side },
            { key: 'volume', label: 'Lots', num: true, render: (p) => num(p.volume) },
            { key: 'price_open', label: 'Entry', num: true, render: (p) => num(p.price_open) },
            { key: 'price_current', label: 'Now', num: true, render: (p) => num(p.price_current) },
            { key: 'profit', label: 'Open P&L', num: true, render: (p) => <Pnl v={(p.profit || 0) + (p.swap || 0)} />, sort: (p) => (p.profit || 0) + (p.swap || 0) },
            { key: 'age', label: 'For', num: true, render: (p) => duration((Date.now() - p.time) / 1000), sort: (p) => p.time },
          ]} />
      </Card>

      <Card title="Latest closed trades" right={<a className="link" href={href('/trades')}>All trades</a>}>
        <Table rowKey={(t) => `${t.account_id}:${t.position_id}`} rows={trades.slice(-12)} sortKey="close" pageSize={12}
          columns={[
            { key: 'close', label: 'Closed', render: (t) => dateTime(t.close_time), sort: (t) => t.close_time },
            { key: 'strategy', label: 'Strategy', render: (t) => <SystemTag id={t.system_id} name={t.strategy_name} />, sort: (t) => t.strategy_name },
            { key: 'account', label: 'Account', render: (t) => accById.get(t.account_id)?.display || t.account_id },
            { key: 'side', label: 'Side' },
            { key: 'net', label: basis === '50k' ? 'Net on $50k' : 'Net', num: true, render: (t) => <Pnl v={value(t, basis)} />, sort: (t) => value(t, basis) },
          ]} />
      </Card>

      {health.problems > 0 && (
        <p className="note">
          <Status level="warn" text={`${health.problems} items are late or stopped`} /> <a className="link" href={href('/system')}>Check System</a>
        </p>
      )}
    </div>
  );
}
