import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  DatabaseBackup,
  RefreshCw,
  Search,
  Shield,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import type {
  AccountStatus,
  AdminUserRecord,
  AuditLogRecord,
  AuthUser,
  UnifiedTransaction,
} from '../types/rmt';
import { formatUsd } from '../utils/formatters';

interface AdminViewProps {
  currentUser: AuthUser;
  authFetch: (url: string, init?: RequestInit) => Promise<Response>;
}

export const AdminView: React.FC<AdminViewProps> = ({ currentUser, authFetch }) => {
  const [subTab, setSubTab] = useState<'USERS' | 'TRANSACTIONS' | 'AUDIT' | 'BACKUP'>('USERS');
  const [usersList, setUsersList] = useState<AdminUserRecord[]>([]);
  const [transactions, setTransactions] = useState<UnifiedTransaction[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Filters
  const [userSearch, setUserSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AccountStatus>('ALL');
  const [auditSearch, setAuditSearch] = useState('');

  // Status modal
  const [statusTarget, setStatusTarget] = useState<{
    user: AdminUserRecord;
    nextStatus: AccountStatus;
  } | null>(null);
  const [statusReason, setStatusReason] = useState('');

  // Backup check state
  const [backupReport, setBackupReport] = useState<{
    exportedAt: string;
    status: string;
    tableCounts: Record<string, number>;
  } | null>(null);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const [uRes, tRes, aRes] = await Promise.all([
        authFetch('/api/admin/users'),
        authFetch('/api/admin/transactions'),
        authFetch('/api/admin/audit-logs'),
      ]);
      if (uRes.ok) {
        const uData = await uRes.json();
        setUsersList(uData.users || []);
      }
      if (tRes.ok) {
        const tData = await tRes.json();
        setTransactions(tData.transactions || []);
      }
      if (aRes.ok) {
        const aData = await aRes.json();
        setAuditLogs(aData.logs || []);
      }
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleToggleRole = async (u: AdminUserRecord) => {
    setActionMsg(null);
    const nextRole = u.role === 'ADMIN' ? 'USER' : 'ADMIN';
    const res = await authFetch(`/api/admin/users/${u.id}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role: nextRole }),
    });
    const data = await res.json();
    if (res.ok) {
      setActionMsg({ type: 'ok', text: `Updated ${u.email} role to ${nextRole}.` });
      loadAdminData();
    } else {
      setActionMsg({ type: 'err', text: data?.error || 'Could not update role.' });
    }
  };

  const handleConfirmStatusChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusTarget) return;
    setActionMsg(null);
    const res = await authFetch(`/api/admin/users/${statusTarget.user.id}/status`, {
      method: 'POST',
      body: JSON.stringify({
        status: statusTarget.nextStatus,
        reason: statusReason.trim() || 'Reactivated by administrator',
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setActionMsg({
        type: 'ok',
        text: `${statusTarget.user.email} is now ${statusTarget.nextStatus}.`,
      });
      setStatusTarget(null);
      setStatusReason('');
      loadAdminData();
    } else {
      setActionMsg({ type: 'err', text: data?.error || 'Status transition failed.' });
    }
  };

  const handleExportBackup = async () => {
    setActionMsg(null);
    const res = await authFetch('/api/admin/backup/export');
    const data = await res.json();
    if (!res.ok) {
      setActionMsg({ type: 'err', text: data?.error || 'Backup export failed.' });
      return;
    }

    setBackupReport({
      exportedAt: data.exportedAt,
      status: data.integrityCheck?.status || 'PASS',
      tableCounts: data.integrityCheck?.tableCounts || {},
    });

    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rmt-postgres-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setActionMsg({ type: 'ok', text: 'Sanitized PostgreSQL JSON snapshot exported.' });
    loadAdminData();
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return usersList.filter((u) => {
      if (statusFilter !== 'ALL' && u.status !== statusFilter) return false;
      if (!q) return true;
      return u.email.toLowerCase().includes(q) || u.fullName.toLowerCase().includes(q);
    });
  }, [usersList, statusFilter, userSearch]);

  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (l) =>
        l.eventType.toLowerCase().includes(q) ||
        l.summary.toLowerCase().includes(q) ||
        l.actorEmail.toLowerCase().includes(q) ||
        (l.targetEmail && l.targetEmail.toLowerCase().includes(q))
    );
  }, [auditLogs, auditSearch]);

  const activeCount = usersList.filter((u) => u.status === 'ACTIVE').length;
  const suspendedCount = usersList.filter((u) => u.status === 'SUSPENDED').length;
  const deactivatedCount = usersList.filter((u) => u.status === 'DEACTIVATED').length;

  return (
    <div className="space-y-6">
      {/* Admin Summary Strip */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Platform Administration Console
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Manage RBAC roles, account suspensions/reactivations, global simulated ledgers, audit logs, and backups
            </p>
          </div>
          <button
            type="button"
            onClick={loadAdminData}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Console
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-slate-200 dark:border-slate-800">
          <div>
            <span className="text-xs text-slate-500 dark:text-slate-400 block">Total Users</span>
            <span className="font-mono text-lg font-bold text-slate-900 dark:text-slate-100">
              {usersList.length}
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-500 dark:text-slate-400 block">Active Accounts</span>
            <span className="font-mono text-lg font-semibold text-emerald-700 dark:text-emerald-400">
              {activeCount}
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-500 dark:text-slate-400 block">
              Suspended / Deactivated
            </span>
            <span className="font-mono text-lg font-semibold text-amber-700 dark:text-amber-400">
              {suspendedCount} / {deactivatedCount}
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-500 dark:text-slate-400 block">Audit Events</span>
            <span className="font-mono text-lg font-semibold text-slate-900 dark:text-slate-100">
              {auditLogs.length}
            </span>
          </div>
        </div>

        {/* Sub-navigation */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg w-fit">
          {(
            [
              { id: 'USERS', label: 'User Management' },
              { id: 'TRANSACTIONS', label: 'Global Ledger' },
              { id: 'AUDIT', label: 'Audit Logs' },
              { id: 'BACKUP', label: 'Backup & Recovery' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                subTab === t.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {actionMsg && (
          <div
            className={`p-3 rounded-lg text-xs border ${
              actionMsg.type === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
                : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
            }`}
          >
            {actionMsg.text}
          </div>
        )}
      </section>

      {/* Sub-Tab 1: Users */}
      {subTab === 'USERS' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search users by name or email..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
              {(['ALL', 'ACTIVE', 'SUSPENDED', 'DEACTIVATED'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === s
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {s === 'ALL' ? 'All' : s.charAt(0) + s.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 text-left font-medium">User</th>
                  <th className="py-2.5 text-left font-medium">Role</th>
                  <th className="py-2.5 text-left font-medium">Status</th>
                  <th className="py-2.5 text-right font-medium">Paper Cash</th>
                  <th className="py-2.5 text-right font-medium">Remittances</th>
                  <th className="py-2.5 text-right font-medium">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filteredUsers.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 pr-4">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {u.fullName}
                          {isSelf && (
                            <span className="ml-1.5 text-[11px] text-teal-700 dark:text-teal-400">
                              (You)
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">{u.email}</div>
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-slate-800 dark:text-slate-200">
                        {u.role}
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        <span
                          className={`font-mono font-semibold ${
                            u.status === 'ACTIVE'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : u.status === 'SUSPENDED'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {u.status}
                        </span>
                        {u.statusReason && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 max-w-[180px] truncate">
                            {u.statusReason}
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-xs text-slate-900 dark:text-slate-100">
                        {formatUsd(u.totalCashUsd)}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-xs text-slate-700 dark:text-slate-300">
                        {u.remittanceCount}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => handleToggleRole(u)}
                            className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap"
                          >
                            <Shield className="w-3 h-3" />
                            {u.role === 'ADMIN' ? 'Set User' : 'Make Admin'}
                          </button>

                          {!isSelf && u.status === 'ACTIVE' && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setStatusTarget({ user: u, nextStatus: 'SUSPENDED' });
                                  setStatusReason('');
                                }}
                                className="px-2 py-1 rounded border border-amber-300 dark:border-amber-900 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 whitespace-nowrap"
                              >
                                Suspend
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setStatusTarget({ user: u, nextStatus: 'DEACTIVATED' });
                                  setStatusReason('');
                                }}
                                className="px-2 py-1 rounded border border-red-300 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-1 whitespace-nowrap"
                              >
                                <UserX className="w-3 h-3" />
                                Deactivate
                              </button>
                            </>
                          )}

                          {!isSelf && u.status !== 'ACTIVE' && (
                            <button
                              type="button"
                              onClick={() => {
                                setStatusTarget({ user: u, nextStatus: 'ACTIVE' });
                                setStatusReason('Reactivated by administrator');
                              }}
                              className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-800 text-white flex items-center gap-1 whitespace-nowrap"
                            >
                              <UserCheck className="w-3 h-3" />
                              Reactivate
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Sub-Tab 2: Global Transactions */}
      {subTab === 'TRANSACTIONS' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Platform-Wide Simulated Transaction Ledger
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Combined simulated remittances, settlement deposits, and paper trades across all accounts
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 text-left font-medium">User</th>
                  <th className="py-2.5 text-left font-medium">Reference</th>
                  <th className="py-2.5 text-left font-medium">Activity</th>
                  <th className="py-2.5 text-left font-medium">Status</th>
                  <th className="py-2.5 text-right font-medium">Amount</th>
                  <th className="py-2.5 text-right font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {transactions.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-3 text-xs text-slate-700 dark:text-slate-300">
                      {t.userEmail}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
                      {t.reference}
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-slate-700 dark:text-slate-300">
                      {t.summary}
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-slate-500 dark:text-slate-400">
                      {t.status}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {formatUsd(t.amountUsd)}
                    </td>
                    <td className="py-2.5 text-right font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {new Date(t.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
                {transactions.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                      No platform transactions recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Sub-Tab 3: Audit Logs */}
      {subTab === 'AUDIT' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Immutable Security & Financial Audit Logs
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tracks authentication events, role updates, suspensions, deactivations, and ledger actions
              </p>
            </div>
            <div className="relative min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Filter event, email, or summary..."
                className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 text-left font-medium">Severity / Event</th>
                  <th className="py-2.5 text-left font-medium">Actor</th>
                  <th className="py-2.5 text-left font-medium">Summary</th>
                  <th className="py-2.5 text-right font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filteredAudit.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-3 text-xs">
                      <span
                        className={`font-mono font-semibold ${
                          log.severity === 'CRITICAL'
                            ? 'text-red-600 dark:text-red-400'
                            : log.severity === 'WARN'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-teal-700 dark:text-teal-400'
                        }`}
                      >
                        {log.severity}
                      </span>{' '}
                      <span className="font-mono text-slate-800 dark:text-slate-200">
                        · {log.eventType}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-slate-700 dark:text-slate-300">
                      {log.actorEmail}
                      {log.ipAddress ? ` (${log.ipAddress})` : ''}
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-slate-700 dark:text-slate-300">
                      {log.summary}
                    </td>
                    <td className="py-2.5 text-right font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Sub-Tab 4: Backup & Recovery */}
      {subTab === 'BACKUP' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                PostgreSQL Backup & Recovery Strategy
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
                Infrastructure snapshots run via Google Cloud SQL automated daily backups and transaction-log Point-in-Time Recovery (PITR). You can also download a sanitized logical JSON snapshot below (excluding password hashes and session secrets) and run a ledger integrity verification.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportBackup}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <DatabaseBackup className="w-4 h-4" />
              Export JSON Snapshot & Verify
            </button>
          </div>

          {backupReport ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                Integrity Check: {backupReport.status} · Exported {new Date(backupReport.exportedAt).toLocaleString()}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {Object.entries(backupReport.tableCounts).map(([table, count]) => (
                  <div
                    key={table}
                    className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                  >
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                      {table}
                    </span>
                    <span className="font-mono text-base font-semibold text-slate-900 dark:text-slate-100">
                      {count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click "Export JSON Snapshot & Verify" to verify table row integrity and download an auditable platform archive.
            </p>
          )}
        </section>
      )}

      {/* Status Transition Modal */}
      {statusTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
          <form
            onSubmit={handleConfirmStatusChange}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {statusTarget.nextStatus === 'ACTIVE'
                  ? 'Reactivate Account'
                  : statusTarget.nextStatus === 'SUSPENDED'
                  ? 'Suspend Account'
                  : 'Deactivate Account'}
              </h3>
              <button
                type="button"
                onClick={() => setStatusTarget(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Target account: <span className="font-semibold text-slate-900 dark:text-slate-100">{statusTarget.user.email}</span>.
                {statusTarget.nextStatus !== 'ACTIVE' &&
                  ' All active sessions will be revoked immediately.'}
              </p>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
                  Audit Reason
                </label>
                <input
                  type="text"
                  required={statusTarget.nextStatus !== 'ACTIVE'}
                  minLength={statusTarget.nextStatus !== 'ACTIVE' ? 3 : 0}
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                  placeholder="Enter reason for audit trail..."
                  className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStatusTarget(null)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`px-4 py-2 text-xs font-semibold rounded-lg text-white ${
                    statusTarget.nextStatus === 'ACTIVE'
                      ? 'bg-emerald-700 hover:bg-emerald-800'
                      : 'bg-red-600 hover:bg-red-700'
                  }`}
                >
                  Confirm {statusTarget.nextStatus}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
