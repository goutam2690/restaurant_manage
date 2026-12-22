'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Check, ChefHat, Clock, Flame, LogOut, Maximize, MessageSquareText, Volume2, VolumeX, Wifi, WifiOff } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { elapsed, minutesSince, timeOnly } from '@/lib/format';
import { playChime } from '@/lib/sound';
import { useBranch } from '@/hooks/use-branch';
import { useFetch } from '@/hooks/use-fetch';
import { useStaffSocket } from '@/hooks/use-socket';
import { useAuthStore } from '@/store/auth-store';
import { usePrefsStore } from '@/store/prefs-store';
import { useNow } from '@/components/manager/order-card';
import { Logo } from '@/components/common/logo';
import { ErrorState, PageLoader } from '@/components/common/states';
import { cn } from '@/lib/utils';

const KITCHEN_ORDER_STATUSES = ['ACCEPTED', 'PREPARING', 'READY'];

const column = (o) => {
  const tasks = o.items.map((i) => i.kitchenTask).filter(Boolean);
  if (tasks.length && tasks.every((t) => t.status === 'READY')) return 'READY';
  if (tasks.some((t) => t.status !== 'NEW')) return 'PREPARING';
  return 'NEW';
};

const COLUMNS = [
  { id: 'NEW', title: 'New tasks', accent: 'bg-orange-500' },
  { id: 'PREPARING', title: 'Preparing', accent: 'bg-violet-500' },
  { id: 'READY', title: 'Ready', accent: 'bg-emerald-500' },
];

function Ticket({ order, now, onUpdate, busy }) {
  const since = order.acceptedAt || order.placedAt;
  const mins = minutesSince(since, now);
  const target = Math.max(...order.items.map((i) => i.prepTimeMinutes || 15));
  const late = column(order) !== 'READY' && mins > target;

  return (
    <div className={cn('overflow-hidden rounded-2xl border bg-neutral-900 text-neutral-100', late ? 'border-red-500/70' : 'border-neutral-800')}>
      <div className={cn('flex items-center justify-between px-4 py-3', late ? 'bg-red-600/20' : 'bg-neutral-800/60')}>
        <div>
          <p className="text-2xl leading-none font-black">{order.table.tableNumber}</p>
          <p className="mt-1 text-xs text-neutral-400">{order.orderNumber} · {timeOnly(order.placedAt)}</p>
        </div>
        <div className={cn('flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-bold', late ? 'bg-red-600 text-white' : 'bg-neutral-700 text-neutral-200')}>
          {late ? <Flame className="size-4" /> : <Clock className="size-4" />} {elapsed(since, now)}
        </div>
      </div>
      <ul className="divide-y divide-neutral-800">
        {order.items.map((i) => {
          const t = i.kitchenTask;
          if (!t) return null;
          return (
            <li key={i.id} className={cn('flex items-start gap-3 px-4 py-3', t.status === 'READY' && 'opacity-50')}>
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-neutral-800 text-lg font-black">{i.quantity}</span>
              <div className="min-w-0 flex-1">
                <p className={cn('font-semibold', t.status === 'READY' && 'line-through')}>{i.itemName}</p>
                {i.addons.length > 0 && <p className="text-sm text-orange-300">{i.addons.map((a) => a.name).join(' · ')}</p>}
                {i.specialInstructions && <p className="text-sm font-medium text-amber-300">⚠ {i.specialInstructions}</p>}
                <p className="text-[11px] text-neutral-500">{i.prepTimeMinutes} min</p>
              </div>
              {t.status === 'NEW' && (
                <button type="button" disabled={busy} onClick={() => onUpdate(t.id, 'PREPARING')} className="rounded-lg bg-violet-600 px-3 py-2 text-xs font-bold hover:bg-violet-500 disabled:opacity-50">Start</button>
              )}
              {t.status === 'PREPARING' && (
                <button type="button" disabled={busy} onClick={() => onUpdate(t.id, 'READY')} className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold hover:bg-emerald-500 disabled:opacity-50"><Check className="size-3.5" /> Ready</button>
              )}
              {t.status === 'READY' && <Check className="size-5 text-emerald-400" />}
            </li>
          );
        })}
      </ul>
      {order.notes && <p className="flex gap-2 border-t border-neutral-800 bg-amber-500/10 px-4 py-2 text-sm text-amber-200"><MessageSquareText className="mt-0.5 size-4 shrink-0" /> {order.notes}</p>}
      {column(order) === 'NEW' && (
        <button type="button" disabled={busy} onClick={() => order.items.forEach((i) => i.kitchenTask?.status === 'NEW' && onUpdate(i.kitchenTask.id, 'PREPARING'))} className="w-full border-t border-neutral-800 py-2.5 text-sm font-bold text-violet-300 hover:bg-neutral-800">
          Start all items
        </button>
      )}
      {column(order) === 'PREPARING' && (
        <button type="button" disabled={busy} onClick={() => order.items.forEach((i) => i.kitchenTask && i.kitchenTask.status !== 'READY' && onUpdate(i.kitchenTask.id, 'READY'))} className="w-full border-t border-neutral-800 py-2.5 text-sm font-bold text-emerald-300 hover:bg-neutral-800">
          Mark all ready
        </button>
      )}
    </div>
  );
}

