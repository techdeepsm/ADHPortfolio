// Deeper performance: curves, drawdown, daily results, calendar, hours and rankings.
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useView } from '../../lib/useView.js';
import { filterTrades } from '../../lib/filters.js';
import { summarize, cumulativeSeries, drawdownSeries, byDay, value, dayRange } from '../../lib/stats.js';
import { PERIODS, PERIOD_NAMES } from '../../lib/derive.js';
import { dayLabel, duration, istHour, money, monthLabel, pct, pf, tradeDay } from '../../lib/format.js';
import { space, systemColor, useTheme } from '../../ui/theme.js';
import { Card, Chips, Empty, Pnl, SampleBanner, Screen, SectionHeader, Segmented, StatGrid, T, tap } from '../../ui/kit.js';
import { AreaChart, Bars, MonthCalendar, SplitBars } from '../../ui/charts.js';

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function Analytics() {
  const c = useTheme();
  const router = useRouter();
  const v = useView();
  const { model, basis, range, system, period, settings } = v;
  const [split, setSplit] = useState('hour');
  const [month, setMonth] = useState(tradeDay(new Date()).slice(0, 7));

  const d = useMemo(() => {
    const trades = filterTrades(model.trades, { system, from: range.from, to: range.to });
    const sum = summarize(trades, basis);
    const tot = cumulativeSeries(trades, basis, () => 't', range.from, range.to).series.get('t') || [];
    const cum = cumulativeSeries(trades, basis, (t) => t.system_id, range.from, range.to);
    const systems = model.systems.filter((x) => (system === 'all' || x.id === system) && cum.series.has(x.id));
    let series = systems.map((x) => ({ id: x.id, name: x.name, color: systemColor(c, x.id), points: cum.series.get(x.id) }));
    if (series.length > 1) series = [...series, { id: 'total', name: 'All systems', color: c.total, points: tot, strong: true }];
    const days = byDay(trades, basis);
    const daily = dayRange(range.from, range.to).slice(-60).map((k) => {
      const r = days.get(k);
      return { key: k, label: dayLabel(k), value: r ? r.net : 0, sub: r ? `${r.trades} trades · ${pct(r.wins / r.trades, 0)} won` : 'No trades' };
    });
    const tradingDays = [...days.values()];
    const greenDays = tradingDays.filter((x) => x.net > 0).length;
    const hours = Array.from({ length: 24 }, (_, h) => ({ key: `h${h}`, label: `${String(h).padStart(2, '0')}:00`, value: 0, n: 0 }));
    const wds = [1, 2, 3, 4, 5].map((w) => ({ key: `w${w}`, label: WD[w], value: 0, n: 0 }));
    for (const t of trades) {
      const vv = value(t, basis);
      const h = hours[istHour(t.open_time || t.close_time)]; h.value += vv; h.n++;
      const wd = new Date(`${t.day}T00:00:00Z`).getUTCDay();
      if (wd >= 1 && wd <= 5) { wds[wd - 1].value += vv; wds[wd - 1].n++; }
    }
    const strat = new Map();
    for (const t of trades) {
      const r = strat.get(t.strategy_id) || { id: t.strategy_id, label: t.strategy_name, color: systemColor(c, t.system_id), value: 0 };
      r.value += value(t, basis); strat.set(t.strategy_id, r);
    }
    const sym = new Map();
    for (const t of trades) {
      const r = sym.get(t.symbol) || { id: t.symbol, label: t.symbol, color: systemColor(c, t.system_id), value: 0 };
      r.value += value(t, basis); sym.set(t.symbol, r);
    }
    const allDays = byDay(filterTrades(model.trades, { system }), basis);
    return {
      trades, sum, series, dd: drawdownSeries(tot), daily, greenDays, tradingDays: tradingDays.length,
      bestDay: tradingDays.reduce((b, x) => (!b || x.net > b.net ? x : b), null),
      worstDay: tradingDays.reduce((b, x) => (!b || x.net < b.net ? x : b), null),
      hours: hours.filter((h) => h.n).map((h) => ({ ...h, sub: `${h.n} trades opened` })),
      wds: wds.map((w) => ({ ...w, sub: `${w.n} trades` })),
      strat: [...strat.values()].sort((a, b) => b.value - a.value),
      sym: [...sym.values()].sort((a, b) => b.value - a.value),
      allDays,
    };
  }, [model, basis, range, system, c]);

  const sysOptions = [{ value: 'all', label: 'All systems' }, ...model.systems.filter((x) => x.id !== 'other').map((x) => ({ value: x.id, label: x.name, color: systemColor(c, x.id) }))];
  const s = d.sum;
  const expectancy = s.trades ? s.net / s.trades : null;
  const shiftMonth = (n) => {
    const [y, m] = month.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1 + n, 1));
    setMonth(dt.toISOString().slice(0, 7));
  };
  const monthNet = [...d.allDays.values()].filter((x) => x.day.startsWith(month)).reduce((a, x) => a + x.net, 0);

  return (
    <Screen title="Analytics" subtitle={`${PERIOD_NAMES[period]} · ${basis === '50k' ? 'on $50k' : 'account $'}`} refreshing={v.loading} onRefresh={v.reload}>
      {v.mode === 'sample' ? <SampleBanner onPress={() => router.push('/connect')} /> : null}
      <Chips options={PERIODS} value={period} onChange={(x) => settings.update({ period: x })} />
      <Chips options={sysOptions} value={system} onChange={(x) => settings.update({ system: x })} style={{ marginTop: space.s }} />

      <Card style={{ marginTop: space.l }}>
        <T v="caption">Net profit</T>
        <Pnl value={s.net} v="hero" arrow style={{ marginTop: 4 }} />
        <T v="caption" style={{ marginTop: 4, marginBottom: space.m }}>{s.trades} trades over {d.tradingDays} trading days · {d.greenDays} green days</T>
        {d.series.length ? <AreaChart series={d.series} height={200} /> : <Empty title="No trades in this period" />}
      </Card>

      <SectionHeader title="Figures" />
      <StatGrid cols={2} items={[
        { label: 'Win rate', value: pct(s.winRate, 1), sub: `${s.wins} won · ${s.losses} lost` },
        { label: 'Profit factor', value: pf(s.profitFactor) },
        { label: 'Expectancy', value: money(expectancy, { sign: true }), tone: expectancy > 0 ? 'pos' : expectancy < 0 ? 'neg' : null, sub: 'per trade' },
        { label: 'Win ÷ loss size', value: s.avgWin && s.avgLoss ? (s.avgWin / -s.avgLoss).toFixed(2) : '–', sub: 'average win against average loss' },
        { label: 'Average win', value: money(s.avgWin, { sign: true }), tone: 'pos' },
        { label: 'Average loss', value: money(s.avgLoss, { sign: true }), tone: s.avgLoss ? 'neg' : null },
        { label: 'Best day', value: d.bestDay ? money(d.bestDay.net, { sign: true }) : '–', tone: 'pos', sub: d.bestDay ? dayLabel(d.bestDay.day) : '' },
        { label: 'Worst day', value: d.worstDay ? money(d.worstDay.net, { sign: true }) : '–', tone: d.worstDay?.net < 0 ? 'neg' : null, sub: d.worstDay ? dayLabel(d.worstDay.day) : '' },
        { label: 'Max drawdown', value: money(s.maxDrawdown), tone: s.maxDrawdown < 0 ? 'neg' : null, sub: basis === '50k' ? `${pct(s.maxDrawdown / 50000, 2)} of $50k` : '' },
        { label: 'Losing streak', value: `${s.worstLosingStreak} in a row` },
        { label: 'Average hold', value: duration(s.avgHold) },
        { label: 'Green days', value: d.tradingDays ? pct(d.greenDays / d.tradingDays, 0) : '–', sub: `${d.greenDays} of ${d.tradingDays}` },
      ]} />

      {d.dd.length > 1 ? (
        <>
          <SectionHeader title="Drawdown" />
          <Card><AreaChart series={[{ id: 'dd', name: 'Drawdown', color: c.neg, points: d.dd }]} height={130} zeroLine={false} /></Card>
        </>
      ) : null}

      <SectionHeader title="Daily results" />
      <Card>
        <T v="caption" style={{ marginBottom: space.s }}>Touch and slide to read each day{d.daily.length >= 60 ? ' (last 60 trading days)' : ''}</T>
        <Bars data={d.daily} tipTitle={(x) => dayLabel(x.key, { weekday: true })} />
      </Card>

      <SectionHeader title="Calendar" />
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.m }}>
          <Pressable onPress={() => { tap(); shiftMonth(-1); }} hitSlop={10}><Ionicons name="chevron-back" size={20} color={c.text} /></Pressable>
          <View style={{ alignItems: 'center' }}>
            <T v="h3">{monthLabel(month)}</T>
            <Pnl value={monthNet} v="caption" />
          </View>
          <Pressable onPress={() => { tap(); shiftMonth(1); }} hitSlop={10}><Ionicons name="chevron-forward" size={20} color={c.text} /></Pressable>
        </View>
        <MonthCalendar month={month} days={d.allDays} onDay={(k) => router.push({ pathname: '/day/[key]', params: { key: k } })} />
      </Card>

      <SectionHeader title="When it works" />
      <Card>
        <Segmented options={[{ value: 'hour', label: 'Hour opened (IST)' }, { value: 'wd', label: 'Weekday' }]} value={split} onChange={setSplit} />
        <View style={{ height: space.m }} />
        {split === 'hour' ? (d.hours.length ? <Bars data={d.hours} height={160} /> : <Empty title="No trades" />) : <Bars data={d.wds} height={160} />}
      </Card>

      <SectionHeader title="Strategies ranked" />
      <Card>{d.strat.length ? <SplitBars items={d.strat} /> : <Empty title="No trades" />}</Card>

      {d.sym.length > 1 ? (<><SectionHeader title="By symbol" /><Card><SplitBars items={d.sym} /></Card></>) : null}
    </Screen>
  );
}
