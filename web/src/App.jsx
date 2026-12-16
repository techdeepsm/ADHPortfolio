import { useEffect, useState } from 'react';
import { DATA_MODE } from './lib/config.js';
import { supabase } from './lib/supabase.js';
import { accessCheck } from './lib/data/live.js';
import { useData } from './lib/data/useData.js';
import { AppStateProvider, useApp } from './lib/AppState.jsx';
import { useRoute, href } from './lib/router.js';
import { Segmented } from './components/ui.jsx';
import { healthSummary } from './lib/health.js';
import { ago } from './lib/format.js';
import Overview from './pages/Overview.jsx';
import { AccountsList, AccountDetail } from './pages/Accounts.jsx';
import { StrategiesList, StrategyDetail } from './pages/Strategies.jsx';
import Trades from './pages/Trades.jsx';
import Performance from './pages/Performance.jsx';
import System from './pages/System.jsx';
import { Login, NoAccess } from './pages/Login.jsx';

const NAV = [
  { path: '/', label: 'Overview' },
  { path: '/accounts', label: 'Accounts' },
  { path: '/strategies', label: 'Strategies' },
  { path: '/trades', label: 'Trades' },
  { path: '/performance', label: 'Performance' },
  { path: '/system', label: 'System' },
];

function Page({ route }) {
  const parts = route.path.split('/').filter(Boolean);
  const id = parts[1] ? decodeURIComponent(parts[1]) : null;
  switch (parts[0]) {
    case undefined: return <Overview />;
    case 'accounts': return id ? <AccountDetail id={id} /> : <AccountsList />;
    case 'strategies': return id ? <StrategyDetail id={id} /> : <StrategiesList query={route.query} />;
    case 'trades': return <Trades key={JSON.stringify(route.query)} query={route.query} />;
    case 'performance': return <Performance />;
    case 'system': return <System />;
    default: return <Overview />;
  }
}

function Shell({ user }) {
  const route = useRoute();
  const { basis, setBasis, model, loading, error, reload } = useApp();
  const problems = model ? healthSummary(model).problems : 0;
  const active = (p) => (p === '/' ? route.path === '/' : route.path.startsWith(p));
  return (
    <div className="shell">
      <aside className="side">
        <a className="brand" href={href('/')}>ADH <span>Portfolio Hub</span></a>
        <nav>
          {NAV.map((n) => (
            <a key={n.path} href={href(n.path)} className={active(n.path) ? 'on' : ''} aria-current={active(n.path) ? 'page' : undefined}>
              {n.label}{n.path === '/system' && problems > 0 ? <span className="count" aria-label={`${problems} items need a look`}>{problems}</span> : null}
            </a>
          ))}
        </nav>
        <div className="side-foot">
          {DATA_MODE === 'live' && user && (
            <>
              <div className="muted small">{user.email}</div>
              <button type="button" className="linklike" onClick={() => supabase.auth.signOut()}>Sign out</button>
            </>
          )}
        </div>
      </aside>
      <main>
        <header className="top">
          <h1>{NAV.find((n) => active(n.path))?.label || 'Overview'}</h1>
          <div className="top-right">
            <Segmented label="Money shown as" value={basis} onChange={setBasis}
              options={[{ value: '50k', label: '$50k basis' }, { value: 'actual', label: 'Account $' }]} />
            <button type="button" className="btn" onClick={reload} disabled={loading}>{loading ? 'Loading…' : 'Refresh'}</button>
          </div>
        </header>
        {DATA_MODE === 'demo' && (
          <div className="banner">Sample data, not your accounts. The app switches to your live data once it's connected to Supabase.</div>
        )}
        {error && <div className="banner bad" role="alert">Couldn't load data: {error}{model ? ` Showing what loaded ${ago(model.loadedAt)}.` : ''}</div>}
        {model ? <div className={loading ? 'dim' : ''}><Page route={route} /></div> : !error && <div className="empty">Loading…</div>}
      </main>
    </div>
  );
}

function WithData({ user }) {
  const data = useData(true);
  return (
    <AppStateProvider data={data}>
      <Shell user={user} />
    </AppStateProvider>
  );
}

export default function App() {
  const [session, setSession] = useState(undefined);
  const [allowed, setAllowed] = useState(undefined);

  useEffect(() => {
    if (DATA_MODE !== 'live') return undefined;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (DATA_MODE !== 'live' || !session) { setAllowed(undefined); return; }
    accessCheck(session.user.id).then(setAllowed).catch(() => setAllowed(false));
  }, [session]);

  if (DATA_MODE !== 'live') return <WithData user={null} />;
  if (session === undefined) return <div className="empty">Loading…</div>;
  if (!session) return <Login />;
  if (allowed === undefined) return <div className="empty">Checking access…</div>;
  if (!allowed) return <NoAccess user={session.user} />;
  return <WithData user={session.user} />;
}
