// Loads the model from sample data or Supabase and keeps it fresh.
import { createContext, createElement, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { REFRESH_SECONDS } from '../config.js';
import { useSettings } from '../settings.js';
import { getClient } from '../supabase.js';
import { buildModel } from './normalize.js';
import { demoRaw } from './demo.js';
import { accessCheck, liveRaw, saveAccount, saveStrategy } from './live.js';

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

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    try {
      const raw = live ? await liveRaw(client) : demoRaw();
      setModel(buildModel(raw));
      setError(null);
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      busy.current = false;
      setLoading(false);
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
    const id = setInterval(() => { if (AppState.currentState === 'active') load(); }, REFRESH_SECONDS * 1000);
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') load(); });
    return () => { clearInterval(id); sub.remove(); };
  }, [auth, load]);

  const value = {
    model, error, loading, auth, user, client,
    mode: live ? 'live' : 'sample',
    reload: load,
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
