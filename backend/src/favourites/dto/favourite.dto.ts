import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsMongoId } from 'class-validator';
import { FavouriteType } from '../schemas/favourite.schema';

export class CreateFavouriteDto {
  @ApiProperty({ enum: FavouriteType, example: FavouriteType.FLIGHT })
  @IsEnum(FavouriteType)
  targetType: FavouriteType;

  @ApiProperty({ example: '665f1c2e9b1e8a0012345678' })
  @IsMongoId()
  targetId: string;
}
