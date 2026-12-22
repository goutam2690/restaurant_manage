'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2, ChefHat, ClipboardList, Clock, IndianRupee, Sparkles, Table2, TrendingUp, Users, UtensilsCrossed, Armchair,
} from 'lucide-react';
import { api } from '@/lib/api';
import { dateTime, money, titleCase } from '@/lib/format';
import { ORDER_STATUS, PAYMENT_STATUS } from '@/lib/constants';
import { useFetch } from '@/hooks/use-fetch';
import { useStaffSocket } from '@/hooks/use-socket';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { StatusBadge } from '@/components/common/status-badge';
import { CardsSkeleton, ErrorState } from '@/components/common/states';
import { ChartCard, MagnitudeBars, MeterList, TrendArea } from '@/components/common/charts';
import { DateRange, rangeForDays } from '@/components/common/date-range';
import { BranchFilter } from '@/components/admin/branch-filter';
import { useDebouncedRefetch } from '@/components/manager/manager-dashboard';

const shortDay = (d) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
const shortMonth = (m) => new Date(`${m}-01`).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
const compactMoney = (v) => (v >= 100000 ? `₹${(v / 100000).toFixed(1)}L` : v >= 1000 ? `₹${(v / 1000).toFixed(1)}k` : `₹${Math.round(v)}`);

export function AdminDashboard() {
  const [range, setRange] = useState(() => rangeForDays(30));
  const [branchId, setBranchId] = useState('');
  const { data, error, loading, refetch } = useFetch(`admin-dash:${range.from}:${range.to}:${branchId}`, (signal) =>
    api('/admin/dashboard', { query: { ...range, branchId }, signal }),
  );
  const reload = useDebouncedRefetch(refetch, 1500);
  useStaffSocket({ new_order: reload, payment_confirmed: reload, order_updated: reload });

  if (error) return <ErrorState error={error} onRetry={refetch} />;
  const s = data?.stats;
  const revenueTable = (rows, labelFormat) => ({
    columns: [{ key: 'period', label: 'Period', format: labelFormat }, { key: 'orders', label: 'Orders' }, { key: 'revenue', label: 'Revenue', format: money }],
    rows,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Revenue, orders and table activity from live data."
        actions={<><BranchFilter value={branchId} onChange={setBranchId} /><DateRange value={range} onChange={setRange} /></>}
      />

      {loading && !data ? (
        <CardsSkeleton count={8} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Total revenue" value={money(s.totalRevenue)} icon={IndianRupee} tone="green" hint="All-time, net of refunds" />
            <StatCard label="Today's revenue" value={money(s.todayRevenue)} icon={TrendingUp} tone="orange" hint={`${money(s.rangeRevenue)} in selected range`} />
            <StatCard label="Total orders" value={s.totalOrders} icon={ClipboardList} tone="neutral" hint={`${s.rangeOrders} in selected range`} />
            <StatCard label="Today's orders" value={s.todayOrders} icon={Sparkles} tone="orange" hint={`Avg. order ${money(s.averageOrderValue)}`} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Pending orders" value={s.pendingOrders} icon={Clock} tone="amber" hint="Waiting for acceptance" />
            <StatCard label="Preparing" value={s.preparingOrders} icon={ChefHat} tone="violet" hint={`${s.readyOrders} ready to serve`} />
            <StatCard label="Completed" value={s.completedOrders} icon={CheckCircle2} tone="green" hint={`${s.cancelledOrders} cancelled`} />
            <StatCard label="Customers served" value={s.totalCustomers} icon={Users} tone="blue" hint="Distinct table sessions" />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Total tables" value={s.totalTables} icon={Table2} tone="neutral" />
            <StatCard label="Occupied tables" value={s.occupiedTables} icon={UtensilsCrossed} tone="orange" hint={`${s.reservedTables} reserved · ${s.cleaningTables} need cleaning`} />
            <StatCard label="Available tables" value={s.availableTables} icon={Armchair} tone="green" />
          </div>
        </>
      )}

      {data && (
        <>
          <ChartCard title="Revenue overview" description={`Daily net revenue · ${shortDay(range.from)} – ${shortDay(range.to)}`} table={revenueTable(data.revenueChart, shortDay)}>
            <TrendArea data={data.revenueChart} xKey="period" yKey="revenue" name="Revenue" format={compactMoney} xFormat={shortDay} height={280} />
          </ChartCard>

          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard title="Weekly sales" description="Last 8 weeks (week starting)" table={revenueTable(data.weeklyChart, shortDay)}>
              <MagnitudeBars data={data.weeklyChart} xKey="period" yKey="revenue" name="Revenue" format={compactMoney} xFormat={shortDay} />
            </ChartCard>
            <ChartCard title="Monthly sales" description="Last 12 months" table={revenueTable(data.monthlyChart, shortMonth)}>
              <MagnitudeBars data={data.monthlyChart} xKey="period" yKey="revenue" name="Revenue" format={compactMoney} xFormat={shortMonth} />
            </ChartCard>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard
              title="Popular items"
              description="By quantity sold in range"
              table={{ columns: [{ key: 'name', label: 'Item' }, { key: 'quantity', label: 'Qty' }, { key: 'revenue', label: 'Sales', format: money }], rows: data.popularItems }}
            >
              {data.popularItems.length ? (
                <MagnitudeBars data={data.popularItems} xKey="name" yKey="quantity" name="Quantity sold" horizontal height={Math.max(200, data.popularItems.length * 34)} />
              ) : (
                <p className="py-10 text-center text-sm text-muted-foreground">No sales in this period</p>
              )}
            </ChartCard>
            <ChartCard title="Bestselling categories" description="Share of item sales">
              <MeterList rows={data.topCategories.map((c) => ({ name: c.name, value: c.revenue }))} format={money} />
            </ChartCard>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard title="Payment breakdown" description="Net collected by method">
              <MeterList rows={data.paymentBreakdown.map((p) => ({ name: p.name, value: p.amount }))} format={money} />
            </ChartCard>
            <ChartCard title="Order status distribution" description="Orders created in range">
              <MeterList rows={data.statusDistribution.map((p) => ({ name: ORDER_STATUS[p.status]?.label || titleCase(p.status), value: p.count }))} />
            </ChartCard>
            <section className="rounded-2xl border bg-card p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-semibold">Recent orders</h3>
                <Link href="/admin/orders" className="text-sm font-medium text-primary">View all</Link>
              </div>
              <ul className="divide-y">
                {data.recentOrders.map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{o.orderNumber}</p>
                      <p className="text-xs text-muted-foreground">Table {o.table.tableNumber} · {dateTime(o.createdAt)}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className="font-semibold">{money(o.totalAmount)}</span>
                      <div className="flex gap-1"><StatusBadge map={ORDER_STATUS} value={o.status} /><StatusBadge map={PAYMENT_STATUS} value={o.paymentStatus} /></div>
                    </div>
                  </li>
                ))}
                {!data.recentOrders.length && <li className="py-8 text-center text-sm text-muted-foreground">No orders yet.</li>}
              </ul>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
