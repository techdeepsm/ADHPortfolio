import { useState } from 'react';
import { supabase } from '../lib/supabase.js';

export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const signIn = async (e) => {
    e.preventDefault();
    setBusy(true); setMsg('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) setMsg(error.message);
  };
  const link = async () => {
    if (!email) { setMsg('Type your email first.'); return; }
    setBusy(true); setMsg('');
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin, shouldCreateUser: false } });
    setBusy(false);
    setMsg(error ? error.message : 'Check your email for the sign-in link.');
  };

  return (
    <div className="login">
      <form className="card login-card" onSubmit={signIn}>
        <h1>ADH Portfolio Hub</h1>
        <p className="muted">Sign in to see your accounts.</p>
        <label>Email<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label>Password<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <button type="submit" disabled={busy || !password}>Sign in</button>
        <button type="button" className="secondary" disabled={busy} onClick={link}>Email me a sign-in link</button>
        {msg && <p className="msg" role="status">{msg}</p>}
      </form>
    </div>
  );
}

export function NoAccess({ user }) {
  return (
    <div className="login">
      <div className="card login-card">
        <h1>Signed in, but not on the list yet</h1>
        <p>You're signed in as {user.email}. This account can't see any data until it's added to the app's access list.</p>
        <p className="muted small">Your user id: <code>{user.id}</code></p>
        <button type="button" className="secondary" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </div>
    </div>
  );
}
