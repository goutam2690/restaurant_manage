'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowDown, ArrowUp, Pencil, Plus, Tags, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useFetch } from '@/hooks/use-fetch';
import { useRestaurant } from '@/hooks/use-restaurant';
import { useHideReset } from '@/hooks/use-hide-reset';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PageHeader } from '@/components/common/page-header';
import { FormField } from '@/components/common/form-field';
import { ImageUpload } from '@/components/common/image-upload';
import { SmartImage } from '@/components/common/smart-image';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState, ErrorState, RowsSkeleton, Spinner } from '@/components/common/states';

const schema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(80),
  description: z.string().trim().max(500).optional(),
  imageUrl: z.string().trim().max(1024).optional(),
  isActive: z.boolean(),
});

function CategoryDialog({ category, restaurantId, onClose, onSaved }) {
  const editing = !!category?.id;
  const { register, handleSubmit, watch, setValue, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    values: { name: category?.name || '', description: category?.description || '', imageUrl: category?.imageUrl || '', isActive: category?.isActive ?? true },
  });
  const onSubmit = async (v) => {
    try {
      const saved = await api(editing ? `/categories/${category.id}` : '/categories', { method: editing ? 'PUT' : 'POST', body: { ...v, restaurantId } });
      toast.success(editing ? 'Category updated' : 'Category created');
      onSaved();
      onClose();
      return saved;
    } catch (err) {
      toast.error(err.message);
    }
  };
  return (
    <Dialog open={!!category} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <DialogHeader><DialogTitle>{editing ? 'Edit category' : 'New category'}</DialogTitle></DialogHeader>
          <FormField label="Name" error={errors.name?.message}><Input aria-invalid={!!errors.name} {...register('name')} /></FormField>
          <FormField label="Description"><Textarea {...register('description')} /></FormField>
          <FormField label="Image"><ImageUpload folder="categories" value={watch('imageUrl')} onChange={(v) => setValue('imageUrl', v)} aspect="aspect-[3/1]" /></FormField>
          <label className="flex items-center justify-between rounded-xl border p-3 text-sm">
            <span>Visible on the customer menu</span>
            <Switch checked={watch('isActive')} onCheckedChange={(v) => setValue('isActive', v)} />
          </label>
          <DialogFooter><Button type="submit" disabled={isSubmitting}>{isSubmitting && <Spinner />} Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CategoriesManager() {
  const { restaurantId } = useRestaurant();
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  useHideReset(() => { setEditing(null); setDeleting(null); });
  const { data: categories, error, loading, refetch, setData } = useFetch(restaurantId ? `cats:${restaurantId}` : null, (signal) => api('/categories', { query: { restaurantId }, signal }));

  const move = async (index, dir) => {
    const list = [...categories];
    const j = index + dir;
    if (j < 0 || j >= list.length) return;
    [list[index], list[j]] = [list[j], list[index]];
    setData(list);
    try {
      await api('/categories/reorder', { method: 'PUT', body: { items: list.map((c, i) => ({ id: c.id, displayOrder: i })) } });
    } catch (err) {
      toast.error(err.message);
      refetch();
    }
  };

  const toggle = async (c) => {
    try {
      await api(`/categories/${c.id}`, { method: 'PUT', body: { isActive: !c.isActive } });
      setData((list) => list.map((x) => (x.id === c.id ? { ...x, isActive: !c.isActive } : x)));
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div>
      <PageHeader title="Categories" description="Organise your menu. The order here is the order customers see." actions={<Button onClick={() => setEditing({})} disabled={!restaurantId}><Plus /> New category</Button>} />
      {error && <ErrorState error={error} onRetry={refetch} />}
      {loading && !categories && <RowsSkeleton />}
      {categories?.length === 0 && <EmptyState icon={Tags} title="No categories yet" action={<Button onClick={() => setEditing({})}><Plus /> New category</Button>} />}
      <ul className="space-y-2">
        {categories?.map((c, i) => (
          <li key={c.id} className="flex items-center gap-4 rounded-2xl border bg-card p-3">
            <div className="flex flex-col">
              <Button variant="ghost" size="icon-xs" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp /></Button>
              <Button variant="ghost" size="icon-xs" disabled={i === categories.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown /></Button>
            </div>
            <div className="relative size-14 shrink-0 overflow-hidden rounded-xl bg-muted"><SmartImage src={c.imageUrl} alt={c.name} sizes="56px" /></div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{c.name}</p>
              <p className="text-sm text-muted-foreground">{c._count?.menuItems ?? 0} item(s){c.description ? ` · ${c.description}` : ''}</p>
            </div>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              {c.isActive ? 'Active' : 'Hidden'} <Switch checked={c.isActive} onCheckedChange={() => toggle(c)} />
            </label>
            <Button variant="ghost" size="icon" onClick={() => setEditing(c)} aria-label="Edit"><Pencil /></Button>
            <Button variant="ghost" size="icon" onClick={() => setDeleting(c)} aria-label="Delete"><Trash2 className="text-red-600" /></Button>
          </li>
        ))}
      </ul>
      <CategoryDialog category={editing} restaurantId={restaurantId} onClose={() => setEditing(null)} onSaved={refetch} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        destructive
        title={`Delete ${deleting?.name}?`}
        description="Categories that still contain items cannot be deleted."
        confirmLabel="Delete"
        onConfirm={async () => {
          try {
            await api(`/categories/${deleting.id}`, { method: 'DELETE' });
            toast.success('Category deleted');
            refetch();
          } catch (err) {
            toast.error(err.message);
            throw err;
          }
        }}
      />
    </div>
  );
}
