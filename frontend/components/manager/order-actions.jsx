'use client';

import { useState } from 'react';
import { Ban, Banknote, Check, ChefHat, CircleCheckBig, HandPlatter, Utensils, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import { useAuthStore } from '@/store/auth-store';
import { useHideReset } from '@/hooks/use-hide-reset';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { Spinner } from '@/components/common/states';

const NEXT = {
  PLACED: { to: 'ACCEPTED', label: 'Accept', icon: Check },
  ACCEPTED: { to: 'PREPARING', label: 'Start preparing', icon: ChefHat },
  PREPARING: { to: 'READY', label: 'Mark ready', icon: HandPlatter },
  READY: { to: 'SERVED', label: 'Mark served', icon: Utensils },
  SERVED: { to: 'COMPLETED', label: 'Complete', icon: CircleCheckBig },
};

/** Status workflow buttons for one order (accept / reject / prepare / ready / serve / complete / cash). */
export function OrderActions({ order, onChange, size = 'default', full }) {
  const role = useAuthStore((s) => s.user?.role);
  const [busy, setBusy] = useState(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [cashOpen, setCashOpen] = useState(false);
  const [cash, setCash] = useState('');
  useHideReset(() => {
    setRejectOpen(false);
    setCashOpen(false);
  });

  const next = NEXT[order.status];
  const needsCash = order.paymentMethod === 'CASH' && order.paymentStatus === 'PENDING' && order.status !== 'CANCELLED';
  const canCancel = ['PLACED', 'ACCEPTED'].includes(order.status) || (order.status === 'PREPARING' && role === 'ADMIN');
  const blockedComplete = next?.to === 'COMPLETED' && order.paymentStatus !== 'PAID';

  const advance = async (status, reason) => {
    setBusy(status);
    try {
      const updated = await api(`/orders/${order.id}/status`, { method: 'PUT', body: { status, ...(reason ? { reason } : {}) } });
      onChange?.(updated);
      toast.success(`${order.orderNumber}: ${status === 'CANCELLED' ? (order.status === 'PLACED' ? 'rejected' : 'cancelled') : status.toLowerCase().replace('_', ' ')}`);
    } catch (err) {
      toast.error(err.message);
      throw err;
    } finally {
      setBusy(null);
    }
  };

  const collect = async (e) => {
    e.preventDefault();
    setBusy('cash');
    try {
      const updated = await api(`/orders/${order.id}/collect-cash`, { method: 'POST', body: { amount: Number(cash) } });
      onChange?.(updated);
      toast.success(`Cash recorded for ${order.orderNumber}`);
      setCashOpen(false);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  };

  if (!next && !needsCash && !canCancel) return null;

  return (
    <div className={full ? 'grid gap-2 sm:grid-cols-2' : 'flex flex-wrap gap-2'} onClick={(e) => e.stopPropagation()}>
      {needsCash && (
        <Button size={size} variant="outline" className="border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100" onClick={() => { setCash(String(order.totalAmount)); setCashOpen(true); }}>
          <Banknote /> Collect cash
        </Button>
      )}
      {next && (
        <Button size={size} disabled={!!busy || blockedComplete} title={blockedComplete ? 'Collect payment first' : undefined} onClick={() => advance(next.to).catch(() => {})}>
          {busy === next.to ? <Spinner /> : <next.icon />} {next.label}
        </Button>
      )}
      {canCancel && (
        <Button size={size} variant="destructive" disabled={!!busy} onClick={() => setRejectOpen(true)}>
          {order.status === 'PLACED' ? <XCircle /> : <Ban />} {order.status === 'PLACED' ? 'Reject' : 'Cancel'}
        </Button>
      )}

      <ConfirmDialog
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        destructive
        requireReason
        title={order.status === 'PLACED' ? `Reject ${order.orderNumber}?` : `Cancel ${order.orderNumber}?`}
        description={order.paymentStatus === 'PAID' ? 'This order is already paid. An admin will need to issue a refund.' : 'The customer will be notified immediately.'}
        reasonPlaceholder="Reason shown to the customer, e.g. item out of stock"
        confirmLabel={order.status === 'PLACED' ? 'Reject order' : 'Cancel order'}
        onConfirm={(reason) => advance('CANCELLED', reason)}
      />

      <Dialog open={cashOpen} onOpenChange={setCashOpen}>
        <DialogContent>
          <form onSubmit={collect} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Collect cash · {order.orderNumber}</DialogTitle>
              <DialogDescription>Bill total {money(order.totalAmount)}. Enter the amount received.</DialogDescription>
            </DialogHeader>
            <Input type="number" step="0.01" min={order.totalAmount} required autoFocus value={cash} onChange={(e) => setCash(e.target.value)} />
            {Number(cash) > Number(order.totalAmount) && <p className="text-sm text-muted-foreground">Change to return: <b>{money(Number(cash) - Number(order.totalAmount))}</b></p>}
            <DialogFooter>
              <Button type="submit" disabled={busy === 'cash' || Number(cash) < Number(order.totalAmount)}>{busy === 'cash' && <Spinner />} Record payment</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
