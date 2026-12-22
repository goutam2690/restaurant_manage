'use client';

import { useRef, useState } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/common/states';
import { cn } from '@/lib/utils';

/** Uploads to the API (Cloudinary or local storage) and reports the URL; a URL can also be pasted. */
export function ImageUpload({ value, onChange, folder = 'misc', className, aspect = 'aspect-video' }) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);

  const onFile = async (file) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return toast.error('Image must be under 5 MB');
    const form = new FormData();
    form.append('folder', folder);
    form.append('image', file);
    setUploading(true);
    try {
      const data = await api('/uploads/image', { method: 'POST', formData: form });
      onChange(data.url);
      toast.success('Image uploaded');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className={cn('space-y-2', className)}>
      <div className={cn('relative overflow-hidden rounded-xl border border-dashed bg-muted/50', aspect)}>
        {value ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={value} alt="" className="size-full object-cover" />
            <button type="button" onClick={() => onChange('')} className="absolute top-2 right-2 rounded-full bg-black/60 p-1 text-white hover:bg-black/80" aria-label="Remove image">
              <X className="size-4" />
            </button>
          </>
        ) : (
          <button type="button" onClick={() => inputRef.current?.click()} className="flex size-full flex-col items-center justify-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            {uploading ? <Spinner className="size-6" /> : <ImagePlus className="size-6" />}
            <span>{uploading ? 'Uploading…' : 'Click to upload'}</span>
          </button>
        )}
      </div>
      <div className="flex gap-2">
        <Input placeholder="…or paste an image URL" value={value || ''} onChange={(e) => onChange(e.target.value)} />
        <Button type="button" variant="outline" disabled={uploading} onClick={() => inputRef.current?.click()}>
          {uploading ? <Spinner /> : <ImagePlus />} Upload
        </Button>
      </div>
      <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp,image/avif,image/gif" hidden onChange={(e) => onFile(e.target.files?.[0])} />
    </div>
  );
}
