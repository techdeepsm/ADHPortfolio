import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

let current = null;

// One client per project address and key; a new one when you change them.
export function getClient(url, key) {
  if (!url || !key) return null;
  if (current && current.url === url && current.key === key) return current.client;
  const client = createClient(url, key, {
    auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
  });
  current = { url, key, client };
  return client;
}
