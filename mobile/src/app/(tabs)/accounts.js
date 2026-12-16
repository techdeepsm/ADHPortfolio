// Every connected account with its equity, today and status.
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useView } from '../../lib/useView.js';
import { accountStats, isRealMoney } from '../../lib/derive.js';
import { healthSummary } from '../../lib/health.js';
import { money } from '../../lib/format.js';
import { space, useTheme } from '../../ui/theme.js';
import { Card, Chips, Empty, Pnl, SampleBanner, Screen, LiveBadge, T } from '../../ui/kit.js';
import { AccountCard } from '../../ui/rows.js';

export default function Accounts() {
  const c = useTheme();
  const router = useRouter();
  const v = useView();
  const { model, basis, range } = v;
  const [kind, setKind] = useState('all');

  const d = useMemo(() => {
    const health = new Map(healthSummary(model).accounts.map((a) => [a.id, a.level]));
    const list = model.accounts.filter((a) => !a.hidden).map((a) => ({ a, st: accountStats(model, a, basis, range), level: health.get(a.id) }));
    const real = list.filter((x) => isRealMoney(x.a));
    return {
      list,
      equity: real.reduce((s, x) => s + (x.a.equity || 0), 0),
      balance: real.reduce((s, x) => s + (x.a.balance || 0), 0),
      floating: list.reduce((s, x) => s + x.st.floating, 0),
      kinds: [...new Set(list.map((x) => x.a.kind).filter(Boolean))],
    };
  }, [model, basis, range]);

  const shown = d.list.filter((x) => kind === 'all' || x.a.kind === kind);
  const names = { live: 'Live', prop: 'Prop', demo: 'Demo', paper: 'Paper', contest: 'Contest' };

  return (
    <Screen title="Accounts" subtitle={`${d.list.length} connected`} refreshing={v.loading} onRefresh={v.reload}>
      {v.mode === 'sample' ? <SampleBanner onPress={() => router.push('/connect')} /> : null}
      <LiveBadge mode={v.mode} info={v.liveInfo} />
      <Card style={{ marginBottom: space.l }}>
        <T v="caption">Total equity, real money</T>
        <T v="big" style={{ marginTop: 4 }}>{money(d.equity)}</T>
        <View style={{ flexDirection: 'row', marginTop: space.m, gap: 24 }}>
          <View><T v="caption" style={{ color: c.text3 }}>Balance</T><T v="num" style={{ marginTop: 3 }}>{money(d.balance, { whole: true })}</T></View>
          <View><T v="caption" style={{ color: c.text3 }}>Open P/L, all accounts</T><Pnl value={d.floating} style={{ marginTop: 3 }} /></View>
        </View>
      </Card>
      {d.kinds.length > 1 ? <Chips options={[{ value: 'all', label: 'All' }, ...d.kinds.map((k) => ({ value: k, label: names[k] || k }))]} value={kind} onChange={setKind} style={{ marginBottom: space.m }} /> : null}
      {shown.length ? shown.map((x) => (
        <AccountCard key={x.a.id} a={x.a} st={x.st} level={x.level} basis={basis} onPress={() => router.push({ pathname: '/account/[id]', params: { id: x.a.id } })} />
      )) : <Empty icon="wallet-outline" title="No accounts yet" text="Accounts appear here once the collector on your VPS sends them." />}
    </Screen>
  );
}
