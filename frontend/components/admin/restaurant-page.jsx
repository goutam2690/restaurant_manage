'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Building2, MapPin, Pencil, Plus, Store, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useRestaurant } from '@/hooks/use-restaurant';
import { useHideReset } from '@/hooks/use-hide-reset';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PageHeader } from '@/components/common/page-header';
import { FormField } from '@/components/common/form-field';
import { ImageUpload } from '@/components/common/image-upload';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState, ErrorState, PageLoader, Spinner } from '@/components/common/states';

const details = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(120),
  description: z.string().trim().max(2000).optional(),
  email: z.union([z.literal(''), z.string().trim().email('Invalid email')]).optional(),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(500).optional(),
  logoUrl: z.string().optional(),
  bannerUrl: z.string().optional(),
});
const settings = z.object({
  gstPercent: z.coerce.number().min(0).max(50),
  serviceChargePercent: z.coerce.number().min(0).max(30),
  sessionDurationMinutes: z.coerce.number().int().min(30, 'Minimum 30').max(1440),
  onlinePaymentEnabled: z.boolean(),
  cashPaymentEnabled: z.boolean(),
  allowManualTableSelect: z.boolean(),
  welcomeMessage: z.string().trim().max(500).optional(),
  offerText: z.string().trim().max(500).optional(),
}).refine((d) => d.onlinePaymentEnabled || d.cashPaymentEnabled, { message: 'Enable at least one payment method', path: ['cashPaymentEnabled'] });
const branch = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(120),
  code: z.string().trim().min(2).max(20).regex(/^[A-Za-z0-9-]+$/, 'Letters, numbers and dashes'),
  city: z.string().trim().max(100).optional(),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(500).optional(),
  openingTime: z.string().regex(/^\d{2}:\d{2}$/, 'HH:MM'),
  closingTime: z.string().regex(/^\d{2}:\d{2}$/, 'HH:MM'),
  isActive: z.boolean(),
});
const blank = (v) => (v ? v : null);

function DetailsForm({ restaurant, creating, onSaved }) {
  const { register, handleSubmit, watch, setValue, formState: { errors, isSubmitting, isDirty } } = useForm({
    resolver: zodResolver(details),
    values: creating
      ? { name: '', description: '', email: '', phone: '', address: '', logoUrl: '', bannerUrl: '' }
      : { name: restaurant.name, description: restaurant.description || '', email: restaurant.email || '', phone: restaurant.phone || '', address: restaurant.address || '', logoUrl: restaurant.logoUrl || '', bannerUrl: restaurant.bannerUrl || '' },
  });
  const onSubmit = async (v) => {
    const body = { name: v.name, description: blank(v.description), email: blank(v.email), phone: blank(v.phone), address: blank(v.address), logoUrl: blank(v.logoUrl), bannerUrl: blank(v.bannerUrl) };
    try {
      const saved = await api(creating ? '/restaurants' : `/restaurants/${restaurant.id}`, { method: creating ? 'POST' : 'PUT', body });
      toast.success(creating ? 'Restaurant created' : 'Restaurant details saved');
      onSaved(saved);
    } catch (err) {
      toast.error(err.message);
    }
  };
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 rounded-2xl border bg-card p-5" noValidate>
      <h2 className="flex items-center gap-2 font-semibold"><Store className="size-4" /> {creating ? 'New restaurant' : 'Restaurant details'}</h2>
      <div className="grid gap-4 md:grid-cols-[160px_1fr]">
        <FormField label="Logo"><ImageUpload folder="branding" aspect="aspect-square" value={watch('logoUrl')} onChange={(v) => setValue('logoUrl', v, { shouldDirty: true })} /></FormField>
        <FormField label="Banner"><ImageUpload folder="branding" aspect="aspect-[3/1]" value={watch('bannerUrl')} onChange={(v) => setValue('bannerUrl', v, { shouldDirty: true })} /></FormField>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Name" error={errors.name?.message}><Input {...register('name')} /></FormField>
        <FormField label="Email" error={errors.email?.message}><Input type="email" {...register('email')} /></FormField>
        <FormField label="Phone" error={errors.phone?.message}><Input {...register('phone')} /></FormField>
        <FormField label="Address" error={errors.address?.message}><Input {...register('address')} /></FormField>
      </div>
      <FormField label="Description" error={errors.description?.message}><Textarea rows={3} {...register('description')} /></FormField>
      <div className="flex justify-end"><Button type="submit" disabled={isSubmitting || (!creating && !isDirty)}>{isSubmitting && <Spinner />} {creating ? 'Create restaurant' : 'Save details'}</Button></div>
    </form>
  );
}

