import { useEffect, useState } from 'react';
import { api } from './api';
import type { QueueToken, QueueLocation, TriageLevel } from '../types/clinic';

export function useQueue() {
  const [tokens, setTokens] = useState<QueueToken[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchQueue = async () => {
    try {
      setLoading(true);
      setError(null);
      // Queue tokens are included in the bootstrap payload
      const bootstrap = await api.bootstrap();
      setTokens(bootstrap.db.tokens);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load queue');
    } finally {
      setLoading(false);
    }
  };

  const queueAction = async (
    tokenId: string,
    payload: {
      action: string;
      reason?: string;
      targetLocation?: QueueLocation;
      targetDeptId?: string;
      targetDoctorId?: string;
      triage?: TriageLevel;
      note?: string;
    }
  ) => {
    try {
      const result = await api.queueAction(tokenId, payload);
      // Refresh queue data after action
      await fetchQueue();
      return { ok: true, token: result.token, visit: result.visit };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Queue action failed');
      return { ok: false, error: err instanceof Error ? err.message : 'Action failed' };
    }
  };

  const saveQueuePrefs = async (queuePrefs: any) => {
    try {
      const result = await api.saveQueuePrefs(queuePrefs);
      return { ok: true, queuePrefs: result.queuePrefs };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save queue preferences');
      return { ok: false, error: err instanceof Error ? err.message : 'Save failed' };
    }
  };

  useEffect(() => {
    fetchQueue();
  }, []);

  return {
    tokens,
    loading,
    error,
    refetch: fetchQueue,
    queueAction,
    saveQueuePrefs,
  };
}
