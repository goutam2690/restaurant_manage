'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { BadgePercent, Pencil, Plus, Ticket, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { money, toInputDate } from '@/lib/format';
import { useFetch } from '@/hooks/use-fetch';
import { useRestaurant } from '@/hooks/use-restaurant';
import { useHideReset } from '@/hooks/use-hide-reset';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PageHeader } from '@/components/common/page-header';
import { FormField, NativeSelect } from '@/components/common/form-field';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState, ErrorState, RowsSkeleton, Spinner } from '@/components/common/states';
import { cn } from '@/lib/utils';

const optNum = z.union([z.literal(''), z.coerce.number().min(0)]).optional();
const base = {
  discountType: z.enum(['PERCENT', 'FLAT']),
  value: z.coerce.number().positive('Must be greater than 0'),
  minOrderAmount: optNum,
  isActive: z.boolean(),
};
const pctRule = [(d) => d.discountType !== 'PERCENT' || d.value <= 100, { message: 'Percentage cannot exceed 100', path: ['value'] }];
const couponForm = z.object({
  ...base,
  code: z.string().trim().min(3, 'At least 3 characters').max(30).regex(/^[A-Za-z0-9_-]+$/, 'Letters, numbers, - and _ only'),
  description: z.string().trim().max(255).optional(),
  maxDiscount: optNum,
  usageLimit: z.union([z.literal(''), z.coerce.number().int().min(1)]).optional(),
  validFrom: z.string().optional(),
  validTo: z.string().optional(),
}).refine(...pctRule);
const discountForm = z.object({
  ...base,
  name: z.string().trim().min(2, 'At least 2 characters').max(80),
  scope: z.enum(['order', 'category', 'item']),
  categoryId: z.string().optional(),
  menuItemId: z.string().optional(),
  startsAt: z.string().optional(),
  endsAt: z.string().optional(),
}).refine(...pctRule)
  .refine((d) => d.scope !== 'category' || d.categoryId, { message: 'Choose a category', path: ['categoryId'] })
  .refine((d) => d.scope !== 'item' || d.menuItemId, { message: 'Choose an item', path: ['menuItemId'] });

const nul = (v) => (v === '' || v === undefined ? null : v);
const dateOrNull = (v) => (v ? new Date(v).toISOString() : null);
const valueLabel = (p) => (p.discountType === 'PERCENT' ? `${Number(p.value)}% off` : `${money(p.value)} off`);

