'use client';

import { create } from 'zustand';
import { API_URL } from '@/lib/config';

let refreshPromise = null;

/**
 * Staff authentication. The access token lives only in memory; the refresh token is an
 * httpOnly cookie set by the API, so a page reload restores the session via /auth/refresh.
 */
export const useAuthStore = create((set, get) => ({
  accessToken: null,
  user: null,
  status: 'idle', // idle | loading | authenticated | unauthenticated

  setSession: ({ accessToken, user }) => set({ accessToken, user, status: 'authenticated' }),
  clear: () => set({ accessToken: null, user: null, status: 'unauthenticated' }),

  /** Single-flight refresh shared by every caller. Resolves to the new access token or null. */
  refresh: () => {
    if (!refreshPromise) {
      refreshPromise = fetch(`${API_URL}/api/auth/refresh`, { method: 'POST', credentials: 'include' })
        .then(async (res) => {
          if (!res.ok) throw new Error('refresh failed');
          const { data } = await res.json();
          get().setSession(data);
          return data.accessToken;
        })
        .catch(() => {
          get().clear();
          return null;
        })
        .finally(() => {
          refreshPromise = null;
        });
    }
    return refreshPromise;
  },

  bootstrap: async () => {
    const { status } = get();
    if (status === 'authenticated' || status === 'loading') return;
    set({ status: 'loading' });
    await get().refresh();
  },

  logout: async () => {
    try {
      await fetch(`${API_URL}/api/auth/logout`, { method: 'POST', credentials: 'include' });
    } finally {
      get().clear();
    }
  },
}));
