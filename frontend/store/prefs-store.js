'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const usePrefsStore = create(
  persist(
    (set) => ({
      sound: true,
      sidebarCollapsed: false,
      toggleSound: () => set((s) => ({ sound: !s.sound })),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
    }),
    { name: 'dineflow-prefs' },
  ),
);
