import { Router } from 'express';
import { and, desc, eq, gt, isNull, ne } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  remittanceTransfers,
  settlementReceipts,
  tradeOrders,
  userSessions,
  users,
} from '../../db/schema.ts';
import { requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import {
  getClientIp,
  hashPassword,
  sanitizeUser,
  validatePasswordStrength,
  verifyPassword,
  writeAuditLog,
} from '../security.ts';

export const accountRouter = Router();
accountRouter.use(requireAuth);

accountRouter.get('/overview', async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  try {
    const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!userRow) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const sessions = await db
      .select({
        id: userSessions.id,
        authProvider: userSessions.authProvider,
        userAgent: userSessions.userAgent,
        ipAddress: userSessions.ipAddress,
        expiresAt: userSessions.expiresAt,
        createdAt: userSessions.createdAt,
      })
      .from(userSessions)
      .where(
        and(
          eq(userSessions.userId, userId),
          isNull(userSessions.revokedAt),
          gt(userSessions.expiresAt, new Date())
        )
      )
      .orderBy(desc(userSessions.createdAt));

    const [remittances, settlements, orders] = await Promise.all([
      db
        .select()
        .from(remittanceTransfers)
        .where(eq(remittanceTransfers.userId, userId))
        .orderBy(desc(remittanceTransfers.createdAt))
        .limit(50),
      db
        .select()
        .from(settlementReceipts)
        .where(eq(settlementReceipts.userId, userId))
        .orderBy(desc(settlementReceipts.createdAt))
        .limit(50),
      db
        .select()
        .from(tradeOrders)
        .where(eq(tradeOrders.userId, userId))
        .orderBy(desc(tradeOrders.createdAt))
        .limit(60),
    ]);

    const unifiedTransactions = [
      ...remittances.map((r) => ({
        id: `REM-${r.id}`,
        kind: 'SIMULATED_REMITTANCE' as const,
        reference: r.referenceCode,
        summary: `${r.beneficiaryName} · ${r.rail} (${r.destinationCurrency})`,
        amountUsd: r.sourceAmountUsd,
        feeUsd: r.feeUsd,
        status:
          r.step === 1
            ? 'Clearing FX Desk'
            : r.step === 2
            ? 'Intercontinental Transit'
            : 'Delivered',
        createdAt: r.createdAt.toISOString(),
      })),
      ...settlements.map((s) => ({
        id: `STL-${s.id}`,
        kind: 'SIMULATED_DEPOSIT' as const,
        reference: s.referenceCode,
        summary: `Deposit to ${s.tradingAccountName} via ${s.railType}`,
        amountUsd: s.amountUsd,
        feeUsd: 0,
        status: 'Settled (Simulated)',
        createdAt: s.createdAt.toISOString(),
      })),
      ...orders.map((o) => ({
        id: `ORD-${o.id}`,
        kind: 'PAPER_TRADE' as const,
        reference: `PAPER-${o.id}`,
        summary: `${o.side} ${o.units.toFixed(4)} ${o.instrumentCode} @ $${o.executionPriceUsd.toFixed(4)}`,
        amountUsd: o.totalUsd,
        feeUsd: 0,
        status: 'Filled (Paper)',
        createdAt: o.createdAt.toISOString(),
      })),
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    res.json({
      user: sanitizeUser(userRow),
      currentSessionId: req.authSessionId,
      sessions: sessions.map((s) => ({
        ...s,
        isCurrent: s.id === req.authSessionId,
        createdAt: s.createdAt.toISOString(),
        expiresAt: s.expiresAt.toISOString(),
      })),
      transactions: unifiedTransactions,
    });
  } catch (err) {
    console.error('Account overview error:', err);
    res.status(500).json({ error: 'Unable to load account overview.' });
  }
});

