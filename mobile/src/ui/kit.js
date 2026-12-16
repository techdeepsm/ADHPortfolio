// Small building blocks shared by every screen.
import { useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { radius, space, systemColor, SYSTEM_NAMES, toneColor, useTheme } from './theme.js';
import { money, pct, toneOf } from '../lib/format.js';

export const NUM = { fontVariant: ['tabular-nums'] };

export function tap() {
  Haptics.selectionAsync().catch(() => {});
}

export function T({ v = 'body', color, style, children, numberOfLines, ...rest }) {
  const c = useTheme();
  const base = TYPE[v] || TYPE.body;
  const col = color || (v === 'caption' || v === 'label' || v === 'sub' ? c.text2 : c.text);
  return <Text numberOfLines={numberOfLines} style={[base, { color: col }, style]} {...rest}>{children}</Text>;
}

const TYPE = StyleSheet.create({
  hero: { fontSize: 38, fontWeight: '700', letterSpacing: -1, ...NUM },
  big: { fontSize: 26, fontWeight: '700', letterSpacing: -0.5, ...NUM },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.6 },
  h2: { fontSize: 18, fontWeight: '700', letterSpacing: -0.2 },
  h3: { fontSize: 15, fontWeight: '600' },
  body: { fontSize: 15, fontWeight: '400' },
  num: { fontSize: 15, fontWeight: '600', ...NUM },
  sub: { fontSize: 13, fontWeight: '400' },
  caption: { fontSize: 12, fontWeight: '500' },
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
});

// Scrollable page with pull to refresh and a large title.
export function Screen({ title, subtitle, right, refreshing, onRefresh, children, header = true, padded = true }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ paddingTop: header ? insets.top + 8 : 12, paddingBottom: 32, paddingHorizontal: padded ? space.l : 0 }}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.brand} colors={[c.brand]} progressBackgroundColor={c.surface} /> : undefined}
      showsVerticalScrollIndicator={false}
    >
      {header ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.l }}>
          <View style={{ flex: 1 }}>
            {subtitle ? <T v="caption" style={{ marginBottom: 2 }}>{subtitle}</T> : null}
            <T v="title">{title}</T>
          </View>
          {right}
        </View>
      ) : null}
      {children}
    </ScrollView>
  );
}

export function Card({ children, style, onPress, pad = true }) {
  const c = useTheme();
  const body = (
    <View style={[{ backgroundColor: c.surface, borderRadius: radius.l, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, padding: pad ? space.l : 0 }, style]}>
      {children}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable onPress={() => { tap(); onPress(); }} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.99 : 1 }] })}>
      {body}
    </Pressable>
  );
}

export function IconButton({ name, onPress, label, badge }) {
  const c = useTheme();
  return (
    <Pressable accessibilityLabel={label} onPress={() => { tap(); onPress(); }} hitSlop={8}
      style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? c.surface3 : c.surface2, marginLeft: 8 })}>
      <Ionicons name={name} size={20} color={c.text} />
      {badge ? <View style={{ position: 'absolute', top: 6, right: 6, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: c.neg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 }}><Text style={{ color: '#fff', fontSize: 10, fontWeight: '800' }}>{badge}</Text></View> : null}
    </Pressable>
  );
}

// Profit or loss with sign and arrow, so it never depends on colour alone.
export function Pnl({ value, v = 'num', arrow = false, style, compact = false, percent = false }) {
  const c = useTheme();
  const tone = toneOf(value);
  const col = toneColor(c, tone);
  const txt = percent ? pct(value, 2, { sign: true }) : money(value, { sign: true, compact });
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center' }, style]}>
      {arrow && tone !== 'flat' ? <Ionicons name={tone === 'pos' ? 'caret-up' : 'caret-down'} size={v === 'hero' ? 22 : 12} color={col} style={{ marginRight: 2 }} /> : null}
      <T v={v} color={col}>{txt}</T>
    </View>
  );
}

