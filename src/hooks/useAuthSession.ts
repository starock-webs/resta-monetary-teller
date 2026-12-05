import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import type { AuthUser } from '../types/rmt';

export interface BlockedNotice {
  status: 'SUSPENDED' | 'DEACTIVATED';
  message: string;
  reason?: string | null;
}

export function useAuthSession() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [initializing, setInitializing] = useState<boolean>(true);
  const [hasUsers, setHasUsers] = useState<boolean>(true);
  const [blockedNotice, setBlockedNotice] = useState<BlockedNotice | null>(null);

  const tokenRef = useRef<string | null>(null);
  tokenRef.current = token;

  // Check if first-run admin bootstrap applies
  useEffect(() => {
    fetch('/api/auth/bootstrap-status')
      .then((r) => r.json())
      .then((data) => {
        if (typeof data?.hasUsers === 'boolean') {
          setHasUsers(data.hasUsers);
        }
      })
      .catch(() => {
        // ignore
      });
  }, []);

  // Sync Firebase Auth state if user signed in via Google previously in browser session
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;
      if (fbUser && !tokenRef.current) {
        try {
          const idToken = await fbUser.getIdToken();
          const res = await fetch('/api/auth/google', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken }),
          });
          const data = await res.json();
          if (res.ok && data?.token && data?.user) {
            setToken(data.token);
            setUser(data.user);
            setBlockedNotice(null);
            setHasUsers(true);
          } else if (res.status === 403 && data?.status) {
            setBlockedNotice({
              status: data.status,
              message: data.error,
              reason: data.reason,
            });
            await signOut(auth).catch(() => {});
          }
        } catch {
          // ignore silent restore error
        }
      }
      if (active) setInitializing(false);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const clearSession = useCallback((notice?: BlockedNotice) => {
    setToken(null);
    setUser(null);
    if (notice) setBlockedNotice(notice);
    signOut(auth).catch(() => {});
  }, []);

  const authFetch = useCallback(
    async (url: string, init: RequestInit = {}) => {
      const currentToken = tokenRef.current;
      const headers = new Headers(init.headers || {});
      if (currentToken) {
        headers.set('Authorization', `Bearer ${currentToken}`);
      }
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }

      const res = await fetch(url, { ...init, headers });
      if (res.status === 401) {
        clearSession();
      } else if (res.status === 403) {
        const cloned = res.clone();
        try {
          const data = await cloned.json();
          if (data?.code === 'ACCOUNT_SUSPENDED' || data?.code === 'ACCOUNT_DEACTIVATED') {
            clearSession({
              status: data.status,
              message: data.error,
              reason: data.reason,
            });
          }
        } catch {
          // ignore
        }
      }
      return res;
    },
    [clearSession]
  );

  const registerWithPassword = useCallback(
    async (payload: { fullName: string; email: string; password: string }) => {
      setBlockedNotice(null);
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data?.error || 'Registration failed.' };
      }
      setToken(data.token);
      setUser(data.user);
      setHasUsers(true);
      return { ok: true };
    },
    []
  );

  const loginWithPassword = useCallback(
    async (payload: { email: string; password: string }) => {
      setBlockedNotice(null);
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 403 && data?.status) {
          setBlockedNotice({
            status: data.status,
            message: data.error,
            reason: data.reason,
          });
        }
        return { ok: false, error: data?.error || 'Sign-in failed.' };
      }
      setToken(data.token);
      setUser(data.user);
      setHasUsers(true);
      return { ok: true };
    },
    []
  );

  const signInWithGoogle = useCallback(async () => {
    setBlockedNotice(null);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 403 && data?.status) {
          setBlockedNotice({
            status: data.status,
            message: data.error,
            reason: data.reason,
          });
        }
        await signOut(auth).catch(() => {});
        return { ok: false, error: data?.error || 'Google Sign-In failed.' };
      }
      setToken(data.token);
      setUser(data.user);
      setHasUsers(true);
      return { ok: true };
    } catch (err: any) {
      return {
        ok: false,
        error: err?.message?.includes('popup-closed')
          ? 'Google Sign-In popup was closed.'
          : 'Google Sign-In could not be completed.',
      };
    }
  }, []);

  const logout = useCallback(async () => {
    const currentToken = tokenRef.current;
    if (currentToken) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${currentToken}` },
      }).catch(() => {});
    }
    clearSession();
  }, [clearSession]);

  const refreshUser = useCallback(async () => {
    const res = await authFetch('/api/auth/me');
    if (res.ok) {
      const data = await res.json();
      if (data?.user) setUser(data.user);
    }
  }, [authFetch]);

  return {
    user,
    setUser,
    token,
    isAuthenticated: Boolean(user && token),
    initializing,
    hasUsers,
    blockedNotice,
    clearBlockedNotice: () => setBlockedNotice(null),
    authFetch,
    registerWithPassword,
    loginWithPassword,
    signInWithGoogle,
    logout,
    clearSession,
    refreshUser,
  };
}
