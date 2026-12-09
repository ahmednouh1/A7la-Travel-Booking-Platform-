/** One row of GET /admin/audit-logs (backend AuditLog, returned as a raw lean document). */
export type AuditLogEntry = {
  _id: string;
  actorId: string;
  action: string;
  targetType: string;
  targetId?: string;
  details?: Record<string, unknown>;
  createdAt: string;
};

/** GET /admin/audit-logs response (AuditLogsService.findAll). */
export type PaginatedAuditLogs = {
  items: AuditLogEntry[];
  total: number;
  page: number;
  limit: number;
  pages: number;
};