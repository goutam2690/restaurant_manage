'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Activity, KeyRound, MoreVertical, Pencil, Plus, Power, Users } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { dateTime, money, titleCase } from '@/lib/format';
import { ORDER_STATUS } from '@/lib/constants';
import { useFetch } from '@/hooks/use-fetch';
import { useHideReset } from '@/hooks/use-hide-reset';
import { useAuthStore } from '@/store/auth-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { PageHeader } from '@/components/common/page-header';
import { FormField, NativeSelect } from '@/components/common/form-field';
import { StatusBadge } from '@/components/common/status-badge';
import { EmptyState, ErrorState, PageLoader, RowsSkeleton, Spinner } from '@/components/common/states';
import { useBranches } from '@/components/admin/branch-filter';
import { cn } from '@/lib/utils';

const password = z.string().min(8, 'At least 8 characters').regex(/[A-Za-z]/, 'Include a letter').regex(/\d/, 'Include a number');
const baseSchema = {
  name: z.string().trim().min(2, 'Required').max(80),
  email: z.string().trim().email('Enter a valid email'),
  phone: z.string().trim().max(30).optional(),
  role: z.enum(['MANAGER', 'KITCHEN', 'ADMIN']),
  branchId: z.union([z.literal(''), z.coerce.number().int().positive()]).optional(),
};
const createSchema = z.object({ ...baseSchema, password }).refine((d) => d.role === 'ADMIN' || d.branchId, { message: 'Assign a branch', path: ['branchId'] });
const editSchema = z.object(baseSchema).refine((d) => d.role === 'ADMIN' || d.branchId, { message: 'Assign a branch', path: ['branchId'] });

const ROLE_STYLE = { ADMIN: 'bg-neutral-900 text-white border-neutral-900', MANAGER: 'bg-orange-100 text-orange-800 border-orange-200', KITCHEN: 'bg-violet-100 text-violet-800 border-violet-200' };

