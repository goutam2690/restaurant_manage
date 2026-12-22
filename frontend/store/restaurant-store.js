'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** Restaurant the admin is currently managing (multi-restaurant ready). */
export const useRestaurantStore = create(
  persist((set) => ({ restaurantId: null, setRestaurantId: (restaurantId) => set({ restaurantId }) }), { name: 'dineflow-restaurant' }),
);
