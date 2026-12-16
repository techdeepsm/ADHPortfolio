// Home: the whole portfolio at a glance.
import { useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useView } from '../../lib/useView.js';
import { filterTrades } from '../../lib/filters.js';
import { summarize, cumulativeSeries, value } from '../../lib/stats.js';
import { isRealMoney, PERIODS, PERIOD_NAMES } from '../../lib/derive.js';
import { healthSummary } from '../../lib/health.js';
import { money, pct, tradeDay, toneOf, pf, time } from '../../lib/format.js';
import { radius, space, systemColor, toneColor, SYSTEM_NAMES, useTheme } from '../../ui/theme.js';
import { Card, Chips, IconButton, Pnl, PnlPill, SampleBanner, Screen, LiveBadge, SectionHeader, StatGrid, T, Empty, Status } from '../../ui/kit.js';
import { AreaChart } from '../../ui/charts.js';
import { ListCard, PositionRow, TradeRow } from '../../ui/rows.js';
import { Divider } from '../../ui/kit.js';
import { Logo } from '../../ui/Logo.js';

function greeting() {
  const h = (new Date().getUTCHours() + 5.5) % 24;
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export default function Home() {
  const c = useTheme();
  const router = useRouter();
  const v = useView();
  const { model, basis, period, system, range, settings, accById } = v;

  const d = useMemo(() => {
    const sysF = { system };
    const trades = filterTrades(model.trades, { ...sysF, from: range.from, to: range.to });
    const today = tradeDay(new Date());
    const todayTrades = filterTrades(model.trades, { ...sysF, from: today, to: today });
    const accounts = model.accounts.filter((a) => !a.hidden);
    const real = accounts.filter(isRealMoney);
    const positions = model.positions.filter((p) => (system === 'all' || p.system_id === system) && accounts.some((a) => a.id === p.account_id));
    const floating = positions.reduce((s, p) => s + (p.profit || 0) + (p.swap || 0), 0);
    const systems = model.systems.filter((x) => x.id !== 'other' || model.trades.some((t) => t.system_id === 'other'));
    const shown = systems.filter((x) => system === 'all' || x.id === system);
    const cum = cumulativeSeries(trades, basis, (t) => t.system_id, range.from, range.to);
    const tot = cumulativeSeries(trades, basis, () => 'total', range.from, range.to).series.get('total');
    let series = shown.filter((x) => cum.series.has(x.id)).map((x) => ({ id: x.id, name: x.name, color: systemColor(c, x.id), points: cum.series.get(x.id) }));
    if (series.length > 1 && tot) series = [...series, { id: 'total', name: 'All systems', color: c.total, points: tot, strong: true }];
    const perSystem = shown.map((x) => {
      const ts = trades.filter((t) => t.system_id === x.id);
      const tt = todayTrades.filter((t) => t.system_id === x.id);
      return { ...x, sum: summarize(ts, basis), today: tt.reduce((s, t) => s + value(t, basis), 0) };
    });
    return {
      sum: summarize(trades, basis), sumToday: summarize(todayTrades, basis), trades,
      equity: real.reduce((s, a) => s + (a.equity || 0), 0), realCount: real.length,
      positions, floating, series, perSystem, health: healthSummary(model),
      recent: [...filterTrades(model.trades, sysF)].reverse().slice(0, 6),
    };
  }, [model, basis, system, range, c]);

  const sysOptions = [{ value: 'all', label: 'All systems' }, ...model.systems.filter((x) => x.id !== 'other').map((x) => ({ value: x.id, label: x.name, color: systemColor(c, x.id) }))];
  const basisNote = basis === '50k' ? 'on a $50,000 account' : 'in account dollars';
  const netPct = basis === '50k' ? d.sum.net / 50000 : null;

  return (
    <Screen
      subtitle={`${greeting()}`}
      title="Portfolio"
      refreshing={v.loading}
      onRefresh={v.reload}
      right={(
        <View style={{ flexDirection: 'row' }}>
          <IconButton name="pulse" label="System health" badge={d.health.problems || null} onPress={() => router.push('/system')} />
          <IconButton name="settings-outline" label="Settings" onPress={() => router.push('/settings')} />
        </View>
      )}
    >
      {v.mode === 'sample' ? <SampleBanner onPress={() => router.push('/connect')} /> : null}

      <LiveBadge mode={v.mode} info={v.liveInfo} />
      <Chips options={sysOptions} value={system} onChange={(x) => settings.update({ system: x })} style={{ marginBottom: space.m }} />

      <LinearGradient colors={[c.heroA, c.heroB]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={{ borderRadius: radius.xl, padding: space.l, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <T v="caption">Profit, {PERIOD_NAMES[period]}</T>
          <Logo size={26} />
        </View>
        <Pnl value={d.sum.net} v="hero" arrow style={{ marginTop: 6 }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 8, flexWrap: 'wrap' }}>
          {netPct !== null ? <PnlPill value={netPct} percent /> : null}
          <T v="caption">{basisNote} · {d.sum.trades} trades</T>
        </View>
        <View style={{ marginTop: space.l, marginHorizontal: -4 }}>
          {d.series.length ? <AreaChart series={d.series} height={190} /> : <Empty icon="analytics-outline" title="No closed trades in this period" />}
        </View>
        <Chips options={PERIODS} value={period} onChange={(x) => settings.update({ period: x })} style={{ marginTop: space.m }} />
      </LinearGradient>

      <View style={{ flexDirection: 'row', gap: 10, marginTop: space.m }}>
        <Card style={{ flex: 1 }}>
          <T v="caption">Equity, real money</T>
          <T v="num" style={{ fontSize: 19, marginTop: 4 }} numberOfLines={1} adjustsFontSizeToFit>{money(d.equity, { whole: true })}</T>
          <T v="caption" style={{ marginTop: 2, color: c.text3 }}>{d.realCount} account{d.realCount === 1 ? '' : 's'}</T>
        </Card>
        <Card style={{ flex: 1 }}>
          <T v="caption">Today</T>
          <Pnl value={d.sumToday.net} v="num" style={{ marginTop: 4 }} />
          <T v="caption" style={{ marginTop: 2, color: c.text3 }}>{d.sumToday.trades} trades · open <T v="caption" color={toneColor(c, toneOf(d.floating))}>{money(d.floating, { sign: true, whole: true })}</T></T>
        </Card>
      </View>

      <SectionHeader title="Key figures" action="Analytics" onAction={() => router.push('/analytics')} />
      <StatGrid items={[
        { label: 'Win rate', value: pct(d.sum.winRate, 1), sub: `${d.sum.wins} won, ${d.sum.losses} lost` },
        { label: 'Profit factor', value: pf(d.sum.profitFactor), sub: 'won ÷ lost' },
        { label: 'Max drawdown', value: money(d.sum.maxDrawdown, { whole: true }), tone: d.sum.maxDrawdown < 0 ? 'neg' : null, sub: basis === '50k' ? 'on $50k' : 'account $' },
        { label: 'Average trade', value: money(d.sum.avg, { sign: true }), tone: toneOf(d.sum.avg), sub: `best ${money(d.sum.best, { sign: true, whole: true })}` },
      ]} />

      {d.perSystem.length > 1 ? (
        <>
          <SectionHeader title="By system" />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {d.perSystem.map((x) => (
              <Card key={x.id} style={{ flex: 1 }} onPress={() => { settings.update({ system: x.id }); router.push('/strategies'); }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: systemColor(c, x.id), marginRight: 7 }} />
                  <T v="h3">{SYSTEM_NAMES[x.id] || x.name}</T>
                </View>
                <Pnl value={x.sum.net} v="num" style={{ marginTop: 10 }} />
                <T v="caption" style={{ marginTop: 3 }}>{x.sum.trades} trades · {pct(x.sum.winRate, 0)} won</T>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 6 }}>
                  <PnlPill value={x.today} />
                  <T v="caption" style={{ color: c.text3 }}>today</T>
                </View>
              </Card>
            ))}
          </View>
        </>
      ) : null}

      <SectionHeader title={`Open positions${d.positions.length ? ` · ${d.positions.length}` : ''}`} />
      <ListCard>
        {d.positions.length ? d.positions.map((p, i) => (
          <View key={`${p.account_id}:${p.ticket}`}>
            {i ? <Divider inset={62} /> : null}
            <PositionRow p={p} account={accById.get(p.account_id)} />
          </View>
        )) : <Empty icon="moon-outline" title="No open positions" text="Every account is flat right now." />}
      </ListCard>

      <SectionHeader title="Accounts" action="See all" onAction={() => router.push('/accounts')} />
      <ListCard>
        {d.health.accounts.map((a, i) => (
          <View key={a.id}>
            {i ? <Divider inset={16} /> : null}
            <Card pad={false} style={{ borderWidth: 0, borderRadius: 0, paddingHorizontal: space.l, paddingVertical: 13 }} onPress={() => router.push({ pathname: '/account/[id]', params: { id: a.id } })}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <T v="h3" numberOfLines={1}>{a.display}</T>
                  <View style={{ marginTop: 3 }}><Status level={a.level} small /></View>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <T v="num">{money(a.equity, { whole: true })}</T>
                  <Pnl value={(a.floating || 0)} v="caption" />
                </View>
              </View>
            </Card>
          </View>
        ))}
      </ListCard>

      <SectionHeader title="Latest trades" action="All trades" onAction={() => router.push('/trades')} />
      <ListCard>
        {d.recent.length ? d.recent.map((t, i) => (
          <View key={`${t.account_id}:${t.position_id}`}>
            {i ? <Divider inset={62} /> : null}
            <TradeRow t={t} basis={basis} showDate onPress={() => router.push({ pathname: '/trade/[key]', params: { key: `${t.account_id}|${t.position_id}` } })} />
          </View>
        )) : <Empty title="No trades yet" />}
      </ListCard>

      <T v="caption" style={{ textAlign: 'center', marginTop: space.xl, color: c.text3 }}>
        {v.mode === 'live' ? 'Live' : 'Sample data'} · updated {time(model.loadedAt)} · results {basisNote}
      </T>
    </Screen>
  );
}
