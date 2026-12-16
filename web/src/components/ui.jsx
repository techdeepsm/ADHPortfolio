import { money, pct, toneOf } from '../lib/format.js';
import { systemColor } from '../lib/colors.js';

export function Pnl({ v, whole = false }) {
  return <span className={`pnl ${toneOf(v)}`}>{money(v, { sign: true, whole })}</span>;
}

export function Kpi({ label, value, sub, tone }) {
  return (
    <div className="kpi">
      <div className="kpi-label">{label}</div>
      <div className={`kpi-value ${tone || ''}`}>{value}</div>
      {sub && <div className="kpi-sub">{sub}</div>}
    </div>
  );
}

export function Card({ title, right, children, className = '' }) {
  return (
    <section className={`card ${className}`}>
      {(title || right) && (
        <header className="card-head">
          {title && <h2>{title}</h2>}
          {right && <div className="card-right">{right}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function SystemTag({ id, name }) {
  return (
    <span className="sys-tag"><i className="dot" style={{ background: systemColor(id) }} />{name || id}</span>
  );
}

const STATUS = {
  ok: { icon: '●', text: 'OK' },
  warn: { icon: '▲', text: 'Late' },
  bad: { icon: '■', text: 'Stopped' },
  off: { icon: '○', text: 'Off' },
};
export function Status({ level, text }) {
  const s = STATUS[level] || STATUS.off;
  return <span className={`status status-${level}`}><span aria-hidden="true">{s.icon}</span> {text || s.text}</span>;
}

export function Badge({ children, tone = 'plain' }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function WinRate({ v }) {
  return <span>{pct(v, 0)}</span>;
}

export function Segmented({ value, options, onChange, label }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value}
          className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Select({ value, options, onChange, label }) {
  return (
    <label className="select">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}
