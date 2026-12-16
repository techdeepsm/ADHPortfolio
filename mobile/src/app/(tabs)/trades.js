// Every closed trade, grouped by trading day, with search and filters.
import { useMemo, useState } from 'react';
import { Alert, SectionList, StyleSheet, TextInput, View, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { useView } from '../../lib/useView.js';
import { filterTrades } from '../../lib/filters.js';
import { summarize, value } from '../../lib/stats.js';
import { PERIODS, PERIOD_NAMES } from '../../lib/derive.js';
import { dayLabel, money, pct } from '../../lib/format.js';
import { radius, space, systemColor, useTheme } from '../../ui/theme.js';
import { Chips, Divider, Empty, IconButton, Pnl, T } from '../../ui/kit.js';
import { TradeRow } from '../../ui/rows.js';

const RESULTS = [{ value: 'all', label: 'All' }, { value: 'win', label: 'Winners' }, { value: 'loss', label: 'Losers' }, { value: 'buy', label: 'Buys' }, { value: 'sell', label: 'Sells' }];

export default function Trades() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const v = useView();
  const { model, basis, range, system, period, settings, accById } = v;
  const [q, setQ] = useState('');
  const [res, setRes] = useState('all');
  const [account, setAccount] = useState('all');
  const [limit, setLimit] = useState(400);

  const { trades, sections, sum } = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = filterTrades(model.trades, { system, from: range.from, to: range.to, account: account === 'all' ? null : account });
    list = list.filter((t) => {
      const vv = value(t, basis);
      if (res === 'win' && !(vv > 0)) return false;
      if (res === 'loss' && !(vv < 0)) return false;
      if ((res === 'buy' || res === 'sell') && t.side !== res) return false;
      if (!needle) return true;
      return `${t.symbol} ${t.strategy_name} ${t.magic} ${accById.get(t.account_id)?.display || ''} ${t.comment || ''}`.toLowerCase().includes(needle);
    });
    const rev = [...list].reverse();
    const shown = rev.slice(0, limit);
    const by = new Map();
    for (const t of shown) {
      if (!by.has(t.day)) by.set(t.day, []);
      by.get(t.day).push(t);
    }
    const secs = [...by.entries()].map(([day, data]) => ({ day, data, net: list.filter((t) => t.day === day).reduce((s, t) => s + value(t, basis), 0), n: list.filter((t) => t.day === day).length }));
    return { trades: list, sections: secs, sum: summarize(list, basis) };
  }, [model, basis, range, system, q, res, account, limit, accById]);

  const exportCsv = async () => {
    const cols = ['close_time', 'day', 'account', 'system', 'strategy', 'magic', 'symbol', 'side', 'volume', 'lots_50k', 'entry_price', 'exit_price', 'profit', 'commission', 'swap', 'net', 'net_50k', 'balance_at_open', 'hold_seconds'];
    const esc = (x) => (x === null || x === undefined ? '' : /[",\n]/.test(String(x)) ? `"${String(x).replace(/"/g, '""')}"` : String(x));
    const rows = trades.map((t) => [t.close_time?.toISOString(), t.day, accById.get(t.account_id)?.display || t.account_id, t.system_id, t.strategy_name, t.magic, t.symbol, t.side, t.volume, t.lots_50k?.toFixed(2), t.entry_price, t.exit_price, t.profit, t.commission, t.swap, t.net, t.net_50k?.toFixed(2), t.balance_at_open, Math.round(t.hold_seconds || 0)].map(esc).join(','));
    try {
      const f = new File(Paths.cache, `adh-trades-${range.from}-to-${range.to}.csv`);
      if (f.exists) f.delete();
      f.create();
      await f.write([cols.join(','), ...rows].join('\n'));
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(f.uri, { mimeType: 'text/csv', dialogTitle: 'Trades' });
    } catch (e) {
      Alert.alert('Could not export', e.message || String(e));
    }
  };

  const sysOptions = [{ value: 'all', label: 'All systems' }, ...model.systems.filter((x) => x.id !== 'other').map((x) => ({ value: x.id, label: x.name, color: systemColor(c, x.id) }))];
  const accOptions = [{ value: 'all', label: 'All accounts' }, ...model.accounts.filter((a) => !a.hidden).map((a) => ({ value: a.id, label: a.display }))];

  const header = (
    <View style={{ paddingHorizontal: space.l, paddingTop: insets.top + 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.m }}>
        <View><T v="caption">{PERIOD_NAMES[period]}</T><T v="title">Trades</T></View>
        <IconButton name="share-outline" label="Export trades as CSV" onPress={exportCsv} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.surface2, borderRadius: radius.m, paddingHorizontal: 12, height: 44, marginBottom: space.m }}>
        <Ionicons name="search" size={17} color={c.text3} />
        <TextInput value={q} onChangeText={setQ} placeholder="Symbol, strategy, magic or account" placeholderTextColor={c.text3} autoCapitalize="none" autoCorrect={false} style={{ flex: 1, color: c.text, marginLeft: 8, fontSize: 15 }} />
        {q ? <Pressable onPress={() => setQ('')} hitSlop={8}><Ionicons name="close-circle" size={17} color={c.text3} /></Pressable> : null}
      </View>
      <Chips options={PERIODS} value={period} onChange={(x) => settings.update({ period: x })} />
      <Chips options={sysOptions} value={system} onChange={(x) => settings.update({ system: x })} style={{ marginTop: space.s }} />
      <Chips options={accOptions} value={account} onChange={setAccount} style={{ marginTop: space.s }} />
      <Chips options={RESULTS} value={res} onChange={setRes} style={{ marginTop: space.s }} />
      <View style={{ flexDirection: 'row', backgroundColor: c.surface, borderRadius: radius.l, padding: space.l, marginTop: space.m, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border }}>
        <View style={{ flex: 1.3 }}><T v="caption">Net{basis === '50k' ? ' on $50k' : ''}</T><Pnl value={sum.net} v="num" style={{ marginTop: 3 }} /></View>
        <View style={{ flex: 1 }}><T v="caption">Trades</T><T v="num" style={{ marginTop: 3 }}>{sum.trades}</T></View>
        <View style={{ flex: 1 }}><T v="caption">Won</T><T v="num" style={{ marginTop: 3 }}>{pct(sum.winRate, 0)}</T></View>
      </View>
      <View style={{ height: space.s }} />
    </View>
  );

  return (
    <SectionList
      style={{ flex: 1, backgroundColor: c.bg }}
      sections={sections}
      keyExtractor={(t) => `${t.account_id}:${t.position_id}`}
      ListHeaderComponent={header}
      stickySectionHeadersEnabled
      refreshing={v.loading}
      onRefresh={v.reload}
      initialNumToRender={20}
      renderSectionHeader={({ section }) => (
        <Pressable onPress={() => router.push({ pathname: '/day/[key]', params: { key: section.day } })}
          style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: c.bg, paddingHorizontal: space.l, paddingTop: space.l, paddingBottom: 6 }}>
          <T v="label">{dayLabel(section.day, { weekday: true, year: true })} · {section.n}</T>
          <Pnl value={section.net} v="caption" />
        </Pressable>
      )}
      renderItem={({ item, index }) => (
        <View style={{ backgroundColor: c.surface, marginHorizontal: space.l }}>
          {index ? <Divider inset={62} /> : null}
          <TradeRow t={item} basis={basis} onPress={() => router.push({ pathname: '/trade/[key]', params: { key: `${item.account_id}|${item.position_id}` } })} />
        </View>
      )}
      ListEmptyComponent={<Empty icon="search" title="No trades match" text="Try another period or clear the filters." />}
      ListFooterComponent={trades.length > limit ? (
        <Pressable onPress={() => setLimit((l) => l + 400)} style={{ alignItems: 'center', padding: space.xl }}>
          <T v="h3" color={c.brand}>Show more ({trades.length - limit} left)</T>
        </Pressable>
      ) : <View style={{ height: 32 }} />}
    />
  );
}
