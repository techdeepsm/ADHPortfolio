import { ActivityIndicator, View } from 'react-native';
import { Stack } from 'expo-router/stack';
import { ThemeProvider, DarkTheme, DefaultTheme } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { SettingsProvider, useSettings } from '../lib/settings.js';
import { DataProvider } from '../lib/data/DataProvider.js';
import { useTheme } from '../ui/theme.js';

function Themed() {
  const c = useTheme();
  const { ready } = useSettings();
  useEffect(() => { SystemUI.setBackgroundColorAsync(c.bg).catch(() => {}); }, [c.bg]);
  const base = c.mode === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme = { ...base, colors: { ...base.colors, background: c.bg, card: c.bg, text: c.text, border: c.border, primary: c.brand } };
  if (!ready) return <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={c.brand} /></View>;
  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={c.mode === 'dark' ? 'light' : 'dark'} />
      <DataProvider>
        <Stack screenOptions={{
          headerStyle: { backgroundColor: c.bg },
          headerTintColor: c.text,
          headerTitleStyle: { fontWeight: '700' },
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: c.bg },
        }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="account/[id]" options={{ title: 'Account' }} />
          <Stack.Screen name="strategy/[id]" options={{ title: 'Strategy' }} />
          <Stack.Screen name="trade/[key]" options={{ title: 'Trade', presentation: 'modal' }} />
          <Stack.Screen name="day/[key]" options={{ title: 'Day' }} />
          <Stack.Screen name="system" options={{ title: 'System health' }} />
          <Stack.Screen name="settings" options={{ title: 'Settings' }} />
          <Stack.Screen name="connect" options={{ title: 'Connect live data' }} />
        </Stack>
      </DataProvider>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SettingsProvider>
        <Themed />
      </SettingsProvider>
    </SafeAreaProvider>
  );
}
