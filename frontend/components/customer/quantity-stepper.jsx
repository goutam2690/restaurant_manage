'use client';

import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

export function QuantityStepper({ value, onChange, min = 0, max = 50, size = 'md', className }) {
  const big = size === 'lg';
  return (
    <div className={cn('inline-flex items-center rounded-xl border border-primary/30 bg-white font-semibold text-primary shadow-sm', big ? 'h-11' : 'h-9', className)}>
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} className={cn('flex h-full items-center justify-center rounded-l-xl hover:bg-accent', big ? 'w-11' : 'w-9')} aria-label="Decrease quantity">
        <Minus className="size-4" />
      </button>
      <span className={cn('text-center tabular-nums', big ? 'w-8 text-base' : 'w-6 text-sm')}>{value}</span>
      <button type="button" disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))} className={cn('flex h-full items-center justify-center rounded-r-xl hover:bg-accent disabled:opacity-40', big ? 'w-11' : 'w-9')} aria-label="Increase quantity">
        <Plus className="size-4" />
      </button>
    </div>
  );
}
