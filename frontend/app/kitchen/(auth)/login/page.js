import { Suspense } from 'react';
import { StaffLoginForm } from '@/components/common/staff-login-form';

export const metadata = { title: 'Kitchen sign in' };

export default function Page() {
  return (
    <Suspense>
      <StaffLoginForm
        portal="kitchen"
        title="Kitchen display sign in"
        subtitle="See accepted orders and update item preparation status."
        image="https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1400&q=80&auto=format&fit=crop"
      />
    </Suspense>
  );
}
