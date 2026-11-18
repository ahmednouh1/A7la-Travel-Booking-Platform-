import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { UploadService } from './upload.service';
import { MAX_IMAGE_BYTES, UPLOAD_DIR } from './upload.constants';

// Real file signatures (the first bytes of every PNG / JPG file)
const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPG_HEADER = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);

// Build a fake uploaded file like the one multer would give us
function fakeFile(buffer: Buffer, originalname: string, mimetype: string) {
  return { buffer, size: buffer.length, originalname, mimetype } as Express.Multer.File;
}

describe('UploadService (GEN-08)', () => {
  let service: UploadService;

  beforeEach(() => {
    service = new UploadService();
  });

  it('saves a real PNG and returns its URL', async () => {
    const file = fakeFile(Buffer.concat([PNG_HEADER, Buffer.alloc(100)]), 'photo.png', 'image/png');

    const result = await service.save(file);

    expect(result.url).toMatch(/^\/api\/uploads\/.+\.png$/);
    const fileName = result.url.split('/').pop()!;
    expect(existsSync(join(UPLOAD_DIR, fileName))).toBe(true);

    await service.remove(result.url); // clean up
  });

  it('saves a real JPG', async () => {
    const file = fakeFile(Buffer.concat([JPG_HEADER, Buffer.alloc(100)]), 'photo.jpg', 'image/jpeg');

    const result = await service.save(file);

    expect(result.url).toMatch(/\.jpg$/);
    await service.remove(result.url);
  });

  it('rejects a text file renamed to .jpg, even if the client says image/jpeg', async () => {
    const file = fakeFile(Buffer.from('this is not an image'), 'virus.jpg', 'image/jpeg');

    await expect(service.save(file)).rejects.toThrow(BadRequestException);
  });

  it('rejects an image bigger than 5 MB', async () => {
    const bigBuffer = Buffer.concat([PNG_HEADER, Buffer.alloc(MAX_IMAGE_BYTES)]);
    const file = fakeFile(bigBuffer, 'big.png', 'image/png');

    await expect(service.save(file)).rejects.toThrow(PayloadTooLargeException);
  });

  it('rejects a missing file', async () => {
    await expect(service.save(undefined as unknown as Express.Multer.File)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('remove() deletes the file from disk', async () => {
    const file = fakeFile(Buffer.concat([PNG_HEADER, Buffer.alloc(10)]), 'a.png', 'image/png');
    const { url } = await service.save(file);
    const fileName = url.split('/').pop()!;

    await service.remove(url);

    expect(existsSync(join(UPLOAD_DIR, fileName))).toBe(false);
  });

  it('remove() does not crash if the file is already gone', async () => {
    await expect(service.remove('/uploads/does-not-exist.png')).resolves.toBeUndefined();
  });
});