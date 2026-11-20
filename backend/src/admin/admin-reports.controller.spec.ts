import { AdminReportsController } from './admin-reports.controller';
import { AdminReportsService } from './admin-reports.service';
import { AdminContentController } from './admin-content.controller';
import { ReportStatus } from '../reports/schemas/report.schema';
import { UpdateAdminReportDto } from './dto/update-admin-report.dto';

describe('AdminReportsController', () => {
  const service = {
    listReports: jest.fn(),
    updateReport: jest.fn(),
    deleteContent: jest.fn(),
  };

  let controller: AdminReportsController;

  const admin = {
    userId: '665f1c2e9b1e8a0012345603',
    email: 'admin@example.com',
    role: 'ADMIN' as any,
  };

  beforeEach(() => {
    jest.clearAllMocks();

    controller = new AdminReportsController(
      service as unknown as AdminReportsService,
    );
  });

  it('delegates GET reports to the service', async () => {
    const query = { page: 1, limit: 10 };
    const expected = {
      items: [],
      total: 0,
      page: 1,
      limit: 10,
      pages: 0,
    };

    service.listReports.mockResolvedValue(expected);

    await expect(controller.list(query)).resolves.toBe(expected);

    expect(service.listReports).toHaveBeenCalledWith(query);
  });

  it('delegates PATCH report with the authenticated admin ID', async () => {
    const dto: UpdateAdminReportDto = {
    status: ReportStatus.DISMISSED,
    };
    const expected = { message: 'Report dismissed successfully' };

    service.updateReport.mockResolvedValue(expected);

    await expect(
      controller.update('665f1c2e9b1e8a0012345601', dto, admin),
    ).resolves.toBe(expected);

    expect(service.updateReport).toHaveBeenCalledWith(
      admin.userId,
      '665f1c2e9b1e8a0012345601',
      dto,
    );
  });
});

describe('AdminContentController', () => {
  const service = {
    deleteContent: jest.fn(),
  };

  let controller: AdminContentController;

  const admin = {
    userId: '665f1c2e9b1e8a0012345603',
    email: 'admin@example.com',
    role: 'ADMIN' as any,
  };

  beforeEach(() => {
    jest.clearAllMocks();

    controller = new AdminContentController(
      service as any,
    );
  });

  it('delegates content deletion with the authenticated admin ID', async () => {
    const expected = { message: 'POST deleted successfully' };
    service.deleteContent.mockResolvedValue(expected);

    await expect(
      controller.delete(
        'POST',
        '665f1c2e9b1e8a0012345602',
        admin,
      ),
    ).resolves.toBe(expected);

    expect(service.deleteContent).toHaveBeenCalledWith(
      admin.userId,
      'POST',
      '665f1c2e9b1e8a0012345602',
    );
  });
});