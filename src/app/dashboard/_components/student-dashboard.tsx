"use client";

import "@/app/lms-theme.css";
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Flame,
  GraduationCap,
  PlayCircle,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";

interface EnrollmentItem {
  id: string;
  title: string;
  slug: string;
  thumbnail_url: string | null;
  category: string;
  has_certificate: boolean;
  lessons_completed: number;
  total_lessons: number;
  percent_complete: number;
  certificate_issued: boolean;
}

interface DiscoverCourse {
  id: string;
  title: string;
  slug: string;
  short_description: string | null;
  thumbnail_url: string | null;
  category: string;
  level: string;
  price: number;
  original_price: number | null;
  has_certificate: boolean;
  total_lessons: number;
  student_count: number;
  is_enrolled: boolean;
}

interface RecentAttempt {
  id: string;
  quiz_title: string;
  course_title: string;
  score: number;
  total_marks: number;
  passed: boolean;
  status: string;
}

export const StudentDashboard = () => {
  const [loading, setLoading] = useState(true);
  const [unauthorized, setUnauthorized] = useState(false);
  const [streak, setStreak] = useState(0);
  const [enrollments, setEnrollments] = useState<EnrollmentItem[]>([]);
  const [newCourses, setNewCourses] = useState<DiscoverCourse[]>([]);
  const [popularCourses, setPopularCourses] = useState<DiscoverCourse[]>([]);
  const [discoverTab, setDiscoverTab] = useState<"new" | "popular">("new");
  const [attempts, setAttempts] = useState<RecentAttempt[]>([]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch("/api/lms/student/dashboard");
        if (!active) return;
        if (res.status === 401) {
          setUnauthorized(true);
          return;
        }
        if (res.ok) {
          const data = await res.json();
          setStreak(Number(data.streak ?? 0));
          setEnrollments(data.enrollments ?? []);
          setAttempts(data.recentAttempts ?? []);
          setNewCourses(data.newCourses ?? []);
          setPopularCourses(data.popularCourses ?? []);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="lms-theme mx-auto max-w-6xl space-y-5 px-4 py-8">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 sm:grid-cols-3">
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
        </div>
        <Skeleton className="h-56 rounded-2xl" />
      </div>
    );
  }

  if (unauthorized) {
    return (
      <div className="lms-theme mx-auto max-w-xl px-4 py-16 text-center">
        <GraduationCap className="mx-auto mb-3 h-12 w-12 text-[#FF9F1C]" />
        <h1 className="text-2xl font-extrabold text-[#1A1B4B]">
          Sign in to view your courses
        </h1>
        <p className="mt-2 text-sm text-[#6B7280]">
          Use your Radheshyam Das account to access your enrolled courses, quizzes, and certificates.
        </p>
        <Link href="/courses" className="lms-btn-gold mt-5">
          Browse Courses <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  const completedCount = enrollments.filter((e) => e.percent_complete >= 100).length;
  const certCount = enrollments.filter((e) => e.certificate_issued).length;
  const enrolledIds = new Set(enrollments.map((e) => e.id));
  const rawDiscoverList = discoverTab === "new" ? newCourses : popularCourses;
  const discoverList = rawDiscoverList.filter((c) => !enrolledIds.has(c.id));

  return (
    <div className="lms-theme mx-auto w-full max-w-6xl space-y-5 px-3 py-4 sm:space-y-8 sm:px-4 sm:py-8">
      {/* Header */}
      <div className="lms-page-header flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-[#1A1B4B] sm:text-3xl">
            My Learning Dashboard
          </h1>
          <p className="mt-0.5 text-xs text-[#6B7280] sm:mt-1 sm:text-sm">
            Continue your spiritual courses, track quizzes, and discover programs.
          </p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
          <Link
            href="/certificates"
            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-bold text-[#1A1B4B] hover:bg-slate-50 sm:px-4"
          >
            <Award className="h-3.5 w-3.5 text-[#FF9F1C] sm:h-4 sm:w-4" /> Certificates
          </Link>
          <Link
            href="/courses"
            className="lms-btn-gold justify-center !py-2 !px-3 !text-xs sm:!px-4"
          >
            Explore Courses <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* 3 Compact KPI Cards (3 cols on mobile too!) */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <div className="lms-card flex flex-col items-start gap-2 p-3 sm:flex-row sm:items-center sm:gap-4 sm:p-5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 sm:h-12 sm:w-12 sm:rounded-xl">
            <BookOpen className="h-4 w-4 sm:h-6 sm:w-6" />
          </div>
          <div className="min-w-0">
            <div className="text-lg font-extrabold leading-tight text-[#1A1B4B] sm:text-2xl">
              {enrollments.length}
            </div>
            <div className="text-[10px] font-medium leading-tight text-[#6B7280] sm:text-xs">
              Enrolled
            </div>
          </div>
        </div>

        <div className="lms-card flex flex-col items-start gap-2 p-3 sm:flex-row sm:items-center sm:gap-4 sm:p-5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-[#FF9F1C] sm:h-12 sm:w-12 sm:rounded-xl">
            <Flame className="h-4 w-4 sm:h-6 sm:w-6" />
          </div>
          <div className="min-w-0">
            <div className="text-lg font-extrabold leading-tight text-[#1A1B4B] sm:text-2xl">
              {streak}d
            </div>
            <div className="text-[10px] font-medium leading-tight text-[#6B7280] sm:text-xs">
              Streak
            </div>
          </div>
        </div>

        <div className="lms-card flex flex-col items-start gap-2 p-3 sm:flex-row sm:items-center sm:gap-4 sm:p-5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 sm:h-12 sm:w-12 sm:rounded-xl">
            <Award className="h-4 w-4 sm:h-6 sm:w-6" />
          </div>
          <div className="min-w-0">
            <div className="text-lg font-extrabold leading-tight text-[#1A1B4B] sm:text-2xl">
              {certCount}/{completedCount}
            </div>
            <div className="text-[10px] font-medium leading-tight text-[#6B7280] sm:text-xs">
              Certs / Done
            </div>
          </div>
        </div>
      </div>

      {/* Enrolled Courses */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
          <div className="flex items-center gap-2.5">
            <span className="h-5 w-1 rounded-full bg-[#16A34A]" />
            <h2 className="text-lg font-extrabold text-[#1A1B4B] sm:text-xl">
              My Enrolled Courses
            </h2>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
              {enrollments.length}
            </span>
          </div>
          <span className="hidden text-xs font-medium text-slate-500 sm:inline">
            Purchased &amp; active courses
          </span>
        </div>
        {enrollments.length === 0 ? (
          <div className="lms-card flex flex-col items-center justify-center px-6 py-10 text-center">
            <GraduationCap className="mb-2 h-10 w-10 text-[#FF9F1C]" />
            <h3 className="text-base font-bold text-[#1A1B4B]">
              You haven&apos;t enrolled in any courses yet
            </h3>
            <p className="mt-1 max-w-md text-xs text-[#6B7280]">
              Pick a newly added or popular course below to begin learning right away.
            </p>
            <Link href="/courses" className="lms-btn-gold mt-4 !py-2.5 !px-6 !text-sm">
              Browse All Courses <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3">
            {enrollments.map((course) => (
              <div key={course.id} className="lms-card flex flex-col justify-between overflow-hidden">
                {course.thumbnail_url && (
                  <img
                    src={course.thumbnail_url}
                    alt={course.title}
                    referrerPolicy="no-referrer"
                    className="h-24 w-full object-cover sm:h-36"
                  />
                )}
                <div className="flex flex-1 flex-col justify-between p-2.5 sm:p-4">
                  <div className="space-y-1.5 sm:space-y-2">
                    <div className="flex items-center justify-between gap-1">
                      <Badge variant="secondary" className="truncate px-1.5 py-0 text-[9px] sm:px-2.5 sm:py-0.5 sm:text-xs">
                        {course.category}
                      </Badge>
                      {course.percent_complete >= 100 && (
                        <span className="flex shrink-0 items-center gap-0.5 text-[10px] font-bold text-[#16A34A] sm:text-xs">
                          <CheckCircle2 className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                          <span className="hidden sm:inline">Done</span>
                        </span>
                      )}
                    </div>
                    <h3 className="line-clamp-2 text-xs font-bold leading-snug text-[#1A1B4B] sm:text-base">
                      {course.title}
                    </h3>
                    <div className="space-y-1">
                      <Progress value={course.percent_complete} className="h-1.5 sm:h-2" />
                      <div className="flex justify-between text-[10px] text-[#6B7280] sm:text-xs">
                        <span>
                          {course.lessons_completed}/{course.total_lessons}
                        </span>
                        <span>{Math.round(course.percent_complete)}%</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1.5 sm:mt-4 sm:gap-2">
                    <Link
                      href={`/courses/${course.slug}/learn`}
                      className="lms-btn-gold flex-1 justify-center !py-1.5 !px-2 !text-[11px] sm:!py-2 sm:!text-xs"
                    >
                      <PlayCircle className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      {course.percent_complete > 0 ? "Continue" : "Start"}
                    </Link>
                    {course.certificate_issued && (
                      <Link
                        href={`/certificates/${course.id}`}
                        className="inline-flex items-center gap-1 rounded-full border border-[#E5E7EB] px-2 py-1.5 text-[11px] font-bold text-[#1A1B4B] sm:px-3 sm:py-2 sm:text-xs"
                      >
                        <Award className="h-3 w-3 text-[#FF9F1C] sm:h-3.5 sm:w-3.5" />
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Discover Newly Added & Popular Courses right inside Dashboard */}
      {discoverList.length > 0 && (
        <section className="space-y-4 rounded-2xl border border-amber-200/70 bg-gradient-to-br from-[#FFF9F2] via-[#FFFDF9] to-[#F8FAFC] p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200/60 pb-3">
            <div className="flex items-start gap-2.5">
              <span className="mt-1 h-5 w-1 rounded-full bg-[#FF9F1C]" />
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-extrabold text-[#1A1B4B] sm:text-xl">
                    Recommended Courses for You
                  </h2>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800">
                    Discover
                  </span>
                </div>
                <p className="text-xs text-[#6B7280]">
                  New &amp; popular courses you haven&apos;t enrolled in yet.
                </p>
              </div>
            </div>
            <div className="inline-flex rounded-full border border-[#E5E7EB] bg-white p-1">
              <button
                type="button"
                onClick={() => setDiscoverTab("new")}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  discoverTab === "new"
                    ? "bg-[#1A1B4B] text-white"
                    : "text-[#6B7280] hover:text-[#1A1B4B]"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 text-[#FF9F1C]" /> Newly Added
              </button>
              <button
                type="button"
                onClick={() => setDiscoverTab("popular")}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  discoverTab === "popular"
                    ? "bg-[#1A1B4B] text-white"
                    : "text-[#6B7280] hover:text-[#1A1B4B]"
                }`}
              >
                <TrendingUp className="h-3.5 w-3.5 text-[#16A34A]" /> Most Viewed / Popular
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-5 lg:grid-cols-3">
            {discoverList.map((c) => (
              <div
                key={c.id}
                className="lms-card flex flex-col overflow-hidden transition-shadow hover:shadow-md"
              >
                <div className="relative h-24 w-full bg-[#F3F4F6] sm:h-40">
                  {c.thumbnail_url ? (
                    <img
                      src={c.thumbnail_url}
                      alt={c.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[#9CA3AF]">
                      <GraduationCap className="h-8 w-8 opacity-40 sm:h-10 sm:w-10" />
                    </div>
                  )}
                  <span className="absolute left-1.5 top-1.5 rounded-full bg-white/95 px-2 py-0.5 text-[9px] font-bold capitalize text-[#1A1B4B] shadow-xs sm:left-3 sm:top-3 sm:px-2.5 sm:text-[11px]">
                    {c.level}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between p-2.5 sm:p-4">
                  <div>
                    <div className="truncate text-[10px] font-bold uppercase text-[#FF9F1C] sm:text-[11px]">
                      {c.category}
                    </div>
                    <h3 className="mt-0.5 line-clamp-2 text-xs font-bold leading-snug text-[#1A1B4B] sm:text-base">
                      {c.title}
                    </h3>
                    {c.short_description && (
                      <p className="mt-1 hidden line-clamp-2 text-xs text-[#6B7280] sm:block">
                        {c.short_description}
                      </p>
                    )}
                    <div className="mt-1.5 flex items-center gap-2 text-[10px] text-[#6B7280] sm:mt-3 sm:gap-3 sm:text-xs">
                      <span className="flex items-center gap-1">
                        <BookOpen className="h-3 w-3 sm:h-3.5 sm:w-3.5" /> {c.total_lessons}
                      </span>
                      <span className="flex items-center gap-1">
                        <Users className="h-3 w-3 sm:h-3.5 sm:w-3.5" /> {c.student_count}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-1 border-t border-[#F3F4F6] pt-2 sm:mt-4 sm:pt-3">
                    <div className="text-xs font-extrabold text-[#1A1B4B] sm:text-sm">
                      {c.is_enrolled ? (
                        <span className="text-[10px] font-bold text-[#16A34A] sm:text-xs">
                          Enrolled
                        </span>
                      ) : c.price === 0 ? (
                        <span className="text-[#16A34A]">Free</span>
                      ) : (
                        <span>₹{c.price}</span>
                      )}
                    </div>
                    <Link
                      href={c.is_enrolled ? `/courses/${c.slug}/learn` : `/courses/${c.slug}`}
                      className="lms-btn-gold !py-1 !px-2.5 !text-[10px] sm:!py-1.5 sm:!px-3.5 sm:!text-xs"
                    >
                      {c.is_enrolled ? "Continue" : "View"}
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recent Quiz Attempts */}
      {attempts.length > 0 && (
        <Card className="lms-card">
          <CardHeader>
            <CardTitle className="text-lg">Recent Quiz Attempts</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {attempts.map((a) => (
              <div
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] px-3.5 py-2.5 text-sm"
              >
                <div>
                  <div className="font-semibold text-[#1A1B4B]">{a.quiz_title}</div>
                  <div className="text-xs text-[#6B7280]">{a.course_title}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#6B7280]">
                    {a.status === "pending_grade"
                      ? "Pending Review"
                      : `${Number(a.score)} / ${Number(a.total_marks)}`}
                  </span>
                  <Badge variant={a.passed ? "default" : "secondary"}>
                    {a.status === "pending_grade"
                      ? "Pending Review"
                      : a.passed
                        ? "Passed"
                        : "Needs Retry"}
                  </Badge>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
};
