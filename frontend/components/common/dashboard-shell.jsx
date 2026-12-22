'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronsLeft, ChevronsRight, KeyRound, LogOut, Menu, Wifi, WifiOff } from 'lucide-react';
import { toast } from 'sonner';
import { useAuthStore } from '@/store/auth-store';
import { usePrefsStore } from '@/store/prefs-store';
import { useHideReset } from '@/hooks/use-hide-reset';
import { useStaffSocket } from '@/hooks/use-socket';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Logo } from '@/components/common/logo';
import { FormField } from '@/components/common/form-field';
import { cn } from '@/lib/utils';

function NavLinks({ nav, collapsed, onNavigate }) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-1">
      {nav.map((item) => {
        const active = item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            title={collapsed ? item.label : undefined}
            className={cn(
              'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
              active ? 'bg-primary text-white shadow-sm shadow-orange-900/30' : 'text-neutral-400 hover:bg-sidebar-accent hover:text-white',
              collapsed && 'justify-center px-0',
            )}
          >
            <Icon className="size-[18px] shrink-0" />
            {!collapsed && <span className="truncate">{item.label}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

function ChangePasswordDialog({ open, onOpenChange }) {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '' });
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api('/auth/change-password', { method: 'POST', body: form });
      toast.success('Password changed');
      setForm({ currentPassword: '', newPassword: '' });
      onOpenChange(false);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader><DialogTitle>Change password</DialogTitle></DialogHeader>
          <FormField label="Current password"><Input type="password" required value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} /></FormField>
          <FormField label="New password" hint="At least 8 characters with a letter and a number">
            <Input type="password" required minLength={8} value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} />
          </FormField>
          <DialogFooter><Button type="submit" disabled={busy}>Update password</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Shared admin / manager layout: collapsible sidebar, mobile drawer, top bar with
 * live-connection indicator, notifications and profile menu.
 */
export function DashboardShell({ nav, portalLabel, loginPath, topbar, branchId, children }) {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const collapsed = usePrefsStore((s) => s.sidebarCollapsed);
  const toggleSidebar = usePrefsStore((s) => s.toggleSidebar);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  useHideReset(() => {
    setMobileOpen(false);
    setPwOpen(false);
  });
  const connected = useStaffSocket({}, { branchId });

  const signOut = async () => {
    await logout();
    router.replace(loginPath);
  };

  return (
    <div className="min-h-screen bg-background">
      <aside className={cn('fixed inset-y-0 left-0 z-30 hidden flex-col bg-sidebar p-3 transition-[width] duration-200 lg:flex', collapsed ? 'w-[76px]' : 'w-64')}>
        <div className={cn('mb-6 flex h-12 items-center px-1', collapsed && 'justify-center')}>
          {collapsed ? <Logo light className="[&>div:last-child]:hidden" /> : <Logo light subtitle={portalLabel} />}
        </div>
        <div className="flex-1 overflow-y-auto no-scrollbar">
          <NavLinks nav={nav} collapsed={collapsed} />
        </div>
        <button onClick={toggleSidebar} className="mt-3 flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs text-neutral-500 hover:bg-sidebar-accent hover:text-white">
          {collapsed ? <ChevronsRight className="size-4" /> : <><ChevronsLeft className="size-4" /> Collapse</>}
        </button>
      </aside>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-72 border-0 bg-sidebar p-3">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <div className="mb-6 px-1 pt-1"><Logo light subtitle={portalLabel} /></div>
          <NavLinks nav={nav} onNavigate={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className={cn('transition-[padding] duration-200', collapsed ? 'lg:pl-[76px]' : 'lg:pl-64')}>
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur sm:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <Menu />
          </Button>
          <div className="flex min-w-0 flex-1 items-center gap-3">{topbar}</div>
          <span
            className={cn('hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium sm:inline-flex', connected ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700')}
            title={connected ? 'Real-time updates connected' : 'Real-time updates disconnected'}
          >
            {connected ? <Wifi className="size-3.5" /> : <WifiOff className="size-3.5" />}
            {connected ? 'Live' : 'Offline'}
          </span>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" className="h-10 gap-2 px-1.5" />}>
              <span className="flex size-8 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-white">
                {user?.name?.[0]?.toUpperCase()}
              </span>
              <span className="hidden text-left leading-tight md:block">
                <span className="block text-sm font-medium">{user?.name}</span>
                <span className="block text-[11px] text-muted-foreground capitalize">{user?.role?.toLowerCase()}{user?.branch ? ` · ${user.branch.name}` : ''}</span>
              </span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel>{user?.email}</DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setPwOpen(true)}><KeyRound /> Change password</DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={signOut}><LogOut /> Sign out</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>
        <main className="mx-auto w-full max-w-[1600px] p-4 sm:p-6">{children}</main>
      </div>
      <ChangePasswordDialog open={pwOpen} onOpenChange={setPwOpen} />
    </div>
  );
}
