import { Platform, StyleSheet, View, ActivityIndicator } from 'react-native';
import { Tabs } from 'expo-router/tabs';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../ui/theme.js';
import { useData } from '../../lib/data/DataProvider.js';
import { tap, T, Button } from '../../ui/kit.js';
import { Logo } from '../../ui/Logo.js';
import SignIn from '../../ui/SignIn.js';
import { useSettings } from '../../lib/settings.js';

const ICONS = {
  index: ['home', 'home-outline'],
  accounts: ['wallet', 'wallet-outline'],
  strategies: ['layers', 'layers-outline'],
  trades: ['swap-vertical', 'swap-vertical-outline'],
  analytics: ['stats-chart', 'stats-chart-outline'],
};

function Loading({ error, onRetry }) {
  const c = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
      <Logo size={64} />
      <T v="h2" style={{ marginTop: 18 }}>ADH Portfolio Hub</T>
      {error ? (
        <>
          <T v="sub" style={{ marginTop: 10, textAlign: 'center' }}>Couldn't load your data: {error}</T>
          <Button title="Try again" icon="refresh" onPress={onRetry} style={{ marginTop: 18, alignSelf: 'stretch' }} />
        </>
      ) : <ActivityIndicator color={c.brand} style={{ marginTop: 18 }} />}
    </View>
  );
}

export default function TabsLayout() {
  const c = useTheme();
  const { model, error, auth, reload } = useData();
  const { update } = useSettings();

  if (auth === 'signed-out' || auth === 'no-access' || auth === 'not-set-up') return <SignIn onUseSample={() => update({ source: 'sample' })} />;
  if (!model) return <Loading error={auth === 'checking' ? null : error} onRetry={reload} />;

  return (
    <Tabs
      screenListeners={{ tabPress: () => tap() }}
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: c.brand,
        tabBarInactiveTintColor: c.text3,
        tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border, borderTopWidth: StyleSheet.hairlineWidth, height: Platform.OS === 'ios' ? 86 : 64, paddingTop: 6 },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600', marginBottom: Platform.OS === 'ios' ? 0 : 8 },
        tabBarIcon: ({ focused, color }) => <Ionicons name={ICONS[route.name]?.[focused ? 0 : 1] || 'ellipse'} size={23} color={color} />,
      })}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="accounts" options={{ title: 'Accounts' }} />
      <Tabs.Screen name="strategies" options={{ title: 'Strategies' }} />
      <Tabs.Screen name="trades" options={{ title: 'Trades' }} />
      <Tabs.Screen name="analytics" options={{ title: 'Analytics' }} />
    </Tabs>
  );
}