accountRouter.patch('/profile', async (req: AuthRequest, res) => {
  const fullName = String(req.body?.fullName || '').trim();
  if (fullName.length < 2 || fullName.length > 80) {
    res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
    return;
  }

  try {
    const [updated] = await db
      .update(users)
      .set({ fullName })
      .where(eq(users.id, req.authUser!.id))
      .returning();

    await writeAuditLog({
      actorUserId: req.authUser!.id,
      targetUserId: req.authUser!.id,
      eventType: 'PROFILE_UPDATED',
      severity: 'INFO',
      summary: `Updated display name to "${fullName}"`,
      ipAddress: getClientIp(req),
    });

    res.json({ user: sanitizeUser(updated) });
  } catch (err) {
    console.error('Profile update error:', err);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

accountRouter.post('/password', async (req: AuthRequest, res) => {
  const currentPassword = String(req.body?.currentPassword || '');
  const newPassword = String(req.body?.newPassword || '');
  const pwErr = validatePasswordStrength(newPassword);
  if (pwErr) {
    res.status(400).json({ error: pwErr });
    return;
  }

  try {
    const [userRow] = await db
      .select()
      .from(users)
      .where(eq(users.id, req.authUser!.id))
      .limit(1);

    if (!userRow) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    if (userRow.passwordHash) {
      const ok = await verifyPassword(currentPassword, userRow.passwordHash);
      if (!ok) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }
    }

    const nextHash = await hashPassword(newPassword);
    await db
      .update(users)
      .set({ passwordHash: nextHash })
      .where(eq(users.id, userRow.id));

    // Revoke all other active sessions on password change
    if (req.authSessionId) {
      await db
        .update(userSessions)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(userSessions.userId, userRow.id),
            ne(userSessions.id, req.authSessionId),
            isNull(userSessions.revokedAt)
          )
        );
    }

    await writeAuditLog({
      actorUserId: userRow.id,
      targetUserId: userRow.id,
      eventType: 'AUTH_PASSWORD_CHANGED',
      severity: 'INFO',
      summary: `Password updated and other active sessions revoked for ${userRow.email}`,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true });
  } catch (err) {
    console.error('Password change error:', err);
    res.status(500).json({ error: 'Unable to update password.' });
  }
});

accountRouter.delete('/sessions/:sessionId', async (req: AuthRequest, res) => {
  const sessionId = Number(req.params.sessionId);
  if (!Number.isInteger(sessionId) || sessionId <= 0) {
    res.status(400).json({ error: 'Invalid session identifier.' });
    return;
  }

  try {
    const updated = await db
      .update(userSessions)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(userSessions.id, sessionId),
          eq(userSessions.userId, req.authUser!.id),
          isNull(userSessions.revokedAt)
        )
      )
      .returning({ id: userSessions.id });

    if (updated.length === 0) {
      res.status(404).json({ error: 'Active session not found.' });
      return;
    }

    await writeAuditLog({
      actorUserId: req.authUser!.id,
      targetUserId: req.authUser!.id,
      eventType: 'SESSION_REVOKED',
      severity: 'INFO',
      summary: `Revoked session #${sessionId}`,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, revokedCurrent: sessionId === req.authSessionId });
  } catch (err) {
    console.error('Revoke session error:', err);
    res.status(500).json({ error: 'Unable to revoke session.' });
  }
});

accountRouter.post('/deactivate', async (req: AuthRequest, res) => {
  const reason = String(req.body?.reason || 'User-requested deactivation').trim().slice(0, 200);
  const userId = req.authUser!.id;

  try {
    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          status: 'DEACTIVATED',
          statusReason: reason || 'User-requested deactivation',
          statusUpdatedAt: new Date(),
          statusUpdatedBy: userId,
        })
        .where(eq(users.id, userId));

      await tx
        .update(userSessions)
        .set({ revokedAt: new Date() })
        .where(and(eq(userSessions.userId, userId), isNull(userSessions.revokedAt)));
    });

    await writeAuditLog({
      actorUserId: userId,
      targetUserId: userId,
      eventType: 'ACCOUNT_DEACTIVATED',
      severity: 'WARN',
      summary: `User self-deactivated account (${req.authUser!.email})`,
      metadata: { reason },
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true });
  } catch (err) {
    console.error('Self deactivate error:', err);
    res.status(500).json({ error: 'Unable to deactivate account.' });
  }
});
