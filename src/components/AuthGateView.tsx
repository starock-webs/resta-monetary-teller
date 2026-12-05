import React, { useState } from 'react';
import { Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { BlockedNotice } from '../hooks/useAuthSession';

interface AuthGateViewProps {
  featureTitle?: string;
  hasUsers: boolean;
  blockedNotice: BlockedNotice | null;
  onDismissBlocked: () => void;
  onLogin: (payload: { email: string; password: string }) => Promise<{ ok: boolean; error?: string }>;
  onRegister: (payload: {
    fullName: string;
    email: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onGoogleSignIn: () => Promise<{ ok: boolean; error?: string }>;
}

export const AuthGateView: React.FC<AuthGateViewProps> = ({
  featureTitle,
  hasUsers,
  blockedNotice,
  onDismissBlocked,
  onLogin,
  onRegister,
  onGoogleSignIn,
}) => {
  const [mode, setMode] = useState<'LOGIN' | 'REGISTER'>(hasUsers ? 'LOGIN' : 'REGISTER');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res =
        mode === 'LOGIN'
          ? await onLogin({ email, password })
          : await onRegister({ fullName, email, password });
      if (!res.ok) {
        setError(res.error || 'Authentication failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await onGoogleSignIn();
      if (!res.ok) {
        setError(res.error || 'Google Sign-In failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto my-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-7 space-y-5">
      <div className="space-y-1.5">
        <div className="flex items-center gap-2 text-xs font-medium text-teal-700 dark:text-teal-400">
          <Lock className="w-3.5 h-3.5" />
          <span>Resta Monetary Teller Account</span>
        </div>
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
          {featureTitle
            ? `Sign in to access ${featureTitle}`
            : mode === 'LOGIN'
            ? 'Sign in to your RMT account'
            : 'Create your RMT account'}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          All paper trading desks, simulated remittances, and settlement cards are persisted privately per user in PostgreSQL.
        </p>
      </div>

      {!hasUsers && (
        <div className="p-3.5 rounded-lg bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900 text-xs text-teal-900 dark:text-teal-200 flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-teal-700 dark:text-teal-400" />
          <div>
            <span className="font-semibold block">First-Run Administrator Setup</span>
            The first registered account (or owner email) is automatically provisioned with platform administrator privileges.
          </div>
        </div>
      )}

      {blockedNotice && (
        <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-300 space-y-1">
          <div className="flex items-center justify-between gap-2 font-semibold">
            <span className="flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              Account {blockedNotice.status === 'SUSPENDED' ? 'Suspended' : 'Deactivated'}
            </span>
            <button
              type="button"
              onClick={onDismissBlocked}
              className="underline text-[11px]"
            >
              Dismiss
            </button>
          </div>
          <p>{blockedNotice.message}</p>
          {blockedNotice.reason && (
            <p className="text-[11px] opacity-90">Reason: {blockedNotice.reason}</p>
          )}
        </div>
      )}

      {/* Segmented Login / Register Switch */}
      <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
        <button
          type="button"
          onClick={() => {
            setMode('LOGIN');
            setError(null);
          }}
          className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
            mode === 'LOGIN'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('REGISTER');
            setError(null);
          }}
          className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
            mode === 'REGISTER'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Create Account
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {mode === 'REGISTER' && (
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
              Full Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Alex Morgan"
              className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/40"
            />
          </div>
        )}

        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
            Email Address
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@company.com"
            className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/40"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
            Password
          </label>
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={
              mode === 'REGISTER' ? 'Min 8 chars, include letters & numbers' : 'Enter password'
            }
            className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/40"
          />
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
        >
          {submitting
            ? 'Verifying...'
            : mode === 'LOGIN'
            ? 'Sign In with Email'
            : 'Register Account'}
        </button>
      </form>

      <div className="relative py-1">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-slate-200 dark:border-slate-800" />
        </div>
        <div className="relative flex justify-center text-xs">
          <span className="px-2 bg-white dark:bg-slate-900 text-slate-400">or</span>
        </div>
      </div>

      <button
        type="button"
        disabled={submitting}
        onClick={handleGoogle}
        className="w-full py-2.5 px-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200 transition-colors flex items-center justify-center gap-2.5"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
          />
        </svg>
        Continue with Google
      </button>
    </div>
  );
};
