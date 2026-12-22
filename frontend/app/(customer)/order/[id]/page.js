import { Suspense } from 'react';
import { OrderTracking } from '@/components/customer/order-screens';

export const metadata = { title: 'Track order' };

export default function OrderPage() {
  return (
    <Suspense>
      <OrderTracking />
    </Suspense>
  );
}
