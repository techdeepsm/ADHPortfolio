// Every strategy, ranked, with its own small curve.
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useView } from '../../lib/useView.js';
import { strategyStats, PERIODS, PERIOD_NAMES } from '../../lib/derive.js';
import { space, systemColor, useTheme } from '../../ui/theme.js';
import { Chips, Empty, SampleBanner, Screen, Segmented, T } from '../../ui/kit.js';
import { StrategyCard } from '../../ui/rows.js';

const SORTS = [
  { value: 'net', label: 'Profit' },
  { value: 'win', label: 'Win rate' },
  { value: 'pf', label: 'Profit factor' },
  { value: 'n', label: 'Trades' },
];

export default function Strategies() {
  const c = useTheme();
  const router = useRouter();
  const v = useView();
  const { model, basis, range, system, period, settings } = v;
  const [sort, setSort] = useState('net');

  const list = useMemo(() => model.strategies
    .filter((s) => system === 'all' || s.system_id === system)
    .map((s) => ({ s, st: strategyStats(model, s, basis, range) }))
    .filter((x) => x.st.all.length || !x.s.placeholder), [model, basis, range, system]);

  const key = { net: (x) => x.st.sum.net, win: (x) => x.st.sum.winRate ?? -1, pf: (x) => (x.st.sum.profitFactor === Infinity ? 1e9 : x.st.sum.profitFactor ?? -1), n: (x) => x.st.sum.trades }[sort];
  const sorted = [...list].sort((a, b) => key(b) - key(a));
  const sysOptions = [{ value: 'all', label: 'All' }, ...model.systems.filter((x) => x.id !== 'other').map((x) => ({ value: x.id, label: x.name, color: systemColor(c, x.id) }))];

  return (
    <Screen title="Strategies" subtitle={`${list.length} strategies · ${PERIOD_NAMES[period]}`} refreshing={v.loading} onRefresh={v.reload}>
      {v.mode === 'sample' ? <SampleBanner onPress={() => router.push('/connect')} /> : null}
      <Chips options={sysOptions} value={system} onChange={(x) => settings.update({ system: x })} />
      <Chips options={PERIODS} value={period} onChange={(x) => settings.update({ period: x })} style={{ marginTop: space.s }} />
      <View style={{ marginVertical: space.m }}><Segmented options={SORTS} value={sort} onChange={setSort} /></View>
      {sorted.length ? sorted.map((x) => (
        <StrategyCard key={x.s.id} s={x.s} st={x.st} onPress={() => router.push({ pathname: '/strategy/[id]', params: { id: x.s.id } })} />
      )) : <Empty icon="layers-outline" title="No strategies here yet" />}
      <T v="caption" style={{ textAlign: 'center', marginTop: space.s, color: c.text3 }}>Figures {basis === '50k' ? 'on a $50,000 account' : 'in account dollars'}</T>
    </Screen>
  );
}
