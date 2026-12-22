'use client';

import { useState } from 'react';
import { BellRing, History, MoreVertical, Users } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { dateTime, money } from '@/lib/format';
import { ORDER_STATUS, PAYMENT_STATUS, SERVICE_LABEL, TABLE_STATUS } from '@/lib/constants';
import { useBranch } from '@/hooks/use-branch';
import { useFetch } from '@/hooks/use-fetch';
import { useStaffSocket } from '@/hooks/use-socket';
import { useHideReset } from '@/hooks/use-hide-reset';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { PageHeader } from '@/components/common/page-header';
import { StatusBadge } from '@/components/common/status-badge';
import { EmptyState, ErrorState, PageLoader, RowsSkeleton } from '@/components/common/states';
import { useDebouncedRefetch } from '@/components/manager/manager-dashboard';
import { cn } from '@/lib/utils';

function TableHistory({ table, onClose }) {
  useHideReset(onClose);
  const { data, loading, error } = useFetch(table ? `table-history:${table.id}` : null, (signal) => api(`/orders/table/${table.id}`, { signal }));
  return (
    <Sheet open={!!table} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Table {table?.tableNumber} · order history</SheetTitle>
          <SheetDescription>Most recent 30 orders</SheetDescription>
        </SheetHeader>
        <div className="flex-1 space-y-2 overflow-y-auto px-4 pb-4">
          {loading && <PageLoader />}
          {error && <ErrorState error={error} />}
          {data?.length === 0 && <EmptyState title="No orders yet" />}
          {data?.map((o) => (
            <div key={o.id} className="rounded-xl border p-3 text-sm">
              <div className="flex items-center justify-between"><b>{o.orderNumber}</b><StatusBadge map={ORDER_STATUS} value={o.status} /></div>
              <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{o.items.map((i) => `${i.quantity}× ${i.itemName}`).join(', ')}</p>
              <div className="mt-1.5 flex items-center justify-between text-xs"><span>{dateTime(o.createdAt)}</span><span className="flex items-center gap-2"><StatusBadge map={PAYMENT_STATUS} value={o.paymentStatus} />{money(o.totalAmount)}</span></div>
            </div>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function TablesBoard() {
  const { branchId } = useBranch();
  const [filter, setFilter] = useState('ALL');
  const [history, setHistory] = useState(null);
  const { data: tables, error, loading, refetch, setData } = useFetch(branchId ? `mgr-tables:${branchId}` : null, (signal) => api('/tables', { query: { branchId }, signal }));
  const reload = useDebouncedRefetch(refetch, 500);
  useStaffSocket(
    {
      table_updated: (t) => setData((list = []) => list.map((x) => (x.id === t.id ? { ...x, ...t } : x))),
      new_order: reload,
      order_updated: reload,
      service_request_created: reload,
      service_request_updated: reload,
    },
    { branchId },
  );

  const setStatus = async (table, status) => {
    try {
      await api(`/tables/${table.id}/status`, { method: 'PATCH', body: { status } });
      toast.success(`Table ${table.tableNumber} marked ${TABLE_STATUS[status].label.toLowerCase()}`);
      refetch();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const counts = (tables || []).reduce((c, t) => ({ ...c, [t.status]: (c[t.status] || 0) + 1 }), {});
  const visible = (tables || []).filter((t) => t.isActive && (filter === 'ALL' || t.status === filter));

  return (
    <div>
      <PageHeader title="Tables" description="Live table occupancy, active orders and service requests." />
      <div className="no-scrollbar mb-5 flex gap-2 overflow-x-auto">
        {['ALL', ...Object.keys(TABLE_STATUS)].map((s) => (
          <button key={s} type="button" onClick={() => setFilter(s)} className={cn('flex shrink-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-sm font-medium', filter === s ? 'border-secondary bg-secondary text-white' : 'bg-white')}>
            {s !== 'ALL' && <span className={cn('size-2 rounded-full', TABLE_STATUS[s].dot)} />}
            {s === 'ALL' ? 'All' : TABLE_STATUS[s].label}
            <span className="text-xs opacity-70">{s === 'ALL' ? tables?.filter((t) => t.isActive).length || 0 : counts[s] || 0}</span>
          </button>
        ))}
      </div>
      {error && <ErrorState error={error} onRetry={refetch} />}
      {loading && !tables && <RowsSkeleton />}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {visible.map((t) => {
          const active = t.orders || [];
          const requests = t.serviceRequests || [];
          return (
            <div key={t.id} className={cn('rounded-2xl border-2 bg-card p-4', { AVAILABLE: 'border-emerald-200', OCCUPIED: 'border-orange-300', RESERVED: 'border-sky-200', NEEDS_CLEANING: 'border-amber-300' }[t.status])}>
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-2xl font-extrabold">{t.tableNumber}</p>
                  <p className="flex items-center gap-1 text-xs text-muted-foreground"><Users className="size-3" /> {t.capacity} seats{t.label ? ` · ${t.label}` : ''}</p>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Table actions" />}><MoreVertical /></DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuGroup><DropdownMenuLabel>Set status</DropdownMenuLabel></DropdownMenuGroup>
                    {Object.entries(TABLE_STATUS).filter(([k]) => k !== t.status).map(([k, v]) => (
                      <DropdownMenuItem key={k} onClick={() => setStatus(t, k)}><span className={cn('size-2 rounded-full', v.dot)} /> {v.label}</DropdownMenuItem>
                    ))}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => setHistory(t)}><History /> Order history</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              <StatusBadge map={TABLE_STATUS} value={t.status} className="mt-3" />
              <div className="mt-3 space-y-1.5">
                {active.map((o) => (
                  <div key={o.id} className="flex items-center justify-between rounded-lg bg-muted/60 px-2 py-1.5 text-xs">
                    <span className="font-medium">{o.orderNumber}</span>
                    <StatusBadge map={ORDER_STATUS} value={o.status} />
                  </div>
                ))}
                {requests.map((r) => (
                  <div key={r.id} className="flex items-center gap-1.5 rounded-lg bg-orange-50 px-2 py-1.5 text-xs font-medium text-orange-800">
                    <BellRing className="size-3" /> {SERVICE_LABEL[r.type]}
                  </div>
                ))}
                {!active.length && !requests.length && <p className="text-xs text-muted-foreground">No active orders</p>}
              </div>
              {t.status !== 'AVAILABLE' && (
                <Button size="sm" variant="outline" className="mt-3 w-full" onClick={() => setStatus(t, 'AVAILABLE')} disabled={active.some((o) => ['PLACED', 'ACCEPTED', 'PREPARING', 'READY'].includes(o.status))}>
                  Mark available
                </Button>
              )}
            </div>
          );
        })}
      </div>
      {tables && !visible.length && <EmptyState title="No tables match this filter" />}
      <TableHistory table={history} onClose={() => setHistory(null)} />
    </div>
  );
}
