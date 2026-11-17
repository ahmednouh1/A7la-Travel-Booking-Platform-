import { Module } from '@nestjs/common';
import { UploadService } from './upload.service';

@Module({
  providers: [UploadService],
  exports: [UploadService], // so Blog, Itineraries, Hotels, Flights can inject it
})
export class UploadsModule {}