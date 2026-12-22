'use client';

import { useMemo, useState } from 'react';
import { ClipboardList, RefreshCw, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { toInputDate } from '@/lib/format';
import { useBranch } from '@/hooks/use-branch';
import { useFetch } from '@/hooks/use-fetch';
import { useStaffSocket } from '@/hooks/use-socket';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/common/page-header';
import { NativeSelect } from '@/components/common/form-field';
import { EmptyState, ErrorState, RowsSkeleton } from '@/components/common/states';
import { Pagination } from '@/components/common/pagination';
import { OrderCard } from '@/components/manager/order-card';
import { OrderDetailSheet } from '@/components/manager/order-detail-sheet';
import { cn } from '@/lib/utils';

const LIVE = ['PLACED', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED'];
const TABS = [
  { id: 'PLACED', label: 'New' },
  { id: 'ACCEPTED', label: 'Accepted' },
  { id: 'PREPARING', label: 'Preparing' },
  { id: 'READY', label: 'Ready' },
  { id: 'SERVED', label: 'Served' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'CANCELLED', label: 'Cancelled' },
];

export function LiveOrders() {
  const { branchId } = useBranch();
  const [tab, setTab] = useState('PLACED');
  const [search, setSearch] = useState('');
  const [tableId, setTableId] = useState('');
  const [date, setDate] = useState(() => toInputDate(new Date()));
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);
  const [fresh, setFresh] = useState(() => new Set());

  const live = useFetch(branchId ? `live:${branchId}` : null, (signal) =>
    api('/orders', { query: { branchId, status: LIVE.join(','), limit: 100 }, signal }).then((d) => d.items),
  );
  const isHistory = !LIVE.includes(tab);
  const history = useFetch(isHistory && branchId ? `hist:${branchId}:${tab}:${date}:${page}:${tableId}:${search}` : null, (signal) =>
    api('/orders', { query: { branchId, status: tab, from: date, to: date, page, limit: 24, tableId, search }, signal }),
  );
  const { data: tables = [] } = useFetch(branchId ? `tables:${branchId}` : null, (signal) => api('/tables', { query: { branchId }, signal }));

  const upsert = (order) => {
    if (order.branchId !== branchId) return;
    live.setData((list = []) => {
      const rest = list.filter((o) => o.id !== order.id);
      return LIVE.includes(order.status) ? [order, ...rest].sort((a, b) => new Date(a.placedAt || a.createdAt) - new Date(b.placedAt || b.createdAt)) : rest;
    });
    if (!LIVE.includes(order.status) && isHistory) history.refetch();
  };

  useStaffSocket(
    {
      new_order: (o) => {
        upsert(o);
        setFresh((s) => new Set(s).add(o.id));
      },
      order_updated: upsert,
      payment_confirmed: upsert,
      kitchen_status_updated: ({ order }) => upsert(order),
    },
    { branchId },
  );

  const onChange = (order) => {
    upsert(order);
    setFresh((s) => {
      const n = new Set(s);
      n.delete(order.id);
      return n;
    });
  };

  const counts = useMemo(() => {
    const c = {};
    for (const o of live.data || []) c[o.status] = (c[o.status] || 0) + 1;
    return c;
  }, [live.data]);

  const q = search.trim().toLowerCase();
  const visible = isHistory
    ? history.data?.items || []
    : (live.data || []).filter((o) => o.status === tab && (!tableId || o.tableId === Number(tableId)) && (!q || o.orderNumber.toLowerCase().includes(q) || o.customerName?.toLowerCase().includes(q)));

  const allOrders = [...(live.data || []), ...(history.data?.items || [])];
  const selected = selectedId ? allOrders.find((o) => o.id === selectedId) : null;
  const loading = isHistory ? history.loading && !history.data : live.loading && !live.data;
  const error = isHistory ? history.error : live.error;

  return (
    <div>
      <PageHeader
        title="Live orders"
        description="New orders appear instantly. Accept, prepare, serve and complete them here."
        actions={<Button variant="outline" onClick={() => (isHistory ? history.refetch() : live.refetch())}><RefreshCw /> Refresh</Button>}
      />

      <div className="no-scrollbar -mx-1 mb-4 flex gap-1 overflow-x-auto px-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              setPage(1);
            }}
            className={cn(
              'flex shrink-0 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition',
              tab === t.id ? 'border-secondary bg-secondary text-white' : 'bg-white hover:bg-muted',
            )}
          >
            {t.label}
            {LIVE.includes(t.id) && (
              <span className={cn('rounded-full px-1.5 text-xs', tab === t.id ? 'bg-white/20' : t.id === 'PLACED' && counts.PLACED ? 'bg-primary text-white' : 'bg-muted text-muted-foreground')}>
                {counts[t.id] || 0}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="mb-5 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search by order ID or customer" className="pl-9" />
        </div>
        <NativeSelect value={tableId} onChange={(e) => { setTableId(e.target.value); setPage(1); }} className="sm:w-44">
          <option value="">All tables</option>
          {tables.map((t) => <option key={t.id} value={t.id}>Table {t.tableNumber}</option>)}
        </NativeSelect>
        {isHistory && <Input type="date" value={date} onChange={(e) => { setDate(e.target.value); setPage(1); }} className="sm:w-44" />}
      </div>

      {error && <ErrorState error={error} onRetry={isHistory ? history.refetch : live.refetch} />}
      {loading && <RowsSkeleton />}
      {!loading && !error && visible.length === 0 && (
        <EmptyState icon={ClipboardList} title={`No ${TABS.find((t) => t.id === tab).label.toLowerCase()} orders`} description={tab === 'PLACED' ? 'New orders will pop up here in real time.' : undefined} />
      )}

      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {visible.map((o) => (
          <OrderCard
            key={o.id}
            order={o}
            isNew={fresh.has(o.id) && o.status === 'PLACED'}
            onOpen={(order) => {
              setSelectedId(order.id);
              setFresh((s) => {
                const n = new Set(s);
                n.delete(order.id);
                return n;
              });
            }}
            onChange={onChange}
          />
        ))}
      </div>
      {isHistory && <Pagination pagination={history.data?.pagination} onPage={setPage} />}

      <OrderDetailSheet order={selected} onClose={() => setSelectedId(null)} onChange={(o) => { onChange(o); if (isHistory) history.setData((d) => d && { ...d, items: d.items.map((x) => (x.id === o.id ? o : x)) }); }} />
    </div>
  );
}
