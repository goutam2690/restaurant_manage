import { AuthGuard } from '@/components/common/auth-guard';

export default function KitchenLayout({ children }) {
  return (
    <AuthGuard roles={['KITCHEN', 'MANAGER', 'ADMIN']} loginPath="/kitchen/login">
      {children}
    </AuthGuard>
  );
}
