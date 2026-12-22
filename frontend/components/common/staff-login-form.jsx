'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { toast } from 'sonner';
import { API_URL } from '@/lib/config';
import { useAuthStore } from '@/store/auth-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/common/form-field';
import { Logo } from '@/components/common/logo';
import { Spinner } from '@/components/common/states';

const schema = z.object({
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
});

const HOME = { admin: '/admin', manager: '/manager', kitchen: '/kitchen' };

export function StaffLoginForm({ portal, title, subtitle, image }) {
  const router = useRouter();
  const params = useSearchParams();
  const setSession = useAuthStore((s) => s.setSession);
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const bootstrap = useAuthStore((s) => s.bootstrap);
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema) });

  const next = params.get('next');
  const target = next && next.startsWith(HOME[portal]) ? next : HOME[portal];

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    const allowed = { admin: ['ADMIN'], manager: ['MANAGER', 'ADMIN'], kitchen: ['KITCHEN', 'MANAGER', 'ADMIN'] }[portal];
    if (status === 'authenticated' && user && allowed.includes(user.role)) router.replace(target);
  }, [status, user, portal, router, target]);

  const onSubmit = async (values) => {
    setError('');
    try {
      const res = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ ...values, portal }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Sign in failed');
      setSession(data.data);
      toast.success(`Welcome back, ${data.data.user.name.split(' ')[0]}!`);
      router.replace(target);
    } catch (err) {
      setError(err.message === 'Failed to fetch' ? 'Cannot reach the server. Is the API running?' : err.message);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="flex flex-col justify-center px-6 py-10 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <Link href="/"><Logo subtitle={`${portal} portal`} /></Link>
          <h1 className="mt-10 text-2xl font-bold tracking-tight">{title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-4" noValidate>
            <FormField label="Email" htmlFor={`${portal}-email`} error={errors.email?.message}>
              <Input id={`${portal}-email`} type="email" autoComplete="email" placeholder="you@restaurant.com" aria-invalid={!!errors.email} {...register('email')} />
            </FormField>
            <FormField label="Password" htmlFor={`${portal}-password`} error={errors.password?.message}>
              <div className="relative">
                <Input id={`${portal}-password`} type={show ? 'text' : 'password'} autoComplete="current-password" className="pr-10" aria-invalid={!!errors.password} {...register('password')} />
                <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground" aria-label={show ? 'Hide password' : 'Show password'}>
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </FormField>
            <div className="flex justify-end">
              <Link href={`/forgot-password?portal=${portal}`} className="text-sm font-medium text-primary hover:underline">
                Forgot password?
              </Link>
            </div>
            {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
            <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? <Spinner /> : <LogIn />} Sign in
            </Button>
          </form>
        </div>
      </div>
      <div className="relative hidden overflow-hidden bg-secondary lg:block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image} alt="" className="absolute inset-0 size-full object-cover opacity-60" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
        <div className="absolute right-10 bottom-10 left-10 text-white">
          <p className="text-3xl font-bold">Every table. Every order. In real time.</p>
          <p className="mt-2 text-neutral-300">QR ordering, live kitchen coordination and secure payments for modern restaurants.</p>
        </div>
      </div>
    </div>
  );
}
