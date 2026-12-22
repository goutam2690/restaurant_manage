'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Banknote, Building2, CreditCard, Lock, Smartphone, Store, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import { useCartStore } from '@/store/cart-store';
import { useTableStore } from '@/store/table-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/common/form-field';
import { PageLoader, Spinner } from '@/components/common/states';
import { CustomerHeader } from '@/components/customer/customer-header';
import { BillSummary } from '@/components/customer/bill-summary';
import { CartLines } from '@/components/customer/cart-screen';
import { ScanPrompt, SessionEnded } from '@/components/customer/session-screens';
import { useTableSession } from '@/components/customer/use-table-session';
import { toOrderItems, useQuote } from '@/components/customer/use-quote';
import { usePayment } from '@/components/customer/use-payment';
import { cn } from '@/lib/utils';

const schema = z.object({
  customerName: z.string().trim().max(80).optional(),
  customerPhone: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || /^[0-9+\-\s]{7,15}$/.test(v), 'Enter a valid mobile number'),
  notes: z.string().trim().max(500).optional(),
  payment: z.enum(['upi', 'card', 'netbanking', 'wallet', 'cash']),
});

const METHODS = [
  { id: 'upi', label: 'UPI', desc: 'GPay, PhonePe, Paytm & more', icon: Smartphone },
  { id: 'card', label: 'Credit / Debit card', desc: 'Visa, Mastercard, RuPay', icon: CreditCard },
  { id: 'netbanking', label: 'Net banking', desc: 'All major banks', icon: Building2 },
  { id: 'wallet', label: 'Wallets', desc: 'Paytm, Mobikwik, Amazon Pay', icon: Wallet },
  { id: 'cash', label: 'Pay at counter', desc: 'Cash or card at the counter', icon: Banknote },
];

