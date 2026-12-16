import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY, DATA_MODE } from './config.js';

// Only the publishable key ever goes in the website. The service key stays on the VPS collectors.
export const supabase = DATA_MODE === 'live'
  ? createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } })
  : null;
