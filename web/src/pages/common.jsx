import { useApp } from '../lib/AppState.jsx';
import { PERIODS } from '../lib/filters.js';
import { Segmented, Select } from '../components/ui.jsx';
import { dayLabel } from '../lib/format.js';

export function PeriodBar({ range, extra }) {
  const { period, setPeriod } = useApp();
  return (
    <div className="filters">
      <Select label="Period" value={period} onChange={setPeriod} options={PERIODS} />
      <span className="range">{range.from === range.to ? dayLabel(range.from, { year: true }) : `${dayLabel(range.from)} to ${dayLabel(range.to, { year: true })}`}</span>
      {extra}
    </div>
  );
}

export function SystemFilter() {
  const { system, setSystem, model } = useApp();
  const opts = [{ value: 'all', label: 'All' }, ...model.systems.filter((s) => s.id !== 'other' || model.trades.some((t) => t.system_id === 'other')).map((s) => ({ value: s.id, label: s.name }))];
  return <Segmented label="System" value={system} onChange={setSystem} options={opts} />;
}

export function basisNote(basis) {
  return basis === '50k' ? 'Trade results scaled to a $50,000 account' : 'Trade results in account dollars';
}
