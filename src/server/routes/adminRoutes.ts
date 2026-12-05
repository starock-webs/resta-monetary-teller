import { Router } from 'express';
import { and, count, desc, eq, isNull } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  auditLogs,
  beneficiaries,
  paymentMethods,
  remittanceTransfers,
  settlementReceipts,
  tradeOrders,
  tradingAccounts,
  tradingPositions,
  userSessions,
  users,
} from '../../db/schema.ts';
import { requireAdmin, requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import { getClientIp, sanitizeUser, writeAuditLog } from '../security.ts';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);

adminRouter.get('/users', async (_req, res) => {
  try {
    const [allUsers, allDesks, allRemittances] = await Promise.all([
      db.select().from(users).orderBy(desc(users.createdAt)),
      db.select().from(tradingAccounts),
      db.select({ userId: remittanceTransfers.userId, id: remittanceTransfers.id }).from(remittanceTransfers),
    ]);

    const enriched = allUsers.map((u) => {
      const userDesks = allDesks.filter((d) => d.userId === u.id);
      const totalCashUsd = userDesks.reduce((acc, d) => acc + d.cashBalanceUsd, 0);
      const remittanceCount = allRemittances.filter((r) => r.userId === u.id).length;
      return {
        ...sanitizeUser(u),
        deskCount: userDesks.length,
        totalCashUsd: Number(totalCashUsd.toFixed(2)),
        remittanceCount,
      };
    });

    res.json({ users: enriched });
  } catch (err) {
    console.error('Admin list users error:', err);
    res.status(500).json({ error: 'Unable to fetch user directory.' });
  }
});

adminRouter.patch('/users/:id/role', async (req: AuthRequest, res) => {
  const targetId = Number(req.params.id);
  const nextRole = req.body?.role === 'ADMIN' ? 'ADMIN' : req.body?.role === 'USER' ? 'USER' : null;
  if (!Number.isInteger(targetId) || targetId <= 0 || !nextRole) {
    res.status(400).json({ error: 'Valid user ID and role (USER or ADMIN) are required.' });
    return;
  }

  try {
    const [target] = await db.select().from(users).where(eq(users.id, targetId)).limit(1);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    if (target.id === req.authUser!.id && nextRole !== 'ADMIN') {
      const [{ adminCount }] = await db
        .select({ adminCount: count() })
        .from(users)
        .where(and(eq(users.role, 'ADMIN'), eq(users.status, 'ACTIVE')));
      if (Number(adminCount) <= 1) {
        res.status(400).json({ error: 'Cannot demote the last active platform administrator.' });
        return;
      }
    }

    const [updated] = await db
      .update(users)
      .set({ role: nextRole })
      .where(eq(users.id, targetId))
      .returning();

    await writeAuditLog({
      actorUserId: req.authUser!.id,
      targetUserId: targetId,
      eventType: 'ROLE_CHANGED',
      severity: 'WARN',
      summary: `Changed role for ${target.email} from ${target.role} to ${nextRole}`,
      metadata: { previousRole: target.role, nextRole },
      ipAddress: getClientIp(req),
    });

    res.json({ user: sanitizeUser(updated) });
  } catch (err) {
    console.error('Admin role change error:', err);
    res.status(500).json({ error: 'Unable to update user role.' });
  }
});

adminRouter.post('/users/:id/status', async (req: AuthRequest, res) => {
  const targetId = Number(req.params.id);
  const nextStatus = String(req.body?.status || '').toUpperCase();
  const reason = String(req.body?.reason || '').trim().slice(0, 240);

  if (!Number.isInteger(targetId) || targetId <= 0) {
    res.status(400).json({ error: 'Invalid user ID.' });
    return;
  }
  if (!['ACTIVE', 'SUSPENDED', 'DEACTIVATED'].includes(nextStatus)) {
    res.status(400).json({ error: 'Status must be ACTIVE, SUSPENDED, or DEACTIVATED.' });
    return;
  }
  if (targetId === req.authUser!.id && nextStatus !== 'ACTIVE') {
    res.status(400).json({ error: 'Administrators cannot suspend or deactivate their own active account from the console.' });
    return;
  }
  if (nextStatus !== 'ACTIVE' && reason.length < 3) {
    res.status(400).json({ error: 'Provide a clear reason (at least 3 characters) for suspension or deactivation.' });
    return;
  }

  try {
    const [target] = await db.select().from(users).where(eq(users.id, targetId)).limit(1);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(users)
        .set({
          status: nextStatus,
          statusReason: nextStatus === 'ACTIVE' ? null : reason,
          statusUpdatedAt: new Date(),
          statusUpdatedBy: req.authUser!.id,
          failedLoginAttempts: 0,
          lockedUntil: null,
        })
        .where(eq(users.id, targetId))
        .returning();

      if (nextStatus === 'SUSPENDED' || nextStatus === 'DEACTIVATED') {
        await tx
          .update(userSessions)
          .set({ revokedAt: new Date() })
          .where(and(eq(userSessions.userId, targetId), isNull(userSessions.revokedAt)));
      }

      return row;
    });

    const eventType =
      nextStatus === 'SUSPENDED'
        ? 'ACCOUNT_SUSPENDED'
        : nextStatus === 'DEACTIVATED'
        ? 'ACCOUNT_DEACTIVATED'
        : 'ACCOUNT_REACTIVATED';

    await writeAuditLog({
      actorUserId: req.authUser!.id,
      targetUserId: targetId,
      eventType,
      severity: nextStatus === 'ACTIVE' ? 'INFO' : 'CRITICAL',
      summary: `${eventType.replace('_', ' ')} for ${target.email}${reason ? `: ${reason}` : ''}`,
      metadata: { previousStatus: target.status, nextStatus, reason },
      ipAddress: getClientIp(req),
    });

    res.json({ user: sanitizeUser(updated) });
  } catch (err) {
    console.error('Admin status update error:', err);
    res.status(500).json({ error: 'Unable to update account status.' });
  }
});

