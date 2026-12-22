'use client';

import { useLayoutEffect, useRef } from 'react';

/**
 * Next.js keeps recently visited routes mounted (hidden with <Activity>).
 * Call this with a reset function to close transient UI (dialogs, sheets) when the route is hidden.
 */
export function useHideReset(reset) {
  const ref = useRef(reset);
  useLayoutEffect(() => {
    ref.current = reset;
  });
  useLayoutEffect(() => () => ref.current?.(), []);
}
