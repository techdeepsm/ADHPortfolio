import { useState } from 'react';
import { useApp } from '../lib/AppState.jsx';
import { healthSummary } from '../lib/health.js';
import { ago, dateTime } from '../lib/format.js';
import { DATA_MODE, HISTORY_DAYS, REFRESH_SECONDS, STALE } from '../lib/config.js';
import Table from '../components/Table.jsx';
import { Card, Status, SystemTag } from '../components/ui.jsx';

function Payload({ p }) {
  const [open, setOpen] = useState(false);
  if (!p) return <span className="muted">–</span>;
  const keys = Object.keys(p);
  const short = keys.slice(0, 3).map((k) => `${k}: ${typeof p[k] === 'object' ? '…' : String(p[k])}`).join(' · ');
  return (
    <div>
      <button type="button" className="linklike" onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}>{open ? 'Hide' : short || 'Show'}</button>
      {open && <pre className="payload">{JSON.stringify(p, null, 2)}</pre>}
    </div>
  );
}

export default function System() {
  const { model } = useApp();
  const h = healthSummary(model);
  const sysName = new Map(model.systems.map((s) => [s.id, s.name]));
  return (
    <div className="page">
      <Card title="Collectors on each VPS">
        <Table rowKey={(v) => v.id} rows={h.vps} sortKey="name" sortDir="asc" empty="No collector has reported yet. Once the collector runs on a VPS, it shows here."
          columns={[
            { key: 'name', label: 'VPS', render: (v) => v.name || v.id },
            { key: 'status', label: 'Status', render: (v) => <Status level={v.level} text={ago(v.last_seen)} />, sort: (v) => v.last_seen },
            { key: 'collector_version', label: 'Collector version' },
          ]} />
        <p className="muted small">Late after {STALE.vps} seconds without a report.</p>
      </Card>
      <Card title="Accounts">
        <Table rowKey={(a) => a.id} rows={h.accounts} sortKey="updated"
          columns={[
            { key: 'display', label: 'Account' },
            { key: 'connected', label: 'MT5 connected', render: (a) => (a.connected === false ? <Status level="bad" text="No" /> : a.connected ? <Status level="ok" text="Yes" /> : '–') },
            { key: 'trade_allowed', label: 'Trading allowed', render: (a) => (a.trade_allowed === false ? <Status level="warn" text="No" /> : a.trade_allowed ? 'Yes' : '–') },
            { key: 'updated', label: 'Last update', render: (a) => <Status level={a.level} text={ago(a.updated_at)} />, sort: (a) => a.updated_at },
          ]} />
      </Card>
      <Card title="Live status from the EAs and strategies">
        <Table rowKey={(x) => x.source} rows={h.heartbeats} sortKey="age" empty="No status files found yet."
          columns={[
            { key: 'system', label: 'System', render: (x) => <SystemTag id={x.system_id} name={sysName.get(x.system_id)} />, sort: (x) => x.system_id },
            { key: 'strategy_key', label: 'Strategy' },
            { key: 'login', label: 'Account' },
            { key: 'magic', label: 'Magic', num: true },
            { key: 'age', label: 'File written', render: (x) => <Status level={x.level} text={ago(x.file_time)} />, sort: (x) => x.file_time },
            { key: 'payload', label: 'What it says', render: (x) => <Payload p={x.payload} /> },
          ]} />
        <p className="muted small">Late after {STALE.heartbeat} seconds. These files are copied as they are; the app never writes to them.</p>
      </Card>
      <Card title="About this data">
        <dl className="facts">
          <div><dt>Source</dt><dd>{DATA_MODE === 'live' ? 'Your Supabase database' : 'Sample data (not your accounts)'}</dd></div>
          <div><dt>Loaded</dt><dd>{dateTime(model.loadedAt)}</dd></div>
          <div><dt>Trades loaded</dt><dd>{model.trades.length}, last {HISTORY_DAYS} days</dd></div>
          <div><dt>Refresh</dt><dd>{DATA_MODE === 'live' ? `Every ${REFRESH_SECONDS} seconds` : 'Not needed'}</dd></div>
        </dl>
      </Card>
    </div>
  );
}
