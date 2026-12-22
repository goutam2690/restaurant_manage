'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Copy, Download, FileDown, MoreVertical, Pencil, Plus, Power, QrCode, RefreshCw, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { api, download } from '@/lib/api';
import { TABLE_STATUS } from '@/lib/constants';
import { useFetch } from '@/hooks/use-fetch';
import { useStaffSocket } from '@/hooks/use-socket';
import { useHideReset } from '@/hooks/use-hide-reset';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PageHeader } from '@/components/common/page-header';
import { FormField, NativeSelect } from '@/components/common/form-field';
import { StatusBadge } from '@/components/common/status-badge';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState, ErrorState, PageLoader, RowsSkeleton, Spinner } from '@/components/common/states';
import { BranchFilter, useBranches } from '@/components/admin/branch-filter';
import { cn } from '@/lib/utils';

const schema = z.object({
  branchId: z.coerce.number().int().positive('Select a branch'),
  tableNumber: z.string().trim().min(1, 'Required').max(20).regex(/^[A-Za-z0-9-]+$/, 'Letters, numbers and dashes only'),
  label: z.string().trim().max(60).optional(),
  capacity: z.coerce.number().int().min(1, 'At least 1').max(50),
  status: z.enum(['AVAILABLE', 'OCCUPIED', 'RESERVED', 'NEEDS_CLEANING']),
  isActive: z.boolean(),
});

