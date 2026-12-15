"use client";

import "@/app/lms-theme.css";
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  GraduationCap,
  Info,
  Layers,
  Search,
  Settings,
  Sparkles,
  Star,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import type { LmsRole } from "@/lib/lms-auth";
import { formatImageUrl } from "@/lib/lms-image-url";
import type { LmsCourse } from "@/lib/lms-types";

interface LmsMe {
  userId: number;
  name: string;
  lmsRole: LmsRole;
  currentStreak: number;
}

interface LmsPackage {
  id: string;
  title: string;
  slug: string;
  short_description?: string | null;
  description: string | null;
  thumbnail_url: string | null;
  price: string;
  original_price: string | null;
  courses: {
    id: string;
    title: string;
    slug: string;
    thumbnail_url?: string | null;
  }[];
}

export const CoursesCatalog = () => {
  const [courses, setCourses] = useState<LmsCourse[]>([]);
  const [packages, setPackages] = useState<LmsPackage[]>([]);
  const [me, setMe] = useState<LmsMe | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<"courses" | "packages">("courses");
  const [levelFilter, setLevelFilter] = useState<string>("all");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [coursesRes, packagesRes, meRes] = await Promise.all([
          fetch("/api/lms/courses"),
          fetch("/api/lms/packages"),
          fetch("/api/lms/me"),
        ]);
        if (!active) return;
        if (coursesRes.ok) {
          const data = await coursesRes.json();
          setCourses(data.courses ?? []);
        }
        if (packagesRes.ok) {
          const data = await packagesRes.json();
          setPackages(data.packages ?? []);
        }
        if (meRes.ok) {
          const data = await meRes.json();
          setMe(data.user ?? null);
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return courses.filter((c) => {
      if (levelFilter !== "all" && c.level !== levelFilter) return false;
      if (selectedCategory !== "all" && (c.category || "General") !== selectedCategory) return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        (c.short_description ?? "").toLowerCase().includes(q) ||
        (c.category ?? "").toLowerCase().includes(q)
      );
    });
  }, [courses, search, levelFilter, selectedCategory]);

  const groupedSections = useMemo(() => {
    const map = new Map<string, LmsCourse[]>();
    for (const course of filtered) {
      const cat = (course.category || "General").trim() || "General";
      const list = map.get(cat);
      if (list) list.push(course);
      else map.set(cat, [course]);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const renderCourseCard = (course: LmsCourse) => (
    <Link
      key={course.id}
      href={`/courses/${course.slug}`}
      className="group flex flex-col overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md"
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100">
        {course.thumbnail_url ? (
          <img
            src={course.thumbnail_url}
            alt={course.title}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-slate-100 text-slate-300">
            <GraduationCap className="h-10 w-10" />
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between gap-2 p-2.5 sm:gap-2.5 sm:p-4">
        <h3 className="line-clamp-2 text-[13px] font-semibold leading-[1.35] text-[#1E293B] transition-colors group-hover:text-[#1A1B4B] sm:text-[15px]">
          {course.title}
        </h3>

        <div className="space-y-1 text-xs">
          {(course.review_count ?? 0) > 0 && course.avg_rating ? (
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-slate-500">
              <div className="flex items-center gap-0.5 text-[#3B82F6]">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star
                    key={s}
                    className={`h-2.5 w-2.5 sm:h-3 sm:w-3 ${
                      s <= Math.round(course.avg_rating ?? 0)
                        ? "fill-current"
                        : "text-slate-200"
                    }`}
                  />
                ))}
              </div>
              <span className="whitespace-nowrap text-[10.5px] text-slate-500 sm:text-[11px]">
                {course.avg_rating.toFixed(1)} ({course.review_count}) · {course.total_lessons}{" "}
                {course.total_lessons === 1 ? "lesson" : "lessons"}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-1 text-[10.5px] text-slate-500 sm:text-[11px]">
              <BookOpen className="h-3 w-3 text-slate-400" />
              <span>
                {course.total_lessons} {course.total_lessons === 1 ? "lesson" : "lessons"}
              </span>
            </div>
          )}

          <div className="truncate text-[11px] font-medium text-slate-400 sm:text-[12px]">
            Radheshyam Das
          </div>

          {course.is_enrolled ? (
            <div className="pt-1 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-medium text-emerald-700">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3 w-3" /> Enrolled
                </span>
                <span>{Math.round(course.percent_complete ?? 0)}%</span>
              </div>
              <Progress value={course.percent_complete ?? 0} className="h-1 bg-slate-100" />
            </div>
          ) : (
            <div className="pt-0.5 text-[13px] font-medium text-[#2563EB]">
              {course.price === 0 ? (
                "Free"
              ) : (
                <span className="inline-flex items-baseline gap-1.5">
                  <span>₹{course.price}</span>
                  {course.original_price && course.original_price > course.price && (
                    <span className="text-[11px] font-normal text-slate-400 line-through">
                      ₹{course.original_price}
                    </span>
                  )}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </Link>
  );

  const canManage =
    me?.lmsRole === "admin" ||
    me?.lmsRole === "course_builder" ||
    me?.lmsRole === "evaluator";

  return (
    <div className="lms-theme mx-auto w-full max-w-7xl px-4 py-4 sm:px-6 sm:py-8">
      {/* Notice for users who purchased courses on the older portal */}
      <div
        role="note"
        className="mb-4 flex flex-col gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 sm:mb-6 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-3.5"
      >
        <div className="flex items-start gap-2.5 sm:items-center">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400 sm:mt-0 sm:h-5 sm:w-5" />
          <p className="text-xs leading-relaxed text-foreground sm:text-sm">
            <span className="font-semibold">Registered on our older website?</span>{" "}
            If you previously purchased a course on our earlier portal, please access it on our legacy courses site.
          </p>
        </div>
        <Button
          asChild
          size="sm"
          className="w-full shrink-0 gap-1.5 rounded-lg bg-amber-600 text-white hover:bg-amber-700 sm:w-auto"
        >
          <a
            href="https://coursesradheshyamdas.ongraphy.com/s/store"
            target="_blank"
            rel="noopener noreferrer"
          >
            <span>Visit Legacy Portal</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </Button>
      </div>

      {/* Top-level Courses vs Packages & Bundles Switcher */}
      <div className="mb-3.5 flex flex-col gap-2.5 sm:mb-5 sm:flex-row sm:items-center sm:justify-between sm:border-b sm:border-slate-200/80 sm:pb-4">
        <div className="grid w-full grid-cols-2 rounded-xl border border-slate-200 bg-slate-100/80 p-1 sm:inline-flex sm:w-auto">
          <button
            type="button"
            onClick={() => setActiveTab("courses")}
            className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition sm:px-4 sm:text-sm ${
              activeTab === "courses"
                ? "bg-white text-[#1A1B4B] shadow-sm"
                : "text-slate-600 hover:text-[#1A1B4B]"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#FF9F1C] sm:h-4 sm:w-4" />
            <span>Courses</span>
            {!loading && (
              <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 sm:px-2 sm:text-[11px]">
                {courses.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("packages")}
            className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition sm:px-4 sm:text-sm ${
              activeTab === "packages"
                ? "bg-white text-[#1A1B4B] shadow-sm"
                : "text-slate-600 hover:text-[#1A1B4B]"
            }`}
          >
            <Layers className="h-3.5 w-3.5 shrink-0 text-[#FF9F1C] sm:h-4 sm:w-4" />
            <span className="sm:hidden">Packages</span>
            <span className="hidden sm:inline">Packages & Bundles</span>
            {!loading && (
              <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 sm:px-2 sm:text-[11px]">
                {packages.length}
              </span>
            )}
          </button>
        </div>

        {(me || canManage) && (
          <div className="flex items-center justify-end gap-2">
            {me && (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="hidden h-8 rounded-full border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:inline-flex"
              >
                <Link href="/dashboard">
                  <BookOpen className="mr-1.5 h-3.5 w-3.5 text-slate-500" />
                  My Learning
                </Link>
              </Button>
            )}
            {canManage && (
              <Link
                href="/lms-admin"
                className="lms-btn-gold !h-8 w-full justify-center !py-0 !px-3.5 !text-xs sm:w-auto"
              >
                <Settings className="h-3.5 w-3.5" />
                LMS Admin
              </Link>
            )}
          </div>
        )}
      </div>

      {/* Search & Level Filters */}
      <div className="mb-4 flex flex-col gap-2.5 sm:mb-7 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-md">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder={
              activeTab === "packages" ? "Search packages & bundles..." : "Search courses..."
            }
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-10 rounded-full border-slate-200 bg-white pl-10 text-sm shadow-2xs"
          />
        </div>

        {activeTab === "courses" && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:gap-2 sm:overflow-visible sm:pb-0">
            {["all", "beginner", "intermediate", "advanced"].map((lvl) => (
              <Button
                key={lvl}
                size="sm"
                variant={levelFilter === lvl ? "default" : "outline"}
                onClick={() => setLevelFilter(lvl)}
                className={`h-8 shrink-0 rounded-full px-3 text-[11px] font-medium capitalize sm:px-3.5 sm:text-xs ${
                  levelFilter === lvl
                    ? "bg-slate-900 text-white hover:bg-slate-800"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {lvl}
              </Button>
            ))}
          </div>
        )}
      </div>

      {activeTab === "packages" ? null : loading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="overflow-hidden">
              <Skeleton className="h-44 w-full rounded-none" />
              <CardContent className="space-y-2 p-4">
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card className="p-12 text-center">
          <Sparkles className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
          <h2 className="text-lg font-semibold text-foreground">No courses available yet</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {canManage
              ? "Create and publish your first course in the LMS Admin panel."
              : "New courses are being prepared and will appear here soon."}
          </p>
          {canManage && (
            <Button asChild className="mt-4" size="sm">
              <Link href="/lms-admin">Create First Course</Link>
            </Button>
          )}
        </Card>
      ) : (
        <div className="space-y-10">
          {groupedSections.map(([sectionName, sectionCourses]) => {
            const isExpanded = selectedCategory === sectionName || Boolean(search.trim());
            const visibleCourses = isExpanded ? sectionCourses : sectionCourses.slice(0, 4);
            return (
              <section key={sectionName} className="space-y-4 sm:space-y-5">
                <div className="relative flex items-end justify-between gap-3 border-b border-slate-200/80 pb-2.5 sm:pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="h-5 w-1 rounded-full bg-gradient-to-b from-[#FF9F1C] to-[#EA580C] sm:h-6" />
                    <h2 className="font-serif text-[19px] font-bold tracking-tight text-[#1A1B4B] sm:text-[26px]">
                      {sectionName}
                    </h2>
                  </div>
                  {selectedCategory === sectionName ? (
                    <button
                      type="button"
                      onClick={() => setSelectedCategory("all")}
                      className="shrink-0 text-xs font-semibold text-[#2563EB] hover:underline sm:text-sm"
                    >
                      ← All Sections
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSelectedCategory(sectionName)}
                      className="shrink-0 text-xs font-semibold text-[#2563EB] hover:underline sm:text-sm"
                    >
                      View All →
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3.5 sm:gap-5 lg:grid-cols-4">
                  {visibleCourses.map(renderCourseCard)}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {!loading && activeTab === "packages" && (
        packages.length === 0 ? (
          <Card className="p-12 text-center">
            <Layers className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
            <h2 className="text-lg font-semibold text-foreground">No packages available yet</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {canManage
                ? "Create and publish a package bundle in the LMS Admin panel."
                : "Course bundles are being prepared and will appear here soon."}
            </p>
          </Card>
        ) : (
        <section className="space-y-5">
          <div className="flex items-end justify-between gap-3 border-b border-slate-200/80 pb-2.5 sm:pb-3">
            <div className="flex items-center gap-2.5">
              <span className="h-5 w-1 rounded-full bg-gradient-to-b from-[#FF9F1C] to-[#EA580C] sm:h-6" />
              <Layers className="h-5 w-5 text-[#FF9F1C]" />
              <h2 className="font-serif text-[19px] font-bold tracking-tight text-[#1A1B4B] sm:text-[26px]">
                Course Packages & Bundles
              </h2>
            </div>
            <Badge variant="secondary" className="text-xs font-semibold">
              {packages.length} {packages.length === 1 ? "bundle" : "bundles"}
            </Badge>
          </div>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {packages
              .filter((pkg) => {
                const q = search.trim().toLowerCase();
                if (!q) return true;
                return (
                  pkg.title.toLowerCase().includes(q) ||
                  (pkg.short_description ?? "").toLowerCase().includes(q) ||
                  (pkg.description ?? "").toLowerCase().includes(q)
                );
              })
              .map((pkg) => {
              const priceNum = Number(pkg.price || 0);
              const origNum = pkg.original_price ? Number(pkg.original_price) : 0;
              const hasDiscount = origNum > priceNum;
              const thumb = pkg.thumbnail_url ? formatImageUrl(pkg.thumbnail_url, 800) : "";

              return (
                <div
                  key={pkg.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_2px_12px_rgba(0,0,0,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-300/80 hover:shadow-md sm:flex-row sm:items-stretch"
                >
                  {/* Thumbnail */}
                  <Link
                    href={`/courses/package/${pkg.slug}`}
                    className="relative aspect-[16/10] w-full shrink-0 overflow-hidden bg-[#FAF8F5] sm:aspect-auto sm:w-60"
                  >
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={pkg.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full min-h-[160px] w-full flex-col items-center justify-center bg-gradient-to-br from-amber-50 to-orange-100/70 text-amber-700">
                        <Layers className="mb-1.5 h-8 w-8 opacity-75" />
                        <span className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                          Bundle
                        </span>
                      </div>
                    )}
                    {hasDiscount && (
                      <span className="absolute left-3 top-3 rounded-full bg-[#FF9F1C] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-[#1A1B4B] shadow-sm">
                        Bundle Deal
                      </span>
                    )}
                  </Link>

                  {/* Body */}
                  <div className="flex min-w-0 flex-1 flex-col p-4 sm:p-5">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-600">
                        Package Bundle
                      </span>
                      <span className="rounded bg-[#1A1B4B]/[0.07] px-2 py-0.5 text-[11px] font-bold text-[#1A1B4B]">
                        {pkg.courses.length} {pkg.courses.length === 1 ? "Course" : "Courses"}
                      </span>
                    </div>

                    <Link
                      href={`/courses/package/${pkg.slug}`}
                      className="line-clamp-2 text-base font-extrabold text-[#1A1B4B] transition-colors hover:text-amber-600 sm:text-lg"
                    >
                      {pkg.title}
                    </Link>

                    {(pkg.short_description || pkg.description) && (
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#6B7280] sm:text-sm">
                        {pkg.short_description || pkg.description}
                      </p>
                    )}

                    {pkg.courses.length > 0 && (
                      <div className="mt-3 space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#1A1B4B]/70">
                          Included Courses:
                        </div>
                        {pkg.courses.slice(0, 3).map((c) => (
                          <div
                            key={c.id}
                            className="flex min-w-0 items-center gap-1.5 text-xs text-[#4B5563]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />
                            <span className="truncate">{c.title}</span>
                          </div>
                        ))}
                        {pkg.courses.length > 3 && (
                          <div className="pl-5 text-[11px] font-semibold text-amber-600">
                            + {pkg.courses.length - 3} more courses
                          </div>
                        )}
                      </div>
                    )}

                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5 mt-4">
                      <div className="flex items-baseline gap-2">
                        {priceNum === 0 ? (
                          <span className="text-lg font-extrabold text-emerald-600">Free</span>
                        ) : (
                          <>
                            <span className="text-lg font-extrabold text-[#1A1B4B]">
                              ₹{priceNum.toLocaleString("en-IN")}
                            </span>
                            {hasDiscount && (
                              <span className="text-xs text-[#9CA3AF] line-through">
                                ₹{origNum.toLocaleString("en-IN")}
                              </span>
                            )}
                          </>
                        )}
                      </div>

                      <Link
                        href={`/courses/package/${pkg.slug}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#FF9F1C] px-3.5 py-2 text-xs font-bold text-[#1A1B4B] shadow-sm transition hover:bg-[#f5930e]"
                      >
                        View Bundle <ChevronRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
        )
      )}
    </div>
  );
};
