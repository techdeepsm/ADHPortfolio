// Your choices: how results are shown, look, and where data comes from.
import { Linking, View } from 'react-native';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { useView } from '../lib/useView.js';
import { HISTORY_DAYS } from '../lib/config.js';
import { dateTime } from '../lib/format.js';
import { space, useTheme } from '../ui/theme.js';
import { Button, Card, Screen, SectionHeader, Segmented, T, Divider } from '../ui/kit.js';

export default function Settings() {
  const c = useTheme();
  const router = useRouter();
  const v = useView();
  const s = v.settings;
  return (
    <Screen header={false}>
      <SectionHeader title="Show results" style={{ marginTop: space.s }} />
      <Card>
        <Segmented options={[{ value: '50k', label: 'On a $50,000 account' }, { value: 'actual', label: 'Account dollars' }]} value={s.basis} onChange={(x) => s.update({ basis: x })} />
        <T v="caption" style={{ marginTop: space.m, color: c.text3 }}>
          On $50k, every trade is rescaled by the account balance when it opened, so accounts of any size compare fairly. Lot sizes are scaled the same way.
        </T>
      </Card>

      <SectionHeader title="Look" />
      <Card>
        <Segmented options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }, { value: 'system', label: 'Phone setting' }]} value={s.theme} onChange={(x) => s.update({ theme: x })} />
      </Card>

      <SectionHeader title="Data" />
      <Card>
        <Segmented options={[{ value: 'sample', label: 'Sample data' }, { value: 'live', label: 'Live' }]} value={s.source} onChange={(x) => s.update({ source: x })} />
        <View style={{ marginTop: space.m }}>
          {v.mode === 'live' ? (
            <>
              <T v="sub">Signed in as {v.user?.email || '–'}</T>
              <T v="caption" style={{ marginTop: 4, color: c.text3 }}>Refreshes every 30 seconds while the app is open. Keeps {HISTORY_DAYS} days of trades.</T>
              <Button title="Sign out" kind="danger" icon="log-out-outline" onPress={v.signOut} style={{ marginTop: space.m }} />
            </>
          ) : (
            <T v="caption" style={{ color: c.text3 }}>Sample data is made up, so you can try every screen before the collector is installed.</T>
          )}
          <Button title="Live connection details" kind="secondary" icon="link-outline" onPress={() => router.push('/connect')} style={{ marginTop: space.s }} />
        </View>
      </Card>

      <SectionHeader title="About" />
      <Card style={{ paddingVertical: 4 }}>
        {[
          ['App', 'ADH Portfolio Hub'],
          ['Version', Constants.expoConfig?.version || '1.0.0'],
          ['Data loaded', `${dateTime(v.model?.loadedAt)} IST`],
          ['Trading day starts', '17:00 New York'],
        ].map(([l, val], i) => (
          <View key={l}>{i ? <Divider /> : null}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 11 }}><T v="sub">{l}</T><T v="num">{val}</T></View>
          </View>
        ))}
      </Card>
      <T v="caption" style={{ textAlign: 'center', marginTop: space.l, color: c.text3 }} onPress={() => Linking.openURL('https://github.com/techdeepsm/ADHPortfolio')}>Source on GitHub</T>
    </Screen>
  );
}
