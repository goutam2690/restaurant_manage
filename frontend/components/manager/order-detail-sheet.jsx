'use client';

import { CheckCircle2, Download, Phone, User } from 'lucide-react';
import { toast } from 'sonner';
import { api, download } from '@/lib/api';
import { dateTime, money } from '@/lib/format';
import { KITCHEN_STATUS, ORDER_STATUS, PAYMENT_STATUS } from '@/lib/constants';
import { useHideReset } from '@/hooks/use-hide-reset';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/common/status-badge';
import { VegMark } from '@/components/common/veg-mark';
import { BillSummary } from '@/components/customer/bill-summary';
import { OrderActions } from '@/components/manager/order-actions';

const TIMELINE = [
  ['createdAt', 'Created'],
  ['placedAt', 'Placed'],
  ['acceptedAt', 'Accepted'],
  ['preparingAt', 'Preparing'],
  ['readyAt', 'Ready'],
  ['servedAt', 'Served'],
  ['completedAt', 'Completed'],
  ['cancelledAt', 'Cancelled'],
];

function Info({ label, children }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="mt-0.5 text-sm font-medium">{children}</div>
    </div>
  );
}

/** Full order view with every workflow action, item-level kitchen control and invoice download. */
export function OrderDetailSheet({ order, onClose, onChange }) {
  useHideReset(onClose);

  const markItem = async (taskId, status) => {
    try {
      const updated = await api(`/kitchen/tasks/${taskId}/status`, { method: 'PUT', body: { status } });
      onChange?.(updated);
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <Sheet open={!!order} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-lg">
        {order && (
          <>
            <SheetHeader className="border-b p-5">
              <SheetTitle className="flex items-center gap-2 text-lg">
                {order.orderNumber}
                <StatusBadge map={ORDER_STATUS} value={order.status} />
              </SheetTitle>
              <SheetDescription>
                Table {order.table.tableNumber} · {order.branch?.name} · {dateTime(order.createdAt)}
              </SheetDescription>
            </SheetHeader>
            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              <div className="grid grid-cols-2 gap-4 rounded-2xl bg-muted/50 p-4">
                <Info label="Customer"><span className="flex items-center gap-1.5"><User className="size-3.5" /> {order.customerName || 'Guest'}</span></Info>
                <Info label="Phone">{order.customerPhone ? <a href={`tel:${order.customerPhone}`} className="flex items-center gap-1.5 text-primary"><Phone className="size-3.5" /> {order.customerPhone}</a> : '—'}</Info>
                <Info label="Payment method">{order.paymentMethod === 'CASH' ? 'Cash at counter' : `Online${order.payment?.method ? ` · ${order.payment.method.toUpperCase()}` : ''}`}</Info>
                <Info label="Payment status"><StatusBadge map={PAYMENT_STATUS} value={order.paymentStatus} /></Info>
                {order.payment?.razorpayPaymentId && <Info label="Transaction ID"><span className="font-mono text-xs break-all">{order.payment.razorpayPaymentId}</span></Info>}
                {order.acceptedBy && <Info label="Accepted by">{order.acceptedBy.name}</Info>}
              </div>

              {order.cancelReason && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                  <b>{order.isRejected ? 'Rejected' : 'Cancelled'}{order.cancelledBy ? ` by ${order.cancelledBy.name}` : ''}:</b> {order.cancelReason}
                </div>
              )}
              {order.notes && <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900"><b>Order note:</b> {order.notes}</div>}

              <div>
                <p className="mb-2 font-semibold">Items</p>
                <ul className="divide-y rounded-2xl border">
                  {order.items.map((i) => (
                    <li key={i.id} className="flex gap-3 p-3">
                      <VegMark isVeg={i.isVeg} className="mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{i.quantity} × {i.itemName}</p>
                        {i.addons.map((a) => (
                          <p key={a.id} className="text-xs text-muted-foreground">{a.groupName ? `${a.groupName}: ` : '+ '}{a.name}{Number(a.price) ? ` (${money(a.price)})` : ''}</p>
                        ))}
                        {i.specialInstructions && <p className="text-xs text-amber-700 italic">“{i.specialInstructions}”</p>}
                        <p className="mt-1 text-xs text-muted-foreground">{money(i.unitPrice)} each</p>
                      </div>
                      <div className="flex flex-col items-end gap-1.5">
                        <span className="text-sm font-semibold">{money(i.lineTotal)}</span>
                        {i.kitchenTask && <StatusBadge map={KITCHEN_STATUS} value={i.kitchenTask.status} />}
                        {i.kitchenTask && i.kitchenTask.status !== 'READY' && ['ACCEPTED', 'PREPARING'].includes(order.status) && (
                          <Button size="xs" variant="outline" onClick={() => markItem(i.kitchenTask.id, 'READY')}><CheckCircle2 /> Item ready</Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <BillSummary quote={order} />

              <div>
                <p className="mb-2 font-semibold">Timeline</p>
                <ol className="space-y-1.5 text-sm">
                  {TIMELINE.filter(([k]) => order[k]).map(([k, label]) => (
                    <li key={k} className="flex justify-between"><span className="text-muted-foreground">{label}</span><span>{dateTime(order[k])}</span></li>
                  ))}
                </ol>
              </div>
            </div>
            <div className="space-y-2 border-t bg-white p-4">
              <OrderActions order={order} onChange={onChange} full />
              {order.status !== 'PAYMENT_PENDING' && (
                <Button variant="ghost" className="w-full" onClick={() => download(`/orders/${order.id}/invoice`, { fallbackName: `invoice-${order.orderNumber}.pdf` }).catch((e) => toast.error(e.message))}>
                  <Download /> Download invoice
                </Button>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
