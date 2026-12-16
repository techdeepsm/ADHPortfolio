// App-wide settings that don't change at run time.
// Live connection values can come from the build (EXPO_PUBLIC_*) or be typed in
// on the Connect screen; the typed ones win.
// Deepu's adh-portfolio-hub project. The publishable key is meant to ship inside apps: it only reads
// data for a signed-in user on the app_users access list (row level security). Never put the secret key here.
const PROJECT_URL = 'https://rqactgjtuvrgwfofjhnw.supabase.co';
const PROJECT_PUBLISHABLE_KEY = 'sb_publishable_EcIMdR_Vwdr1lJ-3gKVwvg_6nEApz5z';
export const BUILD_SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || PROJECT_URL;
export const BUILD_SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || PROJECT_PUBLISHABLE_KEY;
export const HISTORY_DAYS = Number(process.env.EXPO_PUBLIC_HISTORY_DAYS || 180);

export const REFRESH_SECONDS = 30;
export const BASIS_BALANCE = 50000;

// How old a status may be before the app flags it (seconds)
export const STALE = { vps: 120, account: 120, heartbeat: 60 };
