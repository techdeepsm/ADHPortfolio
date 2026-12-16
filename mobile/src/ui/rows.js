// List rows for trades, open positions, accounts and strategies.
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { radius, space, systemColor, useTheme } from './theme.js';
import { Card, Pnl, PnlPill, Status, SystemBadge, T, Tag, tap } from './kit.js';
import { Sparkline } from './charts.js';
import { duration, lots, money, pct, time, dateTime, num } from '../lib/format.js';
import { value } from '../lib/stats.js';

function SideBadge({ side }) {
  const c = useTheme();
  const buy = side === 'buy';
  return (
    <View style={{ width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: buy ? c.posBg : c.negBg }}>
      <Ionicons name={buy ? 'arrow-up' : 'arrow-down'} size={17} color={buy ? c.pos : c.neg} />
    </View>
  );
}

export function TradeRow({ t, basis, onPress, showDate = false }) {
  const c = useTheme();
  const v = value(t, basis);
  const vol = basis === '50k' ? t.lots_50k : t.volume;
  return (
    <Pressable onPress={() => { tap(); onPress?.(); }} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', paddingVertical: 11, paddingHorizontal: space.l, backgroundColor: pressed ? c.surface2 : 'transparent' })}>
      <SideBadge side={t.side} />
      <View style={{ flex: 1, marginLeft: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <T v="h3">{t.symbol}</T>
          <T v="caption" style={{ marginLeft: 6 }}>{t.side === 'buy' ? 'Buy' : 'Sell'} {lots(vol)}</T>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: systemColor(c, t.system_id), marginRight: 5 }} />
          <T v="caption" numberOfLines={1} style={{ flexShrink: 1 }}>{t.strategy_name}</T>
        </View>
      </View>
      <View style={{ alignItems: 'flex-end', marginLeft: 8 }}>
        <Pnl value={v} />
        <T v="caption" style={{ marginTop: 3, color: c.text3 }}>{showDate ? dateTime(t.close_time) : time(t.close_time)} · {duration(t.hold_seconds)}</T>
      </View>
    </Pressable>
  );
}

export function PositionRow({ p, account }) {
  const c = useTheme();
  const pl = (p.profit || 0) + (p.swap || 0);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 11, paddingHorizontal: space.l }}>
      <SideBadge side={p.side} />
      <View style={{ flex: 1, marginLeft: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <T v="h3">{p.symbol}</T>
          <T v="caption" style={{ marginLeft: 6 }}>{p.side === 'buy' ? 'Buy' : 'Sell'} {lots(p.volume)} @ {num(p.price_open, 2)}</T>
        </View>
        <T v="caption" numberOfLines={1} style={{ marginTop: 3 }}>{p.strategy_name}{account ? ` · ${account.display}` : ''}</T>
      </View>
      <View style={{ alignItems: 'flex-end', marginLeft: 8 }}>
        <Pnl value={pl} />
        <T v="caption" style={{ marginTop: 3, color: c.text3 }}>now {num(p.price_current, 2)}</T>
      </View>
    </View>
  );
}

const KIND = { live: ['Live', 'pos'], prop: ['Prop', 'warn'], demo: ['Demo', null], paper: ['Paper', null], contest: ['Contest', null] };

export function AccountCard({ a, st, level, basis, onPress }) {
  const c = useTheme();
  const [kLabel, kTone] = KIND[a.kind] || [a.kind || 'Account', null];
  return (
    <Card onPress={onPress} style={{ marginBottom: space.m }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <T v="h3" numberOfLines={1}>{a.display}</T>
          <T v="caption" numberOfLines={1} style={{ marginTop: 2 }}>{a.broker || a.server} · {a.login}</T>
        </View>
        <Tag text={kLabel} tone={kTone} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: space.l }}>
        <View>
          <T v="caption">Equity</T>
          <T v="big" style={{ marginTop: 2 }}>{money(a.equity)}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 8 }}>
            <PnlPill value={st.todayNet} />
            <T v="caption">today{basis === '50k' ? ' on $50k' : ''}</T>
          </View>
        </View>
        <Sparkline points={st.curve.map((p) => p.y)} width={96} height={44} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: space.l, paddingTop: space.m, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }}>
        <Mini label="Balance" v={money(a.balance, { whole: true })} />
        <Mini label="Open P/L" v={<Pnl value={st.floating} v="caption" />} />
        <Mini label="Positions" v={String(st.positions.length)} />
        <View style={{ alignItems: 'flex-end' }}>
          <T v="caption" style={{ color: c.text3 }}>Status</T>
          <View style={{ marginTop: 3 }}><Status level={level} small /></View>
        </View>
      </View>
    </Card>
  );
}

function Mini({ label, v }) {
  const c = useTheme();
  return (
    <View>
      <T v="caption" style={{ color: c.text3 }}>{label}</T>
      {typeof v === 'string' ? <T v="caption" color={c.text} style={{ marginTop: 3, fontWeight: '700' }}>{v}</T> : <View style={{ marginTop: 3 }}>{v}</View>}
    </View>
  );
}

export function StrategyCard({ s, st, onPress }) {
  const c = useTheme();
  const col = systemColor(c, s.system_id);
  return (
    <Card onPress={onPress} style={{ marginBottom: space.m, overflow: 'hidden' }}>
      <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, backgroundColor: col }} />
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <T v="h3" numberOfLines={1} style={{ flexShrink: 1 }}>{s.name}</T>
            {s.status && s.status !== 'active' ? <Tag text={s.status} tone={s.status === 'paused' || s.status === 'retired' ? 'neg' : 'warn'} /> : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 5, gap: 6 }}>
            <SystemBadge id={s.system_id} small />
            <T v="caption" style={{ color: c.text3 }}>{s.symbol || ''}{s.magic ? ` · #${s.magic}` : ''}</T>
          </View>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Pnl value={st.sum.net} arrow />
          <Sparkline points={st.curve.map((p) => p.y)} width={74} height={24} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: space.m }}>
        <Mini label="Trades" v={String(st.sum.trades)} />
        <Mini label="Win rate" v={pct(st.sum.winRate, 0)} />
        <Mini label="Profit factor" v={st.sum.profitFactor === Infinity ? '∞' : st.sum.profitFactor == null ? '–' : st.sum.profitFactor.toFixed(2)} />
        <Mini label="Max drawdown" v={money(st.sum.maxDrawdown, { whole: true })} />
      </View>
    </Card>
  );
}

export function ListCard({ children, style }) {
  const c = useTheme();
  return <View style={[{ backgroundColor: c.surface, borderRadius: radius.l, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, overflow: 'hidden' }, style]}>{children}</View>;
}
