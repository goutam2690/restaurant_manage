'use client';

import { Flame, Plus, Star } from 'lucide-react';
import { money } from '@/lib/format';
import { VegMark } from '@/components/common/veg-mark';
import { SmartImage } from '@/components/common/smart-image';
import { QuantityStepper } from '@/components/customer/quantity-stepper';
import { hasChoices } from '@/components/customer/pricing';
import { cn } from '@/lib/utils';

export function MenuItemCard({ item, inCart, simpleLine, onOpen, onQuickAdd, onSetQty }) {
  const unavailable = !item.isAvailable;
  const discounted = item.discountedPrice !== null && item.discountedPrice !== undefined;
  const customizable = hasChoices(item);

  return (
    <article
      className={cn(
        'group relative flex gap-4 rounded-2xl border bg-card p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition hover:shadow-md',
        unavailable && 'opacity-60',
      )}
    >
      <button type="button" onClick={() => onOpen(item)} className="min-w-0 flex-1 text-left" aria-label={`View ${item.name}`}>
        <div className="flex items-center gap-2">
          <VegMark isVeg={item.isVeg} />
          {item.isBestseller && (
            <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 uppercase">
              <Star className="size-3 fill-amber-500 text-amber-500" /> Bestseller
            </span>
          )}
          {item.isRecommended && !item.isBestseller && (
            <span className="inline-flex items-center gap-0.5 rounded-md bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-orange-800 uppercase">
              <Flame className="size-3" /> Chef&apos;s pick
            </span>
          )}
        </div>
        <h3 className="mt-1.5 line-clamp-2 font-semibold leading-snug">{item.name}</h3>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="font-bold">{money(discounted ? item.discountedPrice : item.price)}</span>
          {discounted && <span className="text-xs text-muted-foreground line-through">{money(item.price)}</span>}
        </div>
        {item.shortDescription && <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">{item.shortDescription}</p>}
        {unavailable && <p className="mt-1.5 text-xs font-semibold text-red-600">Currently unavailable</p>}
      </button>

      <div className="relative w-28 shrink-0 sm:w-32">
        <button type="button" onClick={() => onOpen(item)} className="relative block aspect-square w-full overflow-hidden rounded-xl bg-muted" aria-label={`View ${item.name}`} tabIndex={-1}>
          <SmartImage src={item.imageUrl} alt={item.name} sizes="128px" className="transition duration-300 group-hover:scale-105" />
        </button>
        <div className="absolute -bottom-3 left-1/2 -translate-x-1/2">
          {unavailable ? null : simpleLine ? (
            <QuantityStepper value={simpleLine.quantity} onChange={(q) => onSetQty(simpleLine.key, q)} />
          ) : (
            <button
              type="button"
              onClick={() => (customizable ? onOpen(item) : onQuickAdd(item))}
              className="flex h-9 min-w-24 items-center justify-center gap-1 rounded-xl border border-primary/30 bg-white px-4 text-sm font-extrabold text-primary uppercase shadow-md transition hover:bg-accent active:scale-95"
            >
              Add <Plus className="size-3.5" />
            </button>
          )}
        </div>
        {customizable && !unavailable && <p className="mt-4 text-center text-[10px] text-muted-foreground">{inCart ? `${inCart} in cart · ` : ''}Customisable</p>}
      </div>
    </article>
  );
}
