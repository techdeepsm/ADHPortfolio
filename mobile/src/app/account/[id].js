// One account: equity, curve, figures, open positions, strategies and trades.
import { useMemo, useState } from 'react';
import { Switch, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useView } from '../../lib/useView.js';
import { accountStats } from '../../lib/derive.js';
import { PERIODS } from '../../lib/derive.js';
import { healthSummary } from '../../lib/health.js';
import { ago, money, pct, pf, duration } from '../../lib/format.js';
import { space, useTheme } from '../../ui/theme.js';
import { Button, Card, Chips, Divider, Empty, Pnl, PnlPill, Screen, SectionHeader, Segmented, StatGrid, Status, T, Tag } from '../../ui/kit.js';
import { AreaChart } from '../../ui/charts.js';
import { ListCard, PositionRow, TradeRow } from '../../ui/rows.js';
import { Field } from '../../ui/SignIn.js';

export default function AccountScreen() {
  const c = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const v = useView();
  const { model, basis, range, period, settings } = v;
  const a = model.accounts.find((x) => x.id === id);
  const level = useMemo(() => healthSummary(model).accounts.find((x) => x.id === id)?.level, [model, id]);
  const st = useMemo(() => (a ? accountStats(model, a, basis, range) : null), [model, a, basis, range]);
  const strategies = useMemo(() => {
    if (!st) return [];
    const m = new Map();
    for (const t of st.trades) {
      const r = m.get(t.strategy_id) || { id: t.strategy_id, name: t.strategy_name, system_id: t.system_id, net: 0, n: 0 };
      r.net += basis === '50k' ? (t.net_50k || 0) : t.net; r.n++;
      m.set(t.strategy_id, r);
    }
    return [...m.values()].sort((x, y) => y.net - x.net);
  }, [st, basis]);
  const [edit, setEdit] = useState(false);
  const [label, setLabel] = useState(a?.label || '');
  const [kind, setKind] = useState(a?.kind || 'live');
  const [hidden, setHidden] = useState(!!a?.hidden);
  const [err, setErr] = useState(null);

  if (!a) return <Screen header={false}><Empty title="Account not found" /></Screen>;
  const s = st.sum;

  const save = async () => {
    setErr(null);
    try { await v.saveAccount(a.id, { label: label || null, kind, hidden }); setEdit(false); } catch (e) { setErr(e.message); }
  };

  return (
    <Screen header={false} refreshing={v.loading} onRefresh={v.reload}>
      <Stack.Screen options={{ title: a.display }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        <Tag text={a.kind || 'account'} tone={a.kind === 'live' ? 'pos' : a.kind === 'prop' ? 'warn' : null} />
        <Status level={level} small label={level === 'ok' ? `Updated ${ago(a.updated_at)}` : undefined} />
      </View>
      <T v="caption">{a.broker || ''} · {a.server} · login {a.login}{a.leverage ? ` · 1:${a.leverage}` : ''}</T>

      <Card style={{ marginTop: space.l }}>
        <T v="caption">Equity</T>
        <T v="hero" style={{ marginTop: 4, fontSize: 34 }}>{money(a.equity)}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
          <PnlPill value={st.todayNet} /><T v="caption">today{basis === '50k' ? ' on $50k' : ''}</T>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: space.l }}>
          <View><T v="caption" style={{ color: c.text3 }}>Balance</T><T v="num" style={{ marginTop: 3 }}>{money(a.balance, { whole: true })}</T></View>
          <View><T v="caption" style={{ color: c.text3 }}>Open P/L</T><Pnl value={st.floating} style={{ marginTop: 3 }} /></View>
          <View><T v="caption" style={{ color: c.text3 }}>Free margin</T><T v="num" style={{ marginTop: 3 }}>{money(a.free_margin, { whole: true })}</T></View>
        </View>
      </Card>

      <SectionHeader title="Profit over time" />
      <Card>
        <Pnl value={s.net} v="big" arrow />
        <T v="caption" style={{ marginTop: 2, marginBottom: space.m }}>{s.trades} trades{basis === '50k' ? ' · on a $50,000 account' : ''}</T>
        {st.curve.length ? <AreaChart series={[{ id: 'a', name: a.display, color: c.brand, points: st.curve }]} height={170} /> : <Empty title="No trades in this period" />}
        <Chips options={PERIODS} value={period} onChange={(x) => settings.update({ period: x })} style={{ marginTop: space.m }} />
      </Card>

      <SectionHeader title="Figures" />
      <StatGrid items={[
        { label: 'Win rate', value: pct(s.winRate, 1) },
        { label: 'Profit factor', value: pf(s.profitFactor) },
        { label: 'Max drawdown', value: money(s.maxDrawdown, { whole: true }), tone: s.maxDrawdown < 0 ? 'neg' : null },
        { label: 'Average hold', value: duration(s.avgHold) },
      ]} />

      <SectionHeader title={`Open positions${st.positions.length ? ` · ${st.positions.length}` : ''}`} />
      <ListCard>
        {st.positions.length ? st.positions.map((p, i) => (<View key={p.ticket}>{i ? <Divider inset={62} /> : null}<PositionRow p={p} /></View>)) : <Empty icon="moon-outline" title="Flat" text="No open positions on this account." />}
      </ListCard>

      {strategies.length ? (
        <>
          <SectionHeader title="Strategies on this account" />
          <ListCard>
            {strategies.map((x, i) => (
              <View key={x.id}>
                {i ? <Divider inset={16} /> : null}
                <Card pad={false} style={{ borderWidth: 0, borderRadius: 0, paddingHorizontal: space.l, paddingVertical: 12 }} onPress={() => router.push({ pathname: '/strategy/[id]', params: { id: x.id } })}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <View style={{ flex: 1 }}><T v="h3" numberOfLines={1}>{x.name}</T><T v="caption" style={{ marginTop: 2 }}>{x.n} trades</T></View>
                    <Pnl value={x.net} />
                  </View>
                </Card>
              </View>
            ))}
          </ListCard>
        </>
      ) : null}

      <SectionHeader title="Latest trades" />
      <ListCard>
        {st.trades.length ? [...st.trades].reverse().slice(0, 15).map((t, i) => (
          <View key={t.position_id}>{i ? <Divider inset={62} /> : null}<TradeRow t={t} basis={basis} showDate onPress={() => router.push({ pathname: '/trade/[key]', params: { key: `${t.account_id}|${t.position_id}` } })} /></View>
        )) : <Empty title="No trades in this period" />}
      </ListCard>

      {v.mode === 'live' ? (
        <>
          <SectionHeader title="Account settings" />
          <Card>
            {edit ? (
              <>
                <Field label="Name shown in the app" value={label} onChangeText={setLabel} placeholder={a.name || a.login} />
                <T v="caption" style={{ marginBottom: 6 }}>Type</T>
                <Segmented options={[{ value: 'live', label: 'Live' }, { value: 'prop', label: 'Prop' }, { value: 'demo', label: 'Demo' }]} value={kind} onChange={setKind} />
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.l }}>
                  <T v="body">Hide this account</T>
                  <Switch value={hidden} onValueChange={setHidden} trackColor={{ true: c.brand }} />
                </View>
                {err ? <T v="sub" color={c.neg} style={{ marginTop: 8 }}>{err}</T> : null}
                <Button title="Save" icon="checkmark" onPress={save} style={{ marginTop: space.l }} />
                <Button title="Cancel" kind="secondary" onPress={() => setEdit(false)} style={{ marginTop: space.s }} />
              </>
            ) : (
              <Button title="Edit name, type or hide" kind="secondary" icon="create-outline" onPress={() => setEdit(true)} />
            )}
            <T v="caption" style={{ marginTop: space.m, color: c.text3 }}>The app only reads your trading. It can change these labels, nothing on the account itself.</T>
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
