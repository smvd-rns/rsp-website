"use client";

import { Award, Clock, Flame, Plus, Shield, Users } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ActiveUsersTab } from "@/components/admin/users/active-users-tab";
import { useActiveUsers } from "@/components/admin/users/hooks/use-active-users";
import { useRequests } from "@/components/admin/users/hooks/use-requests";
import { useWhitelist } from "@/components/admin/users/hooks/use-whitelist";
import { isBrahmacariRequest, RequestsTab } from "@/components/admin/users/requests-tab";
import { WhitelistTab } from "@/components/admin/users/whitelist-tab";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

function UsersPageContent() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab");
  const defaultTab =
    initialTab === "requests" || initialTab === "whitelist"
      ? initialTab
      : "active";

  const activeUsersHook = useActiveUsers();
  const whitelistHook = useWhitelist();
  const requestsHook = useRequests(activeUsersHook.invalidate);

  const pendingCount = requestsHook.requests.filter(
    (req) => req.status === "pending" && isBrahmacariRequest(req),
  ).length;

  return (
    <div className="flex flex-col gap-6 max-w-7xl mx-auto w-full pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-5 rounded-2xl bg-card border border-border shadow-xs">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shrink-0 shadow-xs">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground font-heading">
              User Management & Access Control
            </h1>
            <p className="text-xs text-muted-foreground">
              Review devotee registrations, verify Brahmacari & Aspiring Brahmacari requests, and manage access.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            asChild
            size="sm"
            className="rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-semibold px-4 h-9 cursor-pointer text-xs shadow-xs"
          >
            <Link href="/admin/users/new" prefetch={false}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              <span>Add Devotee</span>
            </Link>
          </Button>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 rounded-2xl bg-card border border-border shadow-xs flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shrink-0 shadow-2xs">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <div className="text-lg sm:text-xl font-bold text-foreground">
              {activeUsersHook.stats
                ? activeUsersHook.stats.total.toLocaleString()
                : activeUsersHook.activeCount
                  ? activeUsersHook.activeCount.toLocaleString()
                  : "—"}
            </div>
            <div className="text-[11px] font-semibold text-muted-foreground">Total Devotees</div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-card border border-border shadow-xs flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-foreground text-background flex items-center justify-center shrink-0 shadow-2xs">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <div className="text-lg sm:text-xl font-bold text-foreground">
              {activeUsersHook.stats ? activeUsersHook.stats.admins.toLocaleString() : "—"}
            </div>
            <div className="text-[11px] font-semibold text-muted-foreground">Administrators</div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-card border border-border shadow-xs flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-info text-primary-foreground flex items-center justify-center shrink-0 shadow-2xs">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <div className="text-lg sm:text-xl font-bold text-foreground">
              {activeUsersHook.stats ? activeUsersHook.stats.leaders.toLocaleString() : "—"}
            </div>
            <div className="text-[11px] font-semibold text-muted-foreground">Leaders & Mentors</div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-card border border-border shadow-xs flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-success text-primary-foreground flex items-center justify-center shrink-0 shadow-2xs">
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <div className="text-lg sm:text-xl font-bold text-foreground">
              {activeUsersHook.stats ? activeUsersHook.stats.monks.toLocaleString() : "—"}
            </div>
            <div className="text-[11px] font-semibold text-muted-foreground">Monks & Brahmacaris</div>
          </div>
        </div>
      </div>

      <Tabs defaultValue={defaultTab} className="space-y-6">
        <TabsList className="flex flex-wrap p-1.5 bg-muted border border-border rounded-2xl w-fit gap-1 shadow-2xs">
          <TabsTrigger
            value="active"
            className="rounded-xl text-xs font-semibold px-4 py-2 text-muted-foreground data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm transition-all cursor-pointer flex items-center gap-2"
          >
            <Users className="h-3.5 w-3.5" />
            <span>Active Users</span>
            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-background/80 text-foreground border border-border/60">
              {activeUsersHook.stats
                ? activeUsersHook.stats.total.toLocaleString()
                : activeUsersHook.activeCount
                  ? activeUsersHook.activeCount.toLocaleString()
                  : "—"}
            </span>
          </TabsTrigger>

          <TabsTrigger
            value="requests"
            className="rounded-xl text-xs font-semibold px-4 py-2 text-muted-foreground data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm transition-all cursor-pointer flex items-center gap-2"
          >
            <Clock className="h-3.5 w-3.5" />
            <span>Pending Requests</span>
            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-background/80 text-foreground border border-border/60">
              {pendingCount}
            </span>
          </TabsTrigger>

          <TabsTrigger
            value="whitelist"
            className="rounded-xl text-xs font-semibold px-4 py-2 text-muted-foreground data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm transition-all cursor-pointer flex items-center gap-2"
          >
            <Shield className="h-3.5 w-3.5" />
            <span>Whitelisted</span>
            {whitelistHook.whitelistCount > 0 && (
              <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-background/80 text-foreground border border-border/60">
                {whitelistHook.whitelistCount}
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        {/* Active Users Tab */}
        <TabsContent value="active" className="space-y-4 outline-none">
          <ActiveUsersTab activeUsersHook={activeUsersHook} />
        </TabsContent>

        {/* Requests Tab */}
        <TabsContent value="requests" className="space-y-4 outline-none">
          <RequestsTab onStatusUpdated={activeUsersHook.invalidate} />
        </TabsContent>

        {/* Whitelist Tab */}
        <TabsContent value="whitelist" className="space-y-4 outline-none">
          <WhitelistTab whitelistHook={whitelistHook} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function RequestsPage() {
  return (
    <Suspense fallback={null}>
      <UsersPageContent />
    </Suspense>
  );
}
