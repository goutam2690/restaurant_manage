'use client';

import { useEffect, useState } from 'react';
import { Clock, MessageSquareText, User } from 'lucide-react';
import { elapsed, minutesSince, money } from '@/lib/format';
import { ORDER_STATUS, PAYMENT_STATUS } from '@/lib/constants';
import { StatusBadge } from '@/components/common/status-badge';
import { VegMark } from '@/components/common/veg-mark';
import { OrderActions } from '@/components/manager/order-actions';
import { cn } from '@/lib/utils';

/** Current timestamp, refreshed periodically so order timers stay live. */
export function useNow(intervalMs = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function KitchenProgress({ order }) {
  const tasks = order.items.filter((i) => i.kitchenTask);
  if (!tasks.length) return null;
  const ready = tasks.filter((i) => i.kitchenTask.status === 'READY').length;
  const pct = Math.round((ready / tasks.length) * 100);
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-muted-foreground"><span>Kitchen</span><span>{ready}/{tasks.length} ready</span></div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

export function OrderCard({ order, isNew, onOpen, onChange }) {
  const now = useNow();
  const since = order.placedAt || order.createdAt;
  const mins = minutesSince(since, now);
  const late = ['PLACED', 'ACCEPTED', 'PREPARING'].includes(order.status) && mins >= Math.max(15, order.estimatedPrepMinutes);
  const urgent = order.status === 'PLACED' && mins >= 5;

  return (
    <article
      onClick={() => onOpen(order)}
      className={cn(
        'flex cursor-pointer flex-col gap-3 rounded-2xl border bg-card p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition hover:shadow-md',
        isNew && 'border-primary ring-2 ring-primary/30 animate-ring',
        late && !isNew && 'border-red-300',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="flex size-12 flex-col items-center justify-center rounded-xl bg-secondary text-white">
            <span className="text-[9px] leading-none text-neutral-400 uppercase">Table</span>
            <span className="text-base leading-tight font-bold">{order.table.tableNumber}</span>
          </div>
          <div>
            <p className="font-semibold">{order.orderNumber}{isNew && <span className="ml-2 rounded bg-primary px-1.5 py-0.5 text-[10px] font-bold text-white">NEW</span>}</p>
            <p className={cn('flex items-center gap-1 text-xs', late || urgent ? 'font-semibold text-red-600' : 'text-muted-foreground')}>
              <Clock className="size-3" /> {elapsed(since, now)} ago{late ? ' · delayed' : urgent ? ' · waiting' : ''}
            </p>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <StatusBadge map={ORDER_STATUS} value={order.status} />
          <StatusBadge map={PAYMENT_STATUS} value={order.paymentStatus} />
        </div>
      </div>

      <ul className="space-y-1.5 text-sm">
        {order.items.map((i) => (
          <li key={i.id} className="flex items-start gap-2">
            <VegMark isVeg={i.isVeg} className="mt-0.5 size-3.5" />
            <div className="min-w-0 flex-1">
              <span className="font-medium">{i.quantity} × {i.itemName}</span>
              {i.addons.length > 0 && <span className="block text-xs text-muted-foreground">{i.addons.map((a) => a.name).join(', ')}</span>}
              {i.specialInstructions && <span className="block text-xs text-amber-700 italic">“{i.specialInstructions}”</span>}
            </div>
          </li>
        ))}
      </ul>
      {order.notes && <p className="flex gap-1.5 rounded-lg bg-amber-50 px-2 py-1.5 text-xs text-amber-900"><MessageSquareText className="mt-0.5 size-3 shrink-0" /> {order.notes}</p>}
      <KitchenProgress order={order} />

      <div className="mt-auto flex items-center justify-between border-t pt-3 text-sm">
        <span className="flex items-center gap-1 text-muted-foreground"><User className="size-3.5" /> {order.customerName || 'Guest'} · {order.paymentMethod === 'CASH' ? 'Cash' : 'Online'}</span>
        <span className="font-bold">{money(order.totalAmount)}</span>
      </div>
      <OrderActions order={order} onChange={onChange} size="sm" />
    </article>
  );
}
