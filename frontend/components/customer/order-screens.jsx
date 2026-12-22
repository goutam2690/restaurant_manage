'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Ban, Bell, CheckCircle2, ChefHat, Clock, CreditCard, Download, PartyPopper, ReceiptText, Soup, Utensils, Wifi, WifiOff } from 'lucide-react';
import { toast } from 'sonner';
import { api, download } from '@/lib/api';
import { dateTime, money, timeOnly } from '@/lib/format';
import { KITCHEN_STATUS, ORDER_STATUS, PAYMENT_STATUS, TRACK_STEPS } from '@/lib/constants';
import { useFetch } from '@/hooks/use-fetch';
import { useCustomerSocket } from '@/hooks/use-socket';
import { Button, buttonVariants } from '@/components/ui/button';
import { StatusBadge } from '@/components/common/status-badge';
import { VegMark } from '@/components/common/veg-mark';
import { EmptyState, ErrorState, PageLoader, Spinner } from '@/components/common/states';
import { CustomerHeader } from '@/components/customer/customer-header';
import { BillSummary } from '@/components/customer/bill-summary';
import { ServicesButton } from '@/components/customer/services-button';
import { usePayment } from '@/components/customer/use-payment';
import { cn } from '@/lib/utils';

const STEP_META = {
  PLACED: { label: 'Order placed', icon: ReceiptText, message: 'We have received your order. The restaurant will confirm it shortly.' },
  ACCEPTED: { label: 'Accepted', icon: CheckCircle2, message: 'Your order is confirmed and has been sent to the kitchen.' },
  PREPARING: { label: 'Preparing', icon: ChefHat, message: 'Our chefs are cooking your food right now.' },
  READY: { label: 'Ready to serve', icon: Bell, message: 'Your food is ready and on its way to your table.' },
  SERVED: { label: 'Served', icon: Utensils, message: 'Enjoy your meal! Use Services if you need anything.' },
  COMPLETED: { label: 'Completed', icon: PartyPopper, message: 'Thank you for dining with us!' },
};

/** Subscribes to live updates for one order and returns its latest state. */
function useLiveOrder(id) {
  const { data: order, error, loading, refetch, setData } = useFetch(id ? `order:${id}` : null, (signal) => api(`/orders/${id}`, { auth: 'customer', signal }));
  const update = (o) => {
    if (o.publicId !== id) return;
    setData(o);
  };
  const connected = useCustomerSocket({
    order_status: update,
    payment_confirmed: update,
    order_accepted: (o) => o.publicId === id && toast.success('Your order has been accepted!'),
    order_ready: (o) => o.publicId === id && toast.success('Your food is ready!'),
    order_cancelled: (o) => o.publicId === id && toast.error('Your order was cancelled'),
  });
  return { order, error, loading, refetch, setData, connected };
}

function eta(order) {
  const from = order.placedAt || order.createdAt;
  return new Date(new Date(from).getTime() + order.estimatedPrepMinutes * 60000);
}

export function OrderSuccess() {
  const { id } = useParams();
  const { order, error, loading, refetch } = useLiveOrder(id);
  if (loading && !order) return <PageLoader />;
  if (error) return <div className="p-4"><ErrorState error={error} onRetry={refetch} /></div>;
  const paid = order.paymentStatus === 'PAID';

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col px-5 py-10">
      <div className="flex flex-col items-center text-center">
        <div className="flex size-24 items-center justify-center rounded-full bg-emerald-500 shadow-xl shadow-emerald-500/30 animate-pop">
          <svg viewBox="0 0 24 24" className="size-12 text-white" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7.5" className="animate-draw" />
          </svg>
        </div>
        <h1 className="mt-6 text-2xl font-extrabold">Order placed!</h1>
        <p className="mt-1 text-muted-foreground">
          {paid ? 'Payment received. ' : order.paymentMethod === 'CASH' ? 'Please pay at the counter. ' : ''}The kitchen will start soon.
        </p>
      </div>

      <div className="mt-8 space-y-3 rounded-3xl border bg-card p-5 shadow-sm">
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div><p className="text-xs text-muted-foreground">Order ID</p><p className="font-semibold">{order.orderNumber}</p></div>
          <div><p className="text-xs text-muted-foreground">Table</p><p className="font-semibold">{order.tableNumber}</p></div>
          <div><p className="text-xs text-muted-foreground">Payment</p><StatusBadge map={PAYMENT_STATUS} value={order.paymentStatus} /></div>
          <div><p className="text-xs text-muted-foreground">Estimated ready by</p><p className="font-semibold">{timeOnly(eta(order))} <span className="font-normal text-muted-foreground">(~{order.estimatedPrepMinutes} min)</span></p></div>
        </div>
        <ul className="space-y-1.5 border-t border-dashed pt-3 text-sm">
          {order.items.map((i) => (
            <li key={i.id} className="flex justify-between gap-3"><span>{i.quantity} × {i.itemName}</span><span className="text-muted-foreground">{money(i.lineTotal)}</span></li>
          ))}
        </ul>
        <div className="flex justify-between border-t border-dashed pt-3 font-bold"><span>Total</span><span>{money(order.totalAmount)}</span></div>
      </div>

      <div className="mt-auto space-y-2 pt-8">
        <Link href={`/order/${order.publicId}`} className={buttonVariants({ size: 'lg', className: 'w-full' })}>Track order</Link>
        <Link href="/menu" className={buttonVariants({ size: 'lg', variant: 'ghost', className: 'w-full' })}>Back to menu</Link>
      </div>
    </div>
  );
}

