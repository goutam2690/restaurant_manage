'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** Branch an admin is currently looking at in the manager / kitchen views. */
export const useBranchStore = create(
  persist((set) => ({ branchId: null, setBranchId: (branchId) => set({ branchId }) }), { name: 'dineflow-branch' }),
);
