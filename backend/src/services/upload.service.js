import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from '../config/env.js';
import { cloudinary } from '../config/cloudinary.js';
import { randomToken } from '../utils/tokens.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const UPLOAD_DIR = path.resolve(__dirname, '../../uploads');

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif', 'image/gif': 'gif' };

/** Uploads an image buffer to Cloudinary (if configured) or local disk. Returns a public URL. */
export const storeImage = async (file, folder = 'misc') => {
  if (env.cloudinary.enabled) {
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: `${env.cloudinary.folder}/${folder}`,
          resource_type: 'image',
          transformation: [{ width: 1600, crop: 'limit', quality: 'auto', fetch_format: 'auto' }],
        },
        (err, res) => (err ? reject(err) : resolve(res)),
      );
      stream.end(file.buffer);
    });
    return { url: result.secure_url, provider: 'cloudinary' };
  }

  const dir = path.join(UPLOAD_DIR, folder);
  await fs.mkdir(dir, { recursive: true });
  const name = `${Date.now()}-${randomToken(8)}.${EXT[file.mimetype] || 'img'}`;
  await fs.writeFile(path.join(dir, name), file.buffer);
  return { url: `${env.apiPublicUrl}/uploads/${folder}/${name}`, provider: 'local' };
};
