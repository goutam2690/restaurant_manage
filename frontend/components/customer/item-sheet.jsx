'use client';

import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { money } from '@/lib/format';
import { useCartStore } from '@/store/cart-store';
import { useHideReset } from '@/hooks/use-hide-reset';
import { Sheet, SheetContent, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { VegMark } from '@/components/common/veg-mark';
import { SmartImage } from '@/components/common/smart-image';
import { QuantityStepper } from '@/components/customer/quantity-stepper';
import { basePrice, defaultSelections, describeSelections } from '@/components/customer/pricing';
import { cn } from '@/lib/utils';

function ItemSheetBody({ item, restaurantId, onDone }) {
  const addItem = useCartStore((s) => s.addItem);
  const [selected, setSelected] = useState(() => defaultSelections(item));
  const [addonIds, setAddonIds] = useState([]);
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');

  const { labels, unitPrice } = useMemo(() => describeSelections(item, selected, addonIds), [item, selected, addonIds]);
  const missing = (item.customizationGroups || []).filter((g) => g.isRequired && !(selected[g.id]?.length));

  const toggle = (group, optionId) => {
    setSelected((s) => {
      const cur = s[group.id] || [];
      if (group.selectionType === 'SINGLE') return { ...s, [group.id]: cur.includes(optionId) && !group.isRequired ? [] : [optionId] };
      if (cur.includes(optionId)) return { ...s, [group.id]: cur.filter((x) => x !== optionId) };
      if (group.maxSelect && cur.length >= group.maxSelect) {
        toast.info(`You can choose up to ${group.maxSelect}`);
        return s;
      }
      return { ...s, [group.id]: [...cur, optionId] };
    });
  };

  const add = () => {
    if (missing.length) return toast.error(`Please choose ${missing[0].name}`);
    addItem(restaurantId, {
      menuItemId: item.id,
      name: item.name,
      imageUrl: item.imageUrl,
      isVeg: item.isVeg,
      quantity: qty,
      optionIds: Object.values(selected).flat(),
      addonIds,
      selections: labels,
      unitPrice,
      specialInstructions: note.trim(),
    });
    toast.success(`${qty} × ${item.name} added to cart`);
    onDone();
  };

  return (
    <>
      <div className="flex-1 overflow-y-auto">
        <div className="relative aspect-[16/10] w-full overflow-hidden bg-muted sm:rounded-t-3xl">
          <SmartImage src={item.imageUrl} alt={item.name} sizes="(max-width: 640px) 100vw, 512px" priority />
        </div>
        <div className="space-y-5 p-5">
          <div>
            <div className="flex items-center gap-2"><VegMark isVeg={item.isVeg} /><span className="text-xs text-muted-foreground">{item.prepTimeMinutes} min prep</span></div>
            <SheetTitle className="mt-2 text-xl font-bold">{item.name}</SheetTitle>
            <p className="mt-1 text-lg font-semibold">
              {money(basePrice(item))}
              {item.discountedPrice !== null && item.discountedPrice !== undefined && <span className="ml-2 text-sm font-normal text-muted-foreground line-through">{money(item.price)}</span>}
            </p>
            <SheetDescription className="mt-2 text-sm leading-relaxed">{item.description || item.shortDescription}</SheetDescription>
          </div>

          {(item.customizationGroups || []).map((g) => (
            <fieldset key={g.id} className="rounded-2xl border bg-muted/30 p-4">
              <legend className="sr-only">{g.name}</legend>
              <div className="mb-3 flex items-center justify-between">
                <p className="font-semibold">{g.name}</p>
                <span className={cn('rounded-md px-2 py-0.5 text-[11px] font-medium', g.isRequired ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground')}>
                  {g.isRequired ? 'Required' : g.selectionType === 'MULTIPLE' && g.maxSelect ? `Up to ${g.maxSelect}` : 'Optional'}
                </span>
              </div>
              <div className="space-y-1">
                {g.options.map((o) => {
                  const checked = selected[g.id]?.includes(o.id);
                  return (
                    <label key={o.id} className={cn('flex cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 transition', checked ? 'bg-white shadow-sm ring-1 ring-primary/30' : 'hover:bg-white/70')}>
                      <span className="flex items-center gap-3">
                        <input
                          type={g.selectionType === 'SINGLE' ? 'radio' : 'checkbox'}
                          name={`group-${g.id}`}
                          checked={!!checked}
                          onChange={() => toggle(g, o.id)}
                          className="size-4 accent-[#EA580C]"
                        />
                        <span className="text-sm">{o.name}</span>
                      </span>
                      <span className="text-sm text-muted-foreground">{Number(o.priceDelta) ? `+ ${money(o.priceDelta)}` : 'Free'}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}

          {item.addons?.length > 0 && (
            <fieldset className="rounded-2xl border bg-muted/30 p-4">
              <p className="mb-3 font-semibold">Add-ons</p>
              <div className="space-y-1">
                {item.addons.map((a) => {
                  const checked = addonIds.includes(a.id);
                  return (
                    <label key={a.id} className={cn('flex cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 transition', checked ? 'bg-white shadow-sm ring-1 ring-primary/30' : 'hover:bg-white/70')}>
                      <span className="flex items-center gap-3">
                        <input type="checkbox" checked={checked} onChange={() => setAddonIds((ids) => (checked ? ids.filter((x) => x !== a.id) : [...ids, a.id]))} className="size-4 accent-[#EA580C]" />
                        <span className="text-sm">{a.name}</span>
                      </span>
                      <span className="text-sm text-muted-foreground">+ {money(a.price)}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}

          <div>
            <p className="mb-2 font-semibold">Special instructions</p>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="E.g. less spicy, no onions…" />
          </div>
        </div>
      </div>
      <div className="safe-bottom flex items-center gap-3 border-t bg-white p-4">
        <QuantityStepper value={qty} onChange={setQty} min={1} size="lg" />
        <Button size="lg" className="flex-1 justify-between text-base" onClick={add} disabled={!item.isAvailable}>
          <span>{item.isAvailable ? 'Add to cart' : 'Unavailable'}</span>
          <span>{money(unitPrice * qty)}</span>
        </Button>
      </div>
    </>
  );
}

/** Bottom sheet for item details & customisation; the price updates live as options change. */
export function ItemSheet({ item, restaurantId, onClose }) {
  useHideReset(onClose);
  return (
    <Sheet open={!!item} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="bottom" showCloseButton className="mx-auto flex max-h-[92vh] w-full max-w-lg flex-col gap-0 overflow-hidden rounded-t-3xl border-0 p-0">
        {item && <ItemSheetBody key={item.id} item={item} restaurantId={restaurantId} onDone={onClose} />}
      </SheetContent>
    </Sheet>
  );
}
