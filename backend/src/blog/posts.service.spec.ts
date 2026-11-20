import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { Role } from '../common/role.enum';
import { UserStatus } from '../users/schemas/user.schema';
import { PostsService } from './posts.service';
import { PostStatus } from './schemas/post.schema';

const AUTHOR_ID = new Types.ObjectId();
const OTHER_ID = new Types.ObjectId();
const POST_ID = new Types.ObjectId();

const author = { userId: AUTHOR_ID.toString(), email: 'a@test.com', role: Role.USER };
const otherUser = { userId: OTHER_ID.toString(), email: 'b@test.com', role: Role.USER };
const admin = { userId: new Types.ObjectId().toString(), email: 'admin@test.com', role: Role.ADMIN };

// A post as returned by findById().populate().lean()
function makePost(overrides: Record<string, unknown> = {}) {
  return {
    _id: POST_ID,
    authorId: { _id: AUTHOR_ID, firstName: 'Youssef', lastName: 'Tester', status: UserStatus.ACTIVE },
    title: 'Luxor trip',
    body: 'Karnak was amazing',
    tags: ['egypt'],
    images: [],
    status: PostStatus.PUBLISHED,
    publishedAt: new Date(),
    isHidden: false,
    likesCount: 0,
    commentsCount: 0,
    score: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

// Fake Mongoose query: every chain method returns itself, lean() gives the result
function fakeQuery(result: unknown) {
  return {
    populate: jest.fn().mockReturnThis(),
    sort: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    lean: jest.fn().mockResolvedValue(result),
  };
}

describe('PostsService', () => {
  let service: PostsService;
  let postModel: Record<string, jest.Mock>;
  let userModel: Record<string, jest.Mock>;
  let uploadService: { save: jest.Mock; remove: jest.Mock };

  beforeEach(() => {
    postModel = {
      findById: jest.fn(),
      find: jest.fn(),
      create: jest.fn(),
      updateOne: jest.fn(),
      countDocuments: jest.fn(),
    };
    userModel = { find: jest.fn(() => ({ distinct: jest.fn().mockResolvedValue([]) })) };
    uploadService = { save: jest.fn(), remove: jest.fn() };

    service = new PostsService(
      postModel as any,     // Post
      {} as any,            // Comment
      {} as any,            // Like
      userModel as any,     // User
      {} as any,            // connection
      uploadService as any, // UploadService
    );
  });

  describe('findOne (BLG-02, GEN-10, ACC-12)', () => {
    it('shows a published post to a guest', async () => {
      postModel.findById.mockReturnValue(fakeQuery(makePost()));

      const result = await service.findOne(POST_ID.toString(), null);

      expect(result.title).toBe('Luxor trip');
      expect(result.author.name).toBe('Youssef Tester');
    });

    it('hides a draft from other users with 404 (not 403)', async () => {
      postModel.findById.mockReturnValue(fakeQuery(makePost({ status: PostStatus.DRAFT })));

      await expect(service.findOne(POST_ID.toString(), otherUser)).rejects.toThrow(NotFoundException);
    });

    it('shows a draft to its author', async () => {
      postModel.findById.mockReturnValue(fakeQuery(makePost({ status: PostStatus.DRAFT })));

      await expect(service.findOne(POST_ID.toString(), author)).resolves.toBeDefined();
    });

    it('shows a hidden post to an admin', async () => {
      postModel.findById.mockReturnValue(fakeQuery(makePost({ isHidden: true })));

      await expect(service.findOne(POST_ID.toString(), admin)).resolves.toBeDefined();
    });

    it('hides posts of a deactivated author from others', async () => {
      const deactivatedAuthor = {
        _id: AUTHOR_ID, firstName: 'Old', lastName: 'User', status: UserStatus.DEACTIVATED,
      };
      postModel.findById.mockReturnValue(fakeQuery(makePost({ authorId: deactivatedAuthor })));

      await expect(service.findOne(POST_ID.toString(), otherUser)).rejects.toThrow(NotFoundException);
    });
  });

  describe('create (BLG-01)', () => {
    it('is a draft by default and sets publishedAt only when published', async () => {
      postModel.create.mockResolvedValue({ id: POST_ID.toString() });
      postModel.findById.mockReturnValue(fakeQuery(makePost()));

      await service.create(author.userId, { title: 'T', body: 'B' });
      await service.create(author.userId, { title: 'T', body: 'B', status: PostStatus.PUBLISHED });

      const draft = postModel.create.mock.calls[0][0];
      const published = postModel.create.mock.calls[1][0];
      expect(draft.status).toBe(PostStatus.DRAFT);
      expect(draft.publishedAt).toBeNull();
      expect(published.publishedAt).toBeInstanceOf(Date);
    });
  });

  describe('update (BLG-04)', () => {
    it("forbids editing someone else's post", async () => {
      postModel.findById.mockResolvedValue({ _id: POST_ID, authorId: AUTHOR_ID, images: [] });

      await expect(
        service.update(POST_ID.toString(), otherUser.userId, { title: 'Hacked' }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('addImage (BLG-10, GEN-08)', () => {
    const file = { buffer: Buffer.from('x'), size: 1 } as Express.Multer.File;

    it('rejects a 6th image before saving any file', async () => {
      postModel.findById.mockResolvedValue({ _id: POST_ID, authorId: AUTHOR_ID, images: [1, 2, 3, 4, 5] });

      await expect(service.addImage(POST_ID.toString(), author.userId, file)).rejects.toThrow(
        BadRequestException,
      );
      expect(uploadService.save).not.toHaveBeenCalled();
    });

    it('deletes the saved file if another upload took the last slot (race)', async () => {
      postModel.findById.mockResolvedValue({ _id: POST_ID, authorId: AUTHOR_ID, images: [1, 2, 3, 4] });
      uploadService.save.mockResolvedValue({ url: '/api/uploads/new.png' });
      postModel.updateOne.mockResolvedValue({ modifiedCount: 0 }); // 5th slot already taken

      await expect(service.addImage(POST_ID.toString(), author.userId, file)).rejects.toThrow(
        BadRequestException,
      );
      expect(uploadService.remove).toHaveBeenCalledWith('/api/uploads/new.png');
    });
  });

  describe('search (BLG-02, BLG-09)', () => {
    beforeEach(() => {
      postModel.countDocuments.mockResolvedValue(0);
    });

    it('only returns published, non-hidden posts', async () => {
      postModel.find.mockReturnValue(fakeQuery([]));

      await service.search({ page: 1, limit: 10 });

      const filter = postModel.find.mock.calls[0][0];
      expect(filter.status).toBe(PostStatus.PUBLISHED);
      expect(filter.isHidden).toBe(false);
    });

    it('sorts by likes + comments, then newest', async () => {
      const query = fakeQuery([]);
      postModel.find.mockReturnValue(query);

      await service.search({ page: 1, limit: 10 });

      expect(query.sort).toHaveBeenCalledWith({ score: -1, publishedAt: -1 });
    });

    it('treats the keyword as plain text, not as a regex', async () => {
      postModel.find.mockReturnValue(fakeQuery([]));

      await service.search({ q: '.*', page: 1, limit: 10 });

      const titleRegex: RegExp = postModel.find.mock.calls[0][0].$or[0].title;
      expect(titleRegex.test('.*')).toBe(true);         // matches the literal text ".*"
      expect(titleRegex.test('Luxor trip')).toBe(false); // does NOT match everything
    });
  });
});