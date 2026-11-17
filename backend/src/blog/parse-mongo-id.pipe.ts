import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

// Rejects ids like "abc" with 400 (otherwise Mongoose throws a CastError -> 500)
@Injectable()
export class ParseMongoIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!/^[0-9a-fA-F]{24}$/.test(value)) {
      throw new BadRequestException('Invalid id');
    }
    return value;
  }
}