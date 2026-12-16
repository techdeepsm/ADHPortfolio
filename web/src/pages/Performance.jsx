import { useMemo } from 'react';
import { useApp } from '../lib/AppState.jsx';
import { filterTrades, periodRange } from '../lib/filters.js';
import { summarize, cumulativeSeries, byDay, drawdownSeries, value } from '../lib/stats.js';
import { money, pct, num, monthLabel, toneOf, TZ } from '../lib/format.js';
import { systemColor, TOTAL_COLOR } from '../lib/colors.js';
import LineChart from '../components/LineChart.jsx';
import BarChart from '../components/BarChart.jsx';
import Table from '../components/Table.jsx';
import { Card, Kpi, Pnl, SystemTag } from '../components/ui.jsx';
import { PeriodBar, SystemFilter, basisNote } from './common.jsx';

const hourFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false });

export default function Performance() {
  const { model, basis, period, system } = useApp();
  const range = periodRange(period, model);
  const trades = useMemo(() => filterTrades(model.trades, { system, from: range.from, to: range.to }), [model, system, range.from, range.to]);
  const s = summarize(trades, basis);

  const systems = model.systems.filter((x) => (system === 'all' || x.id === system) && trades.some((t) => t.system_id === x.id));
  const lines = useMemo(() => {
    const { series } = cumulativeSeries(trades, basis, (t) => t.system_id, range.from, range.to);
    const out = systems.map((x) => ({ id: x.id, name: x.name, color: systemColor(x.id), points: series.get(x.id) }));
    const tot = cumulativeSeries(trades, basis, () => 't', range.from, range.to).series.get('t');
    if (out.length > 1 && tot) out.push({ id: 'total', name: 'All systems', color: TOTAL_COLOR, points: tot, strong: true });
    return { out, tot };
  }, [trades, basis, range.from, range.to, systems]);

  const daily = useMemo(() => [...byDay(trades, basis).values()].sort((a, b) => (a.day < b.day ? -1 : 1))
    .map((d) => ({ x: d.day, y: d.net, detail: `${d.trades} trades, ${d.wins} won` })), [trades, basis]);
  const dayStats = useMemo(() => {
    const v = daily.map((d) => d.y);
    return { up: v.filter((x) => x > 0).length, down: v.filter((x) => x < 0).length, best: Math.max(...v, 0), worst: Math.min(...v, 0) };
  }, [daily]);

  const hours = useMemo(() => {
    const m = new Map();
    for (const t of trades) {
      const h = hourFmt.format(t.open_time || t.close_time);
      const r = m.get(h) || { x: h, y: 0, n: 0, w: 0 };
      const v = value(t, basis); r.y += v; r.n++; if (v > 0) r.w++;
      m.set(h, r);
    }
    return [...m.values()].sort((a, b) => (a.x < b.x ? -1 : 1)).map((r) => ({ x: r.x, y: r.y, detail: `${r.n} trades opened, ${r.w} won` }));
  }, [trades, basis]);

  // Strategy × month grid (last 6 months in range)
  const grid = useMemo(() => {
    const months = [...new Set(trades.map((t) => t.day.slice(0, 7)))].sort().slice(-6);
    const m = new Map();
    for (const t of trades) {
      const k = t.day.slice(0, 7);
      if (!months.includes(k)) continue;
      if (!m.has(t.strategy_id)) m.set(t.strategy_id, { id: t.strategy_id, name: t.strategy_name, system_id: t.system_id, cells: {}, total: 0 });
      const r = m.get(t.strategy_id);
      const v = value(t, basis);
      r.cells[k] = (r.cells[k] || 0) + v; r.total += v;
    }
    return { months, rows: [...m.values()] };
  }, [trades, basis]);

  return (
    <div className="page">
      <PeriodBar range={range} extra={<SystemFilter />} />
      <div className="kpis">
        <Kpi label="Net" value={money(s.net, { sign: true })} tone={toneOf(s.net)} sub={`${s.trades} trades`} />
        <Kpi label="Won" value={pct(s.winRate, 0)} sub={`Profit factor ${s.profitFactor === Infinity ? '∞' : num(s.profitFactor)}`} />
        <Kpi label="Worst run down" value={money(s.maxDrawdown)} sub={basis === '50k' ? `${pct(s.maxDrawdown / 50000, 1)} of $50k` : 'account dollars'} />
        <Kpi label="Up days / down days" value={`${dayStats.up} / ${dayStats.down}`} sub={`Best ${money(dayStats.best, { sign: true })}, worst ${money(dayStats.worst, { sign: true })}`} />
      </div>
      <p className="note">{basisNote(basis)}. Days run from 17:00 New York, the same as Aztec Control and the Neuralith dashboard.</p>
      <Card title="Running profit"><LineChart series={lines.out} label="Running profit by system" /></Card>
      <div className="grid-2">
        <Card title="Each day"><BarChart points={daily} label="Profit each trading day" /></Card>
        <Card title="Drop from high point">
          {lines.tot ? <LineChart series={[{ id: 'dd', name: 'Drop', color: 'var(--series-8)', points: drawdownSeries(lines.tot) }]} area height={220} label="Drawdown" /> : <div className="empty">No trades in this period.</div>}
        </Card>
      </div>
      <Card title="By hour the trade opened (India time)">
        <BarChart points={hours} xLabel={(h) => `${h}:00`} label="Profit by hour of entry" />
      </Card>
      <Card title="Strategies by month">
        <Table rowKey={(r) => r.id} rows={grid.rows} sortKey="total"
          columns={[
            { key: 'name', label: 'Strategy', render: (r) => <SystemTag id={r.system_id} name={r.name} /> },
            ...grid.months.map((mo) => ({ key: mo, label: monthLabel(mo), num: true, render: (r) => (r.cells[mo] === undefined ? <span className="muted">–</span> : <Pnl v={r.cells[mo]} whole />), sort: (r) => r.cells[mo] ?? null })),
            { key: 'total', label: 'Total', num: true, render: (r) => <Pnl v={r.total} whole /> },
          ]} />
      </Card>
    </div>
  );
}
