'use client';

import { BadgePercent, BarChart3, ChefHat, ClipboardList, CreditCard, LayoutDashboard, ScrollText, Store, Table2, Tags, Users, UtensilsCrossed } from 'lucide-react';
import { useRestaurant } from '@/hooks/use-restaurant';
import { AuthGuard } from '@/components/common/auth-guard';
import { DashboardShell } from '@/components/common/dashboard-shell';
import { NotificationsBell } from '@/components/common/notifications-bell';
import { NativeSelect } from '@/components/common/form-field';

const NAV = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { href: '/admin/orders', label: 'Orders', icon: ClipboardList },
  { href: '/admin/tables', label: 'Tables & QR', icon: Table2 },
  { href: '/admin/menu', label: 'Menu items', icon: UtensilsCrossed },
  { href: '/admin/categories', label: 'Categories', icon: Tags },
  { href: '/admin/staff', label: 'Managers & staff', icon: Users },
  { href: '/admin/payments', label: 'Payments', icon: CreditCard },
  { href: '/admin/reports', label: 'Reports', icon: BarChart3 },
  { href: '/admin/promotions', label: 'Promotions', icon: BadgePercent },
  { href: '/admin/restaurant', label: 'Restaurant & branches', icon: Store },
  { href: '/admin/audit-logs', label: 'Audit log', icon: ScrollText },
  { href: '/manager/orders', label: 'Manager view', icon: ChefHat },
];

function Topbar() {
  const { restaurants, restaurantId, restaurant, setRestaurantId } = useRestaurant();
  return (
    <>
      {restaurants.length > 1 ? (
        <NativeSelect value={restaurantId ?? ''} onChange={(e) => setRestaurantId(Number(e.target.value))} className="w-auto max-w-60">
          {restaurants.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </NativeSelect>
      ) : (
        <span className="truncate text-sm font-semibold">{restaurant?.name || 'DineFlow'}</span>
      )}
      <div className="ml-auto"><NotificationsBell /></div>
    </>
  );
}

export function AdminShell({ children }) {
  return (
    <AuthGuard roles={['ADMIN']} loginPath="/admin/login">
      <DashboardShell nav={NAV} portalLabel="Admin" loginPath="/admin/login" topbar={<Topbar />}>
        {children}
      </DashboardShell>
    </AuthGuard>
  );
}