export function OrderTracking() {
  const { id } = useParams();
  const { order, error, loading, refetch, connected } = useLiveOrder(id);
  const { pay, busy, dialog } = usePayment();

  if (loading && !order) return <PageLoader />;
  if (error) return <div className="p-4"><CustomerHeader back="/orders" title="Order" /><div className="pt-4"><ErrorState error={error} onRetry={refetch} /></div></div>;

  const cancelled = order.status === 'CANCELLED';
  const awaitingPayment = order.status === 'PAYMENT_PENDING';
  const currentIdx = TRACK_STEPS.indexOf(order.status);
  const meta = STEP_META[order.status];
  const lastUpdate = order.updatedAt;

  const payNow = async () => {
    const r = await pay(order.publicId);
    if (r === 'paid') {
      toast.success('Payment successful!');
      refetch();
    }
  };

  return (
    <div className="pb-28">
      <CustomerHeader back="/orders" title={`Order ${order.orderNumber}`} />
      <main className="mx-auto max-w-2xl space-y-4 px-4 pt-4">
        <section className={cn('overflow-hidden rounded-3xl p-5 text-white shadow-lg', cancelled ? 'bg-red-600' : awaitingPayment ? 'bg-amber-500' : 'bg-secondary')}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-white/70">Table {order.tableNumber}</span>
            <span className={cn('flex items-center gap-1 text-[11px] font-medium', connected ? 'text-emerald-300' : 'text-white/60')}>
              {connected ? <Wifi className="size-3" /> : <WifiOff className="size-3" />} {connected ? 'Live updates' : 'Reconnecting…'}
            </span>
          </div>
          <div className="mt-3 flex items-center gap-4">
            <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-white/15">
              {cancelled ? <Ban className="size-7" /> : awaitingPayment ? <CreditCard className="size-7" /> : meta ? <meta.icon className="size-7" /> : <Soup className="size-7" />}
            </div>
            <div>
              <h1 className="text-xl font-bold">{cancelled ? (order.isRejected ? 'Order rejected' : 'Order cancelled') : awaitingPayment ? 'Waiting for payment' : meta?.label}</h1>
              <p className="text-sm text-white/80">
                {cancelled ? order.cancelReason || 'This order has been cancelled.' : awaitingPayment ? 'Complete the payment to send your order to the kitchen.' : meta?.message}
              </p>
            </div>
          </div>
          {!cancelled && !awaitingPayment && !['SERVED', 'COMPLETED'].includes(order.status) && (
            <p className="mt-4 flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-sm">
              <Clock className="size-4" /> Estimated ready by <b>{timeOnly(eta(order))}</b>
            </p>
          )}
          {awaitingPayment && (
            <Button size="lg" variant="secondary" className="mt-4 w-full bg-white text-amber-700 hover:bg-white/90" disabled={busy} onClick={payNow}>
              {busy ? <Spinner /> : <CreditCard />} Pay {money(order.totalAmount)}
            </Button>
          )}
        </section>

        {!cancelled && !awaitingPayment && (
          <section className="rounded-2xl border bg-card p-5">
            <ol className="relative space-y-5">
              {TRACK_STEPS.map((step, i) => {
                const done = i <= currentIdx;
                const active = i === currentIdx;
                const Icon = STEP_META[step].icon;
                const at = order[{ PLACED: 'placedAt', ACCEPTED: 'acceptedAt', PREPARING: 'preparingAt', READY: 'readyAt', SERVED: 'servedAt', COMPLETED: 'completedAt' }[step]];
                return (
                  <li key={step} className="relative flex items-start gap-3">
                    {i < TRACK_STEPS.length - 1 && <span className={cn('absolute top-8 left-4 h-[calc(100%-4px)] w-0.5 -translate-x-1/2', i < currentIdx ? 'bg-primary' : 'bg-border')} />}
                    <span className={cn('relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border-2 transition', done ? 'border-primary bg-primary text-white' : 'border-border bg-white text-muted-foreground', active && 'animate-ring')}>
                      <Icon className="size-4" />
                    </span>
                    <div className="pt-1">
                      <p className={cn('text-sm font-semibold', !done && 'text-muted-foreground')}>{STEP_META[step].label}</p>
                      {at && <p className="text-xs text-muted-foreground">{timeOnly(at)}</p>}
                    </div>
                  </li>
                );
              })}
            </ol>
            <p className="mt-4 text-right text-[11px] text-muted-foreground">Last update {dateTime(lastUpdate)}</p>
          </section>
        )}

        {order.paymentMethod === 'CASH' && order.paymentStatus === 'PENDING' && !cancelled && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <CreditCard className="mt-0.5 size-4 shrink-0" />
            <span>Please pay <b>{money(order.totalAmount)}</b> at the counter. Your order is being processed.</span>
          </div>
        )}

        <section className="rounded-2xl border bg-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="font-semibold">Items</p>
            <div className="flex gap-2">
              <StatusBadge map={ORDER_STATUS} value={order.status} />
              <StatusBadge map={PAYMENT_STATUS} value={order.paymentStatus} />
            </div>
          </div>
          <ul className="divide-y">
            {order.items.map((i) => (
              <li key={i.id} className="flex items-start gap-3 py-2.5">
                <VegMark isVeg={i.isVeg} className="mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{i.quantity} × {i.itemName}</p>
                  {i.addons.length > 0 && <p className="text-xs text-muted-foreground">{i.addons.map((a) => a.name).join(' · ')}</p>}
                  {i.specialInstructions && <p className="text-xs text-amber-700 italic">“{i.specialInstructions}”</p>}
                </div>
                <div className="text-right">
                  <p className="text-sm">{money(i.lineTotal)}</p>
                  {i.kitchenStatus && <StatusBadge map={KITCHEN_STATUS} value={i.kitchenStatus} className="mt-1" />}
                </div>
              </li>
            ))}
          </ul>
        </section>

        <BillSummary quote={order} />

        <div className="grid gap-2 sm:grid-cols-2">
          {!awaitingPayment && (
            <Button
              variant="outline"
              onClick={() => download(`/orders/${order.publicId}/invoice`, { auth: 'customer', fallbackName: `invoice-${order.orderNumber}.pdf` }).catch((e) => toast.error(e.message))}
            >
              <Download /> Download bill
            </Button>
          )}
          <Link href="/menu" className={buttonVariants({ variant: 'outline' })}>Order more</Link>
        </div>
      </main>
      <ServicesButton />
      {dialog}
    </div>
  );
}

