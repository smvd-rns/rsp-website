"use client";

import {
  ChevronLeft,
  ChevronRight,
  Clock,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  type DeviceTypeFilter,
  formatVisitTimestamp,
  type PaginationInfo,
  type RecentVisit,
  type VisitorTypeFilter,
} from "./insights-types";

interface ActivityStreamCardProps {
  recentVisits: RecentVisit[];
  pagination: PaginationInfo;
  loading: boolean;
  limit: number;
  search: string;
  typeFilter: VisitorTypeFilter;
  deviceFilter: DeviceTypeFilter;
  pathFilter: string;
  isFiltered: boolean;
  onLimitChange: (limit: number) => void;
  onSearchChange: (search: string) => void;
  onTypeFilterChange: (type: VisitorTypeFilter) => void;
  onDeviceFilterChange: (device: DeviceTypeFilter) => void;
  onClearPathFilter: () => void;
  onClearAllFilters: () => void;
  onPageChange: (page: number) => void;
}

export const ActivityStreamCard = ({
  recentVisits,
  pagination,
  loading,
  limit,
  search,
  typeFilter,
  deviceFilter,
  pathFilter,
  isFiltered,
  onLimitChange,
  onSearchChange,
  onTypeFilterChange,
  onDeviceFilterChange,
  onClearPathFilter,
  onClearAllFilters,
  onPageChange,
}: ActivityStreamCardProps) => {
  return (
    <Card className="rounded-2xl border border-border bg-card shadow-2xs min-w-0">
      <CardHeader className="border-b border-border/60 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <CardTitle className="text-base font-bold text-foreground flex items-center gap-2">
            <Clock className="w-4 h-4 text-primary shrink-0" />
            Live Visitor Activity Stream
          </CardTitle>
          <CardDescription className="text-xs text-muted-foreground">
            Paginated real-time log of visits with instant search and filters
          </CardDescription>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="text-xs text-muted-foreground">Rows:</span>
          <select
            value={limit}
            onChange={(e) => onLimitChange(Number(e.target.value))}
            className="bg-muted text-foreground border border-border rounded-lg px-2.5 py-1 text-xs outline-none cursor-pointer"
          >
            <option value={10}>10</option>
            <option value={15}>15</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
          </select>
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-5 space-y-4">
        {/* Filters Bar */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search by path, email, or referrer..."
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              className="pl-8 pr-8 text-xs rounded-xl h-9"
            />
            {search && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
            <select
              value={typeFilter}
              onChange={(e) =>
                onTypeFilterChange(e.target.value as VisitorTypeFilter)
              }
              className="bg-muted text-foreground border border-border rounded-xl px-3 py-1.5 text-xs outline-none cursor-pointer h-9"
            >
              <option value="all">All Visitors</option>
              <option value="guest">Guests Only</option>
              <option value="member">Devotees Only</option>
            </select>

            <select
              value={deviceFilter}
              onChange={(e) =>
                onDeviceFilterChange(e.target.value as DeviceTypeFilter)
              }
              className="bg-muted text-foreground border border-border rounded-xl px-3 py-1.5 text-xs outline-none cursor-pointer h-9"
            >
              <option value="all">All Devices</option>
              <option value="mobile">Mobile</option>
              <option value="desktop">Desktop</option>
              <option value="tablet">Tablet</option>
            </select>

            {isFiltered && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onClearAllFilters}
                className="col-span-2 sm:col-span-1 h-9 px-2.5 text-xs text-muted-foreground hover:text-foreground gap-1 cursor-pointer"
                title="Reset all filters"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </Button>
            )}
          </div>
        </div>

        {pathFilter && (
          <div className="flex items-center gap-2 p-2.5 rounded-xl bg-primary/10 border border-primary/20 text-xs text-primary">
            <span className="truncate">
              Filtered by path: <strong>{pathFilter}</strong>
            </span>
            <button
              type="button"
              onClick={onClearPathFilter}
              className="ml-auto hover:opacity-80 p-0.5 shrink-0 cursor-pointer"
              aria-label="Clear path filter"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Mobile Card View */}
        <div className="md:hidden space-y-2.5">
          {recentVisits.length === 0 ? (
            <div className="rounded-xl border border-border py-10 text-center text-muted-foreground text-xs">
              {loading
                ? "Loading telemetry stream..."
                : "No visit entries match your active criteria."}
            </div>
          ) : (
            recentVisits.map((visit) => {
              const formattedDate = formatVisitTimestamp(visit.created_at);
              return (
                <div
                  key={visit.id}
                  className="p-3.5 rounded-xl border border-border bg-muted/20 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      {visit.is_logged_in ? (
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Badge
                            variant="outline"
                            className="border-primary/30 text-primary bg-primary/5 text-[10px] font-semibold shrink-0"
                          >
                            Devotee
                          </Badge>
                          <span className="text-xs font-medium text-foreground truncate">
                            {visit.user_email ||
                              `ID #${visit.visitor_id.slice(0, 8)}`}
                          </span>
                        </div>
                      ) : (
                        <span className="inline-block px-2 py-0.5 rounded bg-muted text-muted-foreground text-[10px] font-medium border border-border">
                          Guest ({visit.visitor_id.slice(0, 6)})
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-mono text-muted-foreground shrink-0">
                      {formattedDate}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <div className="font-mono text-xs font-semibold text-foreground truncate">
                      {visit.page_path}
                    </div>
                    {visit.page_title && (
                      <div className="text-[11px] text-muted-foreground truncate">
                        {visit.page_title}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/50 text-[11px] text-muted-foreground">
                    <span className="capitalize truncate">
                      {visit.device_type} · {visit.browser || "Unknown"} (
                      {visit.os || "OS"})
                    </span>
                    {visit.referrer ? (
                      <a
                        href={visit.referrer}
                        target="_blank"
                        rel="noreferrer"
                        className="hover:underline text-primary truncate max-w-[140px] shrink-0"
                      >
                        {visit.referrer.replace(/^https?:\/\//, "")}
                      </a>
                    ) : (
                      <span className="italic text-muted-foreground/60 shrink-0">
                        Direct
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block rounded-xl border border-border overflow-hidden overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/50 text-[11px] uppercase font-bold text-muted-foreground border-b border-border">
              <tr>
                <th className="px-3.5 py-3">Time</th>
                <th className="px-3.5 py-3">User</th>
                <th className="px-3.5 py-3">Page & Title</th>
                <th className="px-3.5 py-3">Device & Browser</th>
                <th className="px-3.5 py-3">Referrer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {recentVisits.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-10 text-center text-muted-foreground text-xs"
                  >
                    {loading
                      ? "Loading telemetry stream..."
                      : "No visit entries match your active criteria."}
                  </td>
                </tr>
              ) : (
                recentVisits.map((visit) => {
                  const formattedDate = formatVisitTimestamp(visit.created_at);

                  return (
                    <tr key={visit.id} className="hover:bg-muted/30 transition">
                      <td className="px-3.5 py-2.5 text-muted-foreground font-mono whitespace-nowrap">
                        {formattedDate}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        {visit.is_logged_in ? (
                          <div className="flex items-center gap-1.5">
                            <Badge
                              variant="outline"
                              className="border-primary/30 text-primary bg-primary/5 text-[10px] font-semibold"
                            >
                              Devotee
                            </Badge>
                            <span className="font-medium text-foreground max-w-[140px] truncate">
                              {visit.user_email ||
                                `ID #${visit.visitor_id.slice(0, 8)}`}
                            </span>
                          </div>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-muted text-muted-foreground text-[10px] font-medium border border-border">
                            Guest ({visit.visitor_id.slice(0, 6)})
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 max-w-xs">
                        <div className="font-mono font-semibold text-foreground truncate">
                          {visit.page_path}
                        </div>
                        {visit.page_title && (
                          <div className="text-[11px] text-muted-foreground truncate">
                            {visit.page_title}
                          </div>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <span className="capitalize font-medium text-foreground">
                          {visit.device_type}
                        </span>{" "}
                        <span className="text-muted-foreground">
                          ({visit.browser || "Unknown"} on {visit.os || "OS"})
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 text-muted-foreground max-w-[180px] truncate">
                        {visit.referrer ? (
                          <a
                            href={visit.referrer}
                            target="_blank"
                            rel="noreferrer"
                            className="hover:underline text-primary"
                          >
                            {visit.referrer.replace(/^https?:\/\//, "")}
                          </a>
                        ) : (
                          <span className="text-muted-foreground/60 italic">
                            Direct / Bookmark
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          <span className="text-xs text-muted-foreground tabular-nums">
            Showing page{" "}
            <strong className="text-foreground">{pagination.page}</strong> of{" "}
            <strong className="text-foreground">{pagination.totalPages}</strong>{" "}
            ({pagination.totalCount.toLocaleString()} total logged events)
          </span>

          <div className="flex items-center gap-1.5 self-end sm:self-auto">
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page <= 1 || loading}
              onClick={() => onPageChange(pagination.page - 1)}
              className="h-8 px-2.5 text-xs rounded-lg cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5 mr-1" />
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => onPageChange(pagination.page + 1)}
              className="h-8 px-2.5 text-xs rounded-lg cursor-pointer"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5 ml-1" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
