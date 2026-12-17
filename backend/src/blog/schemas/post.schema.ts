import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { POST_BODY_MAX_LENGTH, POST_TITLE_MAX_LENGTH } from '../blog.constants';

export enum PostStatus {
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
}

// Embedded: at most 5 images, they belong only to this post (BLG-10, GEN-08)
@Schema()
export class PostImage {
  @Prop({ required: true })
  url: string;
}
export const PostImageSchema = SchemaFactory.createForClass(PostImage);

export type PostDocument = HydratedDocument<Post>;

@Schema({ timestamps: true })
export class Post {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  authorId: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: POST_TITLE_MAX_LENGTH })
  title: string;

  @Prop({ required: true, maxlength: POST_BODY_MAX_LENGTH })
  body: string;

  @Prop({ type: [String], default: [] }) // stored lowercase, BLG-08
  tags: string[];

  @Prop({ type: [PostImageSchema], default: [] })
  images: Types.DocumentArray<PostImage>;

  @Prop({ type: String, enum: PostStatus, default: PostStatus.DRAFT })
  status: PostStatus;

  @Prop({ type: Date, default: null }) // set the first time the post is published
  publishedAt: Date | null;

  @Prop({ default: 0 })
  likesCount: number;

  @Prop({ default: 0 })
  commentsCount: number;

  @Prop({ default: 0 }) // likes + comments, used to sort search results (BLG-09)
  score: number;

  // BLG-13 (optional): one public itinerary of the author shown with the post
  @Prop({ type: Types.ObjectId, ref: 'Itinerary', default: null })
  itineraryId: Types.ObjectId | null;

  @Prop({ default: false }) // GEN-10: hidden by admin, visible only to author + admins
  isHidden: boolean;

  createdAt: Date;
  updatedAt: Date;
}

export const PostSchema = SchemaFactory.createForClass(Post);

PostSchema.index({ status: 1, isHidden: 1, score: -1, publishedAt: -1 }); // public list + search order
PostSchema.index({ tags: 1 });                                            // BLG-08 tag pages
PostSchema.index({ authorId: 1, createdAt: -1 });                         // my posts + author page