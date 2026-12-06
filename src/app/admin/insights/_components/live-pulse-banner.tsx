"use client";

import { Bot, Clock, Radio } from "lucide-react";
import type { LiveStats } from "./insights-types";

interface LivePulseBannerProps {
  live?: LiveStats;
}

export const LivePulseBanner = ({ live }: LivePulseBannerProps) => {
  const liveHumans5m = live?.liveHumans5m ?? 0;
  const liveBots5m = live?.liveBots5m ?? 0;
  const liveHumans15m = live?.liveHumans15m ?? 0;

  return (
    <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl bg-success/10 border border-success/25">
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <span className="relative flex h-3 w-3 shrink-0 mt-1 sm:mt-0">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-75" />
          <span className="relative inline-flex rounded-full h-3 w-3 bg-success" />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-bold text-foreground">
              Active Live Right Now
            </span>
            <span className="text-xs text-muted-foreground font-normal">
              (past 5 mins)
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Real-time pulse of devotees & visitors browsing your site
            (auto-updates every 20s)
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 lg:flex lg:flex-wrap items-center gap-2 w-full lg:w-auto shrink-0">
        <div className="flex items-center justify-between sm:justify-start gap-2 px-3 py-2 rounded-xl bg-card border border-border shadow-2xs">
          <span className="text-xs text-muted-foreground font-medium flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-success shrink-0" />
            Live Humans
          </span>
          <strong className="text-sm font-black text-success tabular-nums">
            {liveHumans5m} active
          </strong>
        </div>

        <div className="flex items-center justify-between sm:justify-start gap-2 px-3 py-2 rounded-xl bg-card border border-border shadow-2xs">
          <span className="text-xs text-muted-foreground font-medium flex items-center gap-1.5">
            <Bot className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
            Bots / Crawlers
          </span>
          <strong className="text-sm font-semibold text-foreground tabular-nums">
            {liveBots5m}
          </strong>
        </div>

        <div className="flex items-center justify-between sm:justify-start gap-2 px-3 py-2 rounded-xl bg-card border border-border shadow-2xs">
          <span className="text-xs text-muted-foreground font-medium flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-primary shrink-0" />
            Past 15m
          </span>
          <strong className="text-sm font-bold text-foreground tabular-nums">
            {liveHumans15m} humans
          </strong>
        </div>
      </div>
    </div>
  );
};
