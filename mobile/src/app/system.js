// Is everything reporting? VPS collectors, accounts and EA heartbeats.
import { useMemo } from 'react';
import { View } from 'react-native';
import { useView } from '../lib/useView.js';
import { healthSummary } from '../lib/health.js';
import { ago, dateTime } from '../lib/format.js';
import { space, useTheme } from '../ui/theme.js';
import { Card, Divider, Empty, Screen, SectionHeader, Status, SystemBadge, T } from '../ui/kit.js';
import { ListCard } from '../ui/rows.js';

function Line({ title, sub, level, when }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.l, paddingVertical: 12 }}>
      <View style={{ flex: 1, paddingRight: 8 }}>
        <T v="h3" numberOfLines={1}>{title}</T>
        {sub ? <View style={{ marginTop: 3 }}>{typeof sub === 'string' ? <T v="caption" numberOfLines={1}>{sub}</T> : sub}</View> : null}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Status level={level} small />
        <T v="caption" style={{ marginTop: 3, color: c.text3 }}>{ago(when)}</T>
      </View>
    </View>
  );
}

export default function SystemScreen() {
  const c = useTheme();
  const v = useView();
  const h = useMemo(() => healthSummary(v.model), [v.model]);
  const ok = h.problems === 0;
  return (
    <Screen header={false} refreshing={v.loading} onRefresh={v.reload}>
      <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <T v="h2">{ok ? 'Everything is reporting' : `${h.problems} item${h.problems === 1 ? '' : 's'} need a look`}</T>
          <T v="caption" style={{ marginTop: 4 }}>Data loaded {dateTime(v.model.loadedAt)} IST</T>
        </View>
        <Status level={ok ? 'ok' : 'warn'} label={ok ? 'All good' : 'Check'} />
      </Card>

      <SectionHeader title="VPS collectors" />
      <ListCard>
        {h.vps.length ? h.vps.map((x, i) => (
          <View key={x.id}>{i ? <Divider inset={16} /> : null}<Line title={x.name || x.id} sub={x.collector_version ? `Collector ${x.collector_version}` : null} level={x.level} when={x.last_seen} /></View>
        )) : <Empty icon="server-outline" title="No VPS has reported yet" text="Install the collector on each VPS to see it here." />}
      </ListCard>

      <SectionHeader title="Accounts" />
      <ListCard>
        {h.accounts.map((x, i) => (
          <View key={x.id}>{i ? <Divider inset={16} /> : null}<Line title={x.display} sub={`${x.server || ''}${x.connected === false ? ' · terminal disconnected' : ''}${x.trade_allowed === false ? ' · trading off' : ''}`} level={x.level} when={x.updated_at} /></View>
        ))}
      </ListCard>

      <SectionHeader title="EA heartbeats" />
      <ListCard>
        {h.heartbeats.length ? [...h.heartbeats].sort((a, b) => (a.level === 'ok') - (b.level === 'ok')).map((x, i) => (
          <View key={x.source}>{i ? <Divider inset={16} /> : null}
            <Line title={`${x.strategy_key || x.magic || 'EA'} on ${x.login || '?'}`} sub={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><SystemBadge id={x.system_id} small /><T v="caption">{x.payload?.state || ''}</T></View>} level={x.level} when={x.file_time} />
          </View>
        )) : <Empty icon="heart-outline" title="No heartbeats yet" />}
      </ListCard>
    </Screen>
  );
}
