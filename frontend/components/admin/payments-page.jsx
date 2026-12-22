'use client';

import { useState } from 'react';
import { CheckCircle2, Clock, CreditCard, RotateCcw, Search, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { dateTime, money, titleCase } from '@/lib/format';
import { PAYMENT_STATUS } from '@/lib/constants';
import { useFetch } from '@/hooks/use-fetch';
import { useHideReset } from '@/hooks/use-hide-reset';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { PageHeader } from '@/components/common/page-header';
import { NativeSelect, FormField } from '@/components/common/form-field';
import { StatCard } from '@/components/common/stat-card';
import { StatusBadge } from '@/components/common/status-badge';
import { Pagination } from '@/components/common/pagination';
import { DateRange, rangeForDays } from '@/components/common/date-range';
import { ChartCard, MeterList } from '@/components/common/charts';
import { EmptyState, ErrorState, PageLoader, RowsSkeleton, Spinner } from '@/components/common/states';
import { BranchFilter } from '@/components/admin/branch-filter';

function PaymentSheet({ id, onClose, onChanged }) {
  useHideReset(onClose);
  const { data: p, loading, refetch } = useFetch(id ? `payment:${id}` : null, (signal) => api(`/payments/${id}`, { signal }));
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const refundable = p ? Number(p.amount) - Number(p.refundedAmount) : 0;

  const refund = async (e) => {
    e.preventDefault();
    if (!window.confirm(`Refund ${money(amount || refundable)} for ${p.order.orderNumber}? This cannot be undone.`)) return;
    setBusy(true);
    try {
      await api(`/payments/${id}/refund`, { method: 'POST', body: { amount: amount ? Number(amount) : undefined, reason: reason || undefined } });
      toast.success('Refund initiated');
      setAmount('');
      setReason('');
      refetch();
      onChanged();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-lg">
        <SheetHeader><SheetTitle>Payment #{id}</SheetTitle><SheetDescription>{p ? `Order ${p.order.orderNumber} · Table ${p.order.table.tableNumber}` : ''}</SheetDescription></SheetHeader>
        <div className="flex-1 space-y-5 overflow-y-auto px-4 pb-6">
          {loading && !p && <PageLoader />}
          {p && (
            <>
              <div className="grid grid-cols-2 gap-3 rounded-2xl bg-muted/50 p-4 text-sm">
                <div><p className="text-xs text-muted-foreground">Amount</p><p className="text-lg font-bold">{money(p.amount)}</p></div>
                <div><p className="text-xs text-muted-foreground">Status</p><StatusBadge map={PAYMENT_STATUS} value={p.status} /></div>
                <div><p className="text-xs text-muted-foreground">Provider · method</p><p>{p.provider} · {(p.method || '—').toUpperCase()}</p></div>
                <div><p className="text-xs text-muted-foreground">Refunded</p><p>{money(p.refundedAmount)}</p></div>
                <div className="col-span-2"><p className="text-xs text-muted-foreground">Gateway order ID</p><p className="font-mono text-xs break-all">{p.razorpayOrderId || '—'}</p></div>
                <div className="col-span-2"><p className="text-xs text-muted-foreground">Transaction / payment ID</p><p className="font-mono text-xs break-all">{p.razorpayPaymentId || '—'}</p></div>
                {p.failureReason && <div className="col-span-2 text-red-700"><p className="text-xs">Failure reason</p><p>{p.failureReason}</p></div>}
              </div>

              {['SUCCESS', 'PARTIALLY_REFUNDED'].includes(p.status) && (
                <form onSubmit={refund} className="space-y-3 rounded-2xl border p-4">
                  <p className="flex items-center gap-2 font-semibold"><RotateCcw className="size-4" /> Issue refund</p>
                  <FormField label={`Amount (max ${money(refundable)})`} hint="Leave empty for a full refund">
                    <Input type="number" step="0.01" min="0.01" max={refundable} value={amount} onChange={(e) => setAmount(e.target.value)} />
                  </FormField>
                  <FormField label="Reason"><Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} /></FormField>
                  <Button type="submit" variant="destructive" disabled={busy || (amount && (Number(amount) <= 0 || Number(amount) > refundable))}>{busy && <Spinner />} Refund {money(amount || refundable)}</Button>
                </form>
              )}

              <div>
                <p className="mb-2 font-semibold">Transaction log</p>
                <ol className="space-y-2">
                  {p.transactions.map((t) => (
                    <li key={t.id} className="rounded-xl border p-3 text-sm">
                      <div className="flex justify-between"><b>{titleCase(t.type)}</b><span className="text-xs text-muted-foreground">{dateTime(t.createdAt)}</span></div>
                      <p className="text-xs text-muted-foreground">{titleCase(t.status)}{t.amount ? ` · ${money(t.amount)}` : ''}{t.providerRef ? ` · ${t.providerRef}` : ''}</p>
                    </li>
                  ))}
                </ol>
              </div>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function PaymentsManager() {
  const [range, setRange] = useState(() => rangeForDays(30));
  const [branchId, setBranchId] = useState('');
  const [status, setStatus] = useState('');
  const [provider, setProvider] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);

  const { data, error, loading, refetch } = useFetch(`payments:${JSON.stringify({ range, branchId, status, provider, search, page })}`, (signal) =>
    api('/payments', { query: { ...range, branchId, status, provider, search, page, limit: 20 }, signal }),
  );
  const sum = (st) => data?.summary.filter((s) => st.includes(s.status)).reduce((a, s) => ({ count: a.count + s.count, amount: a.amount + s.amount, refunded: a.refunded + s.refunded }), { count: 0, amount: 0, refunded: 0 }) || { count: 0, amount: 0, refunded: 0 };
  const success = sum(['SUCCESS', 'PARTIALLY_REFUNDED', 'REFUNDED']);
  const failed = sum(['FAILED']);
  const pending = sum(['CREATED', 'PENDING']);
  const all = sum(['SUCCESS', 'PARTIALLY_REFUNDED', 'REFUNDED', 'FAILED', 'CREATED', 'PENDING']);

  return (
    <div className="space-y-6">
      <PageHeader title="Payments" description="Reconcile gateway transactions, cash collections and refunds." actions={<><BranchFilter value={branchId} onChange={(v) => { setBranchId(v); setPage(1); }} /><DateRange value={range} onChange={(r) => { setRange(r); setPage(1); }} /></>} />
      {data && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <StatCard label="Total payments" value={all.count} icon={CreditCard} tone="neutral" hint={money(all.amount)} />
          <StatCard label="Successful" value={success.count} icon={CheckCircle2} tone="green" hint={money(success.amount)} />
          <StatCard label="Failed" value={failed.count} icon={XCircle} tone="red" hint={money(failed.amount)} />
          <StatCard label="Pending" value={pending.count} icon={Clock} tone="amber" hint={money(pending.amount)} />
          <StatCard label="Refunds" value={money(success.refunded)} icon={RotateCcw} tone="violet" hint="Refunded amount" />
        </div>
      )}
      {data && (
        <ChartCard title="Payment methods" description="Successful payments by method">
          <MeterList rows={data.methods.map((m) => ({ name: m.method.toUpperCase(), value: m.amount }))} format={money} />
        </ChartCard>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Transaction ID, gateway order or order number" className="pl-9" />
        </div>
        <NativeSelect value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="sm:w-44">
          <option value="">All statuses</option>
          {['SUCCESS', 'PENDING', 'CREATED', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED'].map((s) => <option key={s} value={s}>{PAYMENT_STATUS[s]?.label || titleCase(s)}</option>)}
        </NativeSelect>
        <NativeSelect value={provider} onChange={(e) => { setProvider(e.target.value); setPage(1); }} className="sm:w-40">
          <option value="">All providers</option><option value="RAZORPAY">Razorpay</option><option value="CASH">Cash</option><option value="MOCK">Test (mock)</option>
        </NativeSelect>
      </div>

      {error && <ErrorState error={error} onRetry={refetch} />}
      {loading && !data && <RowsSkeleton />}
      {data?.items.length === 0 && <EmptyState icon={CreditCard} title="No payments in this period" />}
      {data?.items.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
              <tr>{['Date', 'Order', 'Branch · Table', 'Provider', 'Method', 'Transaction ID', 'Status', 'Amount'].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y">
              {data.items.map((p) => (
                <tr key={p.id} onClick={() => setSelected(p.id)} className="cursor-pointer hover:bg-muted/40">
                  <td className="px-4 py-3 text-xs">{dateTime(p.createdAt)}</td>
                  <td className="px-4 py-3 font-semibold">{p.order.orderNumber}</td>
                  <td className="px-4 py-3">{p.order.branch.name} · {p.order.table.tableNumber}</td>
                  <td className="px-4 py-3">{p.provider}</td>
                  <td className="px-4 py-3">{(p.method || '—').toUpperCase()}</td>
                  <td className="max-w-48 truncate px-4 py-3 font-mono text-xs">{p.razorpayPaymentId || p.razorpayOrderId || '—'}</td>
                  <td className="px-4 py-3"><StatusBadge map={PAYMENT_STATUS} value={p.status} /></td>
                  <td className="px-4 py-3 text-right font-semibold">{money(p.amount)}{Number(p.refundedAmount) > 0 && <span className="block text-xs font-normal text-violet-700">−{money(p.refundedAmount)}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination pagination={data?.pagination} onPage={setPage} />
      <PaymentSheet id={selected} onClose={() => setSelected(null)} onChanged={refetch} />
    </div>
  );
}
