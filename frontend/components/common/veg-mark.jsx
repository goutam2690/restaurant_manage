import { cn } from '@/lib/utils';

/** Indian food-labelling style veg / non-veg indicator. */
export function VegMark({ isVeg, className }) {
  return (
    <span
      title={isVeg ? 'Vegetarian' : 'Non-vegetarian'}
      aria-label={isVeg ? 'Vegetarian' : 'Non-vegetarian'}
      className={cn('inline-flex size-4 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] bg-white', isVeg ? 'border-green-600' : 'border-red-700', className)}
    >
      {isVeg ? <span className="size-2 rounded-full bg-green-600" /> : <span className="size-0 border-x-[4px] border-b-[7px] border-x-transparent border-b-red-700" />}
    </span>
  );
}
