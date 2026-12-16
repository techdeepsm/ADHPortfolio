import { createContext, useContext, useEffect, useState } from 'react';

const Ctx = createContext(null);

function stored(key, fallback) {
  try { return localStorage.getItem(`adh.${key}`) ?? fallback; } catch { return fallback; }
}

export function AppStateProvider({ children, data }) {
  const [basis, setBasis] = useState(() => stored('basis', '50k'));
  const [system, setSystem] = useState(() => stored('system', 'all'));
  const [period, setPeriod] = useState(() => stored('period', '30d'));
  useEffect(() => {
    try {
      localStorage.setItem('adh.basis', basis);
      localStorage.setItem('adh.system', system);
      localStorage.setItem('adh.period', period);
    } catch { /* private mode */ }
  }, [basis, system, period]);
  return (
    <Ctx.Provider value={{ basis, setBasis, system, setSystem, period, setPeriod, ...data }}>
      {children}
    </Ctx.Provider>
  );
}

export function useApp() { return useContext(Ctx); }
