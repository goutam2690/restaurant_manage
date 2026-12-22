'use client';

import { Input } from '@/components/ui/input';
import { toInputDate } from '@/lib/format';
import { cn } from '@/lib/utils';

const PRESETS = [
  { label: 'Today', days: 1 },
  { label: '7D', days: 7 },
  { label: '30D', days: 30 },
  { label: '90D', days: 90 },
  { label: '1Y', days: 365 },
];

export const rangeForDays = (days) => {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - (days - 1));
  return { from: toInputDate(from), to: toInputDate(to) };
};

/** Date range filter: quick presets plus explicit from/to inputs. */
export function DateRange({ value, onChange, className }) {
  const activeDays = PRESETS.find((p) => {
    const r = rangeForDays(p.days);
    return r.from === value.from && r.to === value.to;
  })?.days;
  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      <div className="flex rounded-lg border bg-white p-0.5">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => onChange(rangeForDays(p.days))}
            className={cn('rounded-md px-2.5 py-1 text-xs font-semibold', activeDays === p.days ? 'bg-secondary text-white' : 'text-muted-foreground hover:text-foreground')}
          >
            {p.label}
          </button>
        ))}
      </div>
      <Input type="date" value={value.from} max={value.to} onChange={(e) => onChange({ ...value, from: e.target.value })} className="h-8 w-36" aria-label="From date" />
      <span className="text-xs text-muted-foreground">to</span>
      <Input type="date" value={value.to} min={value.from} onChange={(e) => onChange({ ...value, to: e.target.value })} className="h-8 w-36" aria-label="To date" />
    </div>
  );
}
