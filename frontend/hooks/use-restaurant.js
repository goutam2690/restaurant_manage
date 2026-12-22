'use client';

import { useEffect } from 'react';
import { api } from '@/lib/api';
import { useFetch } from '@/hooks/use-fetch';
import { useRestaurantStore } from '@/store/restaurant-store';

/** All restaurants plus the one currently selected in the admin panel. */
export function useRestaurant() {
  const selected = useRestaurantStore((s) => s.restaurantId);
  const setRestaurantId = useRestaurantStore((s) => s.setRestaurantId);
  const { data: restaurants, loading, error, refetch, setData } = useFetch('restaurants', (signal) => api('/restaurants', { signal }));

  useEffect(() => {
    if (restaurants?.length && !restaurants.some((r) => r.id === selected)) setRestaurantId(restaurants[0].id);
  }, [restaurants, selected, setRestaurantId]);

  const restaurant = restaurants?.find((r) => r.id === selected) || restaurants?.[0] || null;
  return { restaurant, restaurantId: restaurant?.id ?? null, restaurants: restaurants || [], loading, error, refetch, setData, setRestaurantId };
}