export function KitchenBoard() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const sound = usePrefsStore((s) => s.sound);
  const toggleSound = usePrefsStore((s) => s.toggleSound);
  const { branchId, branch } = useBranch();
  const now = useNow(15000);
  const [busy, setBusy] = useState(false);

  const { data: orders, error, loading, refetch, setData } = useFetch(branchId ? `kds:${branchId}` : null, (signal) => api('/kitchen/tasks', { query: { branchId }, signal }));

  const upsert = (o) => {
    if (o.branchId !== branchId) return;
    setData((list = []) => {
      const rest = list.filter((x) => x.id !== o.id);
      return KITCHEN_ORDER_STATUSES.includes(o.status) && o.acceptedAt ? [...rest, o].sort((a, b) => new Date(a.acceptedAt) - new Date(b.acceptedAt)) : rest;
    });
  };

  const connected = useStaffSocket(
    {
      kitchen_new_order: (o) => {
        if (o.branchId !== branchId) return;
        upsert(o);
        if (sound) playChime();
        toast(`New kitchen order · Table ${o.table.tableNumber}`, { description: `${o.items.length} item(s)` });
      },
      kitchen_order_updated: upsert,
      order_updated: (o) => o.acceptedAt && upsert(o),
    },
    { branchId },
  );

  const updateTask = async (taskId, status) => {
    setBusy(true);
    try {
      const order = await api(`/kitchen/tasks/${taskId}/status`, { method: 'PUT', body: { status } });
      upsert(order);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const grouped = Object.fromEntries(COLUMNS.map((c) => [c.id, (orders || []).filter((o) => column(o) === c.id)]));

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100">
      <header className="sticky top-0 z-10 flex h-16 items-center gap-3 border-b border-neutral-800 bg-neutral-950/90 px-4 backdrop-blur">
        {user?.role !== 'KITCHEN' && (
          <Link href="/manager/orders" className="rounded-lg p-2 text-neutral-400 hover:bg-neutral-800 hover:text-white" aria-label="Back to manager"><ArrowLeft className="size-5" /></Link>
        )}
        <Logo light subtitle="Kitchen display" />
        <span className="ml-2 hidden rounded-lg bg-neutral-800 px-2.5 py-1 text-sm text-neutral-300 sm:inline">{branch?.name}</span>
        <div className="ml-auto flex items-center gap-1">
          <span className={cn('mr-2 flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium', connected ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300')}>
            {connected ? <Wifi className="size-3.5" /> : <WifiOff className="size-3.5" />} {connected ? 'Live' : 'Offline'}
          </span>
          <span className="mr-2 hidden font-mono text-lg tabular-nums md:inline">{new Date(now).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
          <button type="button" onClick={() => { if (!sound) playChime(); toggleSound(); }} className="rounded-lg p-2 text-neutral-400 hover:bg-neutral-800 hover:text-white" aria-label="Toggle sound">{sound ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}</button>
          <button type="button" onClick={() => document.documentElement.requestFullscreen?.()} className="rounded-lg p-2 text-neutral-400 hover:bg-neutral-800 hover:text-white" aria-label="Fullscreen"><Maximize className="size-5" /></button>
          <button type="button" onClick={() => logout().then(() => router.replace('/kitchen/login'))} className="rounded-lg p-2 text-neutral-400 hover:bg-neutral-800 hover:text-white" aria-label="Sign out"><LogOut className="size-5" /></button>
        </div>
      </header>

      {error && <div className="p-6"><ErrorState error={error} onRetry={refetch} /></div>}
      {loading && !orders && <PageLoader label="Loading kitchen orders…" />}
      {orders && (
        <main className="grid gap-4 p-4 lg:grid-cols-3">
          {COLUMNS.map((c) => (
            <section key={c.id} className="min-h-[60vh] rounded-3xl bg-neutral-900/50 p-3">
              <h2 className="mb-3 flex items-center gap-2 px-1 text-sm font-bold tracking-wide text-neutral-300 uppercase">
                <span className={cn('size-2.5 rounded-full', c.accent)} /> {c.title}
                <span className="ml-auto rounded-full bg-neutral-800 px-2 py-0.5 text-xs">{grouped[c.id].length}</span>
              </h2>
              <div className="space-y-3">
                {grouped[c.id].map((o) => <Ticket key={o.id} order={o} now={now} onUpdate={updateTask} busy={busy} />)}
                {!grouped[c.id].length && (
                  <div className="flex flex-col items-center gap-2 py-16 text-neutral-600">
                    <ChefHat className="size-8" />
                    <p className="text-sm">{c.id === 'NEW' ? 'Waiting for accepted orders' : 'Nothing here'}</p>
                  </div>
                )}
              </div>
            </section>
          ))}
        </main>
      )}
    </div>
  );
}
