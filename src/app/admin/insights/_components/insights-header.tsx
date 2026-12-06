"use client";

import { ArrowLeft, Database, RefreshCw, Zap } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { PeriodFilter } from "./insights-types";

interface InsightsHeaderProps {
  period: PeriodFilter;
  tableSize: string;
  loading: boolean;
  onPeriodChange: (period: PeriodFilter) => void;
  onRefresh: () => void;
}

const PERIOD_OPTIONS: Array<{
  value: PeriodFilter;
  label: string;
  shortLabel: string;
}> = [
  { value: "today", label: "Today", shortLabel: "Today" },
  { value: "7d", label: "Last 7 Days", shortLabel: "7D" },
  { value: "30d", label: "30 Days", shortLabel: "30D" },
  { value: "all", label: "All Time", shortLabel: "All" },
];

export const InsightsHeader = ({
  period,
  tableSize,
  loading,
  onPeriodChange,
  onRefresh,
}: InsightsHeaderProps) => {
  return (
    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 p-4 sm:p-6 rounded-2xl bg-card border border-border shadow-2xs">
      <div className="flex items-start sm:items-center gap-3.5 min-w-0">
        <Link
          href="/admin"
          className="p-2.5 rounded-xl bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground transition border border-border shadow-2xs shrink-0"
          title="Back to Admin Dashboard"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-lg sm:text-2xl font-black text-foreground tracking-tight font-heading">
              Platform Insights & Telemetry
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-primary/10 text-primary border border-primary/20 shadow-2xs">
              <Zap className="w-3 h-3 text-primary" />
              Self-Hosted Live
            </span>
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-muted text-muted-foreground border border-border"
              title="PostgreSQL relation storage footprint"
            >
              <Database className="w-3 h-3 shrink-0" />
              DB Space:{" "}
              <strong className="text-foreground font-semibold">
                {tableSize}
              </strong>
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
            Zero third-party tracking. Real-time telemetry on visitors, guest
            explorers, registered devotees, and discourse reach.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 w-full lg:w-auto shrink-0">
        <div className="grid grid-cols-4 sm:inline-flex flex-1 sm:flex-initial rounded-xl bg-muted/80 p-1 border border-border text-xs font-medium">
          {PERIOD_OPTIONS.map((opt) => {
            const isActive = period === opt.value;
            return (
              <button
                type="button"
                key={opt.value}
                onClick={() => onPeriodChange(opt.value)}
                className={`px-2.5 sm:px-3 py-1.5 rounded-lg transition text-xs cursor-pointer whitespace-nowrap ${
                  isActive
                    ? "bg-card text-foreground shadow-2xs border border-border font-bold"
                    : "text-muted-foreground hover:text-foreground border border-transparent"
                }`}
              >
                <span className="sm:hidden">{opt.shortLabel}</span>
                <span className="hidden sm:inline">{opt.label}</span>
              </button>
            );
          })}
        </div>

        <Button
          variant="outline"
          size="icon"
          onClick={onRefresh}
          disabled={loading}
          className="rounded-xl h-9 w-9 shrink-0 cursor-pointer"
          title="Refresh Telemetry"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 text-muted-foreground ${loading ? "animate-spin" : ""}`}
          />
        </Button>
      </div>
    </div>
  );
};
