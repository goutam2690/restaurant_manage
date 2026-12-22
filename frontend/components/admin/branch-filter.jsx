'use client';

import { api } from '@/lib/api';
import { useFetch } from '@/hooks/use-fetch';
import { NativeSelect } from '@/components/common/form-field';

export function useBranches() {
  return useFetch('admin-branches', (signal) => api('/branches', { signal }));
}

export function BranchFilter({ value, onChange, allLabel = 'All branches', className }) {
  const { data: branches = [] } = useBranches();
  return (
    <NativeSelect value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : '')} className={className || 'w-auto'}>
      {allLabel && <option value="">{allLabel}</option>}
      {branches.map((b) => <option key={b.id} value={b.id}>{b.restaurant?.name} · {b.name}</option>)}
    </NativeSelect>
  );
}
