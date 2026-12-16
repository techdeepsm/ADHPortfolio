import { useMemo, useState } from 'react';
import { useWidth } from './useWidth.js';
import { niceTicks, shortMoney, xTickIndexes } from './scale.js';
import { dayLabel, money } from '../lib/format.js';

// Signed bars (profit up in blue, loss down in red) with a hover readout per bar.
// points: [{ x, y, detail }]; xLabel formats x.
export default function BarChart({ points, height = 220, yFormat = (v) => money(v, { sign: true }), xLabel = dayLabel, label }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const m = { l: 56, r: 12, t: 10, b: 26 };
  const iw = Math.max(10, width - m.l - m.r);
  const ih = height - m.t - m.b;
  const { lo, hi, ticks } = useMemo(() => {
    let mn = 0, mx = 0;
    for (const p of points) { mn = Math.min(mn, p.y); mx = Math.max(mx, p.y); }
    return niceTicks(mn, mx, 4);
  }, [points]);
  if (!points.length) return <div className="empty">No trades in this period.</div>;

  const slot = iw / points.length;
  const bw = Math.max(1, Math.min(28, slot - 2));
  const y = (v) => m.t + ih - ((v - lo) / (hi - lo || 1)) * ih;
  const r = Math.min(4, bw / 2);

  const bar = (p, i) => {
    const x0 = m.l + i * slot + (slot - bw) / 2;
    const y0 = y(0), y1 = y(p.y);
    const h = Math.abs(y1 - y0);
    if (h < 0.5) return `M${x0},${y0}h${bw}v0.5h${-bw}Z`;
    const rr = Math.min(r, h);
    if (p.y >= 0) {
      return `M${x0},${y0}V${y1 + rr}Q${x0},${y1} ${x0 + rr},${y1}H${x0 + bw - rr}Q${x0 + bw},${y1} ${x0 + bw},${y1 + rr}V${y0}Z`;
    }
    return `M${x0},${y0}V${y1 - rr}Q${x0},${y1} ${x0 + rr},${y1}H${x0 + bw - rr}Q${x0 + bw},${y1} ${x0 + bw},${y1 - rr}V${y0}Z`;
  };

  const hp = hover !== null ? points[hover] : null;
  const tipLeft = hover !== null ? Math.min(Math.max(m.l + hover * slot + slot / 2 + 10, 0), width - 190) : 0;

  return (
    <div className="chart" ref={ref}>
      <div className="chart-box" style={{ height }}>
        <svg width={width} height={height} role="img" aria-label={label || 'Bar chart'} tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') setHover((h) => Math.max(0, (h ?? points.length) - 1));
            if (e.key === 'ArrowRight') setHover((h) => Math.min(points.length - 1, (h ?? -1) + 1));
            if (e.key === 'Escape') setHover(null);
          }}
          onFocus={() => setHover((h) => h ?? points.length - 1)} onBlur={() => setHover(null)}
          onPointerLeave={() => setHover(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={m.l} x2={m.l + iw} y1={y(t)} y2={y(t)} className={t === 0 ? 'axis-zero' : 'grid'} />
              <text x={m.l - 8} y={y(t)} dy="0.32em" textAnchor="end" className="tick">{shortMoney(t)}</text>
            </g>
          ))}
          {xTickIndexes(points.length).map((i) => (
            <text key={i} x={m.l + i * slot + slot / 2} y={height - 6} textAnchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'} className="tick">{xLabel(points[i].x)}</text>
          ))}
          {points.map((p, i) => (
            <g key={p.x} onPointerEnter={() => setHover(i)}>
              <rect x={m.l + i * slot} y={m.t} width={slot} height={ih} fill="transparent" />
              <path d={bar(p, i)} className={`bar ${p.y >= 0 ? 'bar-pos' : 'bar-neg'} ${hover === i ? 'bar-hover' : ''}`} />
            </g>
          ))}
        </svg>
        {hp && (
          <div className="tooltip" style={{ left: tipLeft, top: 8 }}>
            <div className="tip-title">{xLabel(hp.x, { year: true })}</div>
            <div className="tip-row"><strong>{yFormat(hp.y)}</strong></div>
            {hp.detail && <div className="tip-sub">{hp.detail}</div>}
          </div>
        )}
      </div>
    </div>
  );
}