function ToggleRow({ label, hint, checked, onChange }) {
  return (
    <label className="flex items-center justify-between gap-4 rounded-xl border p-3 text-sm">
      <span><span className="font-medium">{label}</span>{hint && <span className="block text-xs text-muted-foreground">{hint}</span>}</span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

function SettingsForm({ restaurant, onSaved }) {
  const s = restaurant.settings || {};
  const { register, handleSubmit, watch, setValue, formState: { errors, isSubmitting, isDirty } } = useForm({
    resolver: zodResolver(settings),
    values: {
      gstPercent: s.gstPercent ?? 5, serviceChargePercent: s.serviceChargePercent ?? 0, sessionDurationMinutes: s.sessionDurationMinutes ?? 240,
      onlinePaymentEnabled: s.onlinePaymentEnabled ?? true, cashPaymentEnabled: s.cashPaymentEnabled ?? true, allowManualTableSelect: s.allowManualTableSelect ?? false,
      welcomeMessage: s.welcomeMessage || '', offerText: s.offerText || '',
    },
  });
  const toggle = (k) => (v) => setValue(k, v, { shouldDirty: true, shouldValidate: true });
  const onSubmit = async (v) => {
    try {
      await api(`/restaurants/${restaurant.id}/settings`, { method: 'PUT', body: { ...v, welcomeMessage: blank(v.welcomeMessage), offerText: blank(v.offerText) } });
      toast.success('Settings saved');
      onSaved();
    } catch (err) {
      toast.error(err.message);
    }
  };
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 rounded-2xl border bg-card p-5" noValidate>
      <h2 className="font-semibold">Ordering & billing</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <FormField label="GST %" error={errors.gstPercent?.message}><Input type="number" step="0.01" {...register('gstPercent')} /></FormField>
        <FormField label="Service charge %" error={errors.serviceChargePercent?.message}><Input type="number" step="0.01" {...register('serviceChargePercent')} /></FormField>
        <FormField label="Table session (minutes)" error={errors.sessionDurationMinutes?.message}><Input type="number" {...register('sessionDurationMinutes')} /></FormField>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <ToggleRow label="Online payments" hint="UPI, cards, net banking, wallets via Razorpay" checked={watch('onlinePaymentEnabled')} onChange={toggle('onlinePaymentEnabled')} />
        <ToggleRow label="Pay at counter" hint="Cash orders are confirmed by a manager" checked={watch('cashPaymentEnabled')} onChange={toggle('cashPaymentEnabled')} />
        <ToggleRow label="Manual table selection" hint="Let customers pick a table without scanning" checked={watch('allowManualTableSelect')} onChange={toggle('allowManualTableSelect')} />
      </div>
      {errors.cashPaymentEnabled && <p className="text-sm text-red-600">{errors.cashPaymentEnabled.message}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Welcome message" hint="Shown at the top of the menu"><Input {...register('welcomeMessage')} /></FormField>
        <FormField label="Offer banner text"><Input {...register('offerText')} /></FormField>
      </div>
      <div className="flex justify-end"><Button type="submit" disabled={isSubmitting || !isDirty}>{isSubmitting && <Spinner />} Save settings</Button></div>
    </form>
  );
}

function BranchDialog({ branchRow, restaurantId, onClose, onSaved }) {
  const editing = !!branchRow?.id;
  const { register, handleSubmit, watch, setValue, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(branch),
    values: {
      name: branchRow?.name || '', code: branchRow?.code || '', city: branchRow?.city || '', phone: branchRow?.phone || '', address: branchRow?.address || '',
      openingTime: branchRow?.openingTime || '09:00', closingTime: branchRow?.closingTime || '23:00', isActive: branchRow?.isActive ?? true,
    },
  });
  const onSubmit = async (v) => {
    try {
      const body = { ...v, restaurantId, code: v.code.toUpperCase(), city: blank(v.city), phone: blank(v.phone), address: blank(v.address) };
      await api(editing ? `/branches/${branchRow.id}` : '/branches', { method: editing ? 'PUT' : 'POST', body });
      toast.success(editing ? 'Branch updated' : 'Branch created');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err.message);
    }
  };
  return (
    <Dialog open={!!branchRow} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <DialogHeader><DialogTitle>{editing ? 'Edit branch' : 'New branch'}</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Name" error={errors.name?.message}><Input {...register('name')} /></FormField>
            <FormField label="Code" error={errors.code?.message}><Input className="uppercase" placeholder="BLR-MG" {...register('code')} /></FormField>
            <FormField label="City"><Input {...register('city')} /></FormField>
            <FormField label="Phone"><Input {...register('phone')} /></FormField>
            <FormField label="Opens" error={errors.openingTime?.message}><Input type="time" {...register('openingTime')} /></FormField>
            <FormField label="Closes" error={errors.closingTime?.message}><Input type="time" {...register('closingTime')} /></FormField>
          </div>
          <FormField label="Address"><Textarea rows={2} {...register('address')} /></FormField>
          <ToggleRow label="Active" hint="Inactive branches reject new QR sessions" checked={watch('isActive')} onChange={(v) => setValue('isActive', v)} />
          <DialogFooter><Button type="submit" disabled={isSubmitting}>{isSubmitting && <Spinner />} Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function RestaurantSettings() {
  const { restaurant, restaurants, loading, error, refetch, setRestaurantId } = useRestaurant();
  const [creating, setCreating] = useState(false);
  const [editingBranch, setEditingBranch] = useState(null);
  const [deletingBranch, setDeletingBranch] = useState(null);
  useHideReset(() => { setCreating(false); setEditingBranch(null); setDeletingBranch(null); });

  const toggleBranch = async (b) => {
    try {
      await api(`/branches/${b.id}`, { method: 'PUT', body: { isActive: !b.isActive } });
      toast.success(b.isActive ? 'Branch deactivated' : 'Branch activated');
      refetch();
    } catch (err) {
      toast.error(err.message);
    }
  };
  const deleteBranch = async () => {
    await api(`/branches/${deletingBranch.id}`, { method: 'DELETE' });
    toast.success('Branch deleted');
    refetch();
  };

  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (loading && !restaurants.length) return <PageLoader />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Restaurant"
        description={restaurants.length > 1 ? `${restaurants.length} restaurants – switch the active one from the sidebar.` : 'Branding, billing rules and branches.'}
        actions={<Button variant={creating ? 'outline' : 'default'} onClick={() => setCreating((c) => !c)}>{creating ? 'Cancel' : <><Plus /> New restaurant</>}</Button>}
      />
      {creating && <DetailsForm creating onSaved={(r) => { setCreating(false); refetch(); if (r?.id) setRestaurantId(r.id); }} />}
      {!restaurant && !creating && <EmptyState icon={Store} title="No restaurant yet" action={<Button onClick={() => setCreating(true)}><Plus /> Create restaurant</Button>} />}
      {restaurant && !creating && (
        <>
          <DetailsForm key={`d${restaurant.id}`} restaurant={restaurant} onSaved={refetch} />
          <SettingsForm key={`s${restaurant.id}`} restaurant={restaurant} onSaved={refetch} />
          <section className="rounded-2xl border bg-card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-semibold"><Building2 className="size-4" /> Branches</h2>
              <Button size="sm" onClick={() => setEditingBranch({})}><Plus /> Add branch</Button>
            </div>
            {restaurant.branches.length === 0 && <EmptyState icon={Building2} title="No branches" description="Add a branch to start creating tables and QR codes." />}
            <div className="grid gap-3 md:grid-cols-2">
              {restaurant.branches.map((b) => (
                <div key={b.id} className="rounded-xl border p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold">{b.name} <Badge variant="outline" className="ml-1 font-mono">{b.code}</Badge></p>
                      <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="size-3" /> {[b.address, b.city].filter(Boolean).join(', ') || 'No address'}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{b.openingTime || '—'} – {b.closingTime || '—'} · {b._count?.tables ?? 0} tables · {b._count?.staff ?? 0} staff</p>
                    </div>
                    <Switch checked={b.isActive} onCheckedChange={() => toggleBranch(b)} aria-label="Active" />
                  </div>
                  <div className="mt-3 flex gap-1">
                    <Button size="sm" variant="outline" onClick={() => setEditingBranch(b)}><Pencil /> Edit</Button>
                    <Button size="sm" variant="ghost" className="text-red-600" onClick={() => setDeletingBranch(b)}><Trash2 /> Delete</Button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
      <BranchDialog branchRow={editingBranch} restaurantId={restaurant?.id} onClose={() => setEditingBranch(null)} onSaved={refetch} />
      <ConfirmDialog open={!!deletingBranch} onOpenChange={(o) => !o && setDeletingBranch(null)} title={`Delete ${deletingBranch?.name}?`} description="Branches with order history cannot be deleted – deactivate them instead." confirmLabel="Delete" destructive onConfirm={deleteBranch} />
    </div>
  );
}
