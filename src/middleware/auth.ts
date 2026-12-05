import type { NextFunction, Request, Response } from 'express';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { userSessions, users } from '../db/schema.ts';
import { hashSessionToken } from '../server/security.ts';

export interface AuthenticatedUser {
  id: number;
  email: string;
  fullName: string;
  role: 'USER' | 'ADMIN';
  status: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
  statusReason: string | null;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
  authSessionId?: number;
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHORIZED' });
    return;
  }

  const rawToken = authHeader.slice('Bearer '.length).trim();
  if (!rawToken || rawToken.length < 16) {
    res.status(401).json({ error: 'Invalid session token.', code: 'UNAUTHORIZED' });
    return;
  }

  try {
    const tokenHash = hashSessionToken(rawToken);
    const now = new Date();

    const rows = await db
      .select({
        sessionId: userSessions.id,
        userId: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        status: users.status,
        statusReason: users.statusReason,
      })
      .from(userSessions)
      .innerJoin(users, eq(userSessions.userId, users.id))
      .where(
        and(
          eq(userSessions.tokenHash, tokenHash),
          isNull(userSessions.revokedAt),
          gt(userSessions.expiresAt, now)
        )
      )
      .limit(1);

    const record = rows[0];
    if (!record) {
      res.status(401).json({ error: 'Session expired or revoked. Please sign in again.', code: 'SESSION_INVALID' });
      return;
    }

    if (record.status === 'SUSPENDED') {
      res.status(403).json({
        error: 'Your account has been suspended by an administrator.',
        code: 'ACCOUNT_SUSPENDED',
        status: record.status,
        reason: record.statusReason || 'Account suspended.',
      });
      return;
    }

    if (record.status === 'DEACTIVATED') {
      res.status(403).json({
        error: 'Your account is deactivated.',
        code: 'ACCOUNT_DEACTIVATED',
        status: record.status,
        reason: record.statusReason || 'Account deactivated.',
      });
      return;
    }

    req.authUser = {
      id: record.userId,
      email: record.email,
      fullName: record.fullName,
      role: record.role as 'USER' | 'ADMIN',
      status: record.status as 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED',
      statusReason: record.statusReason,
    };
    req.authSessionId = record.sessionId;
    next();
  } catch (err) {
    console.error('Session verification failed:', err);
    res.status(500).json({ error: 'Unable to verify session. Please try again.' });
  }
}

export function requireAdmin(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.authUser.role !== 'ADMIN') {
    res.status(403).json({ error: 'Administrator privileges required.', code: 'FORBIDDEN' });
    return;
  }
  next();
}