export function PnlPill({ value, percent = false }) {
  const c = useTheme();
  const tone = toneOf(value);
  const bg = tone === 'pos' ? c.posBg : tone === 'neg' ? c.negBg : c.surface2;
  return (
    <View style={{ backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' }}>
      <Pnl value={value} v="caption" arrow percent={percent} />
    </View>
  );
}

export function Chips({ options, value, onChange, style }) {
  const c = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={style} contentContainerStyle={{ gap: 8 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => { tap(); onChange(o.value); }}
            style={{ paddingHorizontal: 14, height: 34, borderRadius: radius.pill, justifyContent: 'center', flexDirection: 'row', alignItems: 'center',
              backgroundColor: on ? c.text : c.surface2, borderWidth: StyleSheet.hairlineWidth, borderColor: on ? c.text : c.border }}>
            {o.color ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: o.color, marginRight: 6 }} /> : null}
            <Text style={{ color: on ? c.bg : c.text2, fontWeight: '600', fontSize: 13 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function Segmented({ options, value, onChange }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: c.surface2, borderRadius: radius.m, padding: 3 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => { tap(); onChange(o.value); }}
            style={{ flex: 1, height: 32, borderRadius: radius.s + 1, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.surface : 'transparent',
              shadowColor: '#000', shadowOpacity: on ? 0.15 : 0, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: on ? 2 : 0 }}>
            <Text style={{ color: on ? c.text : c.text2, fontWeight: on ? '700' : '500', fontSize: 13 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SystemBadge({ id, small = false }) {
  const c = useTheme();
  const col = systemColor(c, id);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.surface2, borderRadius: radius.pill, paddingHorizontal: small ? 6 : 8, paddingVertical: small ? 2 : 3, alignSelf: 'flex-start' }}>
      <View style={{ width: small ? 6 : 7, height: small ? 6 : 7, borderRadius: 4, backgroundColor: col, marginRight: 5 }} />
      <Text style={{ color: c.text2, fontSize: small ? 11 : 12, fontWeight: '600' }}>{SYSTEM_NAMES[id] || id}</Text>
    </View>
  );
}

export function Tag({ text, tone }) {
  const c = useTheme();
  const map = { pos: [c.posBg, c.pos], neg: [c.negBg, c.neg], warn: [c.warnBg, c.warn] };
  const [bg, fg] = map[tone] || [c.surface2, c.text2];
  return (
    <View style={{ backgroundColor: bg, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, alignSelf: 'flex-start' }}>
      <Text style={{ color: fg, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 }}>{text}</Text>
    </View>
  );
}

const LEVEL = {
  ok: { icon: 'checkmark-circle', label: 'Online' },
  warn: { icon: 'time', label: 'Late' },
  bad: { icon: 'alert-circle', label: 'Offline' },
  off: { icon: 'remove-circle', label: 'No data' },
};
export function Status({ level, label, small = false }) {
  const c = useTheme();
  const col = level === 'ok' ? c.pos : level === 'warn' ? c.warn : level === 'bad' ? c.neg : c.text3;
  const l = LEVEL[level] || LEVEL.off;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Ionicons name={l.icon} size={small ? 13 : 15} color={col} />
      <Text style={{ color: col, fontSize: small ? 12 : 13, fontWeight: '600', marginLeft: 4 }}>{label || l.label}</Text>
    </View>
  );
}

export function SectionHeader({ title, action, onAction, style }) {
  const c = useTheme();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: space.xxl, marginBottom: space.m }, style]}>
      <T v="h2">{title}</T>
      {action ? (
        <Pressable onPress={() => { tap(); onAction(); }} hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={{ color: c.brand, fontWeight: '600', fontSize: 14 }}>{action}</Text>
          <Ionicons name="chevron-forward" size={14} color={c.brand} />
        </Pressable>
      ) : null}
    </View>
  );
}

