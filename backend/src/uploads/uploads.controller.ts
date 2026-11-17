import { Controller, Get, NotFoundException, Param, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { UPLOAD_DIR } from './upload.constants';

// Only names we generate ourselves: <uuid>.jpg or <uuid>.png
const SAFE_FILE_NAME = /^[0-9a-f-]{36}\.(jpg|png)$/;

@ApiTags('Uploads')
@Controller('uploads')
export class UploadsController {
  @Get(':fileName')
  @ApiOperation({ summary: 'Get an uploaded image by URL (GEN-08)' })
  getImage(@Param('fileName') fileName: string, @Res() res: Response) {
    if (!SAFE_FILE_NAME.test(fileName) || !existsSync(join(UPLOAD_DIR, fileName))) {
      throw new NotFoundException('Image not found');
    }

    // helmet blocks other origins by default; allow the Next.js app (port 3000) to show images
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.sendFile(fileName, { root: UPLOAD_DIR });
  }
}