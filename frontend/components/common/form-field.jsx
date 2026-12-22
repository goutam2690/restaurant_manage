import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

export function FormField({ label, htmlFor, error, hint, children, className }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      {label && <Label htmlFor={htmlFor}>{label}</Label>}
      {children}
      {error ? <p className="text-xs text-destructive">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** Styled native select – works seamlessly with react-hook-form `register`. */
export function NativeSelect({ className, children, ...props }) {
  return (
    <select
      className={cn(
        'h-9 w-full rounded-lg border border-input bg-white px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 aria-invalid:border-destructive',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}
