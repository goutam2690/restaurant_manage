import { Suspense } from 'react';
import { MenuScreen } from '@/components/customer/menu-screen';

export const metadata = { title: 'Menu' };

export default function MenuPage() {
  return (
    <Suspense>
      <MenuScreen />
    </Suspense>
  );
}
