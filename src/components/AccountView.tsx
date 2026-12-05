import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Download,
  KeyRound,
  LogOut,
  Monitor,
  PowerOff,
  Search,
  Upload,
} from 'lucide-react';
import type { AuthUser, SessionInfo, UnifiedTransaction } from '../types/rmt';
import { formatUsd } from '../utils/formatters';

interface AccountViewProps {
  user: AuthUser;
  authFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onUserUpdated: (user: AuthUser) => void;
  onAccountDeactivated: () => void;
  onLogout: () => void;
  hasGuestLocalData: boolean;
  onImportGuestLocalData: () => Promise<{ ok: boolean; error?: string }>;
}

export const AccountView: React.FC<AccountViewProps> = ({
  user,
  authFetch,
  onUserUpdated,
  onAccountDeactivated,
  onLogout,
  hasGuestLocalData,
  onImportGuestLocalData,
}) => {
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [transactions, setTransactions] = useState<UnifiedTransaction[]>([]);
  const [loading, setLoading] = useState(true);

  // Profile form
  const [fullName, setFullName] = useState(user.fullName);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  // Password form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordMsg, setPasswordMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Transaction filter
  const [txQuery, setTxQuery] = useState('');
  const [txFilter, setTxFilter] = useState<'ALL' | 'SIMULATED_REMITTANCE' | 'SIMULATED_DEPOSIT' | 'PAPER_TRADE'>('ALL');

  // Deactivate modal
  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [deactivateConfirmText, setDeactivateConfirmText] = useState('');
  const [importMsg, setImportMsg] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/me/overview');
      if (res.ok) {
        const data = await res.json();
        if (data.user) onUserUpdated(data.user);
        setSessions(data.sessions || []);
        setTransactions(data.transactions || []);
      }
    } finally {
      setLoading(false);
    }
  }, [authFetch, onUserUpdated]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    const res = await authFetch('/api/me/profile', {
      method: 'PATCH',
      body: JSON.stringify({ fullName }),
    });
    const data = await res.json();
    if (res.ok && data.user) {
      onUserUpdated(data.user);
      setProfileMsg('Profile updated.');
    } else {
      setProfileMsg(data?.error || 'Could not update profile.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);
    const res = await authFetch('/api/me/password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await res.json();
    if (res.ok) {
      setCurrentPassword('');
      setNewPassword('');
      setPasswordMsg({ type: 'ok', text: 'Password updated. Other active sessions were revoked.' });
      loadOverview();
    } else {
      setPasswordMsg({ type: 'err', text: data?.error || 'Password update failed.' });
    }
  };

  const handleRevokeSession = async (sessionId: number) => {
    const res = await authFetch(`/api/me/sessions/${sessionId}`, { method: 'DELETE' });
    const data = await res.json();
    if (res.ok) {
      if (data.revokedCurrent) {
        onLogout();
      } else {
        loadOverview();
      }
    }
  };

  const handleDeactivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deactivateConfirmText.trim().toUpperCase() !== 'DEACTIVATE') return;
    const res = await authFetch('/api/me/deactivate', {
      method: 'POST',
      body: JSON.stringify({ reason: 'Self-deactivated via Account Dashboard' }),
    });
    if (res.ok) {
      setDeactivateOpen(false);
      onAccountDeactivated();
    }
  };

  const handleImportGuest = async () => {
    const res = await onImportGuestLocalData();
    setImportMsg(res.ok ? 'Local guest beneficiaries and pinned quotes imported.' : res.error || 'Import failed.');
  };

  const filteredTx = useMemo(() => {
    const q = txQuery.trim().toLowerCase();
    return transactions.filter((t) => {
      if (txFilter !== 'ALL' && t.kind !== txFilter) return false;
      if (!q) return true;
      return (
        t.reference.toLowerCase().includes(q) ||
        t.summary.toLowerCase().includes(q) ||
        t.status.toLowerCase().includes(q)
      );
    });
  }, [transactions, txFilter, txQuery]);

  const handleExportCsv = () => {
    const headers = ['Timestamp', 'Type', 'Reference', 'Summary', 'AmountUSD', 'FeeUSD', 'Status'];
    const rows = filteredTx.map((t) => [
      t.createdAt,
      t.kind,
      t.reference,
      `"${t.summary.replace(/"/g, '""')}"`,
      t.amountUsd.toFixed(2),
      (t.feeUsd || 0).toFixed(2),
      t.status,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rmt-transactions-${user.email}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Guest Data Import Notice (if present) */}
      {hasGuestLocalData && (
        <section className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-900 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs">
            <span className="font-semibold text-slate-900 dark:text-slate-100 block">
              Local Guest Data Detected
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              Import your browser-saved beneficiaries and pinned quotes into your PostgreSQL account.
            </span>
            {importMsg && <span className="block text-teal-700 dark:text-teal-400 mt-1">{importMsg}</span>}
          </div>
          <button
            type="button"
            onClick={handleImportGuest}
            className="px-3.5 py-2 text-xs font-medium rounded-lg bg-teal-700 hover:bg-teal-800 text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            Import Local Data
          </button>
        </section>
      )}

      {/* Top Grid: Profile + Security / Sessions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Profile & Account Lifecycle */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Account Profile
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {user.email} · Role: {user.role} · Status: {user.status}
              </p>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
                Display Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            {profileMsg && (
              <p className="text-xs text-teal-700 dark:text-teal-400">{profileMsg}</p>
            )}
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white"
            >
              Save Profile
            </button>
          </form>

          {/* Password Update */}
          <form
            onSubmit={handleChangePassword}
            className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3"
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <KeyRound className="w-3.5 h-3.5 text-slate-500" />
              {user.hasPassword ? 'Update Password' : 'Set Account Password'}
            </div>
            {user.hasPassword && (
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current password"
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
              />
            )}
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 8 chars, letters + numbers)"
              className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
            />
            {passwordMsg && (
              <p
                className={`text-xs ${
                  passwordMsg.type === 'ok'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {passwordMsg.text}
              </p>
            )}
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {user.hasPassword ? 'Change Password' : 'Enable Password Login'}
            </button>
          </form>

          {/* Self Deactivation */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div>
              <span className="text-xs font-semibold text-red-700 dark:text-red-400 block">
                Deactivate Account
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Locks login and revokes all active sessions until reactivated by an admin.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setDeactivateOpen(true)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <PowerOff className="w-3.5 h-3.5" />
              Deactivate
            </button>
          </div>
        </section>

        {/* Active Sessions */}
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Active Sessions
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Revocable PostgreSQL-backed sessions ({sessions.length} active)
              </p>
            </div>
          </div>

          {loading ? (
            <div className="py-8 text-center text-xs text-slate-500">Loading sessions...</div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {sessions.map((s) => (
                <div key={s.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                  <div className="flex items-start gap-3 min-w-0">
                    <Monitor className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <span>{s.authProvider} Session</span>
                        {s.isCurrent && (
                          <span className="text-[11px] font-mono text-teal-700 dark:text-teal-400">
                            · Current
                          </span>
                        )}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 truncate">
                        {s.ipAddress || 'Unknown IP'} · {s.userAgent?.slice(0, 64) || 'Web Client'}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Signed in {new Date(s.createdAt).toLocaleString()}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRevokeSession(s.id)}
                    className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-red-600 hover:border-red-300 transition-colors shrink-0"
                  >
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Unified Personal Simulated Transaction History */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Personal Transaction History (Simulated & Paper Ledger)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              All activity shown below reflects simulated remittances, deposits, and paper trades.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={txQuery}
              onChange={(e) => setTxQuery(e.target.value)}
              placeholder="Filter by reference or description..."
              className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
            {(
              [
                { id: 'ALL', label: 'All' },
                { id: 'SIMULATED_REMITTANCE', label: 'Remittances' },
                { id: 'SIMULATED_DEPOSIT', label: 'Deposits' },
                { id: 'PAPER_TRADE', label: 'Paper Trades' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTxFilter(f.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  txFilter === f.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-2.5 text-left font-medium">Reference</th>
                <th className="py-2.5 text-left font-medium">Activity</th>
                <th className="py-2.5 text-left font-medium">Status</th>
                <th className="py-2.5 text-right font-medium">Amount (USD)</th>
                <th className="py-2.5 text-right font-medium">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {filteredTx.map((tx) => (
                <tr key={tx.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pr-3 font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
                    {tx.reference}
                  </td>
                  <td className="py-2.5 pr-3 text-xs text-slate-700 dark:text-slate-300">
                    {tx.summary}
                  </td>
                  <td className="py-2.5 pr-3 text-xs text-slate-500 dark:text-slate-400">
                    {tx.status}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {formatUsd(tx.amountUsd)}
                  </td>
                  <td className="py-2.5 text-right font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {new Date(tx.createdAt).toLocaleString()}
                  </td>
                </tr>
              ))}
              {filteredTx.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                    No matching simulated transactions found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Deactivation Confirmation Modal */}
      {deactivateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
          <form
            onSubmit={handleDeactivate}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Confirm Account Deactivation
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Deactivating your account will immediately sign you out and prevent future logins until an administrator reactivates your profile. Your historical records remain preserved in PostgreSQL.
            </p>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
                Type <span className="font-mono font-bold">DEACTIVATE</span> to confirm
              </label>
              <input
                type="text"
                required
                value={deactivateConfirmText}
                onChange={(e) => setDeactivateConfirmText(e.target.value)}
                placeholder="DEACTIVATE"
                className="w-full px-3.5 py-2 text-sm font-mono rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setDeactivateOpen(false);
                  setDeactivateConfirmText('');
                }}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={deactivateConfirmText.trim().toUpperCase() !== 'DEACTIVATE'}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white"
              >
                Deactivate Account
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
