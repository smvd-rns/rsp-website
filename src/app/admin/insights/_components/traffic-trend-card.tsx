"use client";

import { BarChart3 } from "lucide-react";
import { useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatShortDay, type TrendPoint } from "./insights-types";

interface TrafficTrendCardProps {
  trend: TrendPoint[];
}

export const TrafficTrendCard = ({ trend }: TrafficTrendCardProps) => {
  const [metric, setMetric] = useState<"visitors" | "pageviews">("visitors");

  const displayPoints = trend.slice(-14);
  const maxVal = Math.max(
    1,
    ...displayPoints.map((pt) =>
      metric === "visitors" ? pt.visitors : pt.pageviews,
    ),
  );

  return (
    <Card className="rounded-2xl border border-border bg-card shadow-2xs min-w-0">
      <CardHeader className="border-b border-border/60 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <CardTitle className="text-base font-bold text-foreground flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-primary shrink-0" />
            Daily Traffic Trend
          </CardTitle>
          <CardDescription className="text-xs text-muted-foreground">
            {displayPoints.length > 0
              ? `Showing last ${displayPoints.length} active day${displayPoints.length === 1 ? "" : "s"}`
              : "Daily breakdown of visitors and pageviews"}
          </CardDescription>
        </div>

        <div className="inline-flex rounded-xl bg-muted/80 p-1 border border-border text-xs font-medium self-start sm:self-auto">
          {(["visitors", "pageviews"] as const).map((m) => (
            <button
              type="button"
              key={m}
              onClick={() => setMetric(m)}
              className={`px-3 py-1 rounded-lg transition capitalize cursor-pointer ${
                metric === m
                  ? "bg-card text-foreground shadow-2xs border border-border font-bold"
                  : "text-muted-foreground hover:text-foreground border border-transparent"
              }`}
            >
              {m === "visitors" ? "Unique Visitors" : "Pageviews"}
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-5">
        {displayPoints.length === 0 ? (
          <div className="py-10 text-center text-xs text-muted-foreground">
            No daily trend data recorded yet for this period.
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-end gap-1.5 sm:gap-2.5 h-36 sm:h-44 pt-4">
              {displayPoints.map((pt) => {
                const value =
                  metric === "visitors" ? pt.visitors : pt.pageviews;
                const heightPct = Math.max(
                  6,
                  Math.round((value / maxVal) * 100),
                );
                const guestPct =
                  metric === "visitors" && value > 0
                    ? Math.round((pt.guestVisitors / value) * 100)
                    : 100;

                return (
                  <div
                    key={pt.date}
                    className="group relative flex-1 flex flex-col items-center justify-end h-full min-w-0"
                    title={`${formatShortDay(pt.date)}: ${pt.visitors.toLocaleString()} visitors (${pt.guestVisitors} guests, ${pt.loggedInVisitors} devotees) · ${pt.pageviews.toLocaleString()} views`}
                  >
                    <span className="text-[10px] font-bold text-muted-foreground group-hover:text-foreground mb-1 tabular-nums truncate max-w-full transition-colors">
                      {value.toLocaleString()}
                    </span>
                    <div
                      className="w-full max-w-10 rounded-t-lg bg-primary/20 group-hover:bg-primary/30 transition-all overflow-hidden flex flex-col justify-end border border-primary/20"
                      style={{ height: `${heightPct}%` }}
                    >
                      {metric === "visitors" ? (
                        <>
                          <div
                            className="w-full bg-primary transition-all"
                            style={{ height: `${100 - guestPct}%` }}
                          />
                          <div
                            className="w-full bg-primary/70 group-hover:bg-primary transition-all"
                            style={{ height: `${guestPct}%` }}
                          />
                        </>
                      ) : (
                        <div className="w-full h-full bg-primary/80 group-hover:bg-primary transition-all" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2.5 border-t border-border/60 pt-2">
              {displayPoints.map((pt) => (
                <div
                  key={pt.date}
                  className="flex-1 text-center text-[10px] text-muted-foreground font-medium truncate min-w-0"
                >
                  {formatShortDay(pt.date)}
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
