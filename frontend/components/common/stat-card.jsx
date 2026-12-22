import { cn } from '@/lib/utils';

const TONES = {
  orange: 'bg-orange-100 text-orange-700',
  green: 'bg-emerald-100 text-emerald-700',
  blue: 'bg-sky-100 text-sky-700',
  violet: 'bg-violet-100 text-violet-700',
  amber: 'bg-amber-100 text-amber-700',
  neutral: 'bg-neutral-100 text-neutral-700',
  red: 'bg-red-100 text-red-700',
};

export function StatCard({ label, value, icon: Icon, hint, tone = 'orange', className }) {
  return (
    <div className={cn('rounded-2xl border bg-card p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition hover:shadow-md', className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</p>
          <p className="mt-1.5 truncate text-2xl font-bold tracking-tight">{value}</p>
          {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
        </div>
        {Icon && (
          <div className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', TONES[tone])}>
            <Icon className="size-5" />
          </div>
        )}
      </div>
    </div>
  );
}
