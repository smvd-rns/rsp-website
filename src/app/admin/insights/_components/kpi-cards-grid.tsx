"use client";

import { Bot, Globe, Headphones, ShieldCheck, Users } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { VisitorStats } from "./insights-types";

interface KpiCardsGridProps {
  stats: VisitorStats | null;
  loading: boolean;
}

export const KpiCardsGrid = ({ stats, loading }: KpiCardsGridProps) => {
  const cards = [
    {
      title: "Real Unique Visitors",
      value: stats?.totalVisitors ?? 0,
      desc: "Unique devices browsing portal",
      icon: Users,
    },
    {
      title: "Guests & Listeners",
      value: stats?.guestVisitors ?? 0,
      desc: "Public unauthenticated viewers",
      icon: Globe,
    },
    {
      title: "Logged-in Devotees",
      value: stats?.loggedInVisitors ?? 0,
      desc: "Registered & verified devotee accounts",
      icon: ShieldCheck,
    },
    {
      title: "Bots & Crawlers Filtered",
      value: stats?.botPageviews ?? 0,
      desc: "WhatsApp, Google, Meta link crawlers",
      icon: Bot,
    },
    {
      title: "Discourse & Category Views",
      value: stats?.discourseVisitors ?? 0,
      desc: "Explored lectures & recordings",
      icon: Headphones,
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4">
      {cards.map((card, index) => {
        const Icon = card.icon;
        const isLastOnSm = index === cards.length - 1;
        return (
          <Card
            key={card.title}
            className={`rounded-2xl border border-border bg-card shadow-2xs hover:border-primary/40 transition-all duration-200 ${
              isLastOnSm ? "sm:col-span-2 lg:col-span-1" : ""
            }`}
          >
            <CardContent className="p-4 sm:p-5 flex flex-col justify-between h-full gap-4">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground leading-snug">
                  {card.title}
                </span>
                <div className="p-2 rounded-xl bg-primary/10 text-primary border border-primary/20 shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
              </div>

              <div>
                <div className="text-2xl sm:text-3xl font-black text-foreground tracking-tight font-heading tabular-nums">
                  {loading && !stats ? (
                    <span className="inline-block h-8 w-20 rounded-lg bg-muted animate-pulse" />
                  ) : (
                    card.value.toLocaleString()
                  )}
                </div>
                <p className="text-xs text-muted-foreground mt-1 leading-snug">
                  {card.desc}
                </p>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
};
