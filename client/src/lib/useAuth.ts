import { useEffect, useState } from 'react';
import { api, type AuthSessionPayload } from './api';

export function useAuth() {
  const [session, setSession] = useState<AuthSessionPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSession = async () => {
    try {
      setLoading(true);
      setError(null);
      const payload = await api.me();
      setSession(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load session');
      setSession(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSession();
  }, []);

  const login = async (employeeCode: string, password: string, rememberMe: boolean, branchId?: string) => {
    try {
      const payload = await api.login(employeeCode, password, rememberMe, branchId);
      setSession(payload);
      return { ok: true, user: payload.user };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Login failed' };
    }
  };

  const demoLogin = async (employeeCode: string, rememberMe = true) => {
    try {
      const payload = await api.demoLogin(employeeCode, rememberMe);
      setSession(payload);
      return { ok: true, user: payload.user };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Demo login failed' };
    }
  };

  const logout = async () => {
    try {
      await api.logout();
    } catch {
      // Ignore logout errors
    } finally {
      setSession(null);
    }
  };

  const switchBranch = async (branchId: string) => {
    try {
      const payload = await api.switchBranch(branchId);
      setSession(payload);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Branch switch failed' };
    }
  };

  return {
    session,
    user: session?.user ?? null,
    activeBranch: session?.activeBranch ?? null,
    branches: session?.branches ?? [],
    loading,
    error,
    isAuthenticated: !!session,
    login,
    demoLogin,
    logout,
    switchBranch,
    refetch: fetchSession,
  };
}
