// Loads the model from sample data or Supabase and keeps it fresh.
import { createContext, createElement, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { REFRESH_SECONDS } from '../config.js';
import { useSettings } from '../settings.js';
import { getClient } from '../supabase.js';
import { buildModel } from './normalize.js';
import { demoRaw } from './demo.js';
import { accessCheck, liveRaw, liveStates, mergeLive, saveAccount, saveStrategy, subscribeLive, touchViewer } from './live.js';

const VIEWER_SECONDS = 30;   // how often the app tells the collectors it is open

const Ctx = createContext(null);

// auth: 'sample' | 'checking' | 'signed-out' | 'no-access' | 'ok' | 'not-set-up'
export function DataProvider({ children }) {
  const s = useSettings();
  const live = s.ready && s.source === 'live';
  const client = live ? getClient(s.liveUrl, s.liveKey) : null;

  const [model, setModel] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [auth, setAuth] = useState('checking');
  const [user, setUser] = useState(null);
  const busy = useRef(false);
  const rawRef = useRef(null);          // last full load
  const liveRows = useRef({});          // vps_id -> newest live_state row
  const [liveInfo, setLiveInfo] = useState({ status: 'off', at: null });

  const rebuild = useCallback(() => {
    if (rawRef.current) setModel(buildModel(mergeLive(rawRef.current, liveRows.current)));
  }, []);

  // quiet === true: no pull-to-refresh spinner (timer and real-time reloads)
  const again = useRef(false);
  const load = useCallback(async (quiet) => {
    if (busy.current) { again.current = true; return; }
    busy.current = true;
    if (quiet !== true) setLoading(true);
    try {
      const raw = live ? await liveRaw(client) : demoRaw();
      rawRef.current = raw;
      setModel(buildModel(live ? mergeLive(raw, liveRows.current) : raw));
      setError(null);
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      busy.current = false;
      setLoading(false);
      if (again.current) { again.current = false; load(true); }
    }
  }, [live, client]);

  // Who is signed in (live only)
  useEffect(() => {
    if (!s.ready) return undefined;
    if (!live) { setAuth('sample'); setUser(null); return undefined; }
    if (!client) { setAuth('not-set-up'); setModel(null); return undefined; }
    let alive = true;
    const check = async (session) => {
      if (!alive) return;
      if (!session?.user) { setUser(null); setAuth('signed-out'); setModel(null); return; }
      setUser(session.user);
      try {
        const ok = await accessCheck(client, session.user.id);
        if (alive) setAuth(ok ? 'ok' : 'no-access');
      } catch (e) {
        if (alive) { setAuth('ok'); setError(e.message); }
      }
    };
    setAuth('checking');
    client.auth.getSession().then(({ data }) => check(data.session));
    const { data: sub } = client.auth.onAuthStateChange((_e, session) => { check(session); });
    return () => { alive = false; sub?.subscription?.unsubscribe(); };
  }, [s.ready, live, client]);

  // Load when allowed, then refresh every 30 s while the app is open (live only)
  useEffect(() => {
    const allowed = auth === 'sample' || auth === 'ok';
    if (!allowed) return undefined;
    load();
    if (auth !== 'ok') return undefined;
    const id = setInterval(() => { if (AppState.currentState === 'active') load(true); }, REFRESH_SECONDS * 1000);
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') load(true); });
    return () => { clearInterval(id); sub.remove(); };
  }, [auth, load]);

  // Real time (live only): listen for live_state changes while the app is on screen
  useEffect(() => {
    if (auth !== 'ok' || !client) { setLiveInfo({ status: 'off', at: null }); return undefined; }
    let stop = null;
    let timer = null;
    const onRow = (row) => {
      const prev = liveRows.current[row.vps_id];
      liveRows.current = { ...liveRows.current, [row.vps_id]: row };
      setLiveInfo((x) => ({ ...x, at: new Date(row.updated_at) }));
      // new deals on that VPS: reload trades; otherwise just redraw with the new figures
      if (prev && prev.payload?.deals_rev !== row.payload?.deals_rev) load(true);
      else rebuild();
    };
    const start = () => {
      if (stop) return;
      setLiveInfo((x) => ({ ...x, status: 'connecting' }));
      touchViewer(client).catch(() => {});
      timer = setInterval(() => touchViewer(client).catch(() => {}), VIEWER_SECONDS * 1000);
      liveStates(client).then((rows) => {
        for (const r of rows) liveRows.current = { ...liveRows.current, [r.vps_id]: r };
        const newest = rows.reduce((m, r) => Math.max(m, new Date(r.updated_at).getTime()), 0);
        if (newest) setLiveInfo((x) => ({ ...x, at: new Date(newest) }));
        rebuild();
      }).catch(() => {});
      stop = subscribeLive(client, onRow, (st) => setLiveInfo((x) => ({ ...x, status: st })));
    };
    const pause = () => {
      if (stop) { stop(); stop = null; }
      if (timer) { clearInterval(timer); timer = null; }
      setLiveInfo((x) => ({ ...x, status: 'paused' }));
    };
    if (AppState.currentState !== 'background') start();
    const sub = AppState.addEventListener('change', (st) => (st === 'active' ? start() : st === 'background' ? pause() : null));
    return () => { sub.remove(); pause(); };
  }, [auth, client, load, rebuild]);

  const value = {
    model, error, loading, auth, user, client, liveInfo,
    mode: live ? 'live' : 'sample',
    reload: () => load(),
    signIn: async (email, password) => {
      const { error: e } = await client.auth.signInWithPassword({ email: email.trim(), password });
      if (e) throw new Error(e.message);
    },
    signOut: async () => { if (client) await client.auth.signOut(); },
    saveAccount: async (id, patch) => { await saveAccount(client, id, patch); await load(); },
    saveStrategy: async (id, patch) => { await saveStrategy(client, id, patch); await load(); },
  };
  return createElement(Ctx.Provider, { value }, children);
}

export function useData() {
  return useContext(Ctx);
}
