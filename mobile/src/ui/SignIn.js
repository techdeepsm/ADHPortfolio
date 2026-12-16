// Sign-in and live setup. Shown when live data is chosen but not ready yet.
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { radius, space, useTheme } from './theme.js';
import { Button, T, Card } from './kit.js';
import { Logo } from './Logo.js';
import { useData } from '../lib/data/DataProvider.js';
import { useSettings } from '../lib/settings.js';

export function Field({ label, value, onChangeText, secure, placeholder, keyboardType, autoComplete, hint }) {
  const c = useTheme();
  return (
    <View style={{ marginBottom: space.m }}>
      <T v="caption" style={{ marginBottom: 6 }}>{label}</T>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        secureTextEntry={secure}
        placeholder={placeholder}
        placeholderTextColor={c.text3}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType={keyboardType}
        autoComplete={autoComplete}
        style={{ height: 50, borderRadius: radius.m, backgroundColor: c.surface2, color: c.text, paddingHorizontal: 14, fontSize: 15, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border }}
      />
      {hint ? <T v="caption" style={{ marginTop: 5, color: c.text3 }}>{hint}</T> : null}
    </View>
  );
}

export function LiveSetupFields() {
  const s = useSettings();
  const [url, setUrl] = useState(s.url || '');
  const [key, setKey] = useState(s.key || '');
  return (
    <View>
      <Field label="Supabase project address" value={url} onChangeText={setUrl} placeholder="https://your-project.supabase.co" keyboardType="url" />
      <Field label="Publishable key" value={key} onChangeText={setKey} placeholder="sb_publishable_…" hint="The publishable key only. Never the secret or service key." />
      <Button title="Save connection" icon="link" kind="secondary" onPress={() => s.update({ url: url.trim(), key: key.trim(), source: 'live' })} />
    </View>
  );
}

export default function SignIn({ onUseSample }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { auth, user, signIn, signOut } = useData();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  const go = async () => {
    setBusy(true); setErr(null);
    try { await signIn(email, password); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 48, paddingHorizontal: space.xl, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Logo size={64} />
        <T v="title" style={{ marginTop: 20 }}>ADH Portfolio Hub</T>
        <T v="sub" style={{ marginTop: 6, marginBottom: space.xxl }}>Aztec and Neuralith accounts, strategies and trades in one place.</T>

        {auth === 'not-set-up' ? (
          <Card>
            <T v="h3" style={{ marginBottom: space.m }}>Connect your database</T>
            <LiveSetupFields />
          </Card>
        ) : auth === 'no-access' ? (
          <Card>
            <T v="h3">Signed in, but not allowed yet</T>
            <T v="sub" style={{ marginTop: 6 }}>Add this user to the app_users table in Supabase, then pull down to refresh.</T>
            <Pressable onPress={() => Clipboard.setStringAsync(user?.id || '')} style={{ marginTop: space.m, backgroundColor: c.surface2, borderRadius: radius.s, padding: 10 }}>
              <T v="caption" color={c.text} selectable>{user?.id}</T>
              <T v="caption" style={{ marginTop: 3, color: c.text3 }}>Tap to copy your user id</T>
            </Pressable>
            <Button title="Sign out" kind="secondary" onPress={signOut} style={{ marginTop: space.l }} />
          </Card>
        ) : (
          <Card>
            <T v="h3" style={{ marginBottom: space.m }}>Sign in</T>
            <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" placeholder="you@example.com" />
            <Field label="Password" value={password} onChangeText={setPassword} secure autoComplete="password" placeholder="Your Supabase password" />
            {err ? <T v="sub" color={c.neg} style={{ marginBottom: space.m }}>{err}</T> : null}
            <Button title={busy ? 'Signing in…' : 'Sign in'} icon="log-in-outline" disabled={busy || !email || !password} onPress={go} />
          </Card>
        )}

        <Button title="Use sample data instead" kind="secondary" icon="flask-outline" onPress={onUseSample} style={{ marginTop: space.l }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