adminRouter.get('/transactions', async (_req, res) => {
  try {
    const [allUsers, remittances, settlements, orders] = await Promise.all([
      db.select({ id: users.id, email: users.email, fullName: users.fullName }).from(users),
      db
        .select()
        .from(remittanceTransfers)
        .orderBy(desc(remittanceTransfers.createdAt))
        .limit(80),
      db
        .select()
        .from(settlementReceipts)
        .orderBy(desc(settlementReceipts.createdAt))
        .limit(80),
      db
        .select()
        .from(tradeOrders)
        .orderBy(desc(tradeOrders.createdAt))
        .limit(100),
    ]);

    const userMap = new Map(allUsers.map((u) => [u.id, u]));

    const combined = [
      ...remittances.map((r) => ({
        id: `REM-${r.id}`,
        userEmail: userMap.get(r.userId)?.email || `User #${r.userId}`,
        kind: 'SIMULATED_REMITTANCE',
        reference: r.referenceCode,
        summary: `${r.beneficiaryName} · ${r.rail} (${r.destinationCurrency})`,
        amountUsd: r.sourceAmountUsd,
        status: r.step === 3 ? 'Delivered' : r.step === 2 ? 'Transit' : 'Clearing',
        createdAt: r.createdAt.toISOString(),
      })),
      ...settlements.map((s) => ({
        id: `STL-${s.id}`,
        userEmail: userMap.get(s.userId)?.email || `User #${s.userId}`,
        kind: 'SIMULATED_DEPOSIT',
        reference: s.referenceCode,
        summary: `${s.tradingAccountName} via ${s.railType}`,
        amountUsd: s.amountUsd,
        status: 'Settled (Simulated)',
        createdAt: s.createdAt.toISOString(),
      })),
      ...orders.map((o) => ({
        id: `ORD-${o.id}`,
        userEmail: userMap.get(o.userId)?.email || `User #${o.userId}`,
        kind: 'PAPER_TRADE',
        reference: `PAPER-${o.id}`,
        summary: `${o.side} ${o.units.toFixed(4)} ${o.instrumentCode} @ $${o.executionPriceUsd.toFixed(4)}`,
        amountUsd: o.totalUsd,
        status: 'Filled (Paper)',
        createdAt: o.createdAt.toISOString(),
      })),
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    res.json({ transactions: combined });
  } catch (err) {
    console.error('Admin transactions error:', err);
    res.status(500).json({ error: 'Unable to load platform transactions.' });
  }
});

adminRouter.get('/audit-logs', async (_req, res) => {
  try {
    const [logs, allUsers] = await Promise.all([
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(200),
      db.select({ id: users.id, email: users.email }).from(users),
    ]);
    const emailMap = new Map(allUsers.map((u) => [u.id, u.email]));

    res.json({
      logs: logs.map((l) => ({
        id: l.id,
        eventType: l.eventType,
        severity: l.severity,
        summary: l.summary,
        actorEmail: l.actorUserId ? emailMap.get(l.actorUserId) || `User #${l.actorUserId}` : 'System',
        targetEmail: l.targetUserId ? emailMap.get(l.targetUserId) || `User #${l.targetUserId}` : null,
        ipAddress: l.ipAddress,
        createdAt: l.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('Admin audit logs error:', err);
    res.status(500).json({ error: 'Unable to load audit logs.' });
  }
});

adminRouter.get('/backup/export', async (req: AuthRequest, res) => {
  try {
    const [
      userRows,
      deskRows,
      posRows,
      ordRows,
      benRows,
      pmRows,
      remRows,
      stlRows,
      logRows,
    ] = await Promise.all([
      db.select().from(users),
      db.select().from(tradingAccounts),
      db.select().from(tradingPositions),
      db.select().from(tradeOrders),
      db.select().from(beneficiaries),
      db.select().from(paymentMethods),
      db.select().from(remittanceTransfers),
      db.select().from(settlementReceipts),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(500),
    ]);

    const negativeBalances = deskRows.filter((d) => d.cashBalanceUsd < -0.01).length;

    await writeAuditLog({
      actorUserId: req.authUser!.id,
      targetUserId: null,
      eventType: 'ADMIN_BACKUP_EXPORT',
      severity: 'INFO',
      summary: `Exported sanitized PostgreSQL backup snapshot (${userRows.length} users, ${remRows.length} remittances, ${ordRows.length} paper orders)`,
      ipAddress: getClientIp(req),
    });

    res.json({
      exportedAt: new Date().toISOString(),
      integrityCheck: {
        status: negativeBalances === 0 ? 'PASS' : 'WARN',
        negativeCashDesks: negativeBalances,
        tableCounts: {
          users: userRows.length,
          tradingAccounts: deskRows.length,
          tradingPositions: posRows.length,
          tradeOrders: ordRows.length,
          beneficiaries: benRows.length,
          paymentMethods: pmRows.length,
          remittanceTransfers: remRows.length,
          settlementReceipts: stlRows.length,
          auditLogs: logRows.length,
        },
      },
      data: {
        users: userRows.map(sanitizeUser),
        tradingAccounts: deskRows,
        tradingPositions: posRows,
        tradeOrders: ordRows,
        beneficiaries: benRows,
        paymentMethods: pmRows,
        remittanceTransfers: remRows,
        settlementReceipts: stlRows,
        auditLogs: logRows,
      },
    });
  } catch (err) {
    console.error('Admin backup export error:', err);
    res.status(500).json({ error: 'Unable to generate backup snapshot.' });
  }
});
