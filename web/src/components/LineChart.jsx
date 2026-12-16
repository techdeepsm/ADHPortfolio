import { useMemo, useState } from 'react';
import { useWidth } from './useWidth.js';
import { niceTicks, shortMoney, xTickIndexes } from './scale.js';
import { dayLabel, money } from '../lib/format.js';

// Lines over trading days on one y axis. series: [{ id, name, color, points: [{ x: 'YYYY-MM-DD', y }] }]
export default function LineChart({ series, height = 260, yFormat = money, tickFormat = shortMoney, area = false, label }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const days = series[0]?.points.map((p) => p.x) || [];
  const direct = series.length <= 4 && width >= 520;
  const m = { l: 56, r: direct ? 118 : 16, t: 10, b: 26 };
  const iw = Math.max(10, width - m.l - m.r);
  const ih = height - m.t - m.b;

  const { lo, hi, ticks } = useMemo(() => {
    let mn = 0, mx = 0;
    for (const s of series) for (const p of s.points) { mn = Math.min(mn, p.y); mx = Math.max(mx, p.y); }
    return niceTicks(mn, mx, 4);
  }, [series]);

  if (!days.length) return <div className="empty">No trades in this period.</div>;

  const x = (i) => m.l + (days.length === 1 ? iw / 2 : (i * iw) / (days.length - 1));
  const y = (v) => m.t + ih - ((v - lo) / (hi - lo || 1)) * ih;
  const path = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join('');

  // End labels, pushed apart so they don't overlap
  const ends = direct
    ? series.map((s) => ({ s, y: y(s.points[s.points.length - 1].y) })).sort((a, b) => a.y - b.y)
    : [];
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 15) ends[i].y = ends[i - 1].y + 15;

  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * width;
    const i = Math.round(((px - m.l) / iw) * (days.length - 1));
    setHover(Math.max(0, Math.min(days.length - 1, i)));
  };
  const onKey = (e) => {
    if (e.key === 'ArrowLeft') setHover((h) => Math.max(0, (h ?? days.length) - 1));
    if (e.key === 'ArrowRight') setHover((h) => Math.min(days.length - 1, (h ?? -1) + 1));
    if (e.key === 'Escape') setHover(null);
  };

  const tipLeft = hover !== null ? Math.min(Math.max(x(hover) + 12, 0), width - 190) : 0;

  return (
    <div className="chart" ref={ref}>
      {series.length >= 2 && (
        <div className="legend" aria-hidden={direct}>
          {series.map((s) => (
            <span key={s.id}><i className="key-line" style={{ background: s.color }} />{s.name}</span>
          ))}
        </div>
      )}
      <div className="chart-box" style={{ height }}>
        <svg width={width} height={height} role="img" aria-label={label || 'Line chart'}
          tabIndex={0} onPointerMove={onMove} onPointerLeave={() => setHover(null)} onKeyDown={onKey}
          onFocus={() => setHover((h) => h ?? days.length - 1)} onBlur={() => setHover(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={m.l} x2={m.l + iw} y1={y(t)} y2={y(t)} className={t === 0 ? 'axis-zero' : 'grid'} />
              <text x={m.l - 8} y={y(t)} dy="0.32em" textAnchor="end" className="tick">{tickFormat(t)}</text>
            </g>
          ))}
          {xTickIndexes(days.length).map((i) => (
            <text key={i} x={x(i)} y={height - 6} textAnchor={i === 0 ? 'start' : i === days.length - 1 ? 'end' : 'middle'} className="tick">{dayLabel(days[i])}</text>
          ))}
          {area && series.length === 1 && (
            <path d={`${path(series[0].points)}L${x(days.length - 1)},${y(0)}L${x(0)},${y(0)}Z`} style={{ fill: series[0].color }} className="area" />
          )}
          {series.map((s) => (
            <path key={s.id} d={path(s.points)} fill="none" style={{ stroke: s.color }} strokeWidth={s.strong ? 2.5 : 2} strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {ends.map(({ s, y: ly }) => (
            <g key={s.id}>
              <circle cx={x(days.length - 1)} cy={y(s.points[s.points.length - 1].y)} r={3.5} style={{ fill: s.color }} className="ring" />
              <text x={m.l + iw + 10} y={ly} dy="0.32em" className="end-label">{s.name}</text>
            </g>
          ))}
          {hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={m.t} y2={m.t + ih} className="crosshair" />
              {series.map((s) => (
                <circle key={s.id} cx={x(hover)} cy={y(s.points[hover].y)} r={4} style={{ fill: s.color }} className="ring" />
              ))}
            </g>
          )}
        </svg>
        {hover !== null && (
          <div className="tooltip" style={{ left: tipLeft, top: 8 }}>
            <div className="tip-title">{dayLabel(days[hover], { year: true })}</div>
            {[...series].sort((a, b) => b.points[hover].y - a.points[hover].y).map((s) => (
              <div key={s.id} className="tip-row">
                <i className="key-line" style={{ background: s.color }} />
                <strong>{yFormat(s.points[hover].y)}</strong>
                <span>{s.name}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
