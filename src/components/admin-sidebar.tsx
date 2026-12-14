"use client";

import {
  BarChart3,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Flag,
  FlaskConical,
  FolderTree,
  GraduationCap,
  HelpCircle,
  Home,
  Images,
  LayoutDashboard,
  Link as LinkIcon,
  MessageSquare,
  Settings,
  Shield,
  Trash2,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import {
  useActiveQueriesCount,
  usePendingRequestsCount,
  useServiceInterestsCount,
} from "@/hooks/use-counts";

const coreItems = [
  {
    title: "Dashboard",
    url: "/admin",
    icon: LayoutDashboard,
    color: "text-blue-700",
    bg: "bg-blue-500/15",
  },
  {
    title: "Content & Recordings",
    url: "/admin/content",
    icon: FolderTree,
    color: "text-sky-700",
    bg: "bg-sky-500/15",
  },
  {
    title: "LMS Courses",
    url: "/lms-admin",
    icon: GraduationCap,
    color: "text-indigo-700",
    bg: "bg-indigo-500/15",
  },
  {
    title: "User Management",
    url: "/admin/users",
    icon: Users,
    color: "text-emerald-700",
    bg: "bg-emerald-500/15",
  },
  {
    title: "FAQ Engine",
    url: "/admin/faqs",
    icon: HelpCircle,
    color: "text-rose-700",
    bg: "bg-rose-500/15",
  },
  {
    title: "Support Tickets",
    url: "/admin/queries",
    icon: MessageSquare,
    color: "text-amber-700",
    bg: "bg-amber-500/15",
  },
  {
    title: "Platform Insights",
    url: "/admin/insights",
    icon: BarChart3,
    color: "text-violet-700",
    bg: "bg-violet-500/15",
  },
  {
    title: "Homepage Management",
    url: "/admin/homepage",
    icon: Home,
    color: "text-orange-700",
    bg: "bg-orange-500/15",
  },
  {
    title: "Photo Gallery",
    url: "/admin/photo-gallery",
    icon: Images,
    color: "text-amber-700",
    bg: "bg-amber-500/15",
  },
  {
    title: "Trash & Archive",
    url: "/admin/trash",
    icon: Trash2,
    color: "text-stone-700",
    bg: "bg-stone-500/15",
  },
];

const moreItems = [
  {
    title: "Books Sync",
    url: "/admin/books",
    icon: BookOpen,
    color: "text-orange-700",
    bg: "bg-orange-500/15",
  },
  {
    title: "Audio Encoding Lab",
    url: "/admin/recordings/experiment",
    icon: FlaskConical,
    color: "text-teal-700",
    bg: "bg-teal-500/15",
  },
  {
    title: "Events & Yatras",
    url: "/admin/events",
    icon: CalendarDays,
    color: "text-indigo-700",
    bg: "bg-indigo-500/15",
  },
  {
    title: "HG RSP Calendar",
    url: "/admin/calendar",
    icon: CalendarDays,
    color: "text-amber-700",
    bg: "bg-amber-500/15",
  },
  {
    title: "Service Center",
    url: "/admin/services",
    icon: Settings,
    color: "text-purple-700",
    bg: "bg-purple-500/15",
  },
  {
    title: "Link Redirects",
    url: "/admin/redirects",
    icon: LinkIcon,
    color: "text-pink-700",
    bg: "bg-pink-500/15",
  },
  {
    title: "Feature Flags",
    url: "/admin/feature-flags",
    icon: Flag,
    color: "text-fuchsia-700",
    bg: "bg-fuchsia-500/15",
  },
];

export const AdminSidebar = () => {
  const pathname = usePathname();
  const { data: pendingCount } = usePendingRequestsCount();
  const { data: activeQueriesCount } = useActiveQueriesCount();
  const { data: serviceInterestsCount } = useServiceInterestsCount();

  const isInMoreSection = moreItems.some(
    (item) => pathname === item.url || pathname.startsWith(`${item.url}/`),
  );
  const [moreOpen, setMoreOpen] = useState(isInMoreSection);

  const renderMenuItems = (list: typeof coreItems) =>
    list.map((item) => {
      const isActive =
        item.url === "/admin"
          ? pathname === "/admin"
          : pathname === item.url || pathname.startsWith(`${item.url}/`);

      const count =
        item.title === "Service Center"
          ? serviceInterestsCount
          : item.title === "User Management"
            ? pendingCount
            : item.title === "Support Tickets"
              ? activeQueriesCount
              : undefined;

      const hasCount = count !== undefined && count > 0;

      const countBg =
        item.title === "Service Center"
          ? "bg-purple-600"
          : item.title === "User Management"
            ? "bg-emerald-600"
            : "bg-amber-600";

      return (
        <SidebarMenuItem key={item.title}>
          <Link
            href={item.url}
            prefetch={false}
            className={`h-10 rounded-xl px-2.5 transition-all text-xs font-medium cursor-pointer flex items-center w-full min-w-0 ${
              isActive
                ? "bg-linear-to-r from-orange-500/15 via-amber-500/10 to-orange-500/5 text-orange-950 font-bold shadow-2xs border border-orange-200/80 border-l-4 border-l-orange-600"
                : "hover:bg-orange-50/60 text-stone-600 hover:text-stone-900 border border-transparent"
            }`}
          >
            <div
              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-transform relative ${item.bg} ${item.color}`}
            >
              <item.icon className="w-3.5 h-3.5" />
              {hasCount && (
                <span
                  className={`sidebar-collapsed-dot absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ${countBg} ring-2 ring-sidebar shadow-xs`}
                />
              )}
            </div>

            <div className="sidebar-expandable-content flex items-center justify-between flex-1 min-w-0 ml-2.5">
              <span className="truncate">{item.title}</span>

              <div className="flex items-center gap-1.5 shrink-0 ml-2">
                {hasCount && (
                  <span
                    className={`flex h-4.5 min-w-[18px] items-center justify-center rounded-full ${countBg} px-1 text-[9px] font-bold text-white shadow-2xs`}
                  >
                    {count}
                  </span>
                )}
                {isActive && (
                  <ChevronRight className="w-3.5 h-3.5 text-orange-600 font-bold" />
                )}
              </div>
            </div>
          </Link>
        </SidebarMenuItem>
      );
    });

  return (
    <Sidebar
      collapsible="icon"
      className="border-r border-border/80 bg-sidebar"
    >
      <SidebarHeader className="border-b border-border/70 h-14 px-3 flex flex-row items-center justify-between overflow-hidden bg-linear-to-r from-orange-500/10 via-amber-500/10 to-transparent">
        <Link
          href="/admin"
          className="flex items-center gap-2.5 font-bold tracking-tight text-sidebar-foreground group min-w-0"
        >
          <div className="w-8 h-8 rounded-xl bg-linear-to-br from-orange-500 to-amber-600 flex items-center justify-center text-white shadow-xs group-hover:scale-105 transition-transform shrink-0">
            <Shield className="w-4.5 h-4.5" />
          </div>
          <div className="flex flex-col min-w-0 sidebar-expandable-content">
            <span className="text-xs font-bold font-heading leading-tight flex items-center gap-1.5 truncate text-stone-900">
              <span>RSP Admin</span>
              <span className="text-[9px] font-semibold px-1 py-0.2 rounded-sm bg-orange-100 text-orange-800 border border-orange-200">
                Console
              </span>
            </span>
            <span className="text-[10px] text-stone-500 truncate">
              Spiritual Media Portal
            </span>
          </div>
        </Link>
        <div className="sidebar-expandable-content shrink-0">
          <SidebarTrigger className="h-8 w-8 rounded-lg hover:bg-orange-100/60 text-stone-600 hover:text-stone-900 cursor-pointer shrink-0" />
        </div>
      </SidebarHeader>

      <SidebarContent className="py-3 px-2">
        <SidebarGroup className="p-0">
          <SidebarGroupLabel className="text-xxs uppercase tracking-wider font-bold text-stone-500 px-2 mb-1 sidebar-expandable-content">
            Core Workspaces
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">
              {renderMenuItems(coreItems)}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup className="p-0 mt-3 pt-3 border-t border-border/60">
          <button
            type="button"
            onClick={() => setMoreOpen((prev) => !prev)}
            className="flex items-center justify-between w-full px-2 mb-1 text-xxs uppercase tracking-wider font-bold text-stone-500 hover:text-stone-800 cursor-pointer sidebar-expandable-content"
          >
            <span>More</span>
            {moreOpen ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" />
            )}
          </button>
          {moreOpen && (
            <SidebarGroupContent>
              <SidebarMenu className="gap-1">
                {renderMenuItems(moreItems)}
              </SidebarMenu>
            </SidebarGroupContent>
          )}
        </SidebarGroup>
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  );
};
