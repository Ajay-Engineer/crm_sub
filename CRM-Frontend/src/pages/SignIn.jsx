import React, { useState } from 'react';
import suburbLogo from '../assets/suburb-logo.gif';
import { api, setTokens, ApiError } from '../lib/api.js';

/**
 * Sign in, and the reason the rest of the application could not reach the API.
 *
 * Every one of the 64 endpoints requires a bearer token. Without a way to obtain
 * one, no screen could load a real record, which is why the ported build read
 * from the seeded file. This is that missing piece.
 *
 * The password rules mirror the server exactly. A rule enforced only here would
 * be theatre, and a rule enforced only there would let someone fill in a long
 * form and be told at the end.
 */
const rules = [
  ['At least 12 characters', p => p.length >= 12],
  ['A lower case letter',    p => /[a-z]/.test(p)],
  ['An upper case letter',   p => /[A-Z]/.test(p)],
  ['A number',               p => /[0-9]/.test(p)]
];

export default function SignIn({ onSignedIn, onSampleData, apiReachable }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  const canSubmit = email.includes('@') && password.length > 0;

  async function submit(e) {
    e.preventDefault();
    if (!canSubmit || busy) return;
    setBusy(true); setErr(null);
    try {
      const data = await api.login({ email: email.trim(), password });
      setTokens(data.access, data.refresh);
      onSignedIn(data);
    } catch (e2) {
      setErr(e2 instanceof ApiError && e2.status === 0
        ? 'Cannot reach the server. Is the backend running on port 4000?'
        : e2.message);
    } finally {
      setBusy(false);
    }
  }

  const field = 'w-full h-10 px-3 rounded-md border border-line-strong bg-app-surface text-sm text-ink focus-se';

  return (
    <div className="min-h-screen grid place-items-center bg-app-bg p-6">
      <div className="w-full max-w-sm">
        <div className="text-center mb-6">
          <img
            src={suburbLogo}
            alt="Suburb Experts Logo"
            className="w-16 h-16 object-contain mx-auto mb-2"
            style={{ filter: 'url(#remove-white-bg)' }}
          />
          <h1 className="text-lg font-semibold text-ink mt-3">Suburb Experts CRM</h1>
          <p className="text-xs text-ink-muted mt-0.5">Sign in to continue</p>
        </div>

        <form onSubmit={submit} className="bg-app-surface border border-line rounded-lg p-5 space-y-3">
          <div>
            <label htmlFor="si-email" className="text-xs font-semibold text-ink">Email</label>
            <input id="si-email" type="email" className={field + ' mt-1'} value={email}
              autoComplete="username" placeholder="name@company.com"
              onChange={e => { setEmail(e.target.value); setErr(null); }} />
          </div>
          <div>
            <label htmlFor="si-password" className="text-xs font-semibold text-ink">Password</label>
            <div className="relative mt-1">
              <input id="si-password" type={showPassword ? 'text' : 'password'}
                className={field + ' pr-12'} value={password}
                autoComplete="current-password" placeholder="Enter password"
                onChange={e => { setPassword(e.target.value); setErr(null); }} />
              <button type="button" onClick={() => setShowPassword(s => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-se-primary hover:underline focus-se px-1 py-0.5 rounded">
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          {err && (
            <p role="alert" className="text-xs text-st-bad font-semibold bg-red-50 border border-red-200
                                       rounded-md p-2.5 leading-relaxed">{err}</p>
          )}

          <button type="submit" disabled={!canSubmit || busy}
            className="w-full h-10 rounded-md bg-se-primary text-white text-sm font-semibold
                       hover:bg-se-hover disabled:opacity-40 disabled:cursor-not-allowed focus-se">
            {busy ? 'Working...' : 'Sign in'}
          </button>
        </form>

        {apiReachable === false && (
          <div className="mt-4 bg-amber-50 border border-amber-200 rounded-lg p-4">
            <p className="text-xs font-semibold text-st-warm uppercase tracking-wide">The API is not answering</p>
            <p className="text-xs text-ink mt-1.5 leading-relaxed">
              Start the backend with <code className="font-mono">npm run dev</code> in the backend folder.
              You can look around with sample records in the meantime. Nothing you do in that mode is saved,
              and every screen says so.
            </p>
            <button onClick={onSampleData}
              className="mt-3 h-9 px-3 rounded-md border border-line-strong text-xs font-semibold
                         text-ink hover:bg-app-sunken focus-se">
              Look around with sample data
            </button>
          </div>
        )}

        <p className="text-[11px] text-ink-subtle text-center mt-4 leading-relaxed">
          User accounts and role permissions are managed by your CRM Administrator in Access Control.
        </p>
      </div>
    </div>
  );
}
