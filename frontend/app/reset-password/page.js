import { Suspense } from 'react';
import { ResetPasswordForm } from '@/components/common/password-forms';

export const metadata = { title: 'Reset password' };

export default function Page() {
  return (
    <Suspense>
      <ResetPasswordForm />
    </Suspense>
  );
}
