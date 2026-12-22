'use client';

import { useRef } from 'react';
import Link from 'next/link';
import { BellRing, CheckCircle2, ChefHat, ClipboardList, HandPlatter, IndianRupee, Sparkles, Table2, Timer } from 'lucide-react';
import { api } from '@/lib/api';
import { money, timeOnly } from '@/lib/format';
import { ORDER_STATUS, PAYMENT_STATUS } from '@/lib/constants';
import { useBranch } from '@/hooks/use-branch';
import { useFetch } from '@/hooks/use-fetch';
import { useStaffSocket } from '@/hooks/use-socket';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { StatusBadge } from '@/components/common/status-badge';
import { CardsSkeleton, ErrorState } from '@/components/common/states';
import { ChartCard, MagnitudeBars } from '@/components/common/charts';
import { buttonVariants } from '@/components/ui/button';

/** Debounced refetch so a burst of socket events causes one reload. */
export function useDebouncedRefetch(refetch, ms = 800) {
  const timer = useRef(null);
  return () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(refetch, ms);
  };
}

export function ManagerDashboard() {
  const { branchId, branch } = useBranch();
  const { data, error, loading, refetch } = useFetch(branchId ? `mgr-dash:${branchId}` : null, (signal) => api('/manager/dashboard', { query: { branchId }, signal }));
  const reload = useDebouncedRefetch(refetch);
  useStaffSocket({ new_order: reload, order_updated: reload, payment_confirmed: reload, service_request_created: reload, service_request_updated: reload }, { branchId });

  if (error) return <ErrorState error={error} onRetry={refetch} />;
  const s = data?.stats;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Today at a glance"
        description={`${branch?.name || 'Your branch'} · live operational overview`}
        actions={<Link href="/manager/orders" className={buttonVariants()}><ClipboardList /> Open live orders</Link>}
      />
      {loading && !data ? (
        <CardsSkeleton count={8} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Today's orders" value={s.todayOrders} icon={ClipboardList} tone="neutral" />
          <StatCard label="New orders" value={s.newOrders} icon={Sparkles} tone="orange" hint={s.newOrders ? 'Waiting for acceptance' : 'All caught up'} />
          <StatCard label="Accepted" value={s.acceptedOrders} icon={CheckCircle2} tone="blue" />
          <StatCard label="Preparing" value={s.preparingOrders} icon={ChefHat} tone="violet" />
          <StatCard label="Ready to serve" value={s.readyOrders} icon={HandPlatter} tone="green" />
          <StatCard label="Completed" value={s.completedOrders} icon={Timer} tone="neutral" />
          <StatCard label="Today's revenue" value={money(s.todayRevenue)} icon={IndianRupee} tone="green" hint="Paid orders only" />
          <StatCard label="Active tables" value={s.activeTables} icon={Table2} tone="amber" hint={`${s.pendingRequests} open service request(s)`} />
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-5">
        <ChartCard
          className="lg:col-span-3"
          title="Order activity"
          description="Orders per hour today"
          table={data && { columns: [{ key: 'hour', label: 'Hour' }, { key: 'orders', label: 'Orders' }, { key: 'revenue', label: 'Value', format: money }], rows: data.activityChart }}
        >
          {data && <MagnitudeBars data={data.activityChart} xKey="hour" yKey="orders" name="Orders" />}
        </ChartCard>
        <section className="rounded-2xl border bg-card p-4 sm:p-5 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-semibold">Recent orders</h3>
            <Link href="/manager/orders" className="text-sm font-medium text-primary">View all</Link>
          </div>
          <ul className="divide-y">
            {data?.recentOrders.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                <div>
                  <p className="font-medium">{o.orderNumber} <span className="text-muted-foreground">· Table {o.table.tableNumber}</span></p>
                  <p className="text-xs text-muted-foreground">{timeOnly(o.createdAt)} · {money(o.totalAmount)}</p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <StatusBadge map={ORDER_STATUS} value={o.status} />
                  <StatusBadge map={PAYMENT_STATUS} value={o.paymentStatus} />
                </div>
              </li>
            ))}
            {data && !data.recentOrders.length && <li className="py-8 text-center text-sm text-muted-foreground">No orders yet today.</li>}
          </ul>
        </section>
      </div>

      {s?.pendingRequests > 0 && (
        <Link href="/manager/service-requests" className="flex items-center gap-3 rounded-2xl border border-orange-200 bg-orange-50 p-4 text-orange-900 transition hover:bg-orange-100">
          <BellRing className="size-5" /> <span className="font-medium">{s.pendingRequests} customer service request(s) need attention</span>
        </Link>
      )}
    </div>
  );
}
