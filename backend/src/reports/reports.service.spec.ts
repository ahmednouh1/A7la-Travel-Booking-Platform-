import { ConflictException, NotFoundException } from '@nestjs/common';
import { ReportsService } from './reports.service';
import { ReportTargetType } from './schemas/report.schema';

const USER_ID = '665f1c2e9b1e8a0012345601';
const POST_ID = '665f1c2e9b1e8a0012345602';

describe('ReportsService (GEN-09)', () => {
  let service: ReportsService;
  let reportModel: { create: jest.Mock };
  let postModel: { exists: jest.Mock };

  const dto = { targetType: ReportTargetType.POST, targetId: POST_ID, reason: 'spam' };

  beforeEach(() => {
    // Fake models instead of a real database (same idea as hotels.service.spec.ts)
    reportModel = { create: jest.fn() };
    postModel = { exists: jest.fn() };
    const connection = { models: { Post: postModel } }; // only Post is "registered"

    service = new ReportsService(reportModel as any, connection as any);
  });

  it('creates a report when the post exists', async () => {
    postModel.exists.mockResolvedValue({ _id: POST_ID });
    reportModel.create.mockResolvedValue({ toObject: () => ({ ...dto, status: 'OPEN' }) });

    const result = await service.create(USER_ID, dto);

    expect(result.status).toBe('OPEN');
    expect(reportModel.create).toHaveBeenCalledTimes(1);
  });

  it('returns 404 when the post does not exist', async () => {
    postModel.exists.mockResolvedValue(null);

    await expect(service.create(USER_ID, dto)).rejects.toThrow(NotFoundException);
    expect(reportModel.create).not.toHaveBeenCalled();
  });

  it('returns 404 when the target type is not available (model not registered)', async () => {
    const reviewDto = { ...dto, targetType: ReportTargetType.REVIEW };

    await expect(service.create(USER_ID, reviewDto)).rejects.toThrow(NotFoundException);
  });

  it('returns 409 when the same user reports the same item twice', async () => {
    postModel.exists.mockResolvedValue({ _id: POST_ID });
    reportModel.create.mockRejectedValue({ code: 11000 }); // MongoDB duplicate key error

    await expect(service.create(USER_ID, dto)).rejects.toThrow(ConflictException);
  });

  it('re-throws other database errors (not hidden as 409)', async () => {
    postModel.exists.mockResolvedValue({ _id: POST_ID });
    reportModel.create.mockRejectedValue(new Error('db down'));

    await expect(service.create(USER_ID, dto)).rejects.toThrow('db down');
  });
});