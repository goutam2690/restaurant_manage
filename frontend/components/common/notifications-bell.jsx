'use client';

import { useState } from 'react';
import { Bell, BellRing, CheckCheck, Volume2, VolumeX } from 'lucide-react';
import { api } from '@/lib/api';
import { elapsed } from '@/lib/format';
import { playChime } from '@/lib/sound';
import { useFetch } from '@/hooks/use-fetch';
import { useStaffSocket } from '@/hooks/use-socket';
import { useHideReset } from '@/hooks/use-hide-reset';
import { usePrefsStore } from '@/store/prefs-store';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export function NotificationsBell({ branchId }) {
  const [open, setOpen] = useState(false);
  const sound = usePrefsStore((s) => s.sound);
  const toggleSound = usePrefsStore((s) => s.toggleSound);
  useHideReset(() => setOpen(false));

  const { data, setData, refetch } = useFetch(`notifications:${branchId ?? 'all'}`, (signal) =>
    api('/notifications', { query: { branchId }, signal }),
  );

  useStaffSocket(
    {
      notification: (n) => {
        if (branchId && n.branchId !== branchId) return;
        setData((d) => ({ items: [n, ...(d?.items || [])].slice(0, 30), unread: (d?.unread || 0) + 1 }));
      },
    },
    { branchId },
  );

  const markAll = async () => {
    await api('/notifications/read', { method: 'POST', query: { branchId }, body: {} });
    refetch();
  };

  const unread = data?.unread || 0;
  return (
    <div className="flex items-center gap-1">
      <Button variant="ghost" size="icon" onClick={() => { if (!sound) playChime(); toggleSound(); }} title={sound ? 'Mute notification sound' : 'Enable notification sound'}>
        {sound ? <Volume2 /> : <VolumeX />}
      </Button>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger render={<Button variant="ghost" size="icon" className="relative" aria-label="Notifications" />}>
          {unread ? <BellRing className="text-primary" /> : <Bell />}
          {unread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-white">
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </PopoverTrigger>
        <PopoverContent align="end" className="w-80 p-0">
          <div className="flex items-center justify-between border-b px-3 py-2">
            <p className="text-sm font-semibold">Notifications</p>
            <Button variant="ghost" size="xs" onClick={markAll} disabled={!unread}>
              <CheckCheck /> Mark all read
            </Button>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {!data?.items?.length && <p className="px-3 py-8 text-center text-sm text-muted-foreground">You&apos;re all caught up.</p>}
            {data?.items?.map((n) => (
              <div key={n.id} className={cn('border-b px-3 py-2.5 last:border-0', !n.isRead && 'bg-accent/60')}>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium">{n.title}</p>
                  <span className="shrink-0 text-[11px] text-muted-foreground">{elapsed(n.createdAt)}</span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">{n.message}</p>
              </div>
            ))}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
