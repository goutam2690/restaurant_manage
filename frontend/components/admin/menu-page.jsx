'use client';

import { useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Pencil, Plus, Search, Star, Trash2, UtensilsCrossed, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import { useFetch } from '@/hooks/use-fetch';
import { useRestaurant } from '@/hooks/use-restaurant';
import { useHideReset } from '@/hooks/use-hide-reset';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { PageHeader } from '@/components/common/page-header';
import { FormField, NativeSelect } from '@/components/common/form-field';
import { ImageUpload } from '@/components/common/image-upload';
import { SmartImage } from '@/components/common/smart-image';
import { VegMark } from '@/components/common/veg-mark';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState, ErrorState, RowsSkeleton, Spinner } from '@/components/common/states';
import { cn } from '@/lib/utils';

const num = (msg) => z.coerce.number({ message: msg || 'Enter a number' });
const optionSchema = z.object({ id: z.number().optional(), name: z.string().trim().min(1, 'Name required'), priceDelta: num().min(-100000).max(100000), isDefault: z.boolean(), isAvailable: z.boolean() });
const groupSchema = z.object({
  id: z.number().optional(),
  name: z.string().trim().min(1, 'Group name required'),
  selectionType: z.enum(['SINGLE', 'MULTIPLE']),
  isRequired: z.boolean(),
  maxSelect: z.union([z.literal(''), num().int().min(1)]).optional(),
  options: z.array(optionSchema).min(1, 'Add at least one option'),
});
const addonSchema = z.object({ id: z.number().optional(), name: z.string().trim().min(1, 'Name required'), price: num().min(0), isAvailable: z.boolean() });

const schema = z
  .object({
    name: z.string().trim().min(2, 'At least 2 characters').max(120),
    categoryId: num('Select a category').int().positive('Select a category'),
    imageUrl: z.string().trim().max(1024).optional(),
    shortDescription: z.string().trim().max(255).optional(),
    description: z.string().trim().max(5000).optional(),
    price: num().positive('Price must be greater than 0'),
    discountedPrice: z.union([z.literal(''), num().positive()]).optional(),
    isVeg: z.boolean(),
    prepTimeMinutes: num().int().min(1).max(240),
    isBestseller: z.boolean(),
    isRecommended: z.boolean(),
    isAvailable: z.boolean(),
    stockQuantity: z.union([z.literal(''), num().int().min(0)]).optional(),
    customizationGroups: z.array(groupSchema),
    addons: z.array(addonSchema),
  })
  .refine((d) => d.discountedPrice === '' || d.discountedPrice === undefined || d.discountedPrice < d.price, { message: 'Must be lower than the price', path: ['discountedPrice'] });

const toForm = (item, categories) => ({
  name: item?.name || '',
  categoryId: item?.categoryId || categories?.[0]?.id || '',
  imageUrl: item?.imageUrl || '',
  shortDescription: item?.shortDescription || '',
  description: item?.description || '',
  price: item ? Number(item.price) : '',
  discountedPrice: item?.discountedPrice !== null && item?.discountedPrice !== undefined ? Number(item.discountedPrice) : '',
  isVeg: item?.isVeg ?? true,
  prepTimeMinutes: item?.prepTimeMinutes ?? 15,
  isBestseller: item?.isBestseller ?? false,
  isRecommended: item?.isRecommended ?? false,
  isAvailable: item?.isAvailable ?? true,
  stockQuantity: item?.stockQuantity ?? '',
  customizationGroups: (item?.customizationGroups || []).map((g) => ({
    id: g.id, name: g.name, selectionType: g.selectionType, isRequired: g.isRequired, maxSelect: g.maxSelect ?? '',
    options: g.options.map((o) => ({ id: o.id, name: o.name, priceDelta: Number(o.priceDelta), isDefault: o.isDefault, isAvailable: o.isAvailable })),
  })),
  addons: (item?.addons || []).map((a) => ({ id: a.id, name: a.name, price: Number(a.price), isAvailable: a.isAvailable })),
});

