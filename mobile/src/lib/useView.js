// What every screen needs: data, your settings and the chosen period.
import { useMemo } from 'react';
import { useData } from './data/DataProvider.js';
import { useSettings } from './settings.js';
import { periodRange } from './filters.js';

export function useView() {
  const data = useData();
  const settings = useSettings();
  const { model } = data;
  const range = useMemo(() => (model ? periodRange(settings.period, model) : null), [model, settings.period]);
  const accById = useMemo(() => new Map((model?.accounts || []).map((a) => [a.id, a])), [model]);
  const stratById = useMemo(() => new Map((model?.strategies || []).map((s) => [s.id, s])), [model]);
  return { ...data, settings, basis: settings.basis, period: settings.period, system: settings.system, range, accById, stratById };
}
