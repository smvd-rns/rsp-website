"use client";

import {
  ArrowRight,
  BarChart2,
  BookOpen,
  ClipboardCheck,
  Copy,
  CreditCard,
  Layers,
  Plus,
  Share2,
  Tag,
  TrendingUp,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

interface Stats {
  total_courses: number;
  published_courses: number;
  total_students: number;
  active_enrollments: number;
  total_revenue: string;
  pending_grading: number;
}

interface EnrollmentRow {
  id: string;
  student_name: string;
  course_title: string;
  enrolled_at: string;
}

export default function LmsAdminDashboardPage() {
  const [stats, setStats] = useState<Stats>({
    total_courses: 0,
    published_courses: 0,
    total_students: 0,
    active_enrollments: 0,
    total_revenue: "0",
    pending_grading: 0,
  });
  const [recentEnrollments, setRecentEnrollments] = useState<EnrollmentRow[]>([]);

  useEffect(() => {
    fetch("/api/lms/admin/reports")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.stats) setStats(d.stats);
        if (d?.recentEnrollments) setRecentEnrollments(d.recentEnrollments.slice(0, 5));
      })
      .catch(() => null);
  }, []);

  const kpis = [
    {
      href: "/lms-admin/courses",
      label: "Total Courses",
      value: stats.total_courses,
      icon: BookOpen,
      iconClass: "bg-indigo-50 text-indigo-600",
    },
    {
      href: "/lms-admin/users",
      label: "Total Students",
      value: stats.total_students,
      icon: Users,
      iconClass: "bg-cyan-50 text-cyan-600",
    },
    {
      href: "/lms-admin/reports",
      label: "Enrollments",
      value: stats.active_enrollments,
      icon: TrendingUp,
      iconClass: "bg-emerald-50 text-emerald-600",
    },
    {
      href: "/lms-admin/payments",
      label: "Revenue",
      value: `₹${stats.total_revenue}`,
      icon: CreditCard,
      iconClass: "bg-amber-50 text-amber-600",
    },
  ];

  const quickActions = [
    {
      href: "/lms-admin/courses",
      title: "Create Course",
      desc: "Add new course with modules & lessons",
      icon: BookOpen,
      titleClass: "text-slate-900",
      iconClass: "text-indigo-600 bg-indigo-50",
    },
    {
      href: "/lms-admin/packages",
      title: "Manage Packages",
      desc: "Create course bundles and link courses",
      icon: Layers,
      titleClass: "text-emerald-700",
      iconClass: "text-amber-700 bg-amber-50",
    },
    {
      href: "/lms-admin/coupons",
      title: "Manage Coupons",
      desc: "Create discount or free coupon codes",
      icon: Tag,
      titleClass: "text-amber-700",
      iconClass: "text-amber-600 bg-amber-50",
    },
    {
      href: "/lms-admin/grading",
      title: "Grading Queue",
      desc: "Review and grade subjective answers",
      icon: ClipboardCheck,
      titleClass: "text-violet-700",
      iconClass: "text-violet-600 bg-violet-50",
    },
    {
      href: "/lms-admin/reports",
      title: "View Reports",
      desc: "Student progress and revenue data",
      icon: BarChart2,
      titleClass: "text-sky-700",
      iconClass: "text-sky-600 bg-sky-50",
    },
  ];

  const portalUrl = "https://radheshyamdas.com/courses";

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Admin Dashboard</h1>
          <p className="text-xs text-slate-500 sm:text-sm">
            Overview of your LMS courses, students, and enrollments.
          </p>
        </div>
        <Button asChild size="sm" className="rounded-full bg-amber-500 text-white hover:bg-amber-600">
          <Link href="/lms-admin/courses">
            <Plus className="mr-1 h-4 w-4" /> New Course
          </Link>
        </Button>
      </div>

      {/* 4 Colorful KPI Cards (2x2 on mobile) */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.label} href={item.href}>
              <Card className="flex flex-row items-center justify-between bg-white p-3 transition-shadow hover:shadow-md sm:p-5">
                <div className="flex min-w-0 items-center gap-2.5 sm:gap-3.5">
                  <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl sm:h-11 sm:w-11 ${item.iconClass}`}>
                    <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-lg font-bold text-slate-900 sm:text-2xl">
                      {item.value}
                    </div>
                    <div className="truncate text-[11px] text-slate-500 sm:text-xs">{item.label}</div>
                  </div>
                </div>
                <ArrowRight className="hidden h-4 w-4 shrink-0 text-slate-300 sm:block" />
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Share Portal Details Indigo/Purple Gradient Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#1e1b4b] via-[#312e81] to-[#4c1d95] p-4 text-white shadow-md sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0 space-y-2.5 sm:space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-amber-400 sm:text-base">
              <Share2 className="h-4 w-4" />
              Share Portal Details
            </div>
            <p className="text-xs text-slate-300">
              Share the direct course portal link with students on radheshyamdas.com.
            </p>
            <div className="flex flex-wrap gap-2 sm:gap-3">
              <div className="rounded-lg bg-white/10 px-3 py-1.5 sm:px-3.5 sm:py-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                  PLATFORM
                </div>
                <div className="font-mono text-xs font-semibold text-amber-300 sm:text-sm">
                  radheshyamdas-lms
                </div>
              </div>
              <div className="min-w-0 rounded-lg bg-white/10 px-3 py-1.5 sm:px-3.5 sm:py-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                  DIRECT URL
                </div>
                <div className="break-all font-mono text-xs font-semibold text-white sm:text-sm">
                  {portalUrl}
                </div>
              </div>
            </div>
          </div>

          <Button
            size="sm"
            onClick={() => {
              navigator.clipboard?.writeText(portalUrl);
              toast.success("Portal link copied!");
            }}
            className="w-full bg-amber-500 font-semibold text-slate-950 hover:bg-amber-400 sm:w-auto"
          >
            <Copy className="mr-1.5 h-4 w-4" /> Copy Share Invite
          </Button>
        </div>
      </div>

      {/* Quick Actions (2-col on mobile) */}
      <div className="space-y-2.5 sm:space-y-3">
        <h2 className="text-sm font-bold text-slate-900 sm:text-base">Quick Actions</h2>
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-5">
          {quickActions.map((act) => {
            const Icon = act.icon;
            return (
              <Link key={act.title} href={act.href}>
                <Card className="flex h-full flex-row items-center justify-between bg-white p-3 transition-shadow hover:shadow-md sm:p-4">
                  <div className="flex min-w-0 items-start gap-2.5 sm:gap-3">
                    <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg sm:h-9 sm:w-9 ${act.iconClass}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className={`truncate text-xs font-semibold sm:text-sm ${act.titleClass}`}>
                        {act.title}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[10px] text-slate-500 sm:text-[11px]">
                        {act.desc}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="hidden h-3.5 w-3.5 shrink-0 text-slate-300 sm:block" />
                </Card>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Recent Enrollments */}
      <Card className="bg-white p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 sm:text-base">Recent Enrollments</h2>
          <Link href="/lms-admin/reports" className="text-xs font-semibold text-amber-600 hover:underline">
            View all →
          </Link>
        </div>
        {recentEnrollments.length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-400">No enrollments yet.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentEnrollments.map((e) => (
              <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs sm:text-sm">
                <div className="min-w-0">
                  <span className="font-medium text-slate-900">{e.student_name}</span>
                  <span className="mx-1.5 text-slate-300">•</span>
                  <span className="text-slate-600">{e.course_title}</span>
                </div>
                <Badge variant="outline" className="text-[11px]">
                  {new Date(e.enrolled_at).toLocaleDateString()}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
