import { Types } from 'mongoose';
import { AuthorInfo, toAuthor } from './post.mapper';
import { Comment } from './schemas/comment.schema';

export type CommentWithAuthor = Omit<Comment, 'authorId' | 'postId'> & {
  _id: Types.ObjectId;
  postId: Types.ObjectId;
  authorId: AuthorInfo | null;
};

export function toCommentResponse(comment: CommentWithAuthor) {
  return {
    id: comment._id.toString(),
    postId: comment.postId.toString(),
    body: comment.body,
    author: toAuthor(comment.authorId), // "Deleted user" if deactivated (ACC-12)
    isHidden: comment.isHidden,
    createdAt: comment.createdAt,
    updatedAt: comment.updatedAt,
  };
}