import { Suspense } from 'react';
import { OrderSuccess } from '@/components/customer/order-screens';

export const metadata = { title: 'Order confirmed' };

export default function OrderSuccessPage() {
  return (
    <Suspense>
      <OrderSuccess />
    </Suspense>
  );
}