function TableDialog({ open, table, defaultBranchId, onClose, onSaved }) {
  const { data: branches = [] } = useBranches();
  const editing = !!table?.id;
  const { register, handleSubmit, setValue, watch, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    values: table
      ? { branchId: table.branchId, tableNumber: table.tableNumber, label: table.label || '', capacity: table.capacity, status: table.status, isActive: table.isActive }
      : { branchId: defaultBranchId || branches[0]?.id || '', tableNumber: '', label: '', capacity: 4, status: 'AVAILABLE', isActive: true },
  });

  const onSubmit = async (values) => {
    try {
      const saved = await api(editing ? `/tables/${table.id}` : '/tables', { method: editing ? 'PUT' : 'POST', body: values });
      toast.success(editing ? 'Table updated' : `Table ${saved.tableNumber} created with a new QR code`);
      onSaved(saved);
      onClose();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>{editing ? `Edit table ${table.tableNumber}` : 'Add table'}</DialogTitle>
            <DialogDescription>{editing ? 'Update table details.' : 'A unique, secure QR code is generated automatically.'}</DialogDescription>
          </DialogHeader>
          <FormField label="Branch" error={errors.branchId?.message}>
            <NativeSelect disabled={editing} {...register('branchId')}>
              <option value="">Select branch</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.restaurant?.name} · {b.name}</option>)}
            </NativeSelect>
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Table number" error={errors.tableNumber?.message}>
              <Input placeholder="T11" className="uppercase" aria-invalid={!!errors.tableNumber} {...register('tableNumber')} />
            </FormField>
            <FormField label="Capacity" error={errors.capacity?.message}>
              <Input type="number" min={1} max={50} {...register('capacity')} />
            </FormField>
          </div>
          <FormField label="Label (optional)" hint="E.g. Window, Patio, Private room">
            <Input {...register('label')} />
          </FormField>
          <FormField label="Status">
            <NativeSelect {...register('status')}>
              {Object.entries(TABLE_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </NativeSelect>
          </FormField>
          <label className="flex items-center justify-between rounded-xl border p-3 text-sm">
            <span>Table active (accepting orders)</span>
            <Switch checked={watch('isActive')} onCheckedChange={(v) => setValue('isActive', v)} />
          </label>
          <DialogFooter>
            <Button type="submit" disabled={isSubmitting}>{isSubmitting && <Spinner />} {editing ? 'Save changes' : 'Create table'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function QrDialog({ table, onClose }) {
  useHideReset(onClose);
  const { data, loading, error } = useFetch(table ? `qr:${table.id}:${table.qr?.url}` : null, (signal) => api(`/tables/${table.id}/qr`, { signal }));
  const dl = (format) => download(`/tables/${table.id}/qr`, { query: { format }, fallbackName: `table-${table.tableNumber}-qr.${format}` }).catch((e) => toast.error(e.message));
  return (
    <Dialog open={!!table} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Table {table?.tableNumber} QR code</DialogTitle>
          <DialogDescription>Customers scanning this code open the menu for this table.</DialogDescription>
        </DialogHeader>
        {loading && <PageLoader label="Generating QR…" />}
        {error && <ErrorState error={error} />}
        {data && (
          <div className="space-y-3">
            <div className="rounded-2xl border bg-white p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={data.dataUrl} alt={`QR code for table ${table.tableNumber}`} className="mx-auto aspect-square w-full max-w-64" />
              <p className="mt-2 text-center text-lg font-bold">Table {table.tableNumber}</p>
            </div>
            <div className="flex gap-2">
              <Input readOnly value={data.url} className="font-mono text-xs" onFocus={(e) => e.target.select()} />
              <Button variant="outline" size="icon" onClick={() => navigator.clipboard.writeText(data.url).then(() => toast.success('Link copied'))} aria-label="Copy link"><Copy /></Button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => dl('png')}><Download /> PNG</Button>
              <Button variant="outline" onClick={() => dl('pdf')}><FileDown /> Printable PDF</Button>
            </div>
            <a href={data.url} target="_blank" rel="noreferrer" className="block text-center text-xs text-primary hover:underline">Open customer menu in a new tab</a>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function TablesManager() {
  const [branchId, setBranchId] = useState('');
  const [editing, setEditing] = useState(null); // null | {} (new) | table
  const [qrTable, setQrTable] = useState(null);
  const [confirm, setConfirm] = useState(null); // { type, table }
  useHideReset(() => {
    setEditing(null);
    setConfirm(null);
  });

  const { data: tables, error, loading, refetch, setData } = useFetch(`admin-tables:${branchId}`, (signal) => api('/tables', { query: { branchId }, signal }));
  useStaffSocket({ table_updated: (t) => setData((list = []) => list.map((x) => (x.id === t.id ? { ...x, ...t } : x))) });

  const replace = (t) => setData((list = []) => (list.some((x) => x.id === t.id) ? list.map((x) => (x.id === t.id ? { ...x, ...t } : x)) : [...list, t]));

  const run = async (fn, success) => {
    try {
      const res = await fn();
      if (success) toast.success(success);
      return res;
    } catch (err) {
      toast.error(err.message);
      throw err;
    }
  };

  const setStatus = (t, status) => run(() => api(`/tables/${t.id}/status`, { method: 'PATCH', body: { status } }), `Table ${t.tableNumber} is now ${TABLE_STATUS[status].label.toLowerCase()}`).then(replace).catch(() => {});
  const toggleQr = (t) => run(() => api(`/tables/${t.id}/qr-status`, { method: 'PATCH', body: { isActive: !t.qr?.isActive } }), t.qr?.isActive ? 'QR code deactivated' : 'QR code activated').then(replace).catch(() => {});

  return (
    <div>
      <PageHeader
        title="Tables & QR codes"
        description="Each table has a unique, non-guessable QR link. Regenerate a code to invalidate the old printout."
        actions={
          <>
            <BranchFilter value={branchId} onChange={setBranchId} />
            <Button variant="outline" onClick={() => download('/tables/qr/pdf', { query: { branchId }, fallbackName: 'table-qr-codes.pdf' }).catch((e) => toast.error(e.message))}>
              <FileDown /> Download all QR (PDF)
            </Button>
            <Button onClick={() => setEditing({})}><Plus /> Add table</Button>
          </>
        }
      />

      {error && <ErrorState error={error} onRetry={refetch} />}
      {loading && !tables && <RowsSkeleton />}
      {tables?.length === 0 && <EmptyState icon={QrCode} title="No tables yet" description="Add your first table to generate its QR code." action={<Button onClick={() => setEditing({})}><Plus /> Add table</Button>} />}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {tables?.map((t) => (
          <div key={t.id} className={cn('rounded-2xl border bg-card p-4 transition hover:shadow-md', !t.isActive && 'opacity-60')}>
            <div className="flex items-start justify-between">
              <div>
                <p className="text-2xl font-extrabold">{t.tableNumber}</p>
                <p className="text-xs text-muted-foreground">{t.branch?.name}{t.label ? ` · ${t.label}` : ''}</p>
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Table actions" />}><MoreVertical /></DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuItem onClick={() => setEditing(t)}><Pencil /> Edit table</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setQrTable(t)} disabled={!t.qr?.isActive}><QrCode /> Preview QR</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setConfirm({ type: 'regen', table: t })}><RefreshCw /> Regenerate QR</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => toggleQr(t)}><Power /> {t.qr?.isActive ? 'Deactivate QR' : 'Activate QR'}</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup><DropdownMenuLabel>Set status</DropdownMenuLabel></DropdownMenuGroup>
                  {Object.entries(TABLE_STATUS).filter(([k]) => k !== t.status).map(([k, v]) => (
                    <DropdownMenuItem key={k} onClick={() => setStatus(t, k)}><span className={cn('size-2 rounded-full', v.dot)} /> {v.label}</DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onClick={() => setConfirm({ type: 'delete', table: t })}><Trash2 /> Delete table</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <StatusBadge map={TABLE_STATUS} value={t.status} />
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Users className="size-3" /> {t.capacity}</span>
              {!t.isActive && <span className="text-xs font-medium text-red-600">Inactive</span>}
            </div>
            <button
              type="button"
              onClick={() => t.qr?.isActive && setQrTable(t)}
              className={cn('mt-4 flex w-full items-center gap-3 rounded-xl border border-dashed p-3 text-left text-sm transition', t.qr?.isActive ? 'hover:border-primary/40 hover:bg-accent/40' : 'cursor-not-allowed bg-muted/50')}
            >
              <QrCode className={cn('size-8', t.qr?.isActive ? 'text-primary' : 'text-muted-foreground')} />
              <span>
                <span className="block font-medium">{t.qr ? (t.qr.isActive ? 'QR active' : 'QR deactivated') : 'No QR code'}</span>
                <span className="block text-xs text-muted-foreground">{t.qr?.isActive ? 'Preview, print or download' : 'Customers cannot order from this code'}</span>
              </span>
            </button>
          </div>
        ))}
      </div>

      <TableDialog open={!!editing} table={editing?.id ? editing : null} defaultBranchId={branchId} onClose={() => setEditing(null)} onSaved={replace} />
      <QrDialog table={qrTable} onClose={() => setQrTable(null)} />
      <ConfirmDialog
        open={confirm?.type === 'regen'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Regenerate QR for table ${confirm?.table.tableNumber}?`}
        description="The current QR code stops working immediately. You will need to print and place the new code on the table."
        confirmLabel="Regenerate"
        onConfirm={() => run(() => api(`/tables/${confirm.table.id}/generate-qr`, { method: 'POST' }), 'New QR code generated').then((t) => { replace(t); setQrTable(t); })}
      />
      <ConfirmDialog
        open={confirm?.type === 'delete'}
        onOpenChange={(o) => !o && setConfirm(null)}
        destructive
        title={`Delete table ${confirm?.table.tableNumber}?`}
        description="Tables with order history cannot be deleted – deactivate them instead."
        confirmLabel="Delete"
        onConfirm={() => run(() => api(`/tables/${confirm.table.id}`, { method: 'DELETE' }), 'Table deleted').then(() => setData((list = []) => list.filter((x) => x.id !== confirm.table.id)))}
      />
    </div>
  );
}
