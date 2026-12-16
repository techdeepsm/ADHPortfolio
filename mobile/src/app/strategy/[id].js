// One strategy: curve, all its figures, live vs backtest, months and trades.
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useView } from '../../lib/useView.js';
import { strategyStats, PERIODS } from '../../lib/derive.js';
import { byMonth, drawdownSeries } from '../../lib/stats.js';
import { duration, money, monthLabel, pct, pf, lots } from '../../lib/format.js';
import { space, systemColor, useTheme } from '../../ui/theme.js';
import { Button, Card, Chips, Divider, Empty, Pnl, Screen, SectionHeader, Segmented, StatGrid, SystemBadge, T, Tag } from '../../ui/kit.js';
import { AreaChart, Bars } from '../../ui/charts.js';
import { ListCard, TradeRow } from '../../ui/rows.js';
import { Field } from '../../ui/SignIn.js';

export default function StrategyScreen() {
  const c = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const v = useView();
  const { model, basis, range, period, settings, accById } = v;
  const s = model.strategies.find((x) => x.id === id);
  const st = useMemo(() => (s ? strategyStats(model, s, basis, range) : null), [model, s, basis, range]);
  const months = useMemo(() => (st ? [...byMonth(st.all, basis).values()].sort((a, b) => a.month.localeCompare(b.month)).slice(-12) : []), [st, basis]);
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(s?.name || '');
  const [status, setStatus] = useState(s?.status || 'active');
  const [notes, setNotes] = useState(s?.notes || '');
  const [err, setErr] = useState(null);

  if (!s) return <Screen header={false}><Empty title="Strategy not found" /></Screen>;
  const m = st.sum;
  const col = systemColor(c, s.system_id);
  const bt = s.backtest ? { ...s.backtest, profit_factor: s.backtest.profit_factor ?? s.backtest.pf } : null;
  const avgLots = st.trades.length ? st.trades.reduce((t, x) => t + ((basis === '50k' ? x.lots_50k : x.volume) || 0), 0) / st.trades.length : null;

  const save = async () => {
    setErr(null);
    try { await v.saveStrategy(s.id, { name, status, notes: notes || null }); setEdit(false); } catch (e) { setErr(e.message); }
  };

  return (
    <Screen header={false} refreshing={v.loading} onRefresh={v.reload}>
      <Stack.Screen options={{ title: s.name }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <SystemBadge id={s.system_id} />
        {s.status ? <Tag text={s.status} tone={s.status === 'active' ? 'pos' : s.status === 'shadow' ? 'warn' : 'neg'} /> : null}
      </View>
      <T v="caption" style={{ marginTop: 6 }}>{s.symbol || ''}{s.magic ? ` · magic ${s.magic}` : ''}{s.key ? ` · ${s.key}` : ''}</T>

      <Card style={{ marginTop: space.l }}>
        <T v="caption">Profit</T>
        <Pnl value={m.net} v="hero" arrow style={{ marginTop: 4 }} />
        <T v="caption" style={{ marginTop: 4, marginBottom: space.m }}>{m.trades} trades · {pct(m.winRate, 1)} won{basis === '50k' ? ' · on $50k' : ''}</T>
        {st.curve.length ? <AreaChart series={[{ id: 's', name: s.name, color: col, points: st.curve }]} height={180} /> : <Empty title="No trades in this period" />}
        <Chips options={PERIODS} value={period} onChange={(x) => settings.update({ period: x })} style={{ marginTop: space.m }} />
      </Card>

      {st.curve.length > 1 ? (
        <>
          <SectionHeader title="Drawdown" />
          <Card>
            <T v="caption" style={{ marginBottom: space.s }}>Distance below the best point so far. Deepest: <T v="caption" color={c.neg}>{money(m.maxDrawdown)}</T></T>
            <AreaChart series={[{ id: 'dd', name: 'Drawdown', color: c.neg, points: drawdownSeries(st.curve) }]} height={120} zeroLine={false} />
          </Card>
        </>
      ) : null}

      <SectionHeader title="Figures" />
      <StatGrid items={[
        { label: 'Win rate', value: pct(m.winRate, 1), sub: `${m.wins} won · ${m.losses} lost` },
        { label: 'Profit factor', value: pf(m.profitFactor) },
        { label: 'Average win', value: money(m.avgWin, { sign: true }), tone: 'pos' },
        { label: 'Average loss', value: money(m.avgLoss, { sign: true }), tone: m.avgLoss ? 'neg' : null },
        { label: 'Best trade', value: money(m.best, { sign: true }), tone: 'pos' },
        { label: 'Worst trade', value: money(m.worst, { sign: true }), tone: m.worst < 0 ? 'neg' : null },
        { label: 'Losing streak', value: `${m.worstLosingStreak} in a row` },
        { label: 'Average hold', value: duration(m.avgHold) },
        { label: 'Average lot size', value: lots(avgLots), sub: basis === '50k' ? 'scaled to $50k' : 'as traded' },
        { label: 'Max drawdown', value: money(m.maxDrawdown, { whole: true }), tone: m.maxDrawdown < 0 ? 'neg' : null },
      ]} />

      {bt && (bt.win_rate != null || bt.profit_factor != null) ? (
        <>
          <SectionHeader title="Live against backtest" />
          <Card>
            {[['Win rate', pct(m.winRate, 1), pct(bt.win_rate, 1)], ['Profit factor', pf(m.profitFactor), pf(bt.profit_factor)]].map(([l, live, test], i) => (
              <View key={l}>
                {i ? <Divider /> : null}
                <View style={{ flexDirection: 'row', paddingVertical: 10 }}>
                  <T v="body" style={{ flex: 1 }}>{l}</T>
                  <View style={{ width: 80, alignItems: 'flex-end' }}><T v="caption" style={{ color: c.text3 }}>Live</T><T v="num">{live}</T></View>
                  <View style={{ width: 80, alignItems: 'flex-end' }}><T v="caption" style={{ color: c.text3 }}>Backtest</T><T v="num" color={c.text2}>{test}</T></View>
                </View>
              </View>
            ))}
            {bt.period ? <T v="caption" style={{ color: c.text3, marginTop: 4 }}>Backtest period: {bt.period}</T> : null}
          </Card>
        </>
      ) : null}

      {months.length ? (
        <>
          <SectionHeader title="By month" />
          <Card>
            <Bars data={months.map((x) => ({ key: x.month, label: monthLabel(x.month, { short: true }), value: x.net, sub: `${x.trades} trades · ${pct(x.trades ? x.wins / x.trades : null, 0)} won` }))} tipTitle={(d) => monthLabel(d.key)} height={150} />
          </Card>
        </>
      ) : null}

      {st.accounts.length ? (
        <>
          <SectionHeader title="Runs on" />
          <ListCard>
            {st.accounts.map((aid, i) => {
              const a = accById.get(aid);
              return (
                <View key={aid}>
                  {i ? <Divider inset={16} /> : null}
                  <Card pad={false} style={{ borderWidth: 0, borderRadius: 0, paddingHorizontal: space.l, paddingVertical: 12 }} onPress={() => router.push({ pathname: '/account/[id]', params: { id: aid } })}>
                    <T v="h3">{a?.display || aid}</T>
                    <T v="caption" style={{ marginTop: 2 }}>{a?.broker || a?.server || ''}</T>
                  </Card>
                </View>
              );
            })}
          </ListCard>
        </>
      ) : null}

      <SectionHeader title="Trades" />
      <ListCard>
        {st.trades.length ? [...st.trades].reverse().slice(0, 25).map((t, i) => (
          <View key={`${t.account_id}:${t.position_id}`}>{i ? <Divider inset={62} /> : null}<TradeRow t={t} basis={basis} showDate onPress={() => router.push({ pathname: '/trade/[key]', params: { key: `${t.account_id}|${t.position_id}` } })} /></View>
        )) : <Empty title="No trades in this period" />}
      </ListCard>

      {v.mode === 'live' && !s.placeholder ? (
        <>
          <SectionHeader title="Notes and status" />
          <Card>
            {edit ? (
              <>
                <Field label="Name" value={name} onChangeText={setName} />
                <T v="caption" style={{ marginBottom: 6 }}>Status</T>
                <Segmented options={[{ value: 'active', label: 'Active' }, { value: 'shadow', label: 'Shadow' }, { value: 'paused', label: 'Paused' }, { value: 'retired', label: 'Retired' }]} value={status} onChange={setStatus} />
                <View style={{ height: space.m }} />
                <Field label="Notes" value={notes} onChangeText={setNotes} placeholder="Anything to remember about this strategy" />
                {err ? <T v="sub" color={c.neg}>{err}</T> : null}
                <Button title="Save" icon="checkmark" onPress={save} style={{ marginTop: space.s }} />
                <Button title="Cancel" kind="secondary" onPress={() => setEdit(false)} style={{ marginTop: space.s }} />
              </>
            ) : (
              <>
                {s.notes ? <T v="body" style={{ marginBottom: space.m }}>{s.notes}</T> : <T v="sub" style={{ marginBottom: space.m }}>No notes yet.</T>}
                <Button title="Edit name, status or notes" kind="secondary" icon="create-outline" onPress={() => setEdit(true)} />
              </>
            )}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
