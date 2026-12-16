// One trading day: total, by system and every trade.
import { useMemo } from 'react';
import { View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useView } from '../../lib/useView.js';
import { filterTrades } from '../../lib/filters.js';
import { summarize, value } from '../../lib/stats.js';
import { dayLabel, pct, pf } from '../../lib/format.js';
import { space, systemColor, useTheme, SYSTEM_NAMES } from '../../ui/theme.js';
import { Card, Divider, Empty, Pnl, Screen, SectionHeader, StatGrid, T } from '../../ui/kit.js';
import { SplitBars } from '../../ui/charts.js';
import { ListCard, TradeRow } from '../../ui/rows.js';

export default function DayScreen() {
  const c = useTheme();
  const router = useRouter();
  const { key } = useLocalSearchParams();
  const v = useView();
  const { model, basis, system } = v;
  const trades = useMemo(() => filterTrades(model.trades, { system, from: key, to: key }), [model, system, key]);
  const s = summarize(trades, basis);
  const bySys = model.systems.map((x) => ({ id: x.id, label: SYSTEM_NAMES[x.id] || x.name, color: systemColor(c, x.id), value: trades.filter((t) => t.system_id === x.id).reduce((a, t) => a + value(t, basis), 0), n: trades.filter((t) => t.system_id === x.id).length })).filter((x) => x.n);
  return (
    <Screen header={false}>
      <Stack.Screen options={{ title: dayLabel(String(key), { weekday: true }) }} />
      <Card>
        <T v="caption">{dayLabel(String(key), { weekday: true, year: true })}</T>
        <Pnl value={s.net} v="hero" arrow style={{ marginTop: 4 }} />
        <T v="caption" style={{ marginTop: 4 }}>{s.trades} trades{basis === '50k' ? ' · on $50k' : ''}</T>
      </Card>
      <View style={{ height: space.m }} />
      <StatGrid items={[{ label: 'Win rate', value: pct(s.winRate, 0) }, { label: 'Profit factor', value: pf(s.profitFactor) }]} />
      {bySys.length > 1 ? (<><SectionHeader title="By system" /><Card><SplitBars items={bySys} /></Card></>) : null}
      <SectionHeader title="Trades" />
      <ListCard>
        {trades.length ? [...trades].reverse().map((t, i) => (
          <View key={`${t.account_id}:${t.position_id}`}>{i ? <Divider inset={62} /> : null}<TradeRow t={t} basis={basis} onPress={() => router.push({ pathname: '/trade/[key]', params: { key: `${t.account_id}|${t.position_id}` } })} /></View>
        )) : <Empty title="No trades on this day" />}
      </ListCard>
    </Screen>
  );
}
