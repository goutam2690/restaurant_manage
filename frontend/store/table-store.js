'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** Customer table session obtained by scanning a table QR code. */
export const useTableStore = create(
  persist(
    (set) => ({
      sessionToken: null,
      qrToken: null,
      session: null,
      table: null,
      branch: null,
      restaurant: null,
      settings: null,
      setSession: (data, qrToken) =>
        set({
          sessionToken: data.sessionToken,
          qrToken: qrToken ?? null,
          session: data.session,
          table: data.table,
          branch: data.branch,
          restaurant: data.restaurant,
          settings: data.settings,
        }),
      updateInfo: (data) => set({ table: data.table, branch: data.branch, restaurant: data.restaurant, settings: data.settings, session: data.session }),
      clear: () => set({ sessionToken: null, qrToken: null, session: null, table: null, branch: null, restaurant: null, settings: null }),
    }),
    { name: 'dineflow-table' },
  ),
);
