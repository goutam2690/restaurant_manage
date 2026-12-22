'use client';

import { useCallback, useState } from 'react';
import { CreditCard, FlaskConical, ShieldCheck, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Spinner } from '@/components/common/states';
import { useHideReset } from '@/hooks/use-hide-reset';

const loadRazorpay = () =>
  new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve(window.Razorpay);
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(window.Razorpay);
    s.onerror = () => reject(new Error('Could not load the payment window. Check your connection.'));
    document.body.appendChild(s);
  });

/**
 * Starts payment for an order awaiting online payment.
 * Uses Razorpay Checkout when configured; otherwise (development only) a clearly-labelled test dialog.
 * Resolves to 'paid' | 'failed' | 'dismissed'.
 */
export function usePayment() {
  const [mock, setMock] = useState(null); // { info, resolve }
  const [busy, setBusy] = useState(false);
  useHideReset(() => setMock(null));

  const pay = useCallback(async (orderPublicId, { method } = {}) => {
    setBusy(true);
    try {
      const info = await api('/payments/create-order', { method: 'POST', body: { orderId: orderPublicId }, auth: 'customer' });
      if (info.mock) {
        return await new Promise((resolve) => setMock({ info, resolve, method }));
      }
      const Razorpay = await loadRazorpay();
      return await new Promise((resolve) => {
        const rzp = new Razorpay({
          key: info.keyId,
          order_id: info.razorpayOrderId,
          amount: info.amount,
          currency: info.currency,
          name: info.restaurantName,
          image: info.restaurantLogo || undefined,
          description: `Order ${info.orderNumber}`,
          prefill: { ...info.prefill, ...(method ? { method } : {}) },
          theme: { color: '#EA580C' },
          handler: async (response) => {
            try {
              await api('/payments/verify', { method: 'POST', body: response, auth: 'customer' });
              resolve('paid');
            } catch (err) {
              toast.error(err.message);
              resolve('failed');
            }
          },
          modal: { ondismiss: () => resolve('dismissed'), confirm_close: true },
        });
        rzp.on('payment.failed', async (resp) => {
          try {
            await api('/payments/failure', {
              method: 'POST',
              auth: 'customer',
              body: { orderId: orderPublicId, reason: resp.error?.description, razorpay_payment_id: resp.error?.metadata?.payment_id },
            });
          } catch {
            /* best effort */
          }
          toast.error(resp.error?.description || 'Payment failed. You can try again.');
        });
        rzp.open();
      });
    } catch (err) {
      toast.error(err.message);
      return 'failed';
    } finally {
      setBusy(false);
    }
  }, []);

  const finishMock = async (outcome) => {
    const { info, resolve, method } = mock;
    setBusy(true);
    try {
      await api('/payments/mock/complete', { method: 'POST', auth: 'customer', body: { orderId: info.orderPublicId, outcome, method: method || 'upi' } });
      if (outcome === 'failed') toast.error('Test payment declined. You can try again.');
      resolve(outcome === 'success' ? 'paid' : 'failed');
    } catch (err) {
      toast.error(err.message);
      resolve('failed');
    } finally {
      setBusy(false);
      setMock(null);
    }
  };

  const dialog = (
    <Dialog
      open={!!mock}
      onOpenChange={(open) => {
        if (!open && mock) {
          mock.resolve('dismissed');
          setMock(null);
        }
      }}
    >
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><FlaskConical className="size-5 text-amber-600" /> Test payment</DialogTitle>
          <DialogDescription>
            Razorpay keys are not configured, so this development build simulates the payment. No money is charged.
          </DialogDescription>
        </DialogHeader>
        {mock && (
          <div className="rounded-xl border bg-muted/50 p-4 text-center">
            <p className="text-xs text-muted-foreground">{mock.info.restaurantName} · {mock.info.orderNumber}</p>
            <p className="mt-1 text-3xl font-bold">{money(mock.info.amount / 100)}</p>
          </div>
        )}
        <div className="grid gap-2">
          <Button size="lg" disabled={busy} onClick={() => finishMock('success')}>{busy ? <Spinner /> : <ShieldCheck />} Simulate successful payment</Button>
          <Button size="lg" variant="outline" disabled={busy} onClick={() => finishMock('failed')}><XCircle /> Simulate failed payment</Button>
        </div>
        <p className="flex items-center justify-center gap-1 text-[11px] text-muted-foreground"><CreditCard className="size-3" /> Add RAZORPAY_KEY_ID / SECRET to use real Razorpay test mode</p>
      </DialogContent>
    </Dialog>
  );

  return { pay, busy, dialog };
}
