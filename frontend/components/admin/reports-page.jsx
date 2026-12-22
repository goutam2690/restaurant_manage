'use client';

import { useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { api, download } from '@/lib/api';
import { money } from '@/lib/format';
import { useFetch } from '@/hooks/use-fetch';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/common/page-header';
import { DateRange, rangeForDays } from '@/components/common/date-range';
import { EmptyState, ErrorState, RowsSkeleton, Spinner } from '@/components/common/states';
import { BranchFilter } from '@/components/admin/branch-filter';
import { cn } from '@/lib/utils';

const TYPES = [
  { id: 'daily', label: 'Daily revenue' },
  { id: 'weekly', label: 'Weekly revenue' },
  { id: 'monthly', label: 'Monthly revenue' },
  { id: 'yearly', label: 'Yearly revenue' },
  { id: 'items', label: 'Item-wise sales' },
  { id: 'categories', label: 'Category-wise sales' },
  { id: 'tables', label: 'Table-wise orders' },
  { id: 'payments', label: 'Payments' },
  { id: 'gst', label: 'GST report' },
  { id: 'managers', label: 'Manager performance' },
];

const isMoney = (header) => header.includes('₹');

export function ReportsPage() {
  const [type, setType] = useState('daily');
  const [range, setRange] = useState(() => rangeForDays(30));
  const [branchId, setBranchId] = useState('');
  const [exporting, setExporting] = useState(null);
  const query = { type, ...range, branchId };
  const { data, error, loading, refetch } = useFetch(`report:${JSON.stringify(query)}`, (signal) => api('/admin/reports', { query, signal }));

  const exportAs = async (format) => {
    setExporting(format);
    try {
      await download('/admin/reports', { query: { ...query, format }, fallbackName: `dineflow-${type}-report.${format}` });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setExporting(null);
    }
  };

  const totals = data?.columns.filter((c) => isMoney(c.header) || ['orders', 'quantity', 'accepted', 'completed', 'cancelled'].includes(c.key));

  return (
    <div>
      <PageHeader
        title="Reports"
        description="Revenue, sales, GST and performance – exportable to Excel and PDF."
        actions={
          <>
            <Button variant="outline" onClick={() => exportAs('xlsx')} disabled={!!exporting}>{exporting === 'xlsx' ? <Spinner /> : <FileSpreadsheet />} Excel</Button>
            <Button variant="outline" onClick={() => exportAs('pdf')} disabled={!!exporting}>{exporting === 'pdf' ? <Spinner /> : <FileText />} PDF</Button>
          </>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        {TYPES.map((t) => (
          <button key={t.id} type="button" onClick={() => setType(t.id)} className={cn('rounded-xl border px-3 py-1.5 text-sm font-medium', type === t.id ? 'border-secondary bg-secondary text-white' : 'bg-white hover:bg-muted')}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <BranchFilter value={branchId} onChange={setBranchId} />
        <DateRange value={range} onChange={setRange} />
      </div>

      {error && <ErrorState error={error} onRetry={refetch} />}
      {loading && !data && <RowsSkeleton rows={8} />}
      {data && data.rows.length === 0 && <EmptyState title="No data for this period" description="Try a wider date range." />}
      {data && data.rows.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
              <tr>{data.columns.map((c) => <th key={c.key} className="px-4 py-3 font-medium whitespace-nowrap">{c.header}</th>)}</tr>
            </thead>
            <tbody className="divide-y">
              {data.rows.map((r, i) => (
                <tr key={i}>
                  {data.columns.map((c) => (
                    <td key={c.key} className={cn('px-4 py-2.5 whitespace-nowrap', typeof r[c.key] === 'number' && 'text-right tabular-nums')}>
                      {isMoney(c.header) ? money(r[c.key]) : r[c.key] ?? '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            {totals?.length > 0 && !['payments'].includes(type) && (
              <tfoot className="border-t-2 bg-muted/40 font-semibold">
                <tr>
                  {data.columns.map((c, i) => (
                    <td key={c.key} className={cn('px-4 py-2.5 whitespace-nowrap', i > 0 && 'text-right tabular-nums')}>
                      {i === 0 ? 'Total' : totals.includes(c) && c.key !== 'gstPercent' ? (isMoney(c.header) ? money(data.rows.reduce((s, r) => s + Number(r[c.key] || 0), 0)) : data.rows.reduce((s, r) => s + Number(r[c.key] || 0), 0)) : ''}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
    </div>
  );
}
