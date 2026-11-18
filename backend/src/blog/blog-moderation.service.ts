import { BadRequestException, Injectable } from '@nestjs/common';
import { CommentsService } from './comments.service';
import { PostsService } from './posts.service';

// GEN-10: used by Ali's admin endpoints (PATCH /admin/reports/:id, DELETE /admin/content/:type/:id)
// type uses the same strings as reports: 'POST' | 'COMMENT'
@Injectable()
export class BlogModerationService {
  constructor(
    private readonly postsService: PostsService,
    private readonly commentsService: CommentsService,
  ) {}

  async setHidden(type: string, id: string, hidden: boolean): Promise<void> {
    if (type === 'POST') return this.postsService.setHidden(id, hidden);
    if (type === 'COMMENT') return this.commentsService.setHidden(id, hidden);
    throw new BadRequestException(`Blog cannot moderate content type "${type}"`);
  }

  async deleteContent(type: string, id: string): Promise<void> {
    if (type === 'POST') return this.postsService.deleteAsAdmin(id);
    if (type === 'COMMENT') return this.commentsService.deleteAsAdmin(id);
    throw new BadRequestException(`Blog cannot moderate content type "${type}"`);
  }
}