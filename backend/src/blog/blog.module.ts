import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { UploadsModule } from '../uploads/uploads.module';
import { UsersModule } from '../users/users.module';
import { Post, PostSchema } from './schemas/post.schema';
import { Comment, CommentSchema } from './schemas/comment.schema';
import { Like, LikeSchema } from './schemas/like.schema';
import { PostsService } from './posts.service';
import { LikesService } from './likes.service';
import { CommentsService } from './comments.service';
import { BlogModerationService } from './blog-moderation.service';
import { PostsController } from './posts.controller';
import { CommentsController } from './comments.controller';
import { TagsController } from './tags.controller';
import { AuthorsController } from './authors.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Post.name, schema: PostSchema },
      { name: Comment.name, schema: CommentSchema },
      { name: Like.name, schema: LikeSchema },
    ]),
    UploadsModule, // BLG-10 post images
    UsersModule,   // author names (BLG-09 search, BLG-12 author page)
  ],
  controllers: [PostsController, CommentsController, TagsController, AuthorsController],
  providers: [PostsService, LikesService, CommentsService, BlogModerationService],
  exports: [BlogModerationService], // Ali: hide/delete posts and comments (GEN-10)
})
export class BlogModule {}