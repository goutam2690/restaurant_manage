import Link from 'next/link';
import { QrCode, TimerOff } from 'lucide-react';
import { Logo } from '@/components/common/logo';
import { buttonVariants } from '@/components/ui/button';

export function ScanPrompt({ title = 'Scan the QR code on your table', message, showOrders }) {
  return (
    <div className="flex min-h-[85vh] flex-col items-center justify-center px-6 text-center">
      <Logo />
      <div className="mt-10 flex size-24 items-center justify-center rounded-3xl bg-accent text-primary animate-ring">
        <QrCode className="size-12" />
      </div>
      <h1 className="mt-6 text-2xl font-bold">{title}</h1>
      <p className="mt-2 max-w-xs text-muted-foreground">
        {message || 'Point your phone camera at the QR code on your table to open the menu and order.'}
      </p>
      {showOrders && (
        <Link href="/orders" className={buttonVariants({ variant: 'outline', className: 'mt-6' })}>View my orders</Link>
      )}
    </div>
  );
}

export function SessionEnded() {
  return (
    <div className="flex min-h-[85vh] flex-col items-center justify-center px-6 text-center">
      <TimerOff className="size-12 text-primary" />
      <h1 className="mt-4 text-2xl font-bold">Your table session has ended</h1>
      <p className="mt-2 max-w-xs text-muted-foreground">Please scan the QR code on your table again to place a new order.</p>
      <Link href="/orders" className={buttonVariants({ variant: 'outline', className: 'mt-6' })}>View my orders</Link>
    </div>
  );
}
