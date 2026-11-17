import { join } from 'node:path';

// GEN-08: JPG or PNG, max 5 MB each, max 5 images per post/activity/hotel
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGES_PER_ITEM = 5;

export const UPLOAD_DIR = join(process.cwd(), 'uploads'); // backend/uploads on disk
export const UPLOAD_URL_PREFIX = '/uploads';              // public URL path