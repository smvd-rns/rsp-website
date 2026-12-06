"use client";

import { Monitor, Smartphone, Tablet } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { calculatePercentage, type DeviceStat } from "./insights-types";

interface DevicesBreakdownCardProps {
  devices: DeviceStat[];
}

export const DevicesBreakdownCard = ({
  devices,
}: DevicesBreakdownCardProps) => {
  const total = devices.reduce((acc, curr) => acc + curr.count, 0) || 1;

  return (
    <Card className="rounded-2xl border border-border bg-card shadow-2xs flex flex-col justify-between min-w-0">
      <div>
        <CardHeader className="border-b border-border/60 p-4 sm:p-5">
          <CardTitle className="text-base font-bold text-foreground flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-primary shrink-0" />
            Visitor Devices
          </CardTitle>
          <CardDescription className="text-xs text-muted-foreground">
            Distribution across mobile, desktop, and tablets
          </CardDescription>
        </CardHeader>

        <CardContent className="p-4 sm:p-5 space-y-3">
          {devices.length === 0 ? (
            <p className="text-xs text-muted-foreground py-6 text-center">
              No device data yet.
            </p>
          ) : (
            devices.map((d) => {
              const pct = calculatePercentage(d.count, total);
              const Icon =
                d.device === "mobile"
                  ? Smartphone
                  : d.device === "tablet"
                    ? Tablet
                    : Monitor;

              return (
                <div
                  key={d.device}
                  className="p-3 rounded-xl bg-muted/40 border border-border/80 transition"
                >
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="capitalize font-semibold text-foreground flex items-center gap-2">
                      <Icon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                      {d.device}
                    </span>
                    <span className="font-bold text-foreground tabular-nums">
                      {d.count.toLocaleString()}{" "}
                      <span className="text-muted-foreground font-normal">
                        ({pct}%)
                      </span>
                    </span>
                  </div>
                  <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-primary h-2 rounded-full transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </div>

      <div className="p-4 sm:p-5 pt-0">
        <div className="p-3 rounded-xl bg-muted/30 border border-border/60 text-[11px] text-muted-foreground leading-relaxed">
          <span className="font-semibold text-foreground block mb-0.5">
            Privacy Classification:
          </span>
          <strong>Guest (G):</strong> Anonymous reader exploring discourses or
          portal.
          <br />
          <strong>Devotee (D):</strong> Signed-in member with active session.
        </div>
      </div>
    </Card>
  );
};
