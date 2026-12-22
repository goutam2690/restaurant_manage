import { UtensilsCrossed } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Logo({ className, light = false, subtitle }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-white shadow-sm shadow-orange-600/30">
        <UtensilsCrossed className="size-5" />
      </div>
      <div className="leading-tight">
        <div className={cn('text-lg font-extrabold tracking-tight', light ? 'text-white' : 'text-foreground')}>
          Dine<span className="text-primary">Flow</span>
        </div>
        {subtitle && <div className={cn('text-[11px] font-medium tracking-wide uppercase', light ? 'text-neutral-400' : 'text-muted-foreground')}>{subtitle}</div>}
      </div>
    </div>
  );
}
