"use client";

import {
  BarChart2,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  RefreshCw,
  Search,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

interface EnrollmentRow {
  id: string;
  student_name: string;
  student_email: string;
  student_phone: string | null;
  course_id: string;
  course_title: string;
  amount_paid: string | number;
  status: string;
  percent_complete: number;
  lessons_completed: number;
  total_lessons: number;
  enrolled_at: string;
}

interface CourseOption {
  id: string;
  title: string;
}

interface Stats {
  total_courses: number;
  published_courses?: number;
  total_students: number;
  active_enrollments: number;
  total_revenue: string | number;
}

interface FilteredSummary {
  count: number;
  totalPaid: number;
  avgProgress: number;
  completedCount: number;
}

const formatINR = (value: number | string) => {
  const num = Number(value || 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
};

const toISODate = (d: Date) => d.toISOString().slice(0, 10);

const getInitials = (name: string) => {
  const parts = (name || "S").trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
};

const getProgressTone = (pct: number) => {
  if (pct >= 100) return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (pct >= 50) return "bg-indigo-50 text-indigo-700 border-indigo-200";
  if (pct > 0) return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-slate-100 text-slate-600 border-slate-200";
};

const PROGRESS_PILLS = [
  { key: "all", label: "All" },
  { key: "not_started", label: "Not Started" },
  { key: "in_progress", label: "In Progress" },
  { key: "completed", label: "Completed" },
] as const;

const DATE_PRESETS = [
  { label: "All Time", days: null },
  { label: "Today", days: 0 },
  { label: "7D", days: 7 },
  { label: "30D", days: 30 },
  { label: "90D", days: 90 },
] as const;

export default function LmsAdminReportsPage() {
  const [enrollments, setEnrollments] = useState<EnrollmentRow[]>([]);
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [filteredSummary, setFilteredSummary] = useState<FilteredSummary>({
    count: 0,
    totalPaid: 0,
    avgProgress: 0,
    completedCount: 0,
  });
  const [total, setTotal] = useState(0);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loading, setLoading] = useState(true);

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [courseFilter, setCourseFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState<"all" | "paid" | "free">(
    "all",
  );
  const [progressFilter, setProgressFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sortBy, setSortBy] = useState("newest");

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === debouncedSearch) return;
    const timer = setTimeout(() => {
      setPage(1);
      setDebouncedSearch(trimmed);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, debouncedSearch]);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        q: debouncedSearch,
        courseId: courseFilter,
        paymentType: paymentFilter,
        progress: progressFilter,
        status: statusFilter,
        from: fromDate,
        to: toDate,
        sort: sortBy,
        page: String(page),
        limit: String(limit),
      });
      const res = await fetch(`/api/lms/admin/reports?${params.toString()}`);
      if (res.ok) {
        const d = await res.json();
        setEnrollments(d.enrollments ?? d.recentEnrollments ?? []);
        if (d.stats) setStats(d.stats);
        if (d.courses) setCourses(d.courses);
        if (d.filteredSummary) setFilteredSummary(d.filteredSummary);
        setTotal(Number(d.total ?? 0));
      }
    } finally {
      setLoading(false);
      setInitialLoading(false);
    }
  }, [
    debouncedSearch,
    courseFilter,
    paymentFilter,
    progressFilter,
    statusFilter,
    fromDate,
    toDate,
    sortBy,
    page,
    limit,
  ]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const applyDatePreset = (days: number | null) => {
    setPage(1);
    if (days === null) {
      setFromDate("");
      setToDate("");
      return;
    }
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - days);
    setFromDate(toISODate(start));
    setToDate(toISODate(end));
  };

  const clearFilters = () => {
    setPage(1);
    setSearchInput("");
    setDebouncedSearch("");
    setCourseFilter("all");
    setPaymentFilter("all");
    setProgressFilter("all");
    setStatusFilter("all");
    setFromDate("");
    setToDate("");
    setSortBy("newest");
  };

  const handleExportCsv = () => {
    if (enrollments.length === 0) return;
    const escapeCsv = (val: string | number | null | undefined) => {
      const str = String(val ?? "");
      return `"${str.replace(/"/g, '""')}"`;
    };
    const headers = [
      "Student Name",
      "Student Email",
      "Course",
      "Amount Paid (INR)",
      "Status",
      "Progress (%)",
      "Lessons Completed",
      "Total Lessons",
      "Enrolled At",
    ];
    const rows = enrollments.map((e) => [
      escapeCsv(e.student_name),
      escapeCsv(e.student_email),
      escapeCsv(e.course_title),
      escapeCsv(Number(e.amount_paid ?? 0)),
      escapeCsv(e.status),
      escapeCsv(Math.round(Number(e.percent_complete ?? 0))),
      escapeCsv(e.lessons_completed ?? 0),
      escapeCsv(e.total_lessons ?? 0),
      escapeCsv(e.enrolled_at ? new Date(e.enrolled_at).toISOString() : ""),
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `lms-enrollments-report-page-${page}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const hasActiveFilters =
    debouncedSearch.length > 0 ||
    courseFilter !== "all" ||
    paymentFilter !== "all" ||
    progressFilter !== "all" ||
    statusFilter !== "all" ||
    fromDate !== "" ||
    toDate !== "" ||
    sortBy !== "newest";

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const startRow = total === 0 ? 0 : (page - 1) * limit + 1;
  const endRow = Math.min(page * limit, total);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-extrabold text-[#1A1B4B]">
            Reports &amp; Analytics
          </h1>
          <p className="mt-0.5 text-[13px] text-[#6B7280]">
            Monitor student enrollments, amounts paid, and course completion
            progress.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={enrollments.length === 0 || loading}
            className="bg-white text-xs font-medium"
          >
            <Download className="mr-1.5 h-3.5 w-3.5" />
            Export CSV
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadReports}
            disabled={loading}
            className="bg-white text-xs font-medium"
          >
            <RefreshCw
              className={`mr-1.5 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      {stats ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="lms-card flex items-center gap-3.5 border-l-4 border-l-indigo-500 bg-white p-5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200/70">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <div className="text-2xl font-extrabold text-[#1A1B4B]">
                {stats.total_courses}
              </div>
              <div className="text-xs font-medium text-[#6B7280]">
                Courses
                {typeof stats.published_courses === "number"
                  ? ` · ${stats.published_courses} published`
                  : ""}
              </div>
            </div>
          </Card>

          <Card className="lms-card flex items-center gap-3.5 border-l-4 border-l-cyan-500 bg-white p-5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-cyan-50 text-cyan-600 ring-1 ring-cyan-200/70">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <div className="text-2xl font-extrabold text-[#1A1B4B]">
                {stats.total_students}
              </div>
              <div className="text-xs font-medium text-[#6B7280]">Students</div>
            </div>
          </Card>

          <Card className="lms-card flex items-center gap-3.5 border-l-4 border-l-emerald-500 bg-white p-5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/70">
              <TrendingUp className="h-5 w-5" />
            </div>
            <div>
              <div className="text-2xl font-extrabold text-[#1A1B4B]">
                {stats.active_enrollments}
              </div>
              <div className="text-xs font-medium text-[#6B7280]">
                Active Enrollments
              </div>
            </div>
          </Card>

          <Card className="lms-card flex items-center gap-3.5 border-l-4 border-l-amber-500 bg-white p-5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-200/70">
              <CreditCard className="h-5 w-5" />
            </div>
            <div>
              <div className="text-2xl font-extrabold text-[#1A1B4B]">
                {formatINR(stats.total_revenue)}
              </div>
              <div className="text-xs font-medium text-[#6B7280]">
                Total Revenue
              </div>
            </div>
          </Card>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((item) => (
            <Card key={item} className="lms-card bg-white p-5">
              <div className="flex items-center gap-3.5">
                <Skeleton className="h-11 w-11 rounded-xl" />
                <div className="space-y-2">
                  <Skeleton className="h-6 w-16" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Main Reports Card */}
      <Card className="lms-card overflow-hidden bg-white">
        {/* Progress Pills & Quick Date Presets */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/60 px-4 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-slate-400">
              Progress:
            </span>
            {PROGRESS_PILLS.map((pill) => {
              const active = progressFilter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => {
                    setPage(1);
                    setProgressFilter(pill.key);
                  }}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-all ${
                    active
                      ? "border-[#1A1B4B] bg-[#1A1B4B] text-white shadow-2xs"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="mr-1 inline-flex items-center gap-1 text-slate-400">
              <Calendar className="h-3.5 w-3.5" />
              Enrolled:
            </span>
            {DATE_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyDatePreset(preset.days)}
                className="cursor-pointer rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search & Secondary Filters */}
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative w-full sm:max-w-sm">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="Search student name, email, phone, or course..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="bg-white pl-9 pr-8 text-sm"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Secondary Filters */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Course Filter */}
              <Select
                value={courseFilter}
                onValueChange={(v) => {
                  setPage(1);
                  setCourseFilter(v);
                }}
              >
                <SelectTrigger className="h-9 w-full bg-white text-xs sm:w-52">
                  <SelectValue placeholder="All Courses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Courses</SelectItem>
                  {courses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Paid / Free Toggle */}
              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                {(
                  [
                    { key: "all", label: "All" },
                    { key: "paid", label: "Paid" },
                    { key: "free", label: "Free" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => {
                      setPage(1);
                      setPaymentFilter(t.key);
                    }}
                    className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors ${
                      paymentFilter === t.key
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Status Filter */}
              <Select
                value={statusFilter}
                onValueChange={(v) => {
                  setPage(1);
                  setStatusFilter(v);
                }}
              >
                <SelectTrigger className="h-9 w-32 bg-white text-xs">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="revoked">Revoked</SelectItem>
                  <SelectItem value="expired">Expired</SelectItem>
                </SelectContent>
              </Select>

              {/* Sort Order */}
              <Select
                value={sortBy}
                onValueChange={(v) => {
                  setPage(1);
                  setSortBy(v);
                }}
              >
                <SelectTrigger className="h-9 w-40 bg-white text-xs">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Newest First</SelectItem>
                  <SelectItem value="oldest">Oldest First</SelectItem>
                  <SelectItem value="progress_desc">
                    Highest Progress
                  </SelectItem>
                  <SelectItem value="progress_asc">Lowest Progress</SelectItem>
                  <SelectItem value="amount_desc">Highest Paid</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Custom Date Range + Filtered Summary */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-slate-400">From:</span>
              <Input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setPage(1);
                  setFromDate(e.target.value);
                }}
                className="h-8 w-36 bg-white text-xs"
              />
              <span className="text-slate-400">To:</span>
              <Input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setPage(1);
                  setToDate(e.target.value);
                }}
                className="h-8 w-36 bg-white text-xs"
              />
              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={clearFilters}
                  className="h-8 px-2.5 text-xs text-slate-600 hover:text-slate-900"
                >
                  <X className="mr-1 h-3.5 w-3.5" />
                  Clear filters
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-slate-500">
              <span>
                Matching:{" "}
                <strong className="text-slate-800">
                  {filteredSummary.count}
                </strong>
              </span>
              <span className="text-slate-300">|</span>
              <span>
                Filtered Paid:{" "}
                <strong className="text-slate-800">
                  {formatINR(filteredSummary.totalPaid)}
                </strong>
              </span>
              <span className="text-slate-300">|</span>
              <span>
                Avg Progress:{" "}
                <strong className="text-indigo-600">
                  {filteredSummary.avgProgress}%
                </strong>
              </span>
              <span className="text-slate-300">|</span>
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                Completed:{" "}
                <strong className="text-emerald-700">
                  {filteredSummary.completedCount}
                </strong>
              </span>
            </div>
          </div>
        </div>

        {/* Content: Initial Loading / Empty / Desktop Table + Mobile Cards */}
        {initialLoading && enrollments.length === 0 ? (
          <div className="divide-y divide-slate-100 p-4">
            {[1, 2, 3, 4, 5, 6].map((row) => (
              <div key={row} className="flex items-center justify-between py-3">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-9 w-9 rounded-full" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-36" />
                    <Skeleton className="h-3 w-48" />
                  </div>
                </div>
                <Skeleton className="hidden h-4 w-44 md:block" />
                <Skeleton className="h-4 w-16" />
                <Skeleton className="hidden h-4 w-28 sm:block" />
              </div>
            ))}
          </div>
        ) : enrollments.length === 0 ? (
          <div className="py-16 text-center">
            <BarChart2 className="mx-auto mb-3 h-12 w-12 text-slate-200" />
            <p className="text-sm font-medium text-slate-600">
              {hasActiveFilters
                ? "No enrollments match your current filters."
                : "No enrollments logged yet."}
            </p>
            {hasActiveFilters && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={clearFilters}
                className="mt-3 text-xs"
              >
                Reset all filters
              </Button>
            )}
          </div>
        ) : (
          <div
            className={`transition-opacity duration-150 ${
              loading ? "pointer-events-none opacity-60" : "opacity-100"
            }`}
          >
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-5 py-3">Student</th>
                    <th className="px-4 py-3">Course</th>
                    <th className="px-4 py-3">Paid</th>
                    <th className="px-4 py-3">Progress</th>
                    <th className="px-5 py-3">Enrolled</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {enrollments.map((e) => {
                    const pct = Math.min(
                      100,
                      Math.max(0, Math.round(Number(e.percent_complete ?? 0))),
                    );
                    const amount = Number(e.amount_paid ?? 0);
                    const enrolledDate = e.enrolled_at
                      ? new Date(e.enrolled_at)
                      : null;

                    return (
                      <tr
                        key={e.id}
                        className="transition-colors hover:bg-slate-50/70"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-700 ring-1 ring-indigo-100">
                              {getInitials(e.student_name)}
                            </div>
                            <div className="min-w-0">
                              <div className="truncate font-semibold text-slate-900">
                                {e.student_name}
                              </div>
                              <div className="truncate text-xs text-slate-400">
                                {e.student_email}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="font-medium text-slate-800">
                            {e.course_title}
                          </div>
                          {e.status && e.status !== "active" && (
                            <Badge
                              variant="outline"
                              className="mt-1 border-slate-200 bg-slate-50 text-[10px] capitalize text-slate-600"
                            >
                              {e.status}
                            </Badge>
                          )}
                        </td>

                        <td className="px-4 py-3.5">
                          {amount === 0 ? (
                            <Badge
                              variant="outline"
                              className="border-emerald-200 bg-emerald-50 font-semibold text-emerald-700"
                            >
                              Free
                            </Badge>
                          ) : (
                            <span className="font-semibold text-slate-800">
                              {formatINR(amount)}
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <Progress value={pct} className="h-2 w-24" />
                            <Badge
                              variant="outline"
                              className={`text-[11px] font-bold ${getProgressTone(pct)}`}
                            >
                              {pct}%
                            </Badge>
                          </div>
                          {e.total_lessons > 0 && (
                            <div className="mt-1 text-[11px] text-slate-400">
                              {e.lessons_completed} / {e.total_lessons} lessons
                            </div>
                          )}
                        </td>

                        <td className="px-5 py-3.5 text-xs">
                          {enrolledDate ? (
                            <>
                              <div className="font-medium text-slate-700">
                                {enrolledDate.toLocaleDateString()}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {enrolledDate.toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </div>
                            </>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="divide-y divide-slate-100 md:hidden">
              {enrollments.map((e) => {
                const pct = Math.min(
                  100,
                  Math.max(0, Math.round(Number(e.percent_complete ?? 0))),
                );
                const amount = Number(e.amount_paid ?? 0);
                const enrolledDate = e.enrolled_at
                  ? new Date(e.enrolled_at)
                  : null;

                return (
                  <div key={e.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-700">
                          {getInitials(e.student_name)}
                        </div>
                        <div>
                          <div className="font-semibold text-slate-900">
                            {e.student_name}
                          </div>
                          <div className="text-xs text-slate-400">
                            {e.student_email}
                          </div>
                        </div>
                      </div>
                      {amount === 0 ? (
                        <Badge
                          variant="outline"
                          className="border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-700"
                        >
                          Free
                        </Badge>
                      ) : (
                        <span className="text-sm font-bold text-slate-800">
                          {formatINR(amount)}
                        </span>
                      )}
                    </div>

                    <div className="text-sm font-medium text-slate-700">
                      {e.course_title}
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <div className="flex flex-1 items-center gap-2">
                        <Progress value={pct} className="h-2 flex-1" />
                        <Badge
                          variant="outline"
                          className={`text-[11px] font-bold ${getProgressTone(pct)}`}
                        >
                          {pct}%
                        </Badge>
                      </div>
                      <span className="text-xs text-slate-400">
                        {enrolledDate ? enrolledDate.toLocaleDateString() : "—"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/40 px-4 py-3 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span>Show</span>
            <Select
              value={String(limit)}
              onValueChange={(v) => {
                setPage(1);
                setLimit(Number(v));
              }}
            >
              <SelectTrigger className="h-7 w-18 bg-white text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="20">20</SelectItem>
                <SelectItem value="50">50</SelectItem>
                <SelectItem value="100">100</SelectItem>
              </SelectContent>
            </Select>
            <span>per page</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span>
              Showing <strong className="text-slate-700">{startRow}</strong>–
              <strong className="text-slate-700">{endRow}</strong> of{" "}
              <strong className="text-slate-700">{total}</strong> (Page {page}{" "}
              of {totalPages})
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-7 bg-white px-2.5 text-xs"
              >
                <ChevronLeft className="mr-1 h-3.5 w-3.5" />
                Previous
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={endRow >= total || loading}
                onClick={() => setPage((p) => p + 1)}
                className="h-7 bg-white px-2.5 text-xs"
              >
                Next
                <ChevronRight className="ml-1 h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
