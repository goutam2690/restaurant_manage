import { Suspense } from 'react';
import { StaffLoginForm } from '@/components/common/staff-login-form';

export const metadata = { title: 'Manager sign in' };

export default function Page() {
  return (
    <Suspense>
      <StaffLoginForm
        portal="manager"
        title="Manager sign in"
        subtitle="Run today's service: live orders, tables and requests."
        image="https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1400&q=80&auto=format&fit=crop"
      />
    </Suspense>
  );
}
