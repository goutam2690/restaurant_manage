'use client';

import { useState } from 'react';
import { ClipboardList, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { dateTime, money } from '@/lib/format';
import { ORDER_STATUS, PAYMENT_STATUS } from '@/lib/constants';
import { useFetch } from '@/hooks/use-fetch';
import { useStaffSocket } from '@/hooks/use-socket';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/common/page-header';
import { NativeSelect } from '@/components/common/form-field';
import { StatusBadge } from '@/components/common/status-badge';
import { Pagination } from '@/components/common/pagination';
import { DateRange, rangeForDays } from '@/components/common/date-range';
import { EmptyState, ErrorState, RowsSkeleton } from '@/components/common/states';
import { BranchFilter } from '@/components/admin/branch-filter';
import { OrderDetailSheet } from '@/components/manager/order-detail-sheet';
import { useDebouncedRefetch } from '@/components/manager/manager-dashboard';

export function AdminOrders() {
  const [range, setRange] = useState(() => rangeForDays(30));
  const [filters, setFilters] = useState({ branchId: '', status: '', paymentMethod: '', paymentStatus: '', tableId: '', managerId: '', search: '' });
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);
  const set = (k) => (e) => { setFilters((f) => ({ ...f, [k]: e?.target ? e.target.value : e })); setPage(1); };

  const key = JSON.stringify({ range, filters, page });
  const { data, error, loading, refetch, setData } = useFetch(`admin-orders:${key}`, (signal) =>
    api('/orders', { query: { ...range, ...filters, page, limit: 20, includePending: filters.status === 'PAYMENT_PENDING' || undefined }, signal }),
  );
  const { data: tables = [] } = useFetch(`admin-orders-tables:${filters.branchId}`, (signal) => api('/tables', { query: { branchId: filters.branchId }, signal }));
  const { data: managers = [] } = useFetch('admin-orders-managers', (signal) => api('/users', { query: { role: 'MANAGER' }, signal }));
  const reload = useDebouncedRefetch(refetch, 1000);
  useStaffSocket({ new_order: reload, order_updated: reload, payment_confirmed: reload });

  const selected = data?.items.find((o) => o.id === selectedId);

  return (
    <div>
      <PageHeader title="Orders" description="Every order across all branches with full history." actions={<DateRange value={range} onChange={(r) => { setRange(r); setPage(1); }} />} />
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <div className="relative sm:col-span-2 lg:col-span-1 xl:col-span-2">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={filters.search} onChange={set('search')} placeholder="Order ID, name or phone" className="pl-9" />
        </div>
        <BranchFilter value={filters.branchId} onChange={set('branchId')} className="w-full" />
        <NativeSelect value={filters.status} onChange={set('status')}>
          <option value="">All statuses</option>
          {Object.entries(ORDER_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </NativeSelect>
        <NativeSelect value={filters.tableId} onChange={set('tableId')}>
          <option value="">All tables</option>
          {tables.map((t) => <option key={t.id} value={t.id}>{t.branch?.name} · {t.tableNumber}</option>)}
        </NativeSelect>
        <NativeSelect value={filters.managerId} onChange={set('managerId')}>
          <option value="">Any manager</option>
          {managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </NativeSelect>
        <NativeSelect value={filters.paymentMethod} onChange={set('paymentMethod')}>
          <option value="">Any payment</option>
          <option value="ONLINE">Online</option>
          <option value="CASH">Cash</option>
        </NativeSelect>
      </div>

      {error && <ErrorState error={error} onRetry={refetch} />}
      {loading && !data && <RowsSkeleton rows={8} />}
      {data?.items.length === 0 && <EmptyState icon={ClipboardList} title="No orders match these filters" />}
      {data?.items.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
              <tr>
                {['Order', 'Date & time', 'Branch · Table', 'Customer', 'Items', 'Payment', 'Status', 'Total'].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.items.map((o) => (
                <tr key={o.id} onClick={() => setSelectedId(o.id)} className="cursor-pointer hover:bg-muted/40">
                  <td className="px-4 py-3 font-semibold">{o.orderNumber}</td>
                  <td className="px-4 py-3 text-xs">{dateTime(o.createdAt)}</td>
                  <td className="px-4 py-3">{o.branch.name} · <b>{o.table.tableNumber}</b></td>
                  <td className="px-4 py-3">{o.customerName || 'Guest'}<span className="block text-xs text-muted-foreground">{o.customerPhone}</span></td>
                  <td className="max-w-56 truncate px-4 py-3 text-xs text-muted-foreground">{o.items.map((i) => `${i.quantity}× ${i.itemName}`).join(', ')}</td>
                  <td className="px-4 py-3"><StatusBadge map={PAYMENT_STATUS} value={o.paymentStatus} /><span className="block text-[11px] text-muted-foreground">{o.paymentMethod === 'CASH' ? 'Cash' : (o.payment?.method || 'Online').toUpperCase()}</span></td>
                  <td className="px-4 py-3"><StatusBadge map={ORDER_STATUS} value={o.status} /></td>
                  <td className="px-4 py-3 text-right font-semibold">{money(o.totalAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination pagination={data?.pagination} onPage={setPage} />
      <OrderDetailSheet order={selected} onClose={() => setSelectedId(null)} onChange={(o) => setData((d) => ({ ...d, items: d.items.map((x) => (x.id === o.id ? o : x)) }))} />
    </div>
  );
}