export function MyOrders() {
  const { data: orders, error, loading, refetch, setData } = useFetch('my-orders', (signal) => api('/orders/my', { auth: 'customer', signal }));
  useCustomerSocket({ order_status: (o) => setData((list = []) => list.map((x) => (x.id === o.id ? o : x))) });

  return (
    <div className="pb-24">
      <CustomerHeader back="/menu" title="My orders" />
      <main className="mx-auto max-w-2xl space-y-3 px-4 pt-4">
        {loading && !orders && <PageLoader />}
        {error && (error.status === 401 ? <EmptyState title="No active table session" description="Scan the QR code on your table to see your orders." /> : <ErrorState error={error} onRetry={refetch} />)}
        {orders?.length === 0 && (
          <EmptyState icon={ReceiptText} title="No orders yet" description="Your orders for this table will appear here." action={<Link href="/menu" className={buttonVariants()}>Browse menu</Link>} />
        )}
        {orders?.map((o) => (
          <Link key={o.id} href={`/order/${o.publicId}`} className="block rounded-2xl border bg-card p-4 transition hover:shadow-md">
            <div className="flex items-center justify-between">
              <p className="font-semibold">{o.orderNumber}</p>
              <StatusBadge map={ORDER_STATUS} value={o.status} />
            </div>
            <p className="mt-1 line-clamp-1 text-sm text-muted-foreground">{o.items.map((i) => `${i.quantity}× ${i.itemName}`).join(', ')}</p>
            <div className="mt-2 flex items-center justify-between text-sm">
              <span className="text-muted-foreground">{dateTime(o.createdAt)}</span>
              <span className="flex items-center gap-2"><StatusBadge map={PAYMENT_STATUS} value={o.paymentStatus} /><b>{money(o.totalAmount)}</b></span>
            </div>
          </Link>
        ))}
      </main>
    </div>
  );
}
