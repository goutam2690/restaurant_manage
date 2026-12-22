'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { MailCheck } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/common/form-field';
import { Logo } from '@/components/common/logo';
import { Spinner } from '@/components/common/states';

function Frame({ title, subtitle, children }) {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-2xl border bg-card p-6 shadow-sm">
        <Logo />
        <h1 className="mt-6 text-xl font-bold">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}

const portalLogin = (p) => (['admin', 'manager', 'kitchen'].includes(p) ? `/${p}/login` : '/admin/login');

export function ForgotPasswordForm() {
  const params = useSearchParams();
  const [sent, setSent] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(z.object({ email: z.string().trim().email('Enter a valid email') })),
  });
  const onSubmit = async (values) => {
    try {
      await api('/auth/forgot-password', { method: 'POST', body: values, auth: 'none' });
      setSent(true);
    } catch (err) {
      toast.error(err.message);
    }
  };
  return (
    <Frame title="Forgot your password?" subtitle="We'll email you a link to reset it.">
      {sent ? (
        <div className="space-y-4 text-center">
          <MailCheck className="mx-auto size-10 text-primary" />
          <p className="text-sm">If an account exists for that email, a reset link is on its way. It expires in 30 minutes.</p>
          <Link href={portalLogin(params.get('portal'))} className="text-sm font-medium text-primary hover:underline">Back to sign in</Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <FormField label="Email" htmlFor="fp-email" error={errors.email?.message}>
            <Input id="fp-email" type="email" aria-invalid={!!errors.email} {...register('email')} />
          </FormField>
          <Button type="submit" className="w-full" size="lg" disabled={isSubmitting}>{isSubmitting && <Spinner />} Send reset link</Button>
          <Link href={portalLogin(params.get('portal'))} className="block text-center text-sm text-muted-foreground hover:text-foreground">Back to sign in</Link>
        </form>
      )}
    </Frame>
  );
}

const resetSchema = z
  .object({
    password: z.string().min(8, 'At least 8 characters').regex(/[A-Za-z]/, 'Include a letter').regex(/\d/, 'Include a number'),
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { message: 'Passwords do not match', path: ['confirm'] });

export function ResetPasswordForm() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get('token');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(resetSchema) });
  const onSubmit = async ({ password }) => {
    try {
      await api('/auth/reset-password', { method: 'POST', body: { token, password }, auth: 'none' });
      toast.success('Password updated. Please sign in.');
      router.replace('/admin/login');
    } catch (err) {
      toast.error(err.message);
    }
  };
  if (!token) return <Frame title="Invalid link" subtitle="This reset link is missing its token."><Link href="/forgot-password" className="text-sm text-primary">Request a new link</Link></Frame>;
  return (
    <Frame title="Choose a new password" subtitle="Use at least 8 characters with letters and numbers.">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <FormField label="New password" htmlFor="rp-pw" error={errors.password?.message}>
          <Input id="rp-pw" type="password" aria-invalid={!!errors.password} {...register('password')} />
        </FormField>
        <FormField label="Confirm password" htmlFor="rp-confirm" error={errors.confirm?.message}>
          <Input id="rp-confirm" type="password" aria-invalid={!!errors.confirm} {...register('confirm')} />
        </FormField>
        <Button type="submit" className="w-full" size="lg" disabled={isSubmitting}>{isSubmitting && <Spinner />} Update password</Button>
      </form>
    </Frame>
  );
}
