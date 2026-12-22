import { Suspense } from 'react';
import { StaffLoginForm } from '@/components/common/staff-login-form';

export const metadata = { title: 'Admin sign in' };

export default function Page() {
  return (
    <Suspense>
      <StaffLoginForm
        portal="admin"
        title="Admin sign in"
        subtitle="Manage your restaurant, menu, tables, staff and analytics."
        image="https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=1400&q=80&auto=format&fit=crop"
      />
    </Suspense>
  );
}
