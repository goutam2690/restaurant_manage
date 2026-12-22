'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowRight, BadgePercent, ShoppingBag, Trash2, X } from 'lucide-react';
import { money } from '@/lib/format';
import { useCartStore } from '@/store/cart-store';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { VegMark } from '@/components/common/veg-mark';
import { SmartImage } from '@/components/common/smart-image';
import { EmptyState, PageLoader } from '@/components/common/states';
import { CustomerHeader } from '@/components/customer/customer-header';
import { QuantityStepper } from '@/components/customer/quantity-stepper';
import { BillSummary } from '@/components/customer/bill-summary';
import { ScanPrompt, SessionEnded } from '@/components/customer/session-screens';
import { useTableSession } from '@/components/customer/use-table-session';
import { useQuote } from '@/components/customer/use-quote';

export function CartLines({ items, editable = true }) {
  const setQuantity = useCartStore((s) => s.setQuantity);
  const removeItem = useCartStore((s) => s.removeItem);
  return (
    <ul className="divide-y rounded-2xl border bg-card">
      {items.map((l) => (
        <li key={l.key} className="flex gap-3 p-3.5">
          <div className="relative size-16 shrink-0 overflow-hidden rounded-xl bg-muted">
            <SmartImage src={l.imageUrl} alt={l.name} sizes="64px" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-2">
              <VegMark isVeg={l.isVeg} className="mt-0.5" />
              <p className="flex-1 font-medium leading-snug">{l.name}</p>
              {editable && (
                <button type="button" onClick={() => removeItem(l.key)} className="text-muted-foreground hover:text-red-600" aria-label={`Remove ${l.name}`}>
                  <Trash2 className="size-4" />
                </button>
              )}
            </div>
            {l.selections?.length > 0 && <p className="mt-0.5 text-xs text-muted-foreground">{l.selections.join(' · ')}</p>}
            {l.specialInstructions && <p className="mt-0.5 text-xs text-amber-700 italic">“{l.specialInstructions}”</p>}
            <div className="mt-2 flex items-center justify-between">
              {editable ? <QuantityStepper value={l.quantity} onChange={(q) => setQuantity(l.key, q)} /> : <span className="text-sm text-muted-foreground">Qty {l.quantity}</span>}
              <span className="font-semibold">{money(l.unitPrice * l.quantity)}</span>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function CartScreen() {
  const session = useTableSession(null);
  const items = useCartStore((s) => s.items);
  const couponCode = useCartStore((s) => s.couponCode);
  const setCoupon = useCartStore((s) => s.setCoupon);
  const [couponInput, setCouponInput] = useState('');
  const ready = session.status === 'ready';
  const { quote, error, loading } = useQuote(items, couponCode, ready);

  if (session.status === 'loading') return <PageLoader />;
  if (session.status === 'none' || session.status === 'error') return <ScanPrompt />;
  if (session.status === 'ended') return <SessionEnded />;

  const couponError = error && couponCode && /coupon/i.test(error.message);

  return (
    <div className="pb-32">
      <CustomerHeader back="/menu" title="Your cart" />
      <main className="mx-auto max-w-2xl space-y-4 px-4 pt-4">
        {items.length === 0 ? (
          <EmptyState
            icon={ShoppingBag}
            title="Your cart is empty"
            description="Add some delicious dishes from the menu."
            action={<Link href="/menu" className={buttonVariants()}>Browse menu</Link>}
          />
        ) : (
          <>
            <CartLines items={items} />
            <Link href="/menu" className="block text-center text-sm font-semibold text-primary">+ Add more items</Link>

            <div className="rounded-2xl border bg-card p-4">
              <p className="mb-2 flex items-center gap-2 font-semibold"><BadgePercent className="size-4 text-primary" /> Offers & coupons</p>
              {couponCode && !couponError ? (
                <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                  <span><b>{couponCode}</b> applied</span>
                  <button type="button" onClick={() => setCoupon('')} aria-label="Remove coupon"><X className="size-4" /></button>
                </div>
              ) : (
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (couponInput.trim()) setCoupon(couponInput.trim().toUpperCase());
                  }}
                >
                  <Input value={couponInput} onChange={(e) => setCouponInput(e.target.value)} placeholder="Enter coupon code" className="uppercase" />
                  <Button type="submit" variant="outline">Apply</Button>
                </form>
              )}
              {couponError && (
                <p className="mt-2 flex items-center justify-between text-xs text-red-600">
                  {error.message}
                  <button type="button" className="underline" onClick={() => setCoupon('')}>Remove</button>
                </p>
              )}
            </div>

            {error && !couponError && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                <AlertCircle className="mt-0.5 size-4 shrink-0" /> {error.message}
              </div>
            )}
            <BillSummary quote={quote} loading={loading} />
          </>
        )}
      </main>
      {items.length > 0 && (
        <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t bg-white/95 p-3 backdrop-blur">
          <div className="mx-auto flex max-w-2xl items-center gap-3">
            <div className="flex-1">
              <p className="text-xs text-muted-foreground">Total</p>
              <p className="text-lg font-bold">{quote ? money(quote.totalAmount) : '—'}</p>
            </div>
            <Link
              href="/checkout"
              aria-disabled={!quote || !!error}
              className={buttonVariants({ size: 'lg', className: `px-6 ${!quote || error ? 'pointer-events-none opacity-50' : ''}` })}
            >
              Proceed to checkout <ArrowRight />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
