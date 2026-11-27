import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, api } from '../api/client';
import type { PaymentDetail } from '../api/types';

const POLL_INTERVAL_MS = 4000;

export function usePayment(id: string | undefined) {
  const [data, setData] = useState<PaymentDetail | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const timer = useRef<number | undefined>(undefined);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const result = await api.payment(id);
      setData(result);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError(0, 'UNKNOWN', 'Erro ao carregar pagamento'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const isPending = data?.payment.status === 'PENDING';
  const isFatal = error?.status === 404 || error?.status === 400;

  useEffect(() => {
    if (!isPending || isFatal) return;
    const tick = () => {
      if (document.visibilityState === 'visible') load();
    };
    timer.current = window.setInterval(tick, POLL_INTERVAL_MS);
    return () => window.clearInterval(timer.current);
  }, [isPending, isFatal, load]);

  return { data, setData, error, loading, reload: load };
}
