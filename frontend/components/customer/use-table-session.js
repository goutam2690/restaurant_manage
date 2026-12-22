'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { api } from '@/lib/api';
import { useTableStore } from '@/store/table-store';

const subscribeHydration = (cb) => useTableStore.persist.onFinishHydration(cb);

/**
 * Validates the QR token (if present) with the API and keeps the customer's table session fresh.
 * status: loading | ready | none | ended | error
 */
export function useTableSession(qrToken) {
  const sessionToken = useTableStore((s) => s.sessionToken);
  const storedQr = useTableStore((s) => s.qrToken);
  const setSession = useTableStore((s) => s.setSession);
  const updateInfo = useTableStore((s) => s.updateInfo);
  const clear = useTableStore((s) => s.clear);
  // Wait for zustand to rehydrate from localStorage before deciding anything.
  const hydrated = useSyncExternalStore(subscribeHydration, () => useTableStore.persist.hasHydrated(), () => false);
  const [state, setState] = useState({ status: 'loading', error: null });

  useEffect(() => {
    if (!hydrated) return undefined;
    let cancelled = false;
    const run = async () => {
      // A newly scanned QR code always starts a new validated session.
      if (qrToken && (qrToken !== storedQr || !sessionToken)) {
        try {
          const data = await api('/table-sessions', { method: 'POST', body: { token: qrToken }, auth: 'none' });
          if (!cancelled) {
            setSession(data, qrToken);
            setState({ status: 'ready', error: null });
          }
        } catch (err) {
          if (!cancelled) setState({ status: 'error', error: err });
        }
        return;
      }
      if (!sessionToken) {
        setState({ status: 'none', error: null });
        return;
      }
      try {
        const data = await api('/table-sessions/current', { auth: 'customer' });
        if (cancelled) return;
        updateInfo(data);
        setState({ status: data.active ? 'ready' : 'ended', error: null });
      } catch (err) {
        if (cancelled) return;
        if (err.status === 401) {
          clear();
          setState({ status: 'none', error: null });
        } else {
          setState({ status: 'error', error: err });
        }
      }
    };
    run();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, qrToken]);

  return state;
}
