// Renders every screen with sample data in Node to catch errors without a browser.
import { createServer } from 'vite';

globalThis.location = { hash: '#/', search: '?demo', origin: 'http://localhost' };
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
globalThis.document = { visibilityState: 'visible' };

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const React = await import('react');
const { renderToString } = await import('react-dom/server');
const { AppStateProvider } = await vite.ssrLoadModule('/src/lib/AppState.jsx');
const { buildModel } = await vite.ssrLoadModule('/src/lib/data/normalize.js');
const { demoRaw } = await vite.ssrLoadModule('/src/lib/data/demo.js');
const Overview = (await vite.ssrLoadModule('/src/pages/Overview.jsx')).default;
const A = await vite.ssrLoadModule('/src/pages/Accounts.jsx');
const S = await vite.ssrLoadModule('/src/pages/Strategies.jsx');
const Trades = (await vite.ssrLoadModule('/src/pages/Trades.jsx')).default;
const Performance = (await vite.ssrLoadModule('/src/pages/Performance.jsx')).default;
const System = (await vite.ssrLoadModule('/src/pages/System.jsx')).default;

const model = buildModel(demoRaw());
const data = { model, error: null, loading: false, reload: () => {}, mode: 'demo' };
const h = React.createElement;
const pages = {
  overview: h(Overview),
  accounts: h(A.AccountsList),
  account: h(A.AccountDetail, { id: model.accounts[0].id }),
  strategies: h(S.StrategiesList, { query: {} }),
  strategy: h(S.StrategyDetail, { id: model.strategies[0].id }),
  trades: h(Trades, { query: {} }),
  performance: h(Performance),
  system: h(System),
};
let fail = 0;
for (const [name, el] of Object.entries(pages)) {
  for (const basis of ['50k', 'actual']) {
    try {
      globalThis.localStorage.getItem = (k) => (k === 'adh.basis' ? basis : k === 'adh.period' ? '90d' : null);
      const html = renderToString(h(AppStateProvider, { data }, el));
      if (html.includes('NaN') || html.includes('undefined')) { fail++; console.log(`WARN ${name} ${basis}: NaN/undefined in output`); }
      else console.log(`ok   ${name} ${basis} (${html.length} chars)`);
    } catch (e) {
      fail++; console.log(`FAIL ${name} ${basis}: ${e.stack.split('\n').slice(0, 4).join(' | ')}`);
    }
  }
}
await vite.close();
process.exit(fail ? 1 : 0);
