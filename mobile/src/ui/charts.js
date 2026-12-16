// Hand-made charts on react-native-svg. Touch and drag on a chart to read values.
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, Line, LinearGradient, Path, Stop, Circle, G } from 'react-native-svg';
import { radius, toneColor, useTheme } from './theme.js';
import { money, toneOf, dayLabel } from '../lib/format.js';
import { NUM, tap, T } from './kit.js';

function useWidth() {
  const [w, setW] = useState(0);
  return [w, (e) => setW(Math.round(e.nativeEvent.layout.width))];
}

function niceTicks(min, max, count = 4) {
  if (min === max) { min -= 1; max += 1; }
  const span = max - min;
  const step0 = span / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) || step0;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const out = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}

function linePath(pts) {
  return pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
}

// Scrub layer: reports the index under the finger.
function Scrub({ width, height, count, left, plotW, onIndex }) {
  const at = (x) => {
    if (count < 1) return;
    const i = Math.round(((x - left) / plotW) * (count - 1));
    onIndex(Math.max(0, Math.min(count - 1, i)));
  };
  return (
    <View
      style={{ position: 'absolute', left: 0, top: 0, width, height }}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => { tap(); at(e.nativeEvent.locationX); }}
      onResponderMove={(e) => at(e.nativeEvent.locationX)}
      onResponderRelease={() => onIndex(null)}
      onResponderTerminate={() => onIndex(null)}
    />
  );
}

function Tip({ x, width, children }) {
  const c = useTheme();
  const w = 168;
  const left = Math.max(0, Math.min(width - w, x - w / 2));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left, width: w, backgroundColor: c.surface3, borderRadius: radius.s, paddingHorizontal: 10, paddingVertical: 7, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border }}>
      {children}
    </View>
  );
}

/**
 * Line / area chart of one or more cumulative series sharing one axis.
 * series: [{ id, name, color, points: [{x: dayKey, y}], strong }]
 */
