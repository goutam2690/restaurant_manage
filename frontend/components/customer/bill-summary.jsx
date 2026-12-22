import { money } from '@/lib/format';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

function Row({ label, value, muted, strong }) {
  return (
    <div className={cn('flex items-center justify-between', strong ? 'text-base font-bold' : 'text-sm', muted && 'text-muted-foreground')}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

/** Price breakdown. Works with a server quote or a persisted order (same field names). */
export function BillSummary({ quote, loading, title = 'Bill details' }) {
  if (!quote) return loading ? <Skeleton className="h-40 rounded-2xl" /> : null;
  const breakdown = quote.discountBreakdown || (Number(quote.discountAmount) > 0 ? [{ label: 'Discount', amount: quote.discountAmount }] : []);
  return (
    <div className="space-y-2.5 rounded-2xl border bg-card p-4">
      <p className="font-semibold">{title}</p>
      <Row label="Item total" value={money(quote.subtotal)} />
      {breakdown.map((d) => <Row key={d.label} label={d.label} value={`− ${money(d.amount)}`} muted />)}
      <Row label={`GST (${Number(quote.gstPercent)}%)`} value={money(quote.gstAmount)} muted />
      {Number(quote.serviceChargeAmount) > 0 && <Row label={`Service charge (${Number(quote.serviceChargePercent)}%)`} value={money(quote.serviceChargeAmount)} muted />}
      <div className="border-t border-dashed pt-2.5">
        <Row label="Total" value={money(quote.totalAmount)} strong />
      </div>
      {loading && <p className="text-right text-[11px] text-muted-foreground">Updating…</p>}
    </div>
  );
}