export function CheckoutScreen() {
  const router = useRouter();
  const session = useTableSession(null);
  const items = useCartStore((s) => s.items);
  const couponCode = useCartStore((s) => s.couponCode);
  const clearCart = useCartStore((s) => s.clear);
  const restaurant = useTableStore((s) => s.restaurant);
  const table = useTableStore((s) => s.table);
  const settings = useTableStore((s) => s.settings);
  const ready = session.status === 'ready';
  const { quote, error: quoteError, loading } = useQuote(items, couponCode, ready);
  const { pay, dialog } = usePayment();
  const [placing, setPlacing] = useState(false);

  // One idempotency key per distinct cart: retrying the same cart never creates a duplicate order.
  const signature = JSON.stringify([toOrderItems(items), couponCode]);
  const [idem, setIdem] = useState(null);

  const methods = METHODS.filter((m) => (m.id === 'cash' ? settings?.cashPaymentEnabled !== false : settings?.onlinePaymentEnabled !== false));
  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { payment: methods[0]?.id || 'upi' },
  });
  const payment = watch('payment');
  const [placed, setPlaced] = useState(false);

  useEffect(() => {
    if (ready && !items.length && !placed) router.replace('/cart');
  }, [ready, items.length, placed, router]);

  if (session.status === 'loading') return <PageLoader />;
  if (session.status === 'none' || session.status === 'error') return <ScanPrompt />;
  if (session.status === 'ended') return <SessionEnded />;
  if (!items.length && !placed) return <PageLoader />;

  const onSubmit = async (values) => {
    setPlacing(true);
    const idempotencyKey = idem?.signature === signature ? idem.key : crypto.randomUUID();
    setIdem({ signature, key: idempotencyKey });
    try {
      const isCash = values.payment === 'cash';
      const order = await api('/orders', {
        method: 'POST',
        auth: 'customer',
        body: {
          idempotencyKey,
          paymentMethod: isCash ? 'CASH' : 'ONLINE',
          customerName: values.customerName || undefined,
          customerPhone: values.customerPhone || undefined,
          notes: values.notes || undefined,
          couponCode: couponCode || undefined,
          items: toOrderItems(items),
        },
      });
      if (isCash || order.paymentStatus === 'PAID') {
        setPlaced(true);
        clearCart();
        router.push(`/order/${order.publicId}/success`);
        return;
      }
      const result = await pay(order.publicId, { method: values.payment });
      if (result === 'paid') {
        setPlaced(true);
        clearCart();
        router.push(`/order/${order.publicId}/success`);
      } else if (result === 'dismissed') {
        toast.info('Payment not completed. Your order is saved – you can pay any time.');
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPlacing(false);
    }
  };

  return (
    <div className="pb-32">
      <CustomerHeader back="/cart" title="Checkout" />
      <form onSubmit={handleSubmit(onSubmit)} className="mx-auto max-w-2xl space-y-4 px-4 pt-4" noValidate>
        <div className="flex items-center gap-3 rounded-2xl border bg-card p-4">
          <div className="flex size-11 items-center justify-center rounded-xl bg-accent text-primary"><Store className="size-5" /></div>
          <div>
            <p className="font-semibold">{restaurant?.name}</p>
            <p className="text-sm text-muted-foreground">Dine-in · Table {table?.tableNumber}</p>
          </div>
        </div>

        <details className="group rounded-2xl" open>
          <summary className="mb-2 cursor-pointer list-none font-semibold">Order summary ({items.reduce((n, i) => n + i.quantity, 0)} items)</summary>
          <CartLines items={items} editable={false} />
        </details>

        <div className="space-y-3 rounded-2xl border bg-card p-4">
          <p className="font-semibold">Your details <span className="text-xs font-normal text-muted-foreground">(optional)</span></p>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Name" htmlFor="co-name" error={errors.customerName?.message}>
              <Input id="co-name" autoComplete="name" placeholder="Your name" {...register('customerName')} />
            </FormField>
            <FormField label="Mobile number" htmlFor="co-phone" error={errors.customerPhone?.message}>
              <Input id="co-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="98765 43210" aria-invalid={!!errors.customerPhone} {...register('customerPhone')} />
            </FormField>
          </div>
          <FormField label="Notes for the kitchen" htmlFor="co-notes" error={errors.notes?.message}>
            <Textarea id="co-notes" placeholder="Allergies, serving preferences…" maxLength={500} {...register('notes')} />
          </FormField>
        </div>

        <div className="space-y-2 rounded-2xl border bg-card p-4">
          <p className="font-semibold">Payment method</p>
          {methods.map((m) => (
            <label
              key={m.id}
              className={cn('flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition', payment === m.id ? 'border-primary bg-accent/60 ring-1 ring-primary/30' : 'hover:bg-muted/50')}
            >
              <input type="radio" value={m.id} checked={payment === m.id} onChange={() => setValue('payment', m.id)} className="size-4 accent-[#EA580C]" />
              <m.icon className="size-5 text-primary" />
              <span className="flex-1">
                <span className="block text-sm font-medium">{m.label}</span>
                <span className="block text-xs text-muted-foreground">{m.desc}</span>
              </span>
            </label>
          ))}
          {!methods.length && <p className="text-sm text-red-600">No payment methods are available. Please ask the staff.</p>}
        </div>

        {quoteError && <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{quoteError.message}</p>}
        <BillSummary quote={quote} loading={loading} />
        <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground"><Lock className="size-3" /> Payments are processed securely by Razorpay</p>

        <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t bg-white/95 p-3 backdrop-blur">
          <div className="mx-auto max-w-2xl">
            <Button type="submit" size="lg" className="w-full justify-between text-base" disabled={placing || !quote || !!quoteError || !methods.length}>
              <span className="flex items-center gap-2">{placing && <Spinner />}{payment === 'cash' ? 'Place order' : 'Pay & place order'}</span>
              <span>{quote ? money(quote.totalAmount) : ''}</span>
            </Button>
          </div>
        </div>
      </form>
      {dialog}
    </div>
  );
}
