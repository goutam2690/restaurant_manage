import Image from 'next/image';
import { ImageOff } from 'lucide-react';
import { API_URL } from '@/lib/config';
import { cn } from '@/lib/utils';

const OPTIMIZABLE = ['images.unsplash.com', 'res.cloudinary.com', new URL(API_URL).hostname];

/** next/image for known hosts (optimised, responsive), plain <img> for any other URL. */
export function SmartImage({ src, alt = '', sizes = '(max-width: 768px) 50vw, 25vw', className, priority, fallbackClassName }) {
  if (!src) {
    return (
      <div className={cn('flex size-full items-center justify-center bg-muted text-muted-foreground', fallbackClassName)}>
        <ImageOff className="size-6 opacity-50" />
      </div>
    );
  }
  let host = '';
  try {
    host = new URL(src).hostname;
  } catch {
    /* relative or invalid */
  }
  if (OPTIMIZABLE.includes(host)) {
    return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className={cn('object-cover', className)} />;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading={priority ? 'eager' : 'lazy'} className={cn('absolute inset-0 size-full object-cover', className)} />;
}
