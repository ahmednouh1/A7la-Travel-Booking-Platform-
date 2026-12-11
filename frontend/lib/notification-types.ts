export type NotificationItem = {
  _id: string;
  type: string;
  message: string;
  isRead: boolean;
  createdAt: string;
};

export type NotificationList = {
  items: NotificationItem[];
  total: number;
  unreadCount: number;
  page: number;
  limit: number;
};