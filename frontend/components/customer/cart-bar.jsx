'use client';

import Link from 'next/link';
import { ChevronRight, ShoppingBag } from 'lucide-react';
import { money } from '@/lib/format';
import { useCartStore } from '@/store/cart-store';

export function CartBar() {
  const items = useCartStore((s) => s.items);
  const count = items.reduce((n, i) => n + i.quantity, 0);
  const total = items.reduce((n, i) => n + i.unitPrice * i.quantity, 0);
  if (!count) return null;
  return (
    <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 p-3 sm:pb-5">
      <Link
        href="/cart"
        className="mx-auto flex max-w-lg items-center justify-between rounded-2xl bg-primary px-4 py-3 text-white shadow-xl shadow-orange-600/30 transition active:scale-[0.99]"
      >
        <span className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-xl bg-white/15"><ShoppingBag className="size-5" /></span>
          <span className="leading-tight">
            <span className="block text-xs font-medium text-white/80">{count} item{count > 1 ? 's' : ''} added</span>
            <span className="block font-bold">{money(total)} <span className="text-xs font-normal text-white/80">+ taxes</span></span>
          </span>
        </span>
        <span className="flex items-center gap-1 font-semibold">View cart <ChevronRight className="size-4" /></span>
      </Link>
    </div>
  );
}