// Grid of small figures: [{ label, value, tone }]
export function StatGrid({ items, cols = 2 }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 }}>
      {items.map((it) => (
        <View key={it.label} style={{ width: `${100 / cols}%`, padding: 5 }}>
          <View style={{ backgroundColor: c.surface, borderRadius: radius.m, padding: space.m, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border }}>
            <T v="caption" numberOfLines={1}>{it.label}</T>
            <T v="num" color={it.tone ? toneColor(c, it.tone) : c.text} style={{ marginTop: 4, fontSize: 17 }} numberOfLines={1} adjustsFontSizeToFit>{it.value}</T>
            {it.sub ? <T v="caption" style={{ marginTop: 2, color: c.text3 }} numberOfLines={1}>{it.sub}</T> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

export function Divider({ inset = 0 }) {
  const c = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border, marginLeft: inset }} />;
}

export function Empty({ icon = 'albums-outline', title, text }) {
  const c = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 36, paddingHorizontal: 24 }}>
      <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
        <Ionicons name={icon} size={26} color={c.text2} />
      </View>
      <T v="h3" style={{ textAlign: 'center' }}>{title}</T>
      {text ? <T v="sub" style={{ textAlign: 'center', marginTop: 6 }}>{text}</T> : null}
    </View>
  );
}

export function Button({ title, onPress, kind = 'primary', icon, disabled, style }) {
  const c = useTheme();
  const bg = kind === 'primary' ? c.brand : kind === 'danger' ? c.negBg : c.surface2;
  const fg = kind === 'primary' ? c.brandInk : kind === 'danger' ? c.neg : c.text;
  return (
    <Pressable disabled={disabled} onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => [{ height: 50, borderRadius: radius.m, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', opacity: disabled ? 0.5 : pressed ? 0.85 : 1 }, style]}>
      {icon ? <Ionicons name={icon} size={18} color={fg} style={{ marginRight: 8 }} /> : null}
      <Text style={{ color: fg, fontWeight: '700', fontSize: 16 }}>{title}</Text>
    </Pressable>
  );
}

// "Sample data" ribbon so nobody mistakes it for real results.
export function SampleBanner({ onPress }) {
  const c = useTheme();
  return (
    <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.warnBg, borderRadius: radius.m, paddingHorizontal: 12, paddingVertical: 10, marginBottom: space.l }}>
      <Ionicons name="flask" size={16} color={c.warn} />
      <T v="sub" color={c.warn} style={{ marginLeft: 8, flex: 1, fontWeight: '600' }}>Sample data. Tap to connect your live accounts.</T>
      <Ionicons name="chevron-forward" size={16} color={c.warn} />
    </Pressable>
  );
}

// "Live · 2s ago": whether real-time figures are arriving. Redraws every second.
export function LiveBadge({ mode, info, style }) {
  const c = useTheme();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (mode !== 'live') return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [mode]);
  if (mode !== 'live' || !info || info.status === 'off') return null;
  const age = info.at ? Math.max(0, Math.round((now - info.at.getTime()) / 1000)) : null;
  let col = c.text3;
  let label = 'Connecting to live updates';
  if (info.status === 'error') { col = c.warn; label = 'Live updates unavailable, refreshing every 30 s'; }
  else if (info.status === 'paused') { label = 'Live updates paused'; }
  else if (info.status === 'connected' && age !== null && age <= 15) { col = c.pos; label = `Live · ${age < 2 ? 'now' : `${age}s ago`}`; }
  else if (info.status === 'connected') { col = c.warn; label = age === null ? 'Live, waiting for the first update from your VPS' : `Live, last update ${age < 120 ? `${age}s` : `${Math.round(age / 60)} min`} ago`; }
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', marginBottom: space.m }, style]} accessibilityLabel={label}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: col, marginRight: 6 }} />
      <Text style={{ color: col, fontSize: 12, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}
