"use client";

import "@/app/lms-theme.css";
import {
  BarChart2,
  BookOpen,
  ChevronRight,
  ClipboardCheck,
  CreditCard,
  ExternalLink,
  Globe,
  GraduationCap,
  HelpCircle,
  Home,
  Layers,
  LayoutDashboard,
  Menu,
  Shield,
  Tag,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { LmsRole } from "@/lib/lms-auth";

const MAIN_NAV = [
  { href: "/lms-admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/lms-admin/courses", label: "Courses", icon: BookOpen },
  { href: "/lms-admin/quizzes", label: "Quiz Library", icon: HelpCircle },
  { href: "/lms-admin/packages", label: "Packages", icon: Layers },
  { href: "/lms-admin/users", label: "Users", icon: Users },
  { href: "/lms-admin/coupons", label: "Coupons", icon: Tag },
  { href: "/lms-admin/payments", label: "Payments", icon: CreditCard },
  { href: "/lms-admin/reports", label: "Reports", icon: BarChart2 },
  { href: "/lms-admin/grading", label: "Grading Queue", icon: ClipboardCheck },
  { href: "/lms-admin/profile", label: "My Profile", icon: Users },
];

const WEBSITE_NAV = [
  { href: "/lms-admin/site-builder", label: "Site Builder", icon: Globe },
  { href: "/lms-admin/home-editor", label: "Home Editor", icon: Home },
  { href: "/courses", label: "View Site", icon: ExternalLink },
];

export default function LmsAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [role, setRole] = useState<LmsRole | "loading">("loading");
  const [userName, setUserName] = useState("");

  useEffect(() => {
    fetch("/api/lms/me")
      .then((r) => r.json())
      .then((d) => {
        setRole(d.user?.lmsRole ?? "student");
        setUserName(d.user?.name ?? "");
      })
      .catch(() => setRole("student"));
  }, []);

  const currentSection =
    [...MAIN_NAV, ...WEBSITE_NAV].find((item) =>
      "exact" in item && item.exact
        ? pathname === item.href
        : pathname.startsWith(item.href) && item.href !== "/lms-admin"
    )?.label ?? "Dashboard";

  if (role === "loading") {
    return (
      <div className="lms-theme flex min-h-screen items-center justify-center bg-[#F0F2F5] text-sm font-medium text-[#6B7280]">
        Loading Edu LMS Admin Panel...
      </div>
    );
  }

  if (role === "student") {
    return (
      <div className="lms-theme mx-auto max-w-xl px-4 py-16 text-center">
        <Shield className="mx-auto mb-3 h-10 w-10 text-destructive" />
        <h1 className="text-2xl font-bold">Access Restricted</h1>
        <p className="mt-2 text-sm text-[#6B7280]">
          Only LMS Admins, Course Builders, or Evaluators can access this panel.
        </p>
        <Button asChild className="mt-4">
          <Link href="/courses">Back to Courses</Link>
        </Button>
      </div>
    );
  }

  const initial = (userName || "A").trim().charAt(0).toUpperCase();
  const isFullScreenBuilder =
    pathname.includes("/page-builder") ||
    (pathname.startsWith("/lms-admin/site-builder/") &&
      pathname !== "/lms-admin/site-builder");

  if (isFullScreenBuilder) {
    return <div className="lms-theme min-h-screen bg-[#F0F2F5]">{children}</div>;
  }

  return (
    <div className="lms-theme flex min-h-screen w-full max-w-full overflow-x-hidden bg-[#F0F2F5]">
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close sidebar"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
        />
      )}

      {/* Edu LMS Dark Sidebar (#111827) */}
      <aside
        className={`lms-sidebar fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col bg-[#111827] text-slate-300 transition-transform lg:translate-x-0 ${
          sidebarOpen ? "open translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-5">
          <Link href="/lms-admin" className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#FF9F1C]/15 text-[#FF9F1C]">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <div className="lms-heading-font text-base font-extrabold text-white">Edu LMS</div>
              <div className="text-[11px] font-medium text-white/40">Admin Panel</div>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="text-white/50 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4">
          <div>
            <div className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-wider text-white/30">
              MAIN
            </div>
            <div className="space-y-0.5">
              {MAIN_NAV.map((item) => {
                const active = item.exact
                  ? pathname === item.href
                  : pathname.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-[13.5px] font-medium transition-colors ${
                      active
                        ? "bg-[#FF9F1C]/[0.12] text-[#FF9F1C]"
                        : "text-white/55 hover:bg-white/[0.05] hover:text-white"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-[17px] w-[17px]" />
                      {item.label}
                    </span>
                    {active && <ChevronRight className="h-3.5 w-3.5 opacity-60" />}
                  </Link>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-wider text-white/30">
              WEBSITE
            </div>
            <div className="space-y-0.5">
              {WEBSITE_NAV.map((item) => {
                const active = pathname.startsWith(item.href) && item.href !== "/courses";
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-[13.5px] font-medium transition-colors ${
                      active
                        ? "bg-[#FF9F1C]/[0.12] text-[#FF9F1C]"
                        : "text-white/55 hover:bg-white/[0.05] hover:text-white"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-[17px] w-[17px]" />
                      {item.label}
                    </span>
                    {active && <ChevronRight className="h-3.5 w-3.5 opacity-60" />}
                  </Link>
                );
              })}
            </div>
          </div>
        </nav>

        <div className="border-t border-white/[0.06] p-3">
          <Link href="/lms-admin/profile" className="flex items-center gap-2.5 hover:opacity-90">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FF9F1C] text-sm font-extrabold text-[#1A1B4B]">
              {initial}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-semibold text-white">
                {userName || "Admin"}
              </div>
              <div className="text-[11px] capitalize text-white/40">{role}</div>
            </div>
          </Link>
        </div>
      </aside>

      {/* Main Column */}
      <div className="lms-main flex min-w-0 flex-1 flex-col lg:ml-64">
        <header className="sticky top-0 z-30 flex h-[56px] items-center justify-between gap-2 border-b border-[#E5E7EB] bg-white px-3 shadow-[0_1px_4px_rgba(0,0,0,0.04)] sm:h-[60px] sm:gap-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="shrink-0 p-1 text-[#374151] lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-1.5 text-xs sm:text-[13px]">
              <span className="hidden text-[#9CA3AF] sm:inline">Lms Admin</span>
              <span className="hidden text-[#D1D5DB] sm:inline">/</span>
              <span className="truncate font-bold text-[#1A1B4B]">{currentSection}</span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Link
              href="/admin"
              className="whitespace-nowrap rounded-md border border-[#E5E7EB] px-2.5 py-1.5 text-[11px] font-semibold text-[#6B7280] transition-colors hover:bg-slate-50 hover:text-[#1A1B4B] sm:px-3 sm:text-xs"
            >
              <span className="sm:hidden">RSP Admin</span>
              <span className="hidden sm:inline">Main RSP Admin</span>
            </Link>
            <Link
              href="/courses"
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-[#E5E7EB] px-2.5 py-1.5 text-[11px] font-semibold text-[#6B7280] transition-colors hover:bg-slate-50 hover:text-[#1A1B4B] sm:px-3 sm:text-xs"
            >
              <span className="sm:hidden">Site</span>
              <span className="hidden sm:inline">View Site</span>
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        </header>

        <main className="lms-content min-w-0 flex-1 overflow-x-hidden p-3 sm:p-7">{children}</main>
      </div>
    </div>
  );
}
