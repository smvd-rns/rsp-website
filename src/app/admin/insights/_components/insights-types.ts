export type PeriodFilter = "today" | "7d" | "30d" | "all";
export type VisitorTypeFilter = "all" | "guest" | "member";
export type DeviceTypeFilter = "all" | "mobile" | "desktop" | "tablet";

export interface LiveStats {
  liveHumans5m: number;
  liveBots5m: number;
  liveHumans15m: number;
  liveBots15m: number;
}

export interface VisitorStats {
  totalVisitors: number;
  guestVisitors: number;
  loggedInVisitors: number;
  totalPageviews: number;
  discourseVisitors: number;
  donateVisitors: number;
  botVisitors?: number;
  botPageviews?: number;
  totalAllVisitors?: number;
  totalAllPageviews?: number;
  live?: LiveStats;
}

export interface TrendPoint {
  date: string;
  visitors: number;
  guestVisitors: number;
  loggedInVisitors: number;
  pageviews: number;
}

export interface PageStat {
  path: string;
  views: number;
  visitors: number;
  guestVisitors: number;
  loggedInVisitors: number;
}

export interface DeviceStat {
  device: string;
  count: number;
}

export interface RecentVisit {
  id: string;
  created_at: string;
  visitor_id: string;
  page_path: string;
  page_title: string | null;
  is_logged_in: boolean;
  user_email: string | null;
  user_role: string | null;
  device_type: string;
  browser: string;
  os: string;
  referrer: string | null;
}

export interface PaginationInfo {
  page: number;
  limit: number;
  totalCount: number;
  guestCount?: number;
  memberCount?: number;
  totalPages: number;
}

export const formatVisitTimestamp = (isoDate: string): string => {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
};

export const formatShortDay = (isoDate: string): string => {
  const date = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
  });
};

export const calculatePercentage = (part: number, total: number): number => {
  if (total <= 0) return 0;
  return Math.round((part / total) * 100);
};
