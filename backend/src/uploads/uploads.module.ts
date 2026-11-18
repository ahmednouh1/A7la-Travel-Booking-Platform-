import { Module } from '@nestjs/common';
import { UploadService } from './upload.service';
import { UploadsController } from './uploads.controller';

@Module({
  providers: [UploadService],
  exports: [UploadService],
  controllers: [UploadsController], // so Blog, Itineraries, Hotels, Flights can inject it
})
export class UploadsModule {}