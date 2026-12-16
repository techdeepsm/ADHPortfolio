// Colours, spacing and type for ADH Portfolio Hub. Dark is the default look.
import { useColorScheme } from 'react-native';
import { useSettings } from '../lib/settings.js';

const dark = {
  mode: 'dark',
  bg: '#07090E',
  surface: '#10151F',
  surface2: '#171E2B',
  surface3: '#1F2838',
  border: '#232C3B',
  text: '#F2F5FA',
  text2: '#A1ABBC',
  text3: '#667287',
  brand: '#E6B450', // ADH gold
  brandInk: '#1A1305',
  pos: '#2FD67F',
  neg: '#FF5C61',
  warn: '#F5B83D',
  posBg: 'rgba(47,214,127,0.13)',
  negBg: 'rgba(255,92,97,0.13)',
  warnBg: 'rgba(245,184,61,0.14)',
  // Each system keeps its own colour everywhere.
  sys: { aztec: '#4C8DFF', neuralith: '#FF8A3D', other: '#2EC4C9' },
  total: '#F2F5FA',
  grid: '#1A2130',
  heroA: '#18202F',
  heroB: '#0E131C',
};

const light = {
  mode: 'light',
  bg: '#F3F5F9',
  surface: '#FFFFFF',
  surface2: '#EEF1F6',
  surface3: '#E3E8F0',
  border: '#E0E5ED',
  text: '#0D1320',
  text2: '#566175',
  text3: '#8792A5',
  brand: '#B7861F',
  brandInk: '#FFFFFF',
  pos: '#0E9F56',
  neg: '#D7373D',
  warn: '#B97A07',
  posBg: 'rgba(14,159,86,0.10)',
  negBg: 'rgba(215,55,61,0.10)',
  warnBg: 'rgba(185,122,7,0.12)',
  sys: { aztec: '#2563EB', neuralith: '#E2620F', other: '#0E9AA0' },
  total: '#0D1320',
  grid: '#E9EDF3',
  heroA: '#FFFFFF',
  heroB: '#F1F4F9',
};

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 20, xxl: 28 };
export const radius = { s: 8, m: 12, l: 18, xl: 24, pill: 999 };

export function useTheme() {
  const scheme = useColorScheme();
  const { theme } = useSettings();
  const mode = theme === 'system' ? (scheme === 'light' ? 'light' : 'dark') : theme;
  return mode === 'light' ? light : dark;
}

export function toneColor(c, tone) {
  return tone === 'pos' ? c.pos : tone === 'neg' ? c.neg : c.text2;
}

export function systemColor(c, id) {
  return c.sys[id] || c.text2;
}

export const SYSTEM_NAMES = { aztec: 'Aztec', neuralith: 'Neuralith', other: 'Other' };
