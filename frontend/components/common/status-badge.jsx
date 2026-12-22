import { cn } from '@/lib/utils';
import { titleCase } from '@/lib/format';

export function StatusBadge({ map, value, className }) {
  const cfg = map?.[value];
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap', cfg?.className || 'border-neutral-200 bg-neutral-100 text-neutral-700', className)}>
      {cfg?.dot && <span className={cn('size-1.5 rounded-full', cfg.dot)} />}
      {cfg?.label || titleCase(value)}
    </span>
  );
}
