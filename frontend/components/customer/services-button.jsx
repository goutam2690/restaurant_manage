'use client';

import { useState } from 'react';
import { BellRing, CheckCircle2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { elapsed } from '@/lib/format';
import { SERVICE_STATUS, SERVICE_TYPES } from '@/lib/constants';
import { useFetch } from '@/hooks/use-fetch';
import { useCustomerSocket } from '@/hooks/use-socket';
import { useHideReset } from '@/hooks/use-hide-reset';
import { useTableStore } from '@/store/table-store';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { StatusBadge } from '@/components/common/status-badge';
import { cn } from '@/lib/utils';

/** Floating "Services" button: call waiter, water, bill… delivered live to the manager. */
export function ServicesButton({ raised }) {
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(null);
  const table = useTableStore((s) => s.table);
  useHideReset(() => setOpen(false));
  const { data: requests = [], setData } = useFetch(open ? 'my-requests' : null, (signal) => api('/service-requests/my', { auth: 'customer', signal }));

  useCustomerSocket({
    service_request_updated: (r) => {
      setData((list = []) => list.map((x) => (x.id === r.id ? r : x)));
      if (r.status === 'ACCEPTED') toast.success(`${r.label}: staff is on the way`);
      if (r.status === 'COMPLETED') toast.success(`${r.label}: done`);
    },
  });

  const send = async (type) => {
    setSending(type);
    try {
      const r = await api('/service-requests', { method: 'POST', body: { type }, auth: 'customer' });
      setData((list = []) => [r, ...list.filter((x) => x.id !== r.id)]);
      toast.success(`Request sent to the staff · Table ${table?.tableNumber}`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSending(null);
    }
  };

  const open_ = requests.filter((r) => r.status !== 'COMPLETED');

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          'fixed right-4 z-30 flex items-center gap-2 rounded-full bg-secondary px-4 py-3 text-sm font-semibold text-white shadow-xl transition hover:bg-neutral-800 active:scale-95',
          raised ? 'bottom-24 sm:bottom-28' : 'bottom-5',
        )}
        aria-label="Restaurant services"
      >
        <BellRing className="size-4" /> Services
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="mx-auto w-full max-w-lg rounded-t-3xl border-0 p-5">
          <SheetHeader className="p-0">
            <SheetTitle className="text-lg">How can we help?</SheetTitle>
            <SheetDescription>Your request goes straight to the staff for Table {table?.tableNumber}.</SheetDescription>
          </SheetHeader>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {SERVICE_TYPES.map((s) => {
              const pending = open_.find((r) => r.type === s.type);
              return (
                <button
                  key={s.type}
                  type="button"
                  disabled={!!sending}
                  onClick={() => send(s.type)}
                  className={cn('flex flex-col items-center gap-2 rounded-2xl border bg-white p-4 text-center transition hover:border-primary/40 hover:bg-accent/50 active:scale-95', pending && 'border-primary/40 bg-accent/60')}
                >
                  <span className="text-2xl">{sending === s.type ? <Loader2 className="size-7 animate-spin text-primary" /> : s.emoji}</span>
                  <span className="text-sm font-medium">{s.label}</span>
                  {pending && <span className="text-[10px] font-semibold text-primary uppercase">{SERVICE_STATUS[pending.status].label}</span>}
                </button>
              );
            })}
          </div>
          {requests.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Your requests</p>
              {requests.slice(0, 5).map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded-xl bg-muted/50 px-3 py-2 text-sm">
                  <span className="flex items-center gap-2">
                    {r.status === 'COMPLETED' && <CheckCircle2 className="size-4 text-emerald-600" />}
                    {r.label} <span className="text-xs text-muted-foreground">· {elapsed(r.createdAt)}</span>
                  </span>
                  <StatusBadge map={SERVICE_STATUS} value={r.status} />
                </div>
              ))}
            </div>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
