'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Minimal data-fetching hook with loading/error state.
 * `fetcher` receives an AbortSignal; pass `null` as key to skip fetching.
 * Previous data stays visible while a new key/refetch loads (stale-while-revalidate).
 */
export function useFetch(key, fetcher) {
  const [tick, setTick] = useState(0);
  const [state, setState] = useState({ data: undefined, error: null, settled: null });
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });
  const requestId = key === null ? null : `${key}#${tick}`;

  useEffect(() => {
    if (requestId === null) return undefined;
    const ctrl = new AbortController();
    fetcherRef
      .current(ctrl.signal)
      .then((data) => !ctrl.signal.aborted && setState({ data, error: null, settled: requestId }))
      .catch((error) => {
        if (error.name === 'AbortError' || ctrl.signal.aborted) return;
        setState((s) => ({ ...s, error, settled: requestId }));
      });
    return () => ctrl.abort();
  }, [requestId]);

  const refetch = useCallback(() => setTick((t) => t + 1), []);
  const setData = useCallback((updater) => setState((s) => ({ ...s, data: typeof updater === 'function' ? updater(s.data) : updater })), []);
  const loading = requestId !== null && state.settled !== requestId;

  return { data: state.data, error: loading ? null : state.error, loading, refetch, setData };
}
