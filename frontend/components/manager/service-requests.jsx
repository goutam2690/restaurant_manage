'use client';

import { useState } from 'react';
import { BellRing, Check, Clock, Play } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { elapsed, timeOnly } from '@/lib/format';
import { SERVICE_STATUS, SERVICE_TYPES } from '@/lib/constants';
import { useBranch } from '@/hooks/use-branch';
import { useFetch } from '@/hooks/use-fetch';
import { useStaffSocket } from '@/hooks/use-socket';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/common/page-header';
import { StatusBadge } from '@/components/common/status-badge';
import { EmptyState, ErrorState, RowsSkeleton } from '@/components/common/states';
import { useNow } from '@/components/manager/order-card';
import { cn } from '@/lib/utils';

const META = Object.fromEntries(SERVICE_TYPES.map((s) => [s.type, s]));
const NEXT = { PENDING: ['ACCEPTED', 'Accept', Check], ACCEPTED: ['IN_PROGRESS', 'Start', Play], IN_PROGRESS: ['COMPLETED', 'Complete', Check] };

export function ServiceRequests() {
  const { branchId } = useBranch();
  const now = useNow();
  const [view, setView] = useState('open');
  const status = view === 'open' ? 'PENDING,ACCEPTED,IN_PROGRESS' : 'COMPLETED';
  const { data, error, loading, refetch, setData } = useFetch(branchId ? `sr:${branchId}:${view}` : null, (signal) => api('/service-requests', { query: { branchId, status }, signal }));

  useStaffSocket(
    {
      service_request_created: (r) => r.branchId === branchId && view === 'open' && setData((list = []) => [r, ...list.filter((x) => x.id !== r.id)]),
      service_request_updated: (r) =>
        r.branchId === branchId && setData((list = []) => (status.includes(r.status) ? list.map((x) => (x.id === r.id ? r : x)) : list.filter((x) => x.id !== r.id))),
    },
    { branchId },
  );

  const update = async (r, next) => {
    try {
      const updated = await api(`/service-requests/${r.id}/status`, { method: 'PUT', body: { status: next } });
      setData((list = []) => (status.includes(updated.status) ? list.map((x) => (x.id === r.id ? updated : x)) : list.filter((x) => x.id !== r.id)));
      if (next === 'COMPLETED') toast.success(`Table ${r.table.tableNumber}: request completed`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div>
      <PageHeader title="Service requests" description="Waiter calls, water, cutlery, bills and assistance from tables – in real time." />
      <div className="mb-5 flex gap-2">
        {[['open', 'Open'], ['done', 'Completed']].map(([id, label]) => (
          <button key={id} type="button" onClick={() => setView(id)} className={cn('rounded-xl border px-4 py-2 text-sm font-semibold', view === id ? 'border-secondary bg-secondary text-white' : 'bg-white')}>
            {label}{id === 'open' && data && view === 'open' ? ` (${data.length})` : ''}
          </button>
        ))}
      </div>
      {error && <ErrorState error={error} onRetry={refetch} />}
      {loading && !data && <RowsSkeleton />}
      {data?.length === 0 && <EmptyState icon={BellRing} title={view === 'open' ? 'No open requests' : 'No completed requests'} description={view === 'open' ? 'New requests from tables appear here instantly.' : undefined} />}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {data?.map((r) => {
          const next = NEXT[r.status];
          const NextIcon = next?.[2];
          const waiting = r.status === 'PENDING' && now - new Date(r.createdAt).getTime() > 3 * 60000;
          return (
            <div key={r.id} className={cn('flex items-center gap-4 rounded-2xl border bg-card p-4', r.status === 'PENDING' && 'border-orange-300', waiting && 'ring-2 ring-red-200')}>
              <div className="flex size-14 shrink-0 flex-col items-center justify-center rounded-xl bg-secondary text-white">
                <span className="text-[9px] text-neutral-400 uppercase">Table</span>
                <span className="font-bold">{r.table.tableNumber}</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{META[r.type]?.emoji} {META[r.type]?.label}</p>
                {r.note && <p className="text-sm text-muted-foreground">{r.note}</p>}
                <p className={cn('mt-1 flex items-center gap-1 text-xs', waiting ? 'font-semibold text-red-600' : 'text-muted-foreground')}>
                  <Clock className="size-3" /> {timeOnly(r.createdAt)} · {elapsed(r.createdAt, now)} ago{r.handledBy ? ` · ${r.handledBy.name}` : ''}
                </p>
              </div>
              <div className="flex flex-col items-end gap-2">
                <StatusBadge map={SERVICE_STATUS} value={r.status} />
                {next && (
                  <Button size="sm" onClick={() => update(r, next[0])}>
                    <NextIcon /> {next[1]}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
