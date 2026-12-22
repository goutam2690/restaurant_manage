'use client';

import { useRouter } from 'next/navigation';
import { BellRing, ChefHat, ClipboardList, LayoutDashboard, Store, Table2 } from 'lucide-react';
import { toast } from 'sonner';
import { playChime } from '@/lib/sound';
import { SERVICE_LABEL } from '@/lib/constants';
import { useBranch } from '@/hooks/use-branch';
import { useStaffSocket } from '@/hooks/use-socket';
import { usePrefsStore } from '@/store/prefs-store';
import { AuthGuard } from '@/components/common/auth-guard';
import { DashboardShell } from '@/components/common/dashboard-shell';
import { NotificationsBell } from '@/components/common/notifications-bell';
import { NativeSelect } from '@/components/common/form-field';

const NAV = [
  { href: '/manager', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { href: '/manager/orders', label: 'Live orders', icon: ClipboardList },
  { href: '/manager/tables', label: 'Tables', icon: Table2 },
  { href: '/manager/service-requests', label: 'Service requests', icon: BellRing },
  { href: '/kitchen', label: 'Kitchen display', icon: ChefHat },
];

function Inner({ children }) {
  const router = useRouter();
  const { branchId, branch, branches, isAdmin, setBranchId } = useBranch();
  const sound = usePrefsStore((s) => s.sound);
  const mine = (b) => !branchId || b === branchId;

  // App-wide live alerts for the manager, whichever page is open.
  useStaffSocket(
    {
      new_order: (o) => {
        if (!mine(o.branchId)) return;
        if (sound) playChime();
        toast(`New order · Table ${o.table.tableNumber}`, {
          description: `${o.orderNumber} · ${o.items.length} item(s)`,
          action: { label: 'View', onClick: () => router.push('/manager/orders') },
          duration: 8000,
        });
      },
      service_request_created: (r) => {
        if (!mine(r.branchId)) return;
        if (sound) playChime();
        toast(`Table ${r.table.tableNumber}: ${SERVICE_LABEL[r.type]}`, {
          action: { label: 'Open', onClick: () => router.push('/manager/service-requests') },
          duration: 8000,
        });
      },
      kitchen_all_ready: ({ order }) => {
        if (!mine(order.branchId)) return;
        if (sound) playChime();
        toast.success(`Kitchen finished ${order.orderNumber} · Table ${order.table.tableNumber}`, { description: 'Mark it ready to serve.' });
      },
    },
    { branchId },
  );

  return (
    <DashboardShell
      nav={NAV}
      portalLabel="Manager"
      loginPath="/manager/login"
      branchId={branchId}
      topbar={
        <>
          <Store className="hidden size-4 text-muted-foreground sm:block" />
          {isAdmin && branches.length > 1 ? (
            <NativeSelect value={branchId ?? ''} onChange={(e) => setBranchId(Number(e.target.value))} className="w-auto max-w-56">
              {branches.map((b) => <option key={b.id} value={b.id}>{b.restaurant?.name} · {b.name}</option>)}
            </NativeSelect>
          ) : (
            <span className="truncate text-sm font-semibold">{branch?.name || 'Branch'}</span>
          )}
          <div className="ml-auto"><NotificationsBell branchId={branchId} /></div>
        </>
      }
    >
      {branchId ? children : <p className="p-6 text-sm text-muted-foreground">Create a branch first to use the manager dashboard.</p>}
    </DashboardShell>
  );
}

export function ManagerShell({ children }) {
  return (
    <AuthGuard roles={['MANAGER', 'ADMIN']} loginPath="/manager/login">
      <Inner>{children}</Inner>
    </AuthGuard>
  );
}
