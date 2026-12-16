// One closed trade in full.
import { View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useView } from '../../lib/useView.js';
import { dateTime, dayLabel, duration, lots, money, num, pct } from '../../lib/format.js';
import { value } from '../../lib/stats.js';
import { space, useTheme } from '../../ui/theme.js';
import { Card, Divider, Empty, Pnl, Screen, SectionHeader, SystemBadge, T, Tag } from '../../ui/kit.js';

function Row({ label, children, onPress }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 11 }}>
      <T v="sub">{label}</T>
      {typeof children === 'string' ? <T v="num" color={onPress ? c.brand : c.text} onPress={onPress}>{children}</T> : children}
    </View>
  );
}

export default function TradeScreen() {
  const c = useTheme();
  const router = useRouter();
  const { key } = useLocalSearchParams();
  const v = useView();
  const { model, basis, accById } = v;
  const [acc, pos] = String(key).split('|');
  const t = model.trades.find((x) => x.account_id === acc && String(x.position_id) === pos);
  if (!t) return <Screen header={false}><Empty title="Trade not found" /></Screen>;
  const a = accById.get(t.account_id);
  const pts = t.entry_price != null && t.exit_price != null ? (t.side === 'buy' ? t.exit_price - t.entry_price : t.entry_price - t.exit_price) : null;
  const rows = [
    ['Account', a?.display || t.account_id, () => router.push({ pathname: '/account/[id]', params: { id: t.account_id } })],
    ['Strategy', t.strategy_name, () => router.push({ pathname: '/strategy/[id]', params: { id: t.strategy_id } })],
    ['Magic number', t.magic != null ? String(t.magic) : '–'],
    ['Opened', dateTime(t.open_time)],
    ['Closed', dateTime(t.close_time)],
    ['Trading day', dayLabel(t.day, { weekday: true, year: true })],
    ['Held for', duration(t.hold_seconds)],
  ];
  const prices = [
    ['Entry price', num(t.entry_price, 2)],
    ['Exit price', num(t.exit_price, 2)],
    ['Move in points', pts == null ? '–' : num(pts, 2)],
    ['Stop at entry', t.sl_at_entry ? num(t.sl_at_entry, 2) : 'None recorded'],
  ];
  const money_ = [
    ['Lots traded', lots(t.volume)],
    ['Lots on $50k', lots(t.lots_50k)],
    ['Gross profit', money(t.profit, { sign: true })],
    ['Commission', money(t.commission)],
    ['Swap', money(t.swap)],
    ['Net in the account', money(t.net, { sign: true })],
    ['Net on $50k', money(t.net_50k, { sign: true })],
    ['Balance when opened', money(t.balance_at_open, { whole: true })],
    ['Change to balance', pct(t.net_pct, 2, { sign: true })],
  ];
  return (
    <Screen header={false}>
      <Stack.Screen options={{ title: `${t.symbol} ${t.side === 'buy' ? 'buy' : 'sell'}` }} />
      <Card style={{ alignItems: 'center', paddingVertical: space.xl }}>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
          <Tag text={t.side} tone={t.side === 'buy' ? 'pos' : 'neg'} />
          <SystemBadge id={t.system_id} small />
        </View>
        <T v="h2">{t.symbol} · {lots(basis === '50k' ? t.lots_50k : t.volume)} lots</T>
        <Pnl value={value(t, basis)} v="hero" arrow style={{ marginTop: 8 }} />
        <T v="caption" style={{ marginTop: 4 }}>{basis === '50k' ? 'on a $50,000 account' : 'in account dollars'} · {pct(t.net_pct, 2, { sign: true })} of balance</T>
      </Card>
      {[['Details', rows], ['Prices', prices], ['Money', money_]].map(([title, list]) => (
        <View key={title}>
          <SectionHeader title={title} />
          <Card style={{ paddingVertical: 4 }}>
            {list.map(([l, val, go], i) => (
              <View key={l}>{i ? <Divider /> : null}<Row label={l} onPress={go}>{val}</Row></View>
            ))}
          </Card>
        </View>
      ))}
      {t.comment ? <T v="caption" style={{ marginTop: space.l, color: c.text3 }}>Comment: {t.comment}</T> : null}
    </Screen>
  );
}