function Toggle({ label, checked, onChange }) {
  return (
    <label className="flex items-center justify-between gap-3 rounded-xl border bg-white p-3 text-sm">
      <span>{label}</span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

function GroupEditor({ control, register, watch, setValue, index, errors, onRemove }) {
  const { fields, append, remove } = useFieldArray({ control, name: `customizationGroups.${index}.options` });
  const type = watch(`customizationGroups.${index}.selectionType`);
  const err = errors?.customizationGroups?.[index];
  return (
    <div className="space-y-3 rounded-2xl border bg-muted/30 p-4">
      <div className="flex items-start gap-2">
        <FormField className="flex-1" error={err?.name?.message}>
          <Input placeholder="Group name, e.g. Size" {...register(`customizationGroups.${index}.name`)} />
        </FormField>
        <Button type="button" variant="ghost" size="icon" onClick={onRemove} aria-label="Remove group"><Trash2 className="text-red-600" /></Button>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <NativeSelect {...register(`customizationGroups.${index}.selectionType`)}>
          <option value="SINGLE">Choose one</option>
          <option value="MULTIPLE">Choose many</option>
        </NativeSelect>
        <label className="flex items-center justify-between rounded-lg border bg-white px-3 text-sm">
          Required <Switch checked={watch(`customizationGroups.${index}.isRequired`)} onCheckedChange={(v) => setValue(`customizationGroups.${index}.isRequired`, v)} />
        </label>
        {type === 'MULTIPLE' && <Input type="number" min={1} placeholder="Max choices" {...register(`customizationGroups.${index}.maxSelect`)} />}
      </div>
      <div className="space-y-2">
        {fields.map((f, oi) => (
          <div key={f.id} className="grid grid-cols-[1fr_7rem_auto_auto] items-center gap-2">
            <Input placeholder="Option, e.g. Large" aria-invalid={!!err?.options?.[oi]?.name} {...register(`customizationGroups.${index}.options.${oi}.name`)} />
            <Input type="number" step="0.01" placeholder="+ ₹" {...register(`customizationGroups.${index}.options.${oi}.priceDelta`)} />
            <label className="flex items-center gap-1 text-xs text-muted-foreground" title="Selected by default">
              <input type="checkbox" className="accent-[#EA580C]" {...register(`customizationGroups.${index}.options.${oi}.isDefault`)} /> Default
            </label>
            <Button type="button" variant="ghost" size="icon-sm" onClick={() => remove(oi)} aria-label="Remove option"><X /></Button>
          </div>
        ))}
        {err?.options?.message && <p className="text-xs text-destructive">{err.options.message}</p>}
        <Button type="button" variant="outline" size="sm" onClick={() => append({ name: '', priceDelta: 0, isDefault: false, isAvailable: true })}><Plus /> Add option</Button>
      </div>
    </div>
  );
}

function ItemEditor({ item, categories, restaurantId, onClose, onSaved }) {
  useHideReset(onClose);
  const editing = !!item?.id;
  const { register, control, handleSubmit, watch, setValue, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    values: toForm(item?.id ? item : null, categories),
  });
  const groups = useFieldArray({ control, name: 'customizationGroups' });
  const addons = useFieldArray({ control, name: 'addons' });

  const onSubmit = async (v) => {
    const body = {
      ...v,
      restaurantId,
      discountedPrice: v.discountedPrice === '' ? null : v.discountedPrice,
      stockQuantity: v.stockQuantity === '' ? null : v.stockQuantity,
      customizationGroups: v.customizationGroups.map((g, i) => ({ ...g, maxSelect: g.maxSelect === '' ? null : g.maxSelect, displayOrder: i })),
    };
    try {
      const saved = await api(editing ? `/menu/items/${item.id}` : '/menu/items', { method: editing ? 'PUT' : 'POST', body });
      toast.success(editing ? 'Menu item updated' : 'Menu item created');
      onSaved(saved);
      onClose();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <Sheet open={!!item} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-2xl">
        <SheetHeader className="border-b p-5">
          <SheetTitle>{editing ? `Edit ${item.name}` : 'New menu item'}</SheetTitle>
          <SheetDescription>Prices are always re-validated on the server when customers order.</SheetDescription>
        </SheetHeader>
        <form onSubmit={handleSubmit(onSubmit, () => toast.error('Please fix the highlighted fields'))} className="flex min-h-0 flex-1 flex-col" noValidate>
          <div className="flex-1 space-y-6 overflow-y-auto p-5">
            <section className="grid gap-4 sm:grid-cols-2">
              <FormField label="Name" error={errors.name?.message} className="sm:col-span-2"><Input aria-invalid={!!errors.name} {...register('name')} /></FormField>
              <FormField label="Category" error={errors.categoryId?.message}>
                <NativeSelect {...register('categoryId')}>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </NativeSelect>
              </FormField>
              <FormField label="Preparation time (min)" error={errors.prepTimeMinutes?.message}><Input type="number" min={1} {...register('prepTimeMinutes')} /></FormField>
              <FormField label="Price (₹)" error={errors.price?.message}><Input type="number" step="0.01" min={0} aria-invalid={!!errors.price} {...register('price')} /></FormField>
              <FormField label="Discounted price (₹)" error={errors.discountedPrice?.message} hint="Optional"><Input type="number" step="0.01" min={0} {...register('discountedPrice')} /></FormField>
              <FormField label="Stock quantity" error={errors.stockQuantity?.message} hint="Leave empty for unlimited"><Input type="number" min={0} {...register('stockQuantity')} /></FormField>
              <FormField label="Short description" className="sm:col-span-2"><Input maxLength={255} {...register('shortDescription')} /></FormField>
              <FormField label="Detailed description" className="sm:col-span-2"><Textarea rows={3} {...register('description')} /></FormField>
              <FormField label="Food image" className="sm:col-span-2"><ImageUpload folder="menu" value={watch('imageUrl')} onChange={(v) => setValue('imageUrl', v)} /></FormField>
            </section>

            <section className="grid gap-2 sm:grid-cols-2">
              <Toggle label="Vegetarian" checked={watch('isVeg')} onChange={(v) => setValue('isVeg', v)} />
              <Toggle label="Available to order" checked={watch('isAvailable')} onChange={(v) => setValue('isAvailable', v)} />
              <Toggle label="Bestseller badge" checked={watch('isBestseller')} onChange={(v) => setValue('isBestseller', v)} />
              <Toggle label="Recommended (chef's pick)" checked={watch('isRecommended')} onChange={(v) => setValue('isRecommended', v)} />
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold">Customisation groups</p>
                  <p className="text-xs text-muted-foreground">Sizes, portions, crusts, spice level… Option prices are added to the base price.</p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => groups.append({ name: '', selectionType: 'SINGLE', isRequired: true, maxSelect: '', options: [{ name: '', priceDelta: 0, isDefault: true, isAvailable: true }] })}>
                  <Plus /> Add group
                </Button>
              </div>
              {groups.fields.map((g, i) => (
                <GroupEditor key={g.id} index={i} control={control} register={register} watch={watch} setValue={setValue} errors={errors} onRemove={() => groups.remove(i)} />
              ))}
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold">Add-ons</p>
                  <p className="text-xs text-muted-foreground">Extra cheese, toppings, sides…</p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => addons.append({ name: '', price: 0, isAvailable: true })}><Plus /> Add add-on</Button>
              </div>
              {addons.fields.map((a, i) => (
                <div key={a.id} className="grid grid-cols-[1fr_7rem_auto] items-center gap-2">
                  <Input placeholder="Add-on name" aria-invalid={!!errors.addons?.[i]?.name} {...register(`addons.${i}.name`)} />
                  <Input type="number" step="0.01" min={0} placeholder="₹" {...register(`addons.${i}.price`)} />
                  <Button type="button" variant="ghost" size="icon-sm" onClick={() => addons.remove(i)} aria-label="Remove add-on"><X /></Button>
                </div>
              ))}
            </section>
          </div>
          <div className="flex justify-end gap-2 border-t bg-white p-4">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={isSubmitting}>{isSubmitting && <Spinner />} {editing ? 'Save changes' : 'Create item'}</Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}

export function MenuManager() {
  const { restaurantId } = useRestaurant();
  const [categoryId, setCategoryId] = useState('');
  const [search, setSearch] = useState('');
  const [availability, setAvailability] = useState('');
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  useHideReset(() => setDeleting(null));

  const { data: categories = [] } = useFetch(restaurantId ? `cats:${restaurantId}` : null, (signal) => api('/categories', { query: { restaurantId }, signal }));
  const { data: items, error, loading, refetch, setData } = useFetch(restaurantId ? `items:${restaurantId}:${categoryId}:${availability}` : null, (signal) =>
    api('/menu/items', { query: { restaurantId, categoryId, availability }, signal }),
  );

  const toggleAvailability = async (item) => {
    try {
      const updated = await api(`/menu/items/${item.id}/availability`, { method: 'PATCH', body: { isAvailable: !item.isAvailable } });
      setData((list) => list.map((x) => (x.id === item.id ? updated : x)));
      toast.success(`${item.name} is now ${updated.isAvailable ? 'available' : 'unavailable'}`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const q = search.trim().toLowerCase();
  const visible = (items || []).filter((i) => !q || i.name.toLowerCase().includes(q));

  return (
    <div>
      <PageHeader
        title="Menu items"
        description="Dishes, prices, customisation and availability."
        actions={<Button onClick={() => setEditing({})} disabled={!categories.length}><Plus /> New item</Button>}
      />
      {!categories.length && !loading && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Create a category first, then add items to it.</p>}
      <div className="mb-5 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search items" className="pl-9" />
        </div>
        <NativeSelect value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="sm:w-48">
          <option value="">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </NativeSelect>
        <NativeSelect value={availability} onChange={(e) => setAvailability(e.target.value)} className="sm:w-44">
          <option value="">Any availability</option>
          <option value="available">Available</option>
          <option value="unavailable">Unavailable</option>
        </NativeSelect>
      </div>

      {error && <ErrorState error={error} onRetry={refetch} />}
      {loading && !items && <RowsSkeleton />}
      {items && !visible.length && <EmptyState icon={UtensilsCrossed} title="No menu items found" />}

      <div className="overflow-hidden rounded-2xl border bg-card">
        <table className="w-full text-sm">
          <thead className="hidden bg-muted/60 text-left text-xs text-muted-foreground md:table-header-group">
            <tr><th className="px-4 py-3 font-medium">Item</th><th className="px-4 py-3 font-medium">Category</th><th className="px-4 py-3 font-medium">Price</th><th className="px-4 py-3 font-medium">Options</th><th className="px-4 py-3 font-medium">Available</th><th /></tr>
          </thead>
          <tbody className="divide-y">
            {visible.map((i) => (
              <tr key={i.id} className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 p-3 md:table-row md:p-0', !i.isAvailable && 'bg-muted/30')}>
                <td className="flex items-center gap-3 md:px-4 md:py-3">
                  <div className="relative size-12 shrink-0 overflow-hidden rounded-xl bg-muted"><SmartImage src={i.imageUrl} alt={i.name} sizes="48px" /></div>
                  <div>
                    <p className="flex items-center gap-1.5 font-semibold"><VegMark isVeg={i.isVeg} className="size-3.5" /> {i.name} {i.isBestseller && <Star className="size-3.5 fill-amber-400 text-amber-400" />}</p>
                    <p className="line-clamp-1 max-w-xs text-xs text-muted-foreground">{i.shortDescription}</p>
                  </div>
                </td>
                <td className="text-muted-foreground md:px-4">{i.category?.name}</td>
                <td className="md:px-4">
                  {i.discountedPrice !== null ? <><b>{money(i.discountedPrice)}</b> <span className="text-xs text-muted-foreground line-through">{money(i.price)}</span></> : <b>{money(i.price)}</b>}
                  {i.stockQuantity !== null && <span className="block text-xs text-muted-foreground">{i.stockQuantity} in stock</span>}
                </td>
                <td className="text-xs text-muted-foreground md:px-4">{i.customizationGroups.length} group(s) · {i.addons.length} add-on(s)</td>
                <td className="md:px-4"><Switch checked={i.isAvailable} onCheckedChange={() => toggleAvailability(i)} aria-label="Toggle availability" /></td>
                <td className="ml-auto md:px-4 md:text-right">
                  <Button variant="ghost" size="icon" onClick={() => setEditing(i)} aria-label="Edit"><Pencil /></Button>
                  <Button variant="ghost" size="icon" onClick={() => setDeleting(i)} aria-label="Delete"><Trash2 className="text-red-600" /></Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ItemEditor
        item={editing}
        categories={categories}
        restaurantId={restaurantId}
        onClose={() => setEditing(null)}
        onSaved={(saved) => setData((list = []) => (list.some((x) => x.id === saved.id) ? list.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...list]))}
      />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        destructive
        title={`Delete ${deleting?.name}?`}
        description="Past orders keep their own copy of the name and price."
        confirmLabel="Delete"
        onConfirm={async () => {
          try {
            await api(`/menu/items/${deleting.id}`, { method: 'DELETE' });
            setData((list) => list.filter((x) => x.id !== deleting.id));
            toast.success('Item deleted');
          } catch (err) {
            toast.error(err.message);
            throw err;
          }
        }}
      />
    </div>
  );
}
