"use client";

import { Eye } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { calculatePercentage, type PageStat } from "./insights-types";

interface TopPagesCardProps {
  topPages: PageStat[];
  totalPageviews: number;
  onSelectPath: (path: string) => void;
}

export const TopPagesCard = ({
  topPages,
  totalPageviews,
  onSelectPath,
}: TopPagesCardProps) => {
  return (
    <Card className="lg:col-span-2 rounded-2xl border border-border bg-card shadow-2xs min-w-0 overflow-hidden">
      <CardHeader className="border-b border-border/60 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="min-w-0">
          <CardTitle className="text-base font-bold text-foreground flex items-center gap-2">
            <Eye className="w-4 h-4 text-primary shrink-0" />
            Most Visited Pages
          </CardTitle>
          <CardDescription className="text-xs text-muted-foreground">
            Distribution between public guests and authenticated devotees
          </CardDescription>
        </div>
        <Badge
          variant="outline"
          className="text-xs font-medium self-start sm:self-auto shrink-0 tabular-nums"
        >
          Total Pageviews:{" "}
          <strong className="ml-1 text-foreground">
            {totalPageviews.toLocaleString()}
          </strong>
        </Badge>
      </CardHeader>

      <CardContent className="p-0">
        {topPages.length === 0 ? (
          <div className="py-10 text-center text-muted-foreground text-xs font-medium">
            No visits recorded yet for this time window.
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-border/60">
              {topPages.map((pageItem) => {
                const totalSplit =
                  pageItem.guestVisitors + pageItem.loggedInVisitors;
                const guestPct = calculatePercentage(
                  pageItem.guestVisitors,
                  totalSplit,
                );

                return (
                  <div key={pageItem.path} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onSelectPath(pageItem.path)}
                        className="font-mono text-xs font-semibold text-foreground px-2 py-1 rounded-md bg-muted/60 hover:bg-primary/10 hover:text-primary border border-border truncate max-w-full text-left cursor-pointer transition"
                        title={`Click to filter live stream by ${pageItem.path}`}
                      >
                        {pageItem.path}
                      </button>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-bold text-foreground tabular-nums">
                          {pageItem.views.toLocaleString()}
                          <span className="text-[10px] font-normal text-muted-foreground ml-1">
                            views
                          </span>
                        </div>
                        <div className="text-xs font-bold text-primary tabular-nums">
                          {pageItem.visitors.toLocaleString()} unique
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="w-full h-1.5 rounded-full bg-primary/20 overflow-hidden flex">
                        <div
                          className="h-full bg-muted-foreground/50"
                          style={{ width: `${guestPct}%` }}
                        />
                        <div
                          className="h-full bg-primary"
                          style={{ width: `${100 - guestPct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] tabular-nums">
                        <span className="text-muted-foreground font-medium">
                          {pageItem.guestVisitors.toLocaleString()} Guest
                        </span>
                        <span className="text-primary font-semibold">
                          {pageItem.loggedInVisitors.toLocaleString()} Devotee
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm table-fixed">
                <thead className="bg-muted/40 text-[11px] uppercase font-bold text-muted-foreground border-b border-border">
                  <tr>
                    <th className="px-4 py-3 w-[44%]">Page Path</th>
                    <th className="px-3 py-3 text-right w-[14%]">Views</th>
                    <th className="px-3 py-3 text-right w-[16%]">Unique</th>
                    <th className="px-4 py-3 text-right w-[26%]">
                      Guest vs Devotee
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {topPages.map((pageItem) => {
                    const totalSplit =
                      pageItem.guestVisitors + pageItem.loggedInVisitors;
                    const guestPct = calculatePercentage(
                      pageItem.guestVisitors,
                      totalSplit,
                    );

                    return (
                      <tr
                        key={pageItem.path}
                        className="hover:bg-muted/30 transition"
                      >
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-foreground">
                          <button
                            type="button"
                            onClick={() => onSelectPath(pageItem.path)}
                            className="inline-block px-2 py-0.5 rounded-md bg-muted/60 hover:bg-primary/10 hover:text-primary border border-border max-w-full truncate transition text-left cursor-pointer align-middle"
                            title={`Click to filter live stream by ${pageItem.path}`}
                          >
                            {pageItem.path}
                          </button>
                        </td>
                        <td className="px-3 py-3 text-right font-bold text-foreground tabular-nums">
                          {pageItem.views.toLocaleString()}
                        </td>
                        <td className="px-3 py-3 text-right font-extrabold text-primary tabular-nums">
                          {pageItem.visitors.toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex flex-col items-end gap-1">
                            <div className="flex items-center gap-1.5 text-[11px] tabular-nums whitespace-nowrap">
                              <span className="px-1.5 py-0.5 rounded bg-muted text-muted-foreground border border-border font-semibold">
                                {pageItem.guestVisitors.toLocaleString()} G
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 font-semibold">
                                {pageItem.loggedInVisitors.toLocaleString()} D
                              </span>
                            </div>
                            <div className="w-24 h-1 rounded-full bg-primary/20 overflow-hidden flex">
                              <div
                                className="h-full bg-muted-foreground/50"
                                style={{ width: `${guestPct}%` }}
                              />
                              <div
                                className="h-full bg-primary"
                                style={{ width: `${100 - guestPct}%` }}
                              />
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
};
