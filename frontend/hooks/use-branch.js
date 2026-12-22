'use client';

import { useEffect } from 'react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/auth-store';
import { useBranchStore } from '@/store/branch-store';
import { useFetch } from '@/hooks/use-fetch';

/**
 * Branch context for operational screens. Managers / kitchen staff are pinned to their
 * branch; admins can switch between branches.
 */
export function useBranch() {
  const user = useAuthStore((s) => s.user);
  const selected = useBranchStore((s) => s.branchId);
  const setBranchId = useBranchStore((s) => s.setBranchId);
  const isAdmin = user?.role === 'ADMIN';
  const { data: branches = [] } = useFetch(user ? `branches:${user.id}` : null, (signal) => api('/branches', { signal }));

  useEffect(() => {
    if (isAdmin && branches.length && !branches.some((b) => b.id === selected)) setBranchId(branches[0].id);
  }, [isAdmin, branches, selected, setBranchId]);

  const branchId = isAdmin ? selected : user?.branchId ?? null;
  const branch = branches.find((b) => b.id === branchId) || user?.branch || null;
  return { branchId, branch, branches, isAdmin, setBranchId };
}
