"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ActivityStreamCard } from "./_components/activity-stream-card";
import { DevicesBreakdownCard } from "./_components/devices-breakdown-card";
import { InsightsHeader } from "./_components/insights-header";
import type {
  DeviceStat,
  DeviceTypeFilter,
  PageStat,
  PaginationInfo,
  PeriodFilter,
  RecentVisit,
  TrendPoint,
  VisitorStats,
  VisitorTypeFilter,
} from "./_components/insights-types";
import { KpiCardsGrid } from "./_components/kpi-cards-grid";
import { LivePulseBanner } from "./_components/live-pulse-banner";
import { TopPagesCard } from "./_components/top-pages-card";
import { TrafficTrendCard } from "./_components/traffic-trend-card";

const InsightsPage = () => {
  const [period, setPeriod] = useState<PeriodFilter>("7d");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(15);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<VisitorTypeFilter>("all");
  const [deviceFilter, setDeviceFilter] = useState<DeviceTypeFilter>("all");
  const [pathFilter, setPathFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<VisitorStats | null>(null);
  const [trend, setTrend] = useState<TrendPoint[]>([]);
  const [topPages, setTopPages] = useState<PageStat[]>([]);
  const [devices, setDevices] = useState<DeviceStat[]>([]);
  const [recentVisits, setRecentVisits] = useState<RecentVisit[]>([]);
  const [tableSize, setTableSize] = useState("under 1 MB");
  const [pagination, setPagination] = useState<PaginationInfo>({
    page: 1,
    limit: 15,
    totalCount: 0,
    guestCount: 0,
    memberCount: 0,
    totalPages: 1,
  });

  const searchDebounceRef = useRef<NodeJS.Timeout | null>(null);

  const fetchAnalytics = useCallback(
    async (
      targetPage = page,
      targetLimit = limit,
      targetSearch = search,
      targetType = typeFilter,
      targetDevice = deviceFilter,
      targetPath = pathFilter,
    ) => {
      try {
        setLoading(true);
        const params = new URLSearchParams({
          period,
          page: String(targetPage),
          limit: String(targetLimit),
        });

        if (targetSearch.trim()) params.append("search", targetSearch.trim());
        if (targetType !== "all") params.append("type", targetType);
        if (targetDevice !== "all") params.append("device", targetDevice);
        if (targetPath.trim()) params.append("path", targetPath.trim());

        const res = await fetch(`/api/admin/insights?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to load telemetry insights");
        }
        setStats(data.stats);
        setTrend(data.trend || []);
        setTopPages(data.topPages || []);
        setDevices(data.devices || []);
        setRecentVisits(data.recentVisits || []);
        setTableSize(data.tableSize || "under 1 MB");
        if (data.pagination) {
          setPagination(data.pagination);
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Error loading visitor telemetry";
        toast.error(msg);
      } finally {
        setLoading(false);
      }
    },
    [period, page, limit, search, typeFilter, deviceFilter, pathFilter],
  );

  useEffect(() => {
    fetchAnalytics();
    const interval = setInterval(() => {
      fetchAnalytics();
    }, 20000);
    return () => clearInterval(interval);
  }, [fetchAnalytics]);

  const handleSearchChange = (value: string) => {
    setSearch(value);
    setPage(1);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      fetchAnalytics(1, limit, value, typeFilter, deviceFilter, pathFilter);
    }, 350);
  };

  const handleClearFilters = () => {
    setSearch("");
    setTypeFilter("all");
    setDeviceFilter("all");
    setPathFilter("");
    setPage(1);
    fetchAnalytics(1, limit, "", "all", "all", "");
  };

  const handlePageChange = (newPage: number) => {
    if (newPage < 1 || newPage > pagination.totalPages) return;
    setPage(newPage);
  };

  const handlePeriodChange = (newPeriod: PeriodFilter) => {
    setPeriod(newPeriod);
    setPage(1);
  };

  const isFiltered = Boolean(
    search.trim() ||
      typeFilter !== "all" ||
      deviceFilter !== "all" ||
      pathFilter.trim(),
  );

  return (
    <div className="flex flex-col gap-5 sm:gap-6 max-w-7xl mx-auto w-full pb-16 min-w-0">
      <InsightsHeader
        period={period}
        tableSize={tableSize}
        loading={loading}
        onPeriodChange={handlePeriodChange}
        onRefresh={() => fetchAnalytics(page, limit)}
      />

      <LivePulseBanner live={stats?.live} />

      <KpiCardsGrid stats={stats} loading={loading} />

      <TrafficTrendCard trend={trend} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
        <TopPagesCard
          topPages={topPages}
          totalPageviews={stats?.totalPageviews ?? 0}
          onSelectPath={(path) => {
            setPathFilter(path);
            setPage(1);
          }}
        />
        <DevicesBreakdownCard devices={devices} />
      </div>

      <ActivityStreamCard
        recentVisits={recentVisits}
        pagination={pagination}
        loading={loading}
        limit={limit}
        search={search}
        typeFilter={typeFilter}
        deviceFilter={deviceFilter}
        pathFilter={pathFilter}
        isFiltered={isFiltered}
        onLimitChange={(newLimit) => {
          setLimit(newLimit);
          setPage(1);
        }}
        onSearchChange={handleSearchChange}
        onTypeFilterChange={(newType) => {
          setTypeFilter(newType);
          setPage(1);
        }}
        onDeviceFilterChange={(newDevice) => {
          setDeviceFilter(newDevice);
          setPage(1);
        }}
        onClearPathFilter={() => setPathFilter("")}
        onClearAllFilters={handleClearFilters}
        onPageChange={handlePageChange}
      />
    </div>
  );
};

export default InsightsPage;
