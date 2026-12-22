'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

export const toOrderItems = (items) =>
  items.map((i) => ({
    menuItemId: i.menuItemId,
    quantity: i.quantity,
    optionIds: i.optionIds,
    addonIds: i.addonIds,
    specialInstructions: i.specialInstructions || undefined,
  }));

/** Authoritative price breakdown from the API, refreshed (debounced) whenever the cart changes. */
export function useQuote(items, couponCode, enabled = true) {
  const [state, setState] = useState({ quote: null, error: null, signature: null });
  const signature = JSON.stringify([toOrderItems(items), couponCode || '']);
  const active = enabled && items.length > 0;

  useEffect(() => {
    if (!active) return undefined;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const quote = await api('/orders/quote', { method: 'POST', auth: 'customer', body: { items: toOrderItems(items), couponCode: couponCode || undefined }, signal: ctrl.signal });
        setState({ quote, error: null, signature });
      } catch (error) {
        if (error.name !== 'AbortError') setState({ quote: null, error, signature });
      }
    }, 300);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, active]);

  if (!active) return { quote: null, error: null, loading: false };
  const loading = state.signature !== signature;
  return { quote: state.quote, error: loading ? null : state.error, loading };
}
