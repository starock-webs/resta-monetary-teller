import { Router } from 'express';
import { count, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { userSessions, users } from '../../db/schema.ts';
import { adminAuth } from '../../lib/firebase-admin.ts';
import { requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import {
  OWNER_ADMIN_EMAIL,
  SESSION_TTL_MS,
  generateSessionToken,
  getClientIp,
  hashPassword,
  hashSessionToken,
  sanitizeUser,
  validatePasswordStrength,
  verifyPassword,
  writeAuditLog,
} from '../security.ts';
import { seedNewUserWorkspace } from '../seedUser.ts';

export const authRouter = Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

authRouter.get('/bootstrap-status', async (_req, res) => {
  try {
    const [{ total }] = await db.select({ total: count() }).from(users);
    res.json({ hasUsers: Number(total) > 0 });
  } catch (err) {
    console.error('Bootstrap status error:', err);
    res.status(500).json({ error: 'Unable to check platform status.' });
  }
});

authRouter.post('/register', async (req, res) => {
  const rawEmail = String(req.body?.email || '').trim().toLowerCase();
  const fullName = String(req.body?.fullName || '').trim();
  const password = String(req.body?.password || '');

  if (!EMAIL_RE.test(rawEmail) || rawEmail.length > 160) {
    res.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }
  if (fullName.length < 2 || fullName.length > 80) {
    res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
    return;
  }
  const pwError = validatePasswordStrength(password);
  if (pwError) {
    res.status(400).json({ error: pwError });
    return;
  }

  const ip = getClientIp(req);
  const userAgent = String(req.headers['user-agent'] || '').slice(0, 180);

  try {
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, rawEmail))
      .limit(1);

    if (existing.length > 0) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const passwordHash = await hashPassword(password);
    const token = generateSessionToken();
    const tokenHash = hashSessionToken(token);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

    const createdUser = await db.transaction(async (tx) => {
      const [{ total }] = await tx.select({ total: count() }).from(users);
      const isInitialAdmin =
        rawEmail === OWNER_ADMIN_EMAIL.toLowerCase() || Number(total) === 0;

      const [inserted] = await tx
        .insert(users)
        .values({
          email: rawEmail,
          fullName,
          passwordHash,
          role: isInitialAdmin ? 'ADMIN' : 'USER',
          status: 'ACTIVE',
          lastLoginAt: new Date(),
        })
        .returning();

      await seedNewUserWorkspace(tx, inserted.id, fullName);

      await tx.insert(userSessions).values({
        userId: inserted.id,
        tokenHash,
        authProvider: 'PASSWORD',
        userAgent,
        ipAddress: ip,
        expiresAt,
      });

      return inserted;
    });

    await writeAuditLog({
      actorUserId: createdUser.id,
      targetUserId: createdUser.id,
      eventType: 'AUTH_REGISTER',
      severity: 'INFO',
      summary: `Registered ${createdUser.role} account for ${createdUser.email}`,
      metadata: { provider: 'PASSWORD', role: createdUser.role },
      ipAddress: ip,
    });

    res.status(201).json({
      token,
      user: sanitizeUser(createdUser),
    });
  } catch (err: any) {
    if (err?.code === '23505') {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    console.error('Registration error:', err);
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

authRouter.post('/login', async (req, res) => {
  const rawEmail = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const ip = getClientIp(req);
  const userAgent = String(req.headers['user-agent'] || '').slice(0, 180);

  if (!EMAIL_RE.test(rawEmail) || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  try {
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.email, rawEmail))
      .limit(1);

    const user = rows[0];
    if (!user || !user.passwordHash) {
      await writeAuditLog({
        eventType: 'AUTH_LOGIN_FAILED',
        severity: 'WARN',
        summary: `Failed login attempt for ${rawEmail}`,
        metadata: { reason: user ? 'NO_PASSWORD_SET' : 'UNKNOWN_EMAIL' },
        ipAddress: ip,
      });
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const waitMins = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
      res.status(429).json({
        error: `Too many failed attempts. Try again in ${waitMins} minute(s).`,
      });
      return;
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      const nextAttempts = user.failedLoginAttempts + 1;
      const shouldLock = nextAttempts >= 5;
      await db
        .update(users)
        .set({
          failedLoginAttempts: nextAttempts,
          lockedUntil: shouldLock ? new Date(Date.now() + 10 * 60 * 1000) : null,
        })
        .where(eq(users.id, user.id));

      await writeAuditLog({
        actorUserId: user.id,
        targetUserId: user.id,
        eventType: 'AUTH_LOGIN_FAILED',
        severity: shouldLock ? 'CRITICAL' : 'WARN',
        summary: `Invalid password attempt (${nextAttempts}) for ${user.email}`,
        ipAddress: ip,
      });

      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (user.status !== 'ACTIVE') {
      await writeAuditLog({
        actorUserId: user.id,
        targetUserId: user.id,
        eventType: 'AUTH_LOGIN_BLOCKED',
        severity: 'WARN',
        summary: `Blocked login for ${user.status} account ${user.email}`,
        metadata: { status: user.status, reason: user.statusReason },
        ipAddress: ip,
      });
      res.status(403).json({
        error:
          user.status === 'SUSPENDED'
            ? 'This account is suspended. Contact an administrator.'
            : 'This account is deactivated. Contact an administrator to reactivate.',
        code: user.status === 'SUSPENDED' ? 'ACCOUNT_SUSPENDED' : 'ACCOUNT_DEACTIVATED',
        status: user.status,
        reason: user.statusReason,
      });
      return;
    }

    const token = generateSessionToken();
    const tokenHash = hashSessionToken(token);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

    const [updatedUser] = await db
      .update(users)
      .set({
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      })
      .where(eq(users.id, user.id))
      .returning();

    await db.insert(userSessions).values({
      userId: user.id,
      tokenHash,
      authProvider: 'PASSWORD',
      userAgent,
      ipAddress: ip,
      expiresAt,
    });

    await writeAuditLog({
      actorUserId: user.id,
      targetUserId: user.id,
      eventType: 'AUTH_LOGIN_SUCCESS',
      severity: 'INFO',
      summary: `Signed in via password: ${user.email}`,
      ipAddress: ip,
    });

    res.json({
      token,
      user: sanitizeUser(updatedUser),
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Sign-in failed. Please try again.' });
  }
});

authRouter.post('/google', async (req, res) => {
  const idToken = String(req.body?.idToken || '').trim();
  if (!idToken) {
    res.status(400).json({ error: 'Google ID token is required.' });
    return;
  }

  const ip = getClientIp(req);
  const userAgent = String(req.headers['user-agent'] || '').slice(0, 180);

  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    const email = String(decoded.email || '').trim().toLowerCase();
    const uid = decoded.uid;
    const displayName = String(decoded.name || email.split('@')[0] || 'RMT Member').slice(0, 80);

    if (!email) {
      res.status(400).json({ error: 'Google account did not supply an email address.' });
      return;
    }

    const token = generateSessionToken();
    const tokenHash = hashSessionToken(token);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

    const existingRows = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    let activeUser = existingRows[0];
    let isNew = false;

    if (!activeUser) {
      isNew = true;
      activeUser = await db.transaction(async (tx) => {
        const [{ total }] = await tx.select({ total: count() }).from(users);
        const isInitialAdmin =
          email === OWNER_ADMIN_EMAIL.toLowerCase() || Number(total) === 0;

        const [inserted] = await tx
          .insert(users)
          .values({
            email,
            firebaseUid: uid,
            fullName: displayName,
            role: isInitialAdmin ? 'ADMIN' : 'USER',
            status: 'ACTIVE',
            lastLoginAt: new Date(),
          })
          .onConflictDoUpdate({
            target: users.email,
            set: { firebaseUid: uid, lastLoginAt: new Date() },
          })
          .returning();

        await seedNewUserWorkspace(tx, inserted.id, displayName);
        return inserted;
      });
    } else {
      if (activeUser.status !== 'ACTIVE') {
        await writeAuditLog({
          actorUserId: activeUser.id,
          targetUserId: activeUser.id,
          eventType: 'AUTH_LOGIN_BLOCKED',
          severity: 'WARN',
          summary: `Blocked Google sign-in for ${activeUser.status} account ${activeUser.email}`,
          ipAddress: ip,
        });
        res.status(403).json({
          error:
            activeUser.status === 'SUSPENDED'
              ? 'This account is suspended. Contact an administrator.'
              : 'This account is deactivated. Contact an administrator to reactivate.',
          code: activeUser.status === 'SUSPENDED' ? 'ACCOUNT_SUSPENDED' : 'ACCOUNT_DEACTIVATED',
          status: activeUser.status,
          reason: activeUser.statusReason,
        });
        return;
      }

      const nextRole =
        email === OWNER_ADMIN_EMAIL.toLowerCase() ? 'ADMIN' : activeUser.role;

      const [updated] = await db
        .update(users)
        .set({
          firebaseUid: activeUser.firebaseUid || uid,
          role: nextRole,
          lastLoginAt: new Date(),
        })
        .where(eq(users.id, activeUser.id))
        .returning();
      activeUser = updated;
    }

    await db.insert(userSessions).values({
      userId: activeUser.id,
      tokenHash,
      authProvider: 'GOOGLE',
      userAgent,
      ipAddress: ip,
      expiresAt,
    });

    await writeAuditLog({
      actorUserId: activeUser.id,
      targetUserId: activeUser.id,
      eventType: isNew ? 'AUTH_REGISTER' : 'AUTH_LOGIN_SUCCESS',
      severity: 'INFO',
      summary: `${isNew ? 'Registered' : 'Signed in'} via Google: ${activeUser.email}`,
      metadata: { provider: 'GOOGLE', role: activeUser.role },
      ipAddress: ip,
    });

    res.json({
      token,
      user: sanitizeUser(activeUser),
    });
  } catch (err) {
    console.error('Google Sign-In error:', err);
    res.status(401).json({ error: 'Unable to verify Google Sign-In token.' });
  }
});

authRouter.post('/logout', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (req.authSessionId) {
      await db
        .update(userSessions)
        .set({ revokedAt: new Date() })
        .where(eq(userSessions.id, req.authSessionId));
    }
    if (req.authUser) {
      await writeAuditLog({
        actorUserId: req.authUser.id,
        targetUserId: req.authUser.id,
        eventType: 'AUTH_LOGOUT',
        severity: 'INFO',
        summary: `Signed out: ${req.authUser.email}`,
        ipAddress: getClientIp(req),
      });
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Logout error:', err);
    res.status(500).json({ error: 'Failed to revoke session.' });
  }
});

authRouter.get('/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.id, req.authUser!.id))
      .limit(1);

    if (!rows[0]) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: sanitizeUser(rows[0]) });
  } catch (err) {
    console.error('Fetch current user error:', err);
    res.status(500).json({ error: 'Unable to load account details.' });
  }
});
