'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

const lineKey = (menuItemId, optionIds = [], addonIds = [], note = '') =>
  [menuItemId, [...optionIds].sort().join('.'), [...addonIds].sort().join('.'), note.trim().toLowerCase()].join('|');

/**
 * Cart lines keep display prices for instant feedback only. The API recalculates
 * every price from the database at checkout; these numbers are never trusted.
 */
export const useCartStore = create(
  persist(
    (set, get) => ({
      restaurantId: null,
      items: [],
      couponCode: '',

      addItem: (restaurantId, line) => {
        const key = lineKey(line.menuItemId, line.optionIds, line.addonIds, line.specialInstructions || '');
        set((s) => {
          const base = s.restaurantId && s.restaurantId !== restaurantId ? [] : s.items;
          const existing = base.find((i) => i.key === key);
          const items = existing
            ? base.map((i) => (i.key === key ? { ...i, quantity: Math.min(50, i.quantity + line.quantity) } : i))
            : [...base, { ...line, key }];
          return { restaurantId, items };
        });
      },
      setQuantity: (key, quantity) =>
        set((s) => ({ items: quantity <= 0 ? s.items.filter((i) => i.key !== key) : s.items.map((i) => (i.key === key ? { ...i, quantity: Math.min(50, quantity) } : i)) })),
      removeItem: (key) => set((s) => ({ items: s.items.filter((i) => i.key !== key) })),
      setCoupon: (couponCode) => set({ couponCode }),
      clear: () => set({ items: [], couponCode: '' }),

      count: () => get().items.reduce((n, i) => n + i.quantity, 0),
      subtotal: () => get().items.reduce((n, i) => n + i.unitPrice * i.quantity, 0),
    }),
    { name: 'dineflow-cart' },
  ),
);
