// Your choices on this phone, kept between launches.
import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BUILD_SUPABASE_KEY, BUILD_SUPABASE_URL } from './config.js';

const KEY = 'adh.settings.v1';
const hasBuildLive = !!(BUILD_SUPABASE_URL && BUILD_SUPABASE_KEY);

export const DEFAULTS = {
  basis: '50k', // '50k' or 'actual'
  theme: 'dark', // 'dark', 'light' or 'system'
  period: '30d',
  system: 'all',
  source: hasBuildLive ? 'live' : 'sample', // 'sample' or 'live'
  url: '',
  key: '',
};

const Ctx = createContext(null);

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(DEFAULTS);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((s) => { if (s) setSettings({ ...DEFAULTS, ...JSON.parse(s) }); })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  const update = useCallback((patch) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const value = useMemo(() => {
    const url = (settings.url || BUILD_SUPABASE_URL || '').trim().replace(/\/+$/, '');
    const key = (settings.key || BUILD_SUPABASE_KEY || '').trim();
    return { ...settings, ready, update, liveUrl: url, liveKey: key, liveConfigured: !!(url && key) };
  }, [settings, ready, update]);

  return createElement(Ctx.Provider, { value }, children);
}

export function useSettings() {
  return useContext(Ctx);
}
