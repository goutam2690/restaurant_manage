'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { useAuthStore } from '@/store/auth-store';
import { Button } from '@/components/ui/button';
import { PageLoader } from '@/components/common/states';

/** Client-side route protection. The API enforces the same rules on every request. */
export function AuthGuard({ roles, loginPath, children }) {
  const router = useRouter();
  const pathname = usePathname();
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const bootstrap = useAuthStore((s) => s.bootstrap);
  const logout = useAuthStore((s) => s.logout);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (status === 'unauthenticated') router.replace(`${loginPath}?next=${encodeURIComponent(pathname)}`);
  }, [status, router, loginPath, pathname]);

  if (status !== 'authenticated' || !user) return <div className="min-h-screen"><PageLoader label="Checking your session…" /></div>;

  if (!roles.includes(user.role)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <ShieldAlert className="size-10 text-primary" />
        <h1 className="text-xl font-bold">Access denied</h1>
        <p className="max-w-sm text-sm text-muted-foreground">Your account ({user.email}) does not have access to this area.</p>
        <Button variant="outline" onClick={() => logout().then(() => router.replace(loginPath))}>
          Sign in with another account
        </Button>
      </div>
    );
  }
  return children;
}
