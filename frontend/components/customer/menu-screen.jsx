'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Clock, Leaf, Search, Sparkles, Star, Tag, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import { useFetch } from '@/hooks/use-fetch';
import { useTableStore } from '@/store/table-store';
import { useCartStore } from '@/store/cart-store';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState, EmptyState } from '@/components/common/states';
import { SmartImage } from '@/components/common/smart-image';
import { CustomerHeader } from '@/components/customer/customer-header';
import { MenuItemCard } from '@/components/customer/menu-item-card';
import { ItemSheet } from '@/components/customer/item-sheet';
import { CartBar } from '@/components/customer/cart-bar';
import { ServicesButton } from '@/components/customer/services-button';
import { ScanPrompt, SessionEnded } from '@/components/customer/session-screens';
import { useTableSession } from '@/components/customer/use-table-session';
import { basePrice, hasChoices } from '@/components/customer/pricing';
import { cn } from '@/lib/utils';

function MenuSkeleton() {
  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4">
      <Skeleton className="h-44 rounded-3xl" />
      <div className="flex gap-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-9 w-24 rounded-full" />)}</div>
      <div className="grid gap-4 md:grid-cols-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-36 rounded-2xl" />)}</div>
    </div>
  );
}

export function MenuScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const qr = params.get('table');
  const session = useTableSession(qr);
  const table = useTableStore((s) => s.table);
  const cartItems = useCartStore((s) => s.items);
  const addItem = useCartStore((s) => s.addItem);
  const setQuantity = useCartStore((s) => s.setQuantity);

  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [vegOnly, setVegOnly] = useState(false);
  const [bestOnly, setBestOnly] = useState(false);
  const [selected, setSelected] = useState(null);
  const searchRef = useRef(null);

  // Remove the QR token from the address bar once the session is established.
  useEffect(() => {
    if (qr && session.status === 'ready') router.replace('/menu', { scroll: false });
  }, [qr, session.status, router]);

  const ready = session.status === 'ready';
  const { data, error, loading, refetch } = useFetch(ready ? `menu:${table?.id}` : null, (signal) => api('/menu', { auth: 'customer', signal }));

  const items = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    return data.items.filter(
      (i) =>
        (category === 'all' || i.categoryId === category) &&
        (!vegOnly || i.isVeg) &&
        (!bestOnly || i.isBestseller || i.isRecommended) &&
        (!q || i.name.toLowerCase().includes(q) || i.shortDescription?.toLowerCase().includes(q)),
    );
  }, [data, category, query, vegOnly, bestOnly]);

  const grouped = useMemo(() => {
    if (!data) return [];
    return data.categories.map((c) => ({ ...c, items: items.filter((i) => i.categoryId === c.id) })).filter((c) => c.items.length);
  }, [data, items]);

  if (session.status === 'loading') return <MenuSkeleton />;
  if (session.status === 'error') {
    return <ScanPrompt title="We couldn't open this table" message={session.error?.message} showOrders />;
  }
  if (session.status === 'none') return <ScanPrompt />;
  if (session.status === 'ended') return <SessionEnded />;

  const restaurant = data?.restaurant;
  const settings = data?.settings;

  const qtyFor = (itemId) => cartItems.filter((l) => l.menuItemId === itemId).reduce((n, l) => n + l.quantity, 0);
  const simpleLineFor = (item) => (hasChoices(item) ? null : cartItems.find((l) => l.menuItemId === item.id && !l.specialInstructions));

  const quickAdd = (item) => {
    addItem(restaurant.id, {
      menuItemId: item.id, name: item.name, imageUrl: item.imageUrl, isVeg: item.isVeg, quantity: 1,
      optionIds: [], addonIds: [], selections: [], unitPrice: basePrice(item), specialInstructions: '',
    });
    toast.success(`${item.name} added`, { duration: 1500 });
  };

  const renderCard = (item) => (
    <MenuItemCard
      key={item.id}
      item={item}
      inCart={qtyFor(item.id)}
      simpleLine={simpleLineFor(item)}
      onOpen={setSelected}
      onQuickAdd={quickAdd}
      onSetQty={setQuantity}
    />
  );

  return (
    <div className="pb-32">
      <CustomerHeader
        right={
          <button
            type="button"
            onClick={() => {
              setSearchOpen((o) => !o);
              setTimeout(() => searchRef.current?.focus(), 50);
            }}
            className="flex size-9 items-center justify-center rounded-full hover:bg-muted"
            aria-label="Search menu"
          >
            <Search className="size-5" />
          </button>
        }
      />

      {loading && !data && <MenuSkeleton />}
      {error && <div className="p-4"><ErrorState error={error} onRetry={refetch} /></div>}

      {data && (
        <>
          <section className="mx-auto max-w-5xl px-4 pt-4">
            <div className="relative overflow-hidden rounded-3xl bg-secondary text-white">
              {restaurant.bannerUrl && (
                <div className="absolute inset-0">
                  <SmartImage src={restaurant.bannerUrl} alt="" sizes="(max-width: 1024px) 100vw, 1024px" priority className="opacity-60" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-black/10" />
              <div className="relative flex min-h-48 flex-col justify-end p-5 sm:min-h-60 sm:p-8">
                <p className="text-sm font-medium text-orange-200">Welcome to {restaurant.name}</p>
                <h1 className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">Table {table?.tableNumber}</h1>
                <p className="mt-1.5 max-w-md text-sm text-neutral-200">{settings?.welcomeMessage || restaurant.description || 'Explore our menu and order your favourites.'}</p>
              </div>
            </div>
            {(settings?.offerText || data.offers?.length > 0) && (
              <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
                {settings?.offerText && (
                  <div className="flex shrink-0 items-center gap-2 rounded-2xl border border-dashed border-primary/40 bg-accent px-3 py-2 text-sm font-medium text-accent-foreground">
                    <Tag className="size-4 text-primary" /> {settings.offerText}
                  </div>
                )}
                {data.offers?.map((o) => (
                  <div key={o.id} className="flex shrink-0 items-center gap-2 rounded-2xl border border-dashed border-primary/40 bg-accent px-3 py-2 text-sm font-medium text-accent-foreground">
                    <Sparkles className="size-4 text-primary" /> {o.name} · {o.discountType === 'PERCENT' ? `${Number(o.value)}% off` : `${money(o.value)} off`}
                    {Number(o.minOrderAmount) > 0 && ` above ${money(o.minOrderAmount)}`}
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="sticky top-14 z-20 mt-4 border-b bg-background/95 backdrop-blur-md">
            <div className="mx-auto max-w-5xl px-4">
              {searchOpen && (
                <div className="relative pt-3">
                  <Search className="absolute top-1/2 left-3 mt-1.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search dishes…" className="h-11 rounded-xl pl-9" />
                  {query && (
                    <button type="button" onClick={() => setQuery('')} className="absolute top-1/2 right-3 mt-1.5 -translate-y-1/2" aria-label="Clear search">
                      <X className="size-4 text-muted-foreground" />
                    </button>
                  )}
                </div>
              )}
              <div className="no-scrollbar flex gap-2 overflow-x-auto py-3">
                {[{ id: 'all', name: 'All' }, ...data.categories].map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setCategory(c.id);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={cn(
                      'flex shrink-0 items-center gap-2 rounded-full border py-1.5 pr-4 pl-1.5 text-sm font-semibold transition',
                      c.id === 'all' && 'pl-4',
                      category === c.id ? 'border-primary bg-primary text-white shadow-sm shadow-orange-600/30' : 'bg-white hover:border-primary/40',
                    )}
                  >
                    {c.imageUrl && (
                      <span className="relative size-7 overflow-hidden rounded-full bg-muted">
                        <SmartImage src={c.imageUrl} alt="" sizes="28px" />
                      </span>
                    )}
                    {c.name}
                  </button>
                ))}
              </div>
              <div className="flex gap-2 pb-3">
                <button type="button" onClick={() => setVegOnly((v) => !v)} className={cn('flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold', vegOnly ? 'border-green-600 bg-green-50 text-green-700' : 'bg-white')}>
                  <Leaf className="size-3.5" /> Veg only
                </button>
                <button type="button" onClick={() => setBestOnly((v) => !v)} className={cn('flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold', bestOnly ? 'border-amber-500 bg-amber-50 text-amber-800' : 'bg-white')}>
                  <Star className="size-3.5" /> Bestsellers
                </button>
                {data.restaurant && (
                  <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground"><Clock className="size-3.5" /> Fresh, made to order</span>
                )}
              </div>
            </div>
          </div>

          <main className="mx-auto max-w-5xl px-4 pt-5">
            {items.length === 0 ? (
              <EmptyState icon={Search} title="No dishes found" description="Try a different search or category." />
            ) : category === 'all' && !query ? (
              <div className="space-y-8">
                {grouped.map((c) => (
                  <section key={c.id}>
                    <h2 className="mb-3 text-lg font-bold">{c.name} <span className="text-sm font-normal text-muted-foreground">({c.items.length})</span></h2>
                    <div className="grid gap-x-4 gap-y-6 md:grid-cols-2">{c.items.map(renderCard)}</div>
                  </section>
                ))}
              </div>
            ) : (
              <div className="grid gap-x-4 gap-y-6 md:grid-cols-2">{items.map(renderCard)}</div>
            )}
          </main>

          <ItemSheet item={selected} restaurantId={restaurant.id} onClose={() => setSelected(null)} />
          <CartBar />
          <ServicesButton raised={cartItems.length > 0} />
        </>
      )}
    </div>
  );
}