function UserDialog({ user, onClose, onSaved }) {
  const { data: branches = [] } = useBranches();
  const editing = !!user?.id;
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(editing ? editSchema : createSchema),
    values: { name: user?.name || '', email: user?.email || '', phone: user?.phone || '', role: user?.role || 'MANAGER', branchId: user?.branchId || '', password: '' },
  });
  const role = watch('role');
  const onSubmit = async (v) => {
    const body = { ...v, branchId: v.role === 'ADMIN' || v.branchId === '' ? null : v.branchId };
    if (editing) delete body.password;
    try {
      await api(editing ? `/users/${user.id}` : '/users', { method: editing ? 'PUT' : 'POST', body });
      toast.success(editing ? 'Account updated' : 'Account created');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err.message);
    }
  };
  return (
    <Dialog open={!!user} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${user.name}` : 'New staff account'}</DialogTitle>
            <DialogDescription>Managers and kitchen staff only see their assigned branch.</DialogDescription>
          </DialogHeader>
          <FormField label="Full name" error={errors.name?.message}><Input {...register('name')} /></FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Email" error={errors.email?.message}><Input type="email" {...register('email')} /></FormField>
            <FormField label="Phone"><Input type="tel" {...register('phone')} /></FormField>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Role">
              <NativeSelect {...register('role')}>
                <option value="MANAGER">Manager</option>
                <option value="KITCHEN">Kitchen staff</option>
                <option value="ADMIN">Admin</option>
              </NativeSelect>
            </FormField>
            <FormField label="Branch" error={errors.branchId?.message}>
              <NativeSelect disabled={role === 'ADMIN'} {...register('branchId')}>
                <option value="">{role === 'ADMIN' ? 'All branches' : 'Select branch'}</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.restaurant?.name} · {b.name}</option>)}
              </NativeSelect>
            </FormField>
          </div>
          {!editing && (
            <FormField label="Temporary password" error={errors.password?.message} hint="Share it securely; they can change it after signing in.">
              <Input type="text" autoComplete="new-password" {...register('password')} />
            </FormField>
          )}
          <DialogFooter><Button type="submit" disabled={isSubmitting}>{isSubmitting && <Spinner />} Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ResetPasswordDialog({ user, onClose }) {
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const valid = password.safeParse(pw).success;
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/users/${user.id}/reset-password`, { method: 'POST', body: { password: pw } });
      toast.success(`Password reset for ${user.name}. They have been signed out everywhere.`);
      setPw('');
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={!!user} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader><DialogTitle>Reset password</DialogTitle><DialogDescription>Set a new password for {user?.name}.</DialogDescription></DialogHeader>
          <Input value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password" autoFocus />
          {pw && !valid && <p className="text-xs text-destructive">At least 8 characters with a letter and a number.</p>}
          <DialogFooter><Button type="submit" disabled={!valid || busy}>{busy && <Spinner />} Reset password</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ActivitySheet({ user, onClose }) {
  const { data, loading } = useFetch(user ? `activity:${user.id}` : null, (signal) => api(`/users/${user.id}/activity`, { signal }));
  return (
    <Sheet open={!!user} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-lg">
        <SheetHeader><SheetTitle>{user?.name} · activity</SheetTitle><SheetDescription>Recent actions and orders handled</SheetDescription></SheetHeader>
        <div className="flex-1 space-y-5 overflow-y-auto px-4 pb-4">
          {loading && <PageLoader />}
          {data && (
            <>
              <div>
                <p className="mb-2 text-sm font-semibold">Orders accepted ({data.orders.length})</p>
                <ul className="divide-y rounded-xl border text-sm">
                  {data.orders.map((o) => (
                    <li key={o.id} className="flex items-center justify-between px-3 py-2">
                      <span><b>{o.orderNumber}</b> <span className="text-xs text-muted-foreground">· Table {o.table.tableNumber} · {dateTime(o.createdAt)}</span></span>
                      <span className="flex items-center gap-2"><StatusBadge map={ORDER_STATUS} value={o.status} />{money(o.totalAmount)}</span>
                    </li>
                  ))}
                  {!data.orders.length && <li className="px-3 py-4 text-center text-muted-foreground">No orders yet</li>}
                </ul>
              </div>
              <div>
                <p className="mb-2 text-sm font-semibold">Recent actions</p>
                <ul className="space-y-1.5 text-sm">
                  {data.logs.map((l) => (
                    <li key={l.id} className="flex justify-between gap-3 rounded-lg bg-muted/50 px-3 py-2">
                      <span>{titleCase(l.action)} <span className="text-muted-foreground">· {l.entity}{l.entityId ? ` #${l.entityId}` : ''}</span></span>
                      <span className="shrink-0 text-xs text-muted-foreground">{dateTime(l.createdAt)}</span>
                    </li>
                  ))}
                  {!data.logs.length && <li className="text-muted-foreground">No activity recorded</li>}
                </ul>
              </div>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function StaffManager() {
  const me = useAuthStore((s) => s.user);
  const [role, setRole] = useState('');
  const [editing, setEditing] = useState(null);
  const [resetting, setResetting] = useState(null);
  const [activity, setActivity] = useState(null);
  useHideReset(() => { setEditing(null); setResetting(null); setActivity(null); });
  const { data: users, error, loading, refetch } = useFetch(`users:${role}`, (signal) => api('/users', { query: { role }, signal }));

  const toggleActive = async (u) => {
    try {
      await api(`/users/${u.id}/status`, { method: 'PATCH', body: { isActive: !u.isActive } });
      toast.success(`${u.name} ${u.isActive ? 'deactivated' : 'activated'}`);
      refetch();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div>
      <PageHeader
        title="Managers & staff"
        description="Create accounts, assign branches and control access."
        actions={
          <>
            <NativeSelect value={role} onChange={(e) => setRole(e.target.value)} className="w-auto">
              <option value="">All roles</option><option value="MANAGER">Managers</option><option value="KITCHEN">Kitchen staff</option><option value="ADMIN">Admins</option>
            </NativeSelect>
            <Button onClick={() => setEditing({})}><Plus /> New account</Button>
          </>
        }
      />
      {error && <ErrorState error={error} onRetry={refetch} />}
      {loading && !users && <RowsSkeleton />}
      {users?.length === 0 && <EmptyState icon={Users} title="No accounts found" />}
      <div className="overflow-x-auto rounded-2xl border bg-card">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
            <tr><th className="px-4 py-3 font-medium">Name</th><th className="px-4 py-3 font-medium">Role</th><th className="px-4 py-3 font-medium">Branch</th><th className="px-4 py-3 font-medium">Orders handled</th><th className="px-4 py-3 font-medium">Last login</th><th className="px-4 py-3 font-medium">Status</th><th /></tr>
          </thead>
          <tbody className="divide-y">
            {users?.map((u) => (
              <tr key={u.id} className={cn(!u.isActive && 'bg-muted/40 text-muted-foreground')}>
                <td className="px-4 py-3"><p className="font-semibold text-foreground">{u.name}</p><p className="text-xs text-muted-foreground">{u.email}{u.phone ? ` · ${u.phone}` : ''}</p></td>
                <td className="px-4 py-3"><span className={cn('rounded-full border px-2 py-0.5 text-xs font-medium', ROLE_STYLE[u.role])}>{titleCase(u.role)}</span></td>
                <td className="px-4 py-3">{u.branch ? `${u.branch.restaurant.name} · ${u.branch.name}` : 'All'}</td>
                <td className="px-4 py-3">{u._count.acceptedOrders}</td>
                <td className="px-4 py-3 text-xs">{dateTime(u.lastLoginAt)}</td>
                <td className="px-4 py-3"><span className={cn('text-xs font-medium', u.isActive ? 'text-emerald-700' : 'text-red-600')}>{u.isActive ? 'Active' : 'Deactivated'}</span></td>
                <td className="px-4 py-3 text-right">
                  <DropdownMenu>
                    <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Actions" />}><MoreVertical /></DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuItem onClick={() => setEditing(u)}><Pencil /> Edit</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setActivity(u)}><Activity /> View activity</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setResetting(u)}><KeyRound /> Reset password</DropdownMenuItem>
                      {u.id !== me?.id && <DropdownMenuItem variant={u.isActive ? 'destructive' : 'default'} onClick={() => toggleActive(u)}><Power /> {u.isActive ? 'Deactivate' : 'Activate'}</DropdownMenuItem>}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <UserDialog user={editing} onClose={() => setEditing(null)} onSaved={refetch} />
      <ResetPasswordDialog user={resetting} onClose={() => setResetting(null)} />
      <ActivitySheet user={activity} onClose={() => setActivity(null)} />
    </div>
  );
}
