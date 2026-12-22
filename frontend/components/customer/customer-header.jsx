'use client';

import Link from 'next/link';
import { ArrowLeft, ReceiptText, ShoppingBag } from 'lucide-react';
import { useTableStore } from '@/store/table-store';
import { useCartStore } from '@/store/cart-store';
import { cn } from '@/lib/utils';

export function TablePill({ className }) {
  const table = useTableStore((s) => s.table);
  if (!table) return null;
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full bg-primary px-2.5 py-1 text-xs font-bold text-white shadow-sm', className)}>
      <span className="size-1.5 rounded-full bg-white/90" /> Table {table.tableNumber}
    </span>
  );
}

export function CustomerHeader({ back, title, right }) {
  const restaurant = useTableStore((s) => s.restaurant);
  const count = useCartStore((s) => s.items.reduce((n, i) => n + i.quantity, 0));
  return (
    <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4">
        {back ? (
          <Link href={back} className="-ml-2 flex size-9 items-center justify-center rounded-full hover:bg-muted" aria-label="Back">
            <ArrowLeft className="size-5" />
          </Link>
        ) : restaurant?.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={restaurant.logoUrl} alt="" className="size-8 rounded-lg object-cover" />
        ) : (
          <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-sm font-bold text-white">{restaurant?.name?.[0] || 'D'}</div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-bold leading-tight">{title || restaurant?.name || 'DineFlow'}</p>
        </div>
        <TablePill />
        {right}
        <Link href="/orders" className="flex size-9 items-center justify-center rounded-full hover:bg-muted" aria-label="My orders">
          <ReceiptText className="size-5" />
        </Link>
        <Link href="/cart" className="relative flex size-9 items-center justify-center rounded-full hover:bg-muted" aria-label="Cart">
          <ShoppingBag className="size-5" />
          {count > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-white">{count}</span>
          )}
        </Link>
      </div>
    </header>
  );
}
