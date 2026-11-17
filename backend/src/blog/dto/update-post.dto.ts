import { PartialType } from '@nestjs/swagger';
import { CreatePostDto } from './create-post.dto';

// BLG-04 / BLG-08: same rules as create, every field optional
export class UpdatePostDto extends PartialType(CreatePostDto) {}