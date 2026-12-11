export type ReportTargetType = 'POST' | 'COMMENT' | 'REVIEW' | 'ITINERARY';
export type ReportStatus = 'OPEN' | 'DISMISSED' | 'ACTION_TAKEN';

export interface AdminReportItem {
  _id: string;
  reporterId: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
  status: ReportStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AdminReportList {
  items: AdminReportItem[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface ReportReviewResult {
  message: string;
  report: AdminReportItem;
}

export interface ContentDeleteResult {
  message: string;
  type: 'POST' | 'COMMENT';
  id: string;
}