function ActiveToggle({ checked, onChange }) {
  return (
    <label className="flex items-center justify-between rounded-xl border p-3 text-sm">
      <span>Active</span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

function CouponDialog({ coupon, restaurantId, onClose, onSaved }) {
  const editing = !!coupon?.id;
  const { register, handleSubmit, watch, setValue, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(couponForm),
    values: {
      code: coupon?.code || '', description: coupon?.description || '', discountType: coupon?.discountType || 'PERCENT',
      value: coupon?.value ?? '', minOrderAmount: coupon?.minOrderAmount ?? '', maxDiscount: coupon?.maxDiscount ?? '',
      usageLimit: coupon?.usageLimit ?? '', validFrom: toInputDate(coupon?.validFrom), validTo: toInputDate(coupon?.validTo), isActive: coupon?.isActive ?? true,
    },
  });
  const onSubmit = async (v) => {
    try {
      const body = {
        restaurantId, code: v.code.toUpperCase(), description: v.description || null, discountType: v.discountType, value: v.value,
        minOrderAmount: nul(v.minOrderAmount) ?? 0, maxDiscount: nul(v.maxDiscount), usageLimit: nul(v.usageLimit),
        validFrom: dateOrNull(v.validFrom), validTo: v.validTo ? new Date(`${v.validTo}T23:59:59`).toISOString() : null, isActive: v.isActive,
      };
      await api(editing ? `/coupons/${coupon.id}` : '/coupons', { method: editing ? 'PUT' : 'POST', body });
      toast.success(editing ? 'Coupon updated' : 'Coupon created');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err.message);
    }
  };
  return (
    <Dialog open={!!coupon} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <DialogHeader><DialogTitle>{editing ? 'Edit coupon' : 'New coupon'}</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Code" error={errors.code?.message}><Input className="uppercase" {...register('code')} /></FormField>
            <FormField label="Type"><NativeSelect {...register('discountType')}><option value="PERCENT">Percentage</option><option value="FLAT">Flat amount</option></NativeSelect></FormField>
            <FormField label={watch('discountType') === 'PERCENT' ? 'Percent off' : 'Amount off (₹)'} error={errors.value?.message}><Input type="number" step="0.01" {...register('value')} /></FormField>
            <FormField label="Max discount (₹)" hint="Optional cap" error={errors.maxDiscount?.message}><Input type="number" step="0.01" {...register('maxDiscount')} /></FormField>
            <FormField label="Minimum order (₹)" error={errors.minOrderAmount?.message}><Input type="number" step="0.01" {...register('minOrderAmount')} /></FormField>
            <FormField label="Usage limit" hint="Empty = unlimited" error={errors.usageLimit?.message}><Input type="number" {...register('usageLimit')} /></FormField>
            <FormField label="Valid from"><Input type="date" {...register('validFrom')} /></FormField>
            <FormField label="Valid to"><Input type="date" {...register('validTo')} /></FormField>
          </div>
          <FormField label="Description" error={errors.description?.message}><Input {...register('description')} /></FormField>
          <ActiveToggle checked={watch('isActive')} onChange={(v) => setValue('isActive', v)} />
          <DialogFooter><Button type="submit" disabled={isSubmitting}>{isSubmitting && <Spinner />} Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DiscountDialog({ discount, restaurantId, categories, items, onClose, onSaved }) {
  const editing = !!discount?.id;
  const { register, handleSubmit, watch, setValue, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(discountForm),
    values: {
      name: discount?.name || '', discountType: discount?.discountType || 'PERCENT', value: discount?.value ?? '',
      scope: discount?.menuItemId ? 'item' : discount?.categoryId ? 'category' : 'order',
      categoryId: discount?.categoryId ? String(discount.categoryId) : '', menuItemId: discount?.menuItemId ? String(discount.menuItemId) : '',
      minOrderAmount: discount?.minOrderAmount ?? '', startsAt: toInputDate(discount?.startsAt), endsAt: toInputDate(discount?.endsAt), isActive: discount?.isActive ?? true,
    },
  });
  const scope = watch('scope');
  const onSubmit = async (v) => {
    try {
      const body = {
        restaurantId, name: v.name, discountType: v.discountType, value: v.value, minOrderAmount: nul(v.minOrderAmount) ?? 0,
        categoryId: v.scope === 'category' ? Number(v.categoryId) : null, menuItemId: v.scope === 'item' ? Number(v.menuItemId) : null,
        startsAt: dateOrNull(v.startsAt), endsAt: v.endsAt ? new Date(`${v.endsAt}T23:59:59`).toISOString() : null, isActive: v.isActive,
      };
      await api(editing ? `/discounts/${discount.id}` : '/discounts', { method: editing ? 'PUT' : 'POST', body });
      toast.success(editing ? 'Discount updated' : 'Discount created');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err.message);
    }
  };
  return (
    <Dialog open={!!discount} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <DialogHeader><DialogTitle>{editing ? 'Edit discount' : 'New automatic discount'}</DialogTitle></DialogHeader>
          <FormField label="Name" error={errors.name?.message}><Input placeholder="e.g. Happy hour" {...register('name')} /></FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Type"><NativeSelect {...register('discountType')}><option value="PERCENT">Percentage</option><option value="FLAT">Flat amount</option></NativeSelect></FormField>
            <FormField label={watch('discountType') === 'PERCENT' ? 'Percent off' : 'Amount off (₹)'} error={errors.value?.message}><Input type="number" step="0.01" {...register('value')} /></FormField>
            <FormField label="Applies to"><NativeSelect {...register('scope')}><option value="order">Whole order</option><option value="category">A category</option><option value="item">A menu item</option></NativeSelect></FormField>
            {scope === 'category' && (
              <FormField label="Category" error={errors.categoryId?.message}>
                <NativeSelect {...register('categoryId')}><option value="">Select…</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</NativeSelect>
              </FormField>
            )}
            {scope === 'item' && (
              <FormField label="Menu item" error={errors.menuItemId?.message}>
                <NativeSelect {...register('menuItemId')}><option value="">Select…</option>{items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</NativeSelect>
              </FormField>
            )}
            {scope === 'order' && <FormField label="Minimum order (₹)" error={errors.minOrderAmount?.message}><Input type="number" step="0.01" {...register('minOrderAmount')} /></FormField>}
            <FormField label="Starts"><Input type="date" {...register('startsAt')} /></FormField>
            <FormField label="Ends"><Input type="date" {...register('endsAt')} /></FormField>
          </div>
          <ActiveToggle checked={watch('isActive')} onChange={(v) => setValue('isActive', v)} />
          <DialogFooter><Button type="submit" disabled={isSubmitting}>{isSubmitting && <Spinner />} Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const period = (a, b) => (a || b ? `${a ? toInputDate(a) : '…'} → ${b ? toInputDate(b) : '…'}` : 'Always');

export function PromotionsManager() {
  const { restaurantId } = useRestaurant();
  const [tab, setTab] = useState('coupons');
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  useHideReset(() => { setEditing(null); setDeleting(null); });

  const coupons = useFetch(restaurantId ? `coupons:${restaurantId}` : null, (signal) => api('/coupons', { query: { restaurantId }, signal }));
  const discounts = useFetch(restaurantId ? `discounts:${restaurantId}` : null, (signal) => api('/discounts', { query: { restaurantId }, signal }));
  const cats = useFetch(restaurantId ? `cats:${restaurantId}` : null, (signal) => api('/categories', { query: { restaurantId }, signal }));
  const items = useFetch(restaurantId ? `items-all:${restaurantId}` : null, (signal) => api('/menu/items', { query: { restaurantId }, signal }));
  const current = tab === 'coupons' ? coupons : discounts;
  const itemList = Array.isArray(items.data) ? items.data : items.data?.items || [];

  const remove = async () => {
    await api(`/${deleting.kind}/${deleting.row.id}`, { method: 'DELETE' });
    toast.success('Deleted');
    (deleting.kind === 'coupons' ? coupons : discounts).refetch();
  };
  const toggle = async (kind, row) => {
    const { id, createdAt, updatedAt, _count, category, menuItem, usedCount, ...rest } = row;
    try {
      await api(`/${kind}/${id}`, { method: 'PUT', body: { ...rest, isActive: !row.isActive } });
      (kind === 'coupons' ? coupons : discounts).refetch();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div>
      <PageHeader title="Promotions" description="Coupon codes customers enter at checkout, and automatic discounts." actions={<Button onClick={() => setEditing({ kind: tab, row: {} })}><Plus /> New {tab === 'coupons' ? 'coupon' : 'discount'}</Button>} />
      <div className="mb-4 inline-flex rounded-xl border bg-white p-1">
        {[['coupons', 'Coupons', Ticket], ['discounts', 'Automatic discounts', BadgePercent]].map(([id, label, Icon]) => (
          <button key={id} type="button" onClick={() => setTab(id)} className={cn('flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium', tab === id ? 'bg-secondary text-white' : 'text-muted-foreground hover:text-foreground')}>
            <Icon className="size-4" /> {label}
          </button>
        ))}
      </div>

      {current.error && <ErrorState error={current.error} onRetry={current.refetch} />}
      {current.loading && !current.data && <RowsSkeleton />}
      {current.data?.length === 0 && <EmptyState icon={tab === 'coupons' ? Ticket : BadgePercent} title={`No ${tab} yet`} action={<Button onClick={() => setEditing({ kind: tab, row: {} })}><Plus /> Create one</Button>} />}
      {current.data?.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
              <tr>{(tab === 'coupons' ? ['Code', 'Offer', 'Min order', 'Used', 'Valid', 'Active', ''] : ['Name', 'Offer', 'Applies to', 'Valid', 'Active', '']).map((h, i) => <th key={i} className="px-4 py-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y">
              {current.data.map((r) => (
                <tr key={r.id}>
                  {tab === 'coupons' ? (
                    <>
                      <td className="px-4 py-3"><span className="rounded-md bg-orange-50 px-2 py-1 font-mono font-semibold text-orange-800">{r.code}</span>{r.description && <p className="mt-1 text-xs text-muted-foreground">{r.description}</p>}</td>
                      <td className="px-4 py-3">{valueLabel(r)}{r.maxDiscount && <span className="block text-xs text-muted-foreground">up to {money(r.maxDiscount)}</span>}</td>
                      <td className="px-4 py-3">{Number(r.minOrderAmount) ? money(r.minOrderAmount) : '—'}</td>
                      <td className="px-4 py-3">{r.usedCount ?? r._count?.orders ?? 0}{r.usageLimit ? ` / ${r.usageLimit}` : ''}</td>
                      <td className="px-4 py-3 text-xs">{period(r.validFrom, r.validTo)}</td>
                    </>
                  ) : (
                    <>
                      <td className="px-4 py-3 font-medium">{r.name}</td>
                      <td className="px-4 py-3">{valueLabel(r)}</td>
                      <td className="px-4 py-3">{r.menuItem ? <Badge variant="outline">Item: {r.menuItem.name}</Badge> : r.category ? <Badge variant="outline">Category: {r.category.name}</Badge> : <>Whole order{Number(r.minOrderAmount) ? ` ≥ ${money(r.minOrderAmount)}` : ''}</>}</td>
                      <td className="px-4 py-3 text-xs">{period(r.startsAt, r.endsAt)}</td>
                    </>
                  )}
                  <td className="px-4 py-3"><Switch checked={r.isActive} onCheckedChange={() => toggle(tab, r)} aria-label="Active" /></td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <Button size="icon" variant="ghost" aria-label="Edit" onClick={() => setEditing({ kind: tab, row: r })}><Pencil /></Button>
                    <Button size="icon" variant="ghost" aria-label="Delete" className="text-red-600" onClick={() => setDeleting({ kind: tab, row: r })}><Trash2 /></Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <CouponDialog coupon={editing?.kind === 'coupons' ? editing.row : null} restaurantId={restaurantId} onClose={() => setEditing(null)} onSaved={coupons.refetch} />
      <DiscountDialog discount={editing?.kind === 'discounts' ? editing.row : null} restaurantId={restaurantId} categories={cats.data || []} items={itemList} onClose={() => setEditing(null)} onSaved={discounts.refetch} />
      <ConfirmDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)} title="Delete this promotion?" description="Customers will no longer be able to use it. Past orders keep their discounts." confirmLabel="Delete" destructive onConfirm={remove} />
    </div>
  );
}
