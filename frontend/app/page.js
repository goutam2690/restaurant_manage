import Link from 'next/link';
import { ChefHat, LayoutDashboard, QrCode, ShieldCheck, Smartphone, Zap } from 'lucide-react';
import { Logo } from '@/components/common/logo';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const portals = [
  { href: '/admin', title: 'Admin dashboard', desc: 'Menu, tables & QR codes, staff, payments and analytics.', icon: LayoutDashboard },
  { href: '/manager', title: 'Manager dashboard', desc: 'Live orders, tables and customer service requests.', icon: Zap },
  { href: '/kitchen', title: 'Kitchen display', desc: 'Accepted orders and item-level preparation status.', icon: ChefHat },
];

const features = [
  { icon: QrCode, title: 'Secure table QR codes', desc: 'Every table gets a unique, non-guessable link.' },
  { icon: Smartphone, title: 'Mobile-first ordering', desc: 'Browse, customise and pay from any phone.' },
  { icon: ShieldCheck, title: 'Verified payments', desc: 'Razorpay with server-side signature checks.' },
];

export default function Home() {
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <Link href="/admin/login" className={buttonVariants({ variant: 'outline' })}>Staff sign in</Link>
      </header>

      <section className="mx-auto max-w-6xl px-6 pt-10 pb-16 text-center sm:pt-16">
        <span className="inline-flex items-center gap-2 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
          <QrCode className="size-3.5" /> Smart restaurant QR ordering
        </span>
        <h1 className="mx-auto mt-5 max-w-3xl text-4xl font-extrabold tracking-tight text-balance sm:text-6xl">
          From table scan to kitchen, <span className="text-primary">in real time.</span>
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-lg text-muted-foreground">
          Guests scan the QR code on their table to browse the menu, order and pay. Your team sees every order instantly.
        </p>
        <div className="mx-auto mt-10 grid max-w-4xl gap-4 sm:grid-cols-3">
          {portals.map((p) => (
            <Link key={p.href} href={p.href} className="group rounded-2xl border bg-card p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg">
              <div className="flex size-11 items-center justify-center rounded-xl bg-accent text-primary transition group-hover:bg-primary group-hover:text-white">
                <p.icon className="size-5" />
              </div>
              <h2 className="mt-4 font-semibold">{p.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{p.desc}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="border-t bg-white/60">
        <div className="mx-auto grid max-w-6xl gap-6 px-6 py-12 sm:grid-cols-3">
          {features.map((f) => (
            <div key={f.title} className="flex gap-3">
              <f.icon className="mt-0.5 size-5 shrink-0 text-primary" />
              <div>
                <h3 className="font-semibold">{f.title}</h3>
                <p className="text-sm text-muted-foreground">{f.desc}</p>
              </div>
            </div>
          ))}
        </div>
        <p className="pb-10 text-center text-sm text-muted-foreground">
          Are you a guest? <span className="font-medium text-foreground">Scan the QR code on your table</span> to open the menu.
        </p>
      </section>
      <footer className={cn('py-6 text-center text-xs text-muted-foreground')}>DineFlow · Smart restaurant QR ordering &amp; management</footer>
    </div>
  );
}
