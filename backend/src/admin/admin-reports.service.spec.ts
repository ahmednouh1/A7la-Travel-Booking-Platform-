import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { AdminReportsService } from './admin-reports.service';
import {
  ReportStatus,
  ReportTargetType,
} from '../reports/schemas/report.schema';

const REPORT_ID = '665f1c2e9b1e8a0012345601';
const TARGET_ID = '665f1c2e9b1e8a0012345602';
const ADMIN_ID = '665f1c2e9b1e8a0012345603';

const makeQuery = (result: unknown) => {
  const query = {
    sort: jest.fn(),
    skip: jest.fn(),
    limit: jest.fn(),
    lean: jest.fn(),
    exec: jest.fn().mockResolvedValue(result),
  };

  query.sort.mockReturnValue(query);
  query.skip.mockReturnValue(query);
  query.limit.mockReturnValue(query);
  query.lean.mockReturnValue(query);

  return query;
};

describe('AdminReportsService', () => {
  let service: AdminReportsService;

  const reportModel = {
    find: jest.fn(),
    countDocuments: jest.fn(),
    findById: jest.fn(),
    findOneAndUpdate: jest.fn(),
    updateOne: jest.fn(),
  };

  const blogModeration = {
    setHidden: jest.fn(),
    deleteContent: jest.fn(),
  };

  const auditLogs = {
    log: jest.fn(),
  };

  const openReport = {
    _id: new Types.ObjectId(REPORT_ID),
    reporterId: new Types.ObjectId(ADMIN_ID),
    targetType: ReportTargetType.POST,
    targetId: new Types.ObjectId(TARGET_ID),
    reason: 'Spam content',
    status: ReportStatus.OPEN,
  };

  const resolvedReport = {
    ...openReport,
    status: ReportStatus.DISMISSED,
  };

  beforeEach(() => {
    jest.resetAllMocks();

    service = new AdminReportsService(
      reportModel as any,
      blogModeration as any,
      auditLogs as any,
    );

    blogModeration.setHidden.mockResolvedValue(undefined);
    blogModeration.deleteContent.mockResolvedValue(undefined);
    auditLogs.log.mockResolvedValue(undefined);
    reportModel.updateOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
    });
  });

  describe('listReports', () => {
    it('returns paginated reports newest first', async () => {
      const items = [openReport];
      const findQuery = makeQuery(items);

      reportModel.find.mockReturnValue(findQuery);
      reportModel.countDocuments.mockReturnValue({
        exec: jest.fn().mockResolvedValue(15),
      });

      const result = await service.listReports({
        page: 2,
        limit: 5,
      } as any);

      expect(reportModel.find).toHaveBeenCalledWith();
      expect(findQuery.sort).toHaveBeenCalledWith({
        createdAt: -1,
        _id: -1,
      });
      expect(findQuery.skip).toHaveBeenCalledWith(5);
      expect(findQuery.limit).toHaveBeenCalledWith(5);

      expect(result).toEqual({
        items,
        total: 15,
        page: 2,
        limit: 5,
        pages: 3,
      });
    });

    it('rejects unsupported sort fields', async () => {
      await expect(
        service.listReports({
          page: 1,
          limit: 10,
          sort: 'reason:asc',
        } as any),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(reportModel.find).not.toHaveBeenCalled();
    });
  });

  describe('updateReport', () => {
    it('dismisses an open report without hiding its content', async () => {
      reportModel.findById.mockReturnValue(makeQuery(openReport));
      reportModel.findOneAndUpdate.mockReturnValue(
        makeQuery(resolvedReport),
      );

      const result = await service.updateReport(ADMIN_ID, REPORT_ID, {
        status: ReportStatus.DISMISSED,
      });

      expect(reportModel.findOneAndUpdate).toHaveBeenCalled();
      expect(blogModeration.setHidden).not.toHaveBeenCalled();

      expect(auditLogs.log).toHaveBeenCalledWith(
        ADMIN_ID,
        'REPORT_DISMISSED',
        'Report',
        REPORT_ID,
        expect.objectContaining({
          targetType: ReportTargetType.POST,
          status: ReportStatus.DISMISSED,
        }),
      );

      expect(result.report.status).toBe(ReportStatus.DISMISSED);
    });

    it('marks a report as action taken and hides the reported post', async () => {
      const updated = {
        ...openReport,
        status: ReportStatus.ACTION_TAKEN,
      };

      reportModel.findById.mockReturnValue(makeQuery(openReport));
      reportModel.findOneAndUpdate.mockReturnValue(makeQuery(updated));

      const result = await service.updateReport(ADMIN_ID, REPORT_ID, {
        status: ReportStatus.ACTION_TAKEN,
      });

      expect(blogModeration.setHidden).toHaveBeenCalledWith(
        ReportTargetType.POST,
        TARGET_ID,
        true,
      );

      expect(auditLogs.log).toHaveBeenCalledWith(
        ADMIN_ID,
        'REPORT_ACTION_TAKEN',
        'Report',
        REPORT_ID,
        expect.objectContaining({
          targetType: ReportTargetType.POST,
          targetId: TARGET_ID,
          status: ReportStatus.ACTION_TAKEN,
        }),
      );

      expect(result.report.status).toBe(ReportStatus.ACTION_TAKEN);
    });

    it('rejects ACTION_TAKEN for report types not supported by blog moderation', async () => {
      reportModel.findById.mockReturnValue(
        makeQuery({
          ...openReport,
          targetType: ReportTargetType.REVIEW,
        }),
      );

      await expect(
        service.updateReport(ADMIN_ID, REPORT_ID, {
          status: ReportStatus.ACTION_TAKEN,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(reportModel.findOneAndUpdate).not.toHaveBeenCalled();
      expect(auditLogs.log).not.toHaveBeenCalled();
    });

    it('returns 404 when the report does not exist', async () => {
      reportModel.findById.mockReturnValue(makeQuery(null));

      await expect(
        service.updateReport(ADMIN_ID, REPORT_ID, {
          status: ReportStatus.DISMISSED,
        }),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(reportModel.findOneAndUpdate).not.toHaveBeenCalled();
    });

    it('returns 409 when the report was already reviewed', async () => {
      reportModel.findById.mockReturnValue(
        makeQuery(resolvedReport),
      );

      await expect(
        service.updateReport(ADMIN_ID, REPORT_ID, {
          status: ReportStatus.DISMISSED,
        }),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(reportModel.findOneAndUpdate).not.toHaveBeenCalled();
    });

    it('returns 409 when another admin claims the report first', async () => {
      reportModel.findById.mockReturnValue(makeQuery(openReport));
      reportModel.findOneAndUpdate.mockReturnValue(makeQuery(null));

      await expect(
        service.updateReport(ADMIN_ID, REPORT_ID, {
          status: ReportStatus.DISMISSED,
        }),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(auditLogs.log).not.toHaveBeenCalled();
    });

    it('restores OPEN status when hiding the content fails', async () => {
      reportModel.findById.mockReturnValue(makeQuery(openReport));
      reportModel.findOneAndUpdate.mockReturnValue(
        makeQuery({
          ...openReport,
          status: ReportStatus.ACTION_TAKEN,
        }),
      );
      blogModeration.setHidden.mockRejectedValue(
        new NotFoundException('Post not found'),
      );

      await expect(
        service.updateReport(ADMIN_ID, REPORT_ID, {
          status: ReportStatus.ACTION_TAKEN,
        }),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(reportModel.updateOne).toHaveBeenCalledWith(
        {
          _id: new Types.ObjectId(REPORT_ID),
          status: ReportStatus.ACTION_TAKEN,
        },
        { $set: { status: ReportStatus.OPEN } },
      );

      expect(auditLogs.log).not.toHaveBeenCalled();
    });

    it('rejects an invalid report ID', async () => {
      await expect(
        service.updateReport(ADMIN_ID, 'invalid-id', {
          status: ReportStatus.DISMISSED,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(reportModel.findById).not.toHaveBeenCalled();
    });
  });

  describe('deleteContent', () => {
    it('deletes a post through BlogModerationService and audits it', async () => {
      const result = await service.deleteContent(
        ADMIN_ID,
        'POST',
        TARGET_ID,
      );

      expect(blogModeration.deleteContent).toHaveBeenCalledWith(
        'POST',
        TARGET_ID,
      );

      expect(auditLogs.log).toHaveBeenCalledWith(
        ADMIN_ID,
        'CONTENT_DELETED',
        'POST',
        TARGET_ID,
        { contentType: 'POST' },
      );

      expect(result).toEqual({
        message: 'POST deleted successfully',
        type: 'POST',
        id: TARGET_ID,
      });
    });

    it('rejects unsupported content types', async () => {
      await expect(
        service.deleteContent(ADMIN_ID, 'REVIEW', TARGET_ID),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(blogModeration.deleteContent).not.toHaveBeenCalled();
      expect(auditLogs.log).not.toHaveBeenCalled();
    });

    it('rejects an invalid content ID', async () => {
      await expect(
        service.deleteContent(ADMIN_ID, 'POST', 'invalid-id'),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(blogModeration.deleteContent).not.toHaveBeenCalled();
    });

    it('does not audit when the deletion fails', async () => {
      blogModeration.deleteContent.mockRejectedValue(
        new NotFoundException('Post not found'),
      );

      await expect(
        service.deleteContent(ADMIN_ID, 'POST', TARGET_ID),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(auditLogs.log).not.toHaveBeenCalled();
    });
  });
});