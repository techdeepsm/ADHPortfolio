const env = import.meta.env || {};

export const SUPABASE_URL = env.VITE_SUPABASE_URL || '';
export const SUPABASE_KEY = env.VITE_SUPABASE_PUBLISHABLE_KEY || '';
export const HISTORY_DAYS = Number(env.VITE_HISTORY_DAYS || 180);

const forceDemo =
  typeof location !== 'undefined' && new URLSearchParams(location.search).has('demo');

// Live only when both Supabase values are set and demo isn't forced.
export const DATA_MODE =
  forceDemo || env.VITE_DATA_MODE === 'demo' || !SUPABASE_URL || !SUPABASE_KEY ? 'demo' : 'live';

export const REFRESH_SECONDS = 30;
export const BASIS_BALANCE = 50000;

// How old a status may be before the app flags it (seconds)
export const STALE = { vps: 120, account: 120, heartbeat: 60 };
