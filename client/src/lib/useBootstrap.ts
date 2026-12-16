import { useEffect, useState } from 'react';
import { api, type BootstrapPayload } from './api';

export function useBootstrap() {
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchBootstrap = async () => {
    try {
      setLoading(true);
      setError(null);
      const payload = await api.bootstrap();
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load bootstrap data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBootstrap();
  }, []);

  return { data, loading, error, refetch: fetchBootstrap };
}
