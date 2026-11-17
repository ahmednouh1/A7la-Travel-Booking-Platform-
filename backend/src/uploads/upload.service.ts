/// <reference types="multer" />
import { BadRequestException, Injectable, PayloadTooLargeException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { MAX_IMAGE_BYTES, UPLOAD_DIR, UPLOAD_URL_PREFIX } from './upload.constants';

@Injectable()
export class UploadService {
  // GEN-08: validate and store one image, return its public URL
  async save(file: Express.Multer.File): Promise<{ url: string }> {
    if (!file || !file.buffer) {
      throw new BadRequestException('No file uploaded');
    }
    if (file.size > MAX_IMAGE_BYTES) {
      throw new PayloadTooLargeException('Image must be at most 5 MB (GEN-08)');
    }

    const extension = this.detectImageType(file.buffer);
    if (!extension) {
      throw new BadRequestException('Only JPG or PNG images are allowed (GEN-08)');
    }

    const fileName = `${randomUUID()}.${extension}`;
    await mkdir(UPLOAD_DIR, { recursive: true });
    await writeFile(join(UPLOAD_DIR, fileName), file.buffer);

    return { url: `${UPLOAD_URL_PREFIX}/${fileName}` };
  }

  // Delete an uploaded image. If the file is already gone, do nothing.
  async remove(url: string): Promise<void> {
    const fileName = basename(url); // keeps only "abc.jpg", so "../../.env" can't escape the folder
    try {
      await unlink(join(UPLOAD_DIR, fileName));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    }
  }

  // Check the real file content (first bytes), not the name or mimetype the client sent
  private detectImageType(buffer: Buffer): 'jpg' | 'png' | null {
    const isJpg = buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    const isPng =
      buffer.length > 8 &&
      buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47 &&
      buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a;

    if (isJpg) return 'jpg';
    if (isPng) return 'png';
    return null;
  }
}