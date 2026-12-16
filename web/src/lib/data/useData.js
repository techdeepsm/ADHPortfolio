import { useCallback, useEffect, useRef, useState } from 'react';
import { DATA_MODE, REFRESH_SECONDS } from '../config.js';
import { buildModel } from './normalize.js';
import { demoRaw } from './demo.js';
import { liveRaw } from './live.js';

export function useData(enabled = true) {
  const [model, setModel] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const busy = useRef(false);

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    try {
      const raw = DATA_MODE === 'live' ? await liveRaw() : demoRaw();
      setModel(buildModel(raw));
      setError(null);
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    load();
    if (DATA_MODE !== 'live') return undefined;
    const id = setInterval(() => { if (document.visibilityState === 'visible') load(); }, REFRESH_SECONDS * 1000);
    return () => clearInterval(id);
  }, [enabled, load]);

  return { model, error, loading, reload: load, mode: DATA_MODE };
}
