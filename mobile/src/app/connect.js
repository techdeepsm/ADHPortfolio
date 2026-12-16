// Where live data comes from.
import { View } from 'react-native';
import { useView } from '../lib/useView.js';
import { BUILD_SUPABASE_URL } from '../lib/config.js';
import { space, useTheme } from '../ui/theme.js';
import { Button, Card, Screen, SectionHeader, T, Status } from '../ui/kit.js';
import { LiveSetupFields } from '../ui/SignIn.js';

const STEPS = [
  'Install the ADH collector on each VPS. It only reads MT5 and the EA status files.',
  'In Supabase, add your user, turn off new sign-ups and add your user id to app_users.',
  'Enter the project address and publishable key below, then sign in.',
];

export default function Connect() {
  const c = useTheme();
  const v = useView();
  const s = v.settings;
  return (
    <Screen header={false}>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <T v="h3">Now showing</T>
          <Status level={v.mode === 'live' ? (v.auth === 'ok' ? 'ok' : 'warn') : 'off'} label={v.mode === 'live' ? (v.auth === 'ok' ? 'Live data' : 'Live, not signed in') : 'Sample data'} />
        </View>
        {s.liveConfigured ? <T v="caption" style={{ marginTop: 6, color: c.text3 }} numberOfLines={1}>{s.liveUrl}</T> : null}
      </Card>

      <SectionHeader title="Going live" />
      <Card>
        {STEPS.map((x, i) => (
          <View key={i} style={{ flexDirection: 'row', marginBottom: i < STEPS.length - 1 ? space.m : 0 }}>
            <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center', marginRight: 10 }}><T v="caption" color={c.text}>{i + 1}</T></View>
            <T v="sub" style={{ flex: 1 }}>{x}</T>
          </View>
        ))}
      </Card>

      <SectionHeader title="Connection" />
      <Card>
        {BUILD_SUPABASE_URL ? <T v="caption" style={{ marginBottom: space.m, color: c.text3 }}>This build already has a project set. Fill these in only to use a different one.</T> : null}
        <LiveSetupFields />
      </Card>
      {v.mode === 'live' ? <Button title="Switch back to sample data" kind="secondary" icon="flask-outline" onPress={() => s.update({ source: 'sample' })} style={{ marginTop: space.l }} /> : null}
    </Screen>
  );
}