export function AreaChart({ series, height = 200, area = true, format = (v) => money(v, { whole: true, compact: true }), zeroLine = true, legend = true }) {
  const c = useTheme();
  const [width, onLayout] = useWidth();
  const [idx, setIdx] = useState(null);
  const top = 46; const bottom = 22; const left = 4; const right = 48;
  const plotW = Math.max(1, width - left - right);
  const plotH = Math.max(1, height - top - bottom);
  const count = series[0]?.points.length || 0;

  const geo = useMemo(() => {
    let min = 0; let max = 0;
    for (const s of series) for (const p of s.points) { min = Math.min(min, p.y); max = Math.max(max, p.y); }
    const ticks = niceTicks(min, max, 3);
    const lo = ticks[0]; const hi = ticks[ticks.length - 1];
    const X = (i) => left + (count <= 1 ? plotW / 2 : (i / (count - 1)) * plotW);
    const Y = (v) => top + plotH - ((v - lo) / (hi - lo || 1)) * plotH;
    return { ticks, X, Y };
  }, [series, count, plotW, plotH]);

  if (!count) return <View style={{ height }} />;
  const { ticks, X, Y } = geo;
  const single = series.length === 1;
  const first = series[0];
  const lastY = first.points[count - 1].y;
  const areaColor = single ? (lastY >= 0 ? c.pos : c.neg) : first.color;
  const xi = [0, Math.floor((count - 1) / 2), count - 1];

  return (
    <View>
      <View onLayout={onLayout} style={{ height }}>
        {width > 0 ? (
          <Svg width={width} height={height}>
            <Defs>
              <LinearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={single ? areaColor : first.color} stopOpacity={0.28} />
                <Stop offset="1" stopColor={single ? areaColor : first.color} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            {ticks.map((t) => (
              <G key={t}>
                <Line x1={left} x2={left + plotW} y1={Y(t)} y2={Y(t)} stroke={t === 0 && zeroLine ? c.text3 : c.grid} strokeWidth={t === 0 ? 1 : StyleSheet.hairlineWidth} strokeDasharray={t === 0 ? '3,4' : undefined} />
              </G>
            ))}
            {series.map((s) => {
              const pts = s.points.map((p, i) => [X(i), Y(p.y)]);
              const d = linePath(pts);
              const fillD = `${d}L${X(count - 1).toFixed(1)},${Y(Math.max(ticks[0], Math.min(0, ticks[ticks.length - 1]))).toFixed(1)}L${X(0).toFixed(1)},${Y(Math.max(ticks[0], Math.min(0, ticks[ticks.length - 1]))).toFixed(1)}Z`;
              const col = single ? areaColor : s.color;
              return (
                <G key={s.id}>
                  {area && (single || s.strong) ? <Path d={fillD} fill="url(#fill)" /> : null}
                  <Path d={d} stroke={col} strokeWidth={s.strong || single ? 2.4 : 2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
                </G>
              );
            })}
            {idx !== null ? (
              <G>
                <Line x1={X(idx)} x2={X(idx)} y1={top - 6} y2={top + plotH} stroke={c.text2} strokeWidth={1} />
                {series.map((s) => (
                  <Circle key={s.id} cx={X(idx)} cy={Y(s.points[idx].y)} r={5} fill={single ? areaColor : s.color} stroke={c.surface} strokeWidth={2} />
                ))}
              </G>
            ) : (
              series.map((s) => (
                <Circle key={s.id} cx={X(count - 1)} cy={Y(s.points[count - 1].y)} r={4} fill={single ? areaColor : s.color} stroke={c.surface} strokeWidth={2} />
              ))
            )}
          </Svg>
        ) : null}
        {width > 0 ? ticks.map((t) => (
          <Text key={t} style={{ position: 'absolute', right: 0, top: Y(t) - 8, color: c.text3, fontSize: 10, width: right - 6, textAlign: 'right', ...NUM }}>{format(t)}</Text>
        )) : null}
        {width > 0 ? xi.map((i, k) => (
          <Text key={k} style={{ position: 'absolute', bottom: 2, left: k === 0 ? left : k === 2 ? undefined : X(i) - 30, right: k === 2 ? right : undefined, width: k === 1 ? 60 : undefined, textAlign: k === 1 ? 'center' : 'left', color: c.text3, fontSize: 10 }}>{dayLabel(first.points[i].x)}</Text>
        )) : null}
        {idx !== null && width > 0 ? (
          <Tip x={X(idx)} width={width}>
            <Text style={{ color: c.text2, fontSize: 11, marginBottom: 2 }}>{dayLabel(first.points[idx].x, { weekday: true })}</Text>
            {series.map((s) => (
              <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                  {!single ? <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: s.color, marginRight: 5 }} /> : null}
                  <Text numberOfLines={1} style={{ color: c.text2, fontSize: 11, flex: 1 }}>{single ? 'Total' : s.name}</Text>
                </View>
                <Text style={{ color: c.text, fontSize: 12, fontWeight: '700', ...NUM }}>{money(s.points[idx].y, { sign: true })}</Text>
              </View>
            ))}
          </Tip>
        ) : null}
        {width > 0 ? <Scrub width={width} height={height} count={count} left={left} plotW={plotW} onIndex={setIdx} /> : null}
      </View>
      {legend && series.length > 1 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8, gap: 14 }}>
          {series.map((s) => (
            <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ width: 12, height: 3, borderRadius: 2, backgroundColor: s.color, marginRight: 6 }} />
              <Text style={{ color: c.text2, fontSize: 12, fontWeight: '600' }}>{s.name}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

// Tiny line, no axes.
export function Sparkline({ points, width = 84, height = 30, color }) {
  const c = useTheme();
  if (!points || points.length < 2) return <View style={{ width, height }} />;
  let min = Infinity; let max = -Infinity;
  for (const p of points) { min = Math.min(min, p); max = Math.max(max, p); }
  if (min === max) { min -= 1; max += 1; }
  const X = (i) => 1 + (i / (points.length - 1)) * (width - 2);
  const Y = (v) => 2 + (height - 4) - ((v - min) / (max - min)) * (height - 4);
  const d = linePath(points.map((v, i) => [X(i), Y(v)]));
  const col = color || (points[points.length - 1] >= points[0] ? c.pos : c.neg);
  return (
    <Svg width={width} height={height}>
      <Path d={d} stroke={col} strokeWidth={1.8} fill="none" strokeLinejoin="round" strokeLinecap="round" />
    </Svg>
  );
}

/** Signed bars, e.g. profit per day. data: [{ key, label, value, sub }] */
export function Bars({ data, height = 170, format = (v) => money(v, { whole: true, compact: true }), tipTitle = (d) => d.label }) {
  const c = useTheme();
  const [width, onLayout] = useWidth();
  const [idx, setIdx] = useState(null);
  const top = 46; const bottom = 18; const left = 2; const right = 48;
  const plotW = Math.max(1, width - left - right);
  const plotH = height - top - bottom;
  const n = data.length;
  if (!n) return <View style={{ height }} />;
  let min = 0; let max = 0;
  for (const d of data) { min = Math.min(min, d.value); max = Math.max(max, d.value); }
  const ticks = niceTicks(min, max, 3);
  const lo = ticks[0]; const hi = ticks[ticks.length - 1];
  const Y = (v) => top + plotH - ((v - lo) / (hi - lo || 1)) * plotH;
  const slot = plotW / n;
  const gap = Math.min(4, slot * 0.25);
  const bw = Math.max(1.5, slot - gap);
  const r = Math.min(3, bw / 2);
  const X = (i) => left + i * slot + (slot - bw) / 2;
  const bar = (i, v) => {
    const y0 = Y(0); const y1 = Y(v);
    const h = Math.max(1, Math.abs(y1 - y0));
    const x = X(i);
    if (v >= 0) {
      const t = y0 - h;
      return `M${x},${y0}L${x},${t + r}Q${x},${t} ${x + r},${t}L${x + bw - r},${t}Q${x + bw},${t} ${x + bw},${t + r}L${x + bw},${y0}Z`;
    }
    const b = y0 + h;
    return `M${x},${y0}L${x},${b - r}Q${x},${b} ${x + r},${b}L${x + bw - r},${b}Q${x + bw},${b} ${x + bw},${b - r}L${x + bw},${y0}Z`;
  };
  return (
    <View onLayout={onLayout} style={{ height }}>
      {width > 0 ? (
        <Svg width={width} height={height}>
          {ticks.map((t) => <Line key={t} x1={left} x2={left + plotW} y1={Y(t)} y2={Y(t)} stroke={t === 0 ? c.text3 : c.grid} strokeWidth={t === 0 ? 1 : StyleSheet.hairlineWidth} />)}
          {data.map((d, i) => (
            <Path key={d.key} d={bar(i, d.value)} fill={d.value >= 0 ? c.pos : c.neg} opacity={idx === null || idx === i ? 1 : 0.35} />
          ))}
        </Svg>
      ) : null}
      {width > 0 ? ticks.map((t) => (
        <Text key={t} style={{ position: 'absolute', right: 0, top: Y(t) - 8, color: c.text3, fontSize: 10, width: right - 6, textAlign: 'right', ...NUM }}>{format(t)}</Text>
      )) : null}
      {width > 0 ? (
        <>
          <Text style={{ position: 'absolute', bottom: 0, left, color: c.text3, fontSize: 10 }}>{data[0].label}</Text>
          <Text style={{ position: 'absolute', bottom: 0, right, color: c.text3, fontSize: 10 }}>{data[n - 1].label}</Text>
        </>
      ) : null}
      {idx !== null && width > 0 ? (
        <Tip x={X(idx) + bw / 2} width={width}>
          <Text style={{ color: c.text2, fontSize: 11 }}>{tipTitle(data[idx])}</Text>
          <Text style={{ color: toneColor(c, toneOf(data[idx].value)), fontSize: 14, fontWeight: '700', ...NUM }}>{money(data[idx].value, { sign: true })}</Text>
          {data[idx].sub ? <Text style={{ color: c.text2, fontSize: 11 }}>{data[idx].sub}</Text> : null}
        </Tip>
      ) : null}
      {width > 0 ? <Scrub width={width} height={height} count={n} left={left + slot / 2} plotW={plotW - slot} onIndex={setIdx} /> : null}
    </View>
  );
}

/** Month calendar of daily results, Monday to Friday. days: Map(dayKey -> {net, trades}) */
export function MonthCalendar({ month, days, onDay }) {
  const c = useTheme();
  const [y, m] = month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = [];
  let week = new Array(5).fill(null);
  let maxAbs = 0;
  for (let d = 1; d <= last; d++) {
    const k = `${month}-${String(d).padStart(2, '0')}`;
    const r = days.get(k); if (r) maxAbs = Math.max(maxAbs, Math.abs(r.net));
  }
  for (let d = 1; d <= last; d++) {
    const dt = new Date(Date.UTC(y, m - 1, d));
    const wd = dt.getUTCDay();
    if (wd === 0 || wd === 6) { if (wd === 6 && week.some(Boolean)) { cells.push(week); week = new Array(5).fill(null); } continue; }
    const k = `${month}-${String(d).padStart(2, '0')}`;
    week[wd - 1] = { day: d, key: k, r: days.get(k) };
    if (wd === 5) { cells.push(week); week = new Array(5).fill(null); }
  }
  if (week.some(Boolean)) cells.push(week);
  void first;
  return (
    <View>
      <View style={{ flexDirection: 'row', marginBottom: 6 }}>
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((d) => <Text key={d} style={{ flex: 1, textAlign: 'center', color: c.text3, fontSize: 11, fontWeight: '600' }}>{d}</Text>)}
      </View>
      {cells.map((w, wi) => (
        <View key={wi} style={{ flexDirection: 'row', gap: 5, marginBottom: 5 }}>
          {w.map((cell, ci) => {
            if (!cell) return <View key={ci} style={{ flex: 1, height: 52 }} />;
            const net = cell.r?.net;
            const tone = toneOf(net);
            const strength = net && maxAbs ? 0.18 + 0.6 * Math.min(1, Math.abs(net) / maxAbs) : 0;
            const base = tone === 'pos' ? c.pos : tone === 'neg' ? c.neg : null;
            return (
              <Pressable key={ci} disabled={!cell.r} onPress={() => { tap(); onDay?.(cell.key); }}
                style={{ flex: 1, height: 52, borderRadius: 9, backgroundColor: c.surface2, overflow: 'hidden', padding: 5, justifyContent: 'space-between' }}>
                {base ? <View style={{ ...StyleSheet.absoluteFillObject, backgroundColor: base, opacity: strength }} /> : null}
                <Text style={{ color: c.text2, fontSize: 10, fontWeight: '600' }}>{cell.day}</Text>
                {cell.r ? <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: c.text, fontSize: 11, fontWeight: '700', ...NUM }}>{money(net, { sign: true, whole: true, compact: true })}</Text> : null}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** Horizontal share bars: [{ id, label, value, color }] */
export function SplitBars({ items, format = (v) => money(v, { sign: true }) }) {
  const c = useTheme();
  const maxAbs = Math.max(1, ...items.map((i) => Math.abs(i.value)));
  return (
    <View style={{ gap: 12 }}>
      {items.map((it) => (
        <View key={it.id}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
              <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: it.color, marginRight: 6 }} />
              <T v="sub" color={c.text} numberOfLines={1} style={{ flex: 1 }}>{it.label}</T>
            </View>
            <T v="num" color={toneColor(c, toneOf(it.value))} style={{ fontSize: 13 }}>{format(it.value)}</T>
          </View>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surface2, overflow: 'hidden' }}>
            <View style={{ width: `${(Math.abs(it.value) / maxAbs) * 100}%`, height: 6, borderRadius: 3, backgroundColor: it.color, opacity: it.value < 0 ? 0.5 : 1 }} />
          </View>
        </View>
      ))}
    </View>
  );
}

