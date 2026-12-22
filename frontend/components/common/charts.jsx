'use client';

import { useState } from 'react';
import { BarChart3, Table as TableIcon } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { cn } from '@/lib/utils';

// Single-series charts use the brand orange (validated: lightness, chroma, ≥3:1 on white).
const SERIES = '#ea580c';
const GRID = '#efe9df';
const AXIS = '#8a837c';

function ChartTooltip({ active, payload, label, format, labelFormat, name }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border bg-white px-3 py-2 text-xs shadow-lg">
      <p className="mb-0.5 text-muted-foreground">{labelFormat ? labelFormat(label) : label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="flex items-center gap-1.5 font-semibold text-foreground">
          <span className="size-2 rounded-full" style={{ background: SERIES }} />
          {name}: {format ? format(p.value) : p.value}
        </p>
      ))}
    </div>
  );
}

/** Card wrapper with a chart ⇄ table toggle (the table view is the accessible equivalent). */
export function ChartCard({ title, description, table, children, className, action }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <section className={cn('rounded-2xl border bg-card p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:p-5', className)}>
      <div className="mb-4 flex items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold">{title}</h3>
          {description && <p className="text-xs text-muted-foreground">{description}</p>}
        </div>
        <div className="flex items-center gap-1">
          {action}
          {table && (
            <button
              type="button"
              onClick={() => setAsTable((v) => !v)}
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              title={asTable ? 'Show chart' : 'Show table'}
              aria-label={asTable ? 'Show chart' : 'Show table'}
            >
              {asTable ? <BarChart3 className="size-4" /> : <TableIcon className="size-4" />}
            </button>
          )}
        </div>
      </div>
      {asTable && table ? (
        <div className="max-h-72 overflow-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-muted text-left text-xs text-muted-foreground">
              <tr>{table.columns.map((c) => <th key={c.key} className="px-3 py-2 font-medium">{c.label}</th>)}</tr>
            </thead>
            <tbody>
              {table.rows.map((r, i) => (
                <tr key={i} className="border-t">
                  {table.columns.map((c) => <td key={c.key} className="px-3 py-1.5 tabular-nums">{c.format ? c.format(r[c.key]) : r[c.key]}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </section>
  );
}

const axisProps = { stroke: AXIS, fontSize: 11, tickLine: false, axisLine: false };

/** Change over time – one series, 2px line with a light area fill and crosshair tooltip. */
export function TrendArea({ data, xKey, yKey, name, format, xFormat, height = 260 }) {
  return (
    <div style={{ height }} role="img" aria-label={`${name} over time`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={`fill-${yKey}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={SERIES} stopOpacity={0.22} />
              <stop offset="100%" stopColor={SERIES} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey={xKey} {...axisProps} tickFormatter={xFormat} minTickGap={24} />
          <YAxis {...axisProps} width={56} tickFormatter={format} />
          <Tooltip content={<ChartTooltip format={format} labelFormat={xFormat} name={name} />} cursor={{ stroke: AXIS, strokeDasharray: '3 3' }} />
          <Area type="monotone" dataKey={yKey} stroke={SERIES} strokeWidth={2} fill={`url(#fill-${yKey})`} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2, fill: SERIES }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Magnitude per category – one hue, 4px rounded data-ends anchored to the baseline. */
export function MagnitudeBars({ data, xKey, yKey, name, format, xFormat, height = 260, horizontal = false }) {
  return (
    <div style={{ height }} role="img" aria-label={name}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ top: 8, right: 12, left: 0, bottom: 0 }} barCategoryGap="28%">
          <CartesianGrid stroke={GRID} vertical={horizontal} horizontal={!horizontal} />
          {horizontal ? (
            <>
              <XAxis type="number" {...axisProps} tickFormatter={format} />
              <YAxis type="category" dataKey={xKey} {...axisProps} width={130} tick={{ fontSize: 11, fill: '#3f3a36' }} />
            </>
          ) : (
            <>
              <XAxis dataKey={xKey} {...axisProps} tickFormatter={xFormat} minTickGap={8} />
              <YAxis {...axisProps} width={56} tickFormatter={format} allowDecimals={false} />
            </>
          )}
          <Tooltip content={<ChartTooltip format={format} labelFormat={xFormat} name={name} />} cursor={{ fill: 'rgba(234,88,12,0.06)' }} />
          <Bar dataKey={yKey} fill={SERIES} radius={horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]} maxBarSize={horizontal ? 18 : 36} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Part-to-whole as a meter list: a name, an aligned bar and a figure per row. */
export function MeterList({ rows, format = (v) => v, empty = 'No data for this period' }) {
  const total = rows.reduce((s, r) => s + Number(r.value || 0), 0);
  if (!rows.length || !total) return <p className="py-8 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="space-y-3">
      {rows.map((r) => {
        const pct = Math.round((Number(r.value) / total) * 100);
        return (
          <li key={r.name} className="grid grid-cols-[minmax(0,7rem)_1fr_auto] items-center gap-3 text-sm">
            <span className="truncate text-foreground">{r.name}</span>
            <span className="h-2 overflow-hidden rounded-full bg-muted">
              <span className="block h-full rounded-full" style={{ width: `${Math.max(pct, 2)}%`, background: SERIES }} />
            </span>
            <span className="text-right tabular-nums text-foreground">
              {format(r.value)} <span className="text-xs text-muted-foreground">· {pct}%</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
