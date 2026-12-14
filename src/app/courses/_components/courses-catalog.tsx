"use client";

import "@/app/lms-theme.css";
import {
  BookOpen,
  CheckCircle2,
  GraduationCap,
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
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import type { LmsRole } from "@/lib/lms-auth";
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
  description: string | null;
  thumbnail_url: string | null;
  price: string;
  original_price: string | null;
  courses: { id: string; title: string; slug: string }[];
}

export const CoursesCatalog = () => {
  const [courses, setCourses] = useState<LmsCourse[]>([]);
  const [packages, setPackages] = useState<LmsPackage[]>([]);
  const [me, setMe] = useState<LmsMe | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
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
    <div className="lms-theme mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-6 flex flex-col gap-3 sm:mb-7 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-md">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder="Search courses..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-10 rounded-full border-slate-200 bg-white pl-10 text-sm shadow-2xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {["all", "beginner", "intermediate", "advanced"].map((lvl) => (
            <Button
              key={lvl}
              size="sm"
              variant={levelFilter === lvl ? "default" : "outline"}
              onClick={() => setLevelFilter(lvl)}
              className={`h-8 rounded-full px-3.5 text-xs font-medium capitalize ${
                levelFilter === lvl
                  ? "bg-slate-900 text-white hover:bg-slate-800"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {lvl}
            </Button>
          ))}
          {me && (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-8 rounded-full border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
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
              className="lms-btn-gold !h-8 !py-0 !px-3.5 !text-xs"
            >
              <Settings className="h-3.5 w-3.5" />
              LMS Admin
            </Link>
          )}
        </div>
      </div>

      {loading ? (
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

      {!loading && packages.length > 0 && (
        <section className="space-y-4 pt-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="h-5 w-5 text-primary" />
              <h2 className="text-lg font-bold text-foreground sm:text-xl">
                Course Packages & Bundles
              </h2>
            </div>
            <Badge variant="secondary" className="text-xs">
              {packages.length} {packages.length === 1 ? "bundle" : "bundles"}
            </Badge>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
            {packages.map((pkg) => (
              <Card
                key={pkg.id}
                className="flex flex-col overflow-hidden border-border/80 bg-card shadow-sm transition-shadow hover:shadow-md"
              >
                <CardHeader className="space-y-2 p-3 pb-2 sm:p-5 sm:pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <Badge className="bg-amber-100 text-[10px] font-semibold text-amber-800 hover:bg-amber-100 sm:text-xs">
                      <Layers className="mr-1 h-3 w-3" /> Bundle
                    </Badge>
                    <span className="text-[11px] font-medium text-muted-foreground sm:text-xs">
                      {pkg.courses.length} {pkg.courses.length === 1 ? "course" : "courses"}
                    </span>
                  </div>
                  <Link
                    href={`/courses/package/${pkg.slug}`}
                    className="line-clamp-2 text-sm font-bold text-foreground hover:text-primary sm:text-lg"
                  >
                    {pkg.title}
                  </Link>
                </CardHeader>
                <CardContent className="flex-1 space-y-2 px-3 pb-3 pt-0 sm:px-5 sm:pb-4">
                  {pkg.description && (
                    <p className="line-clamp-2 text-xs text-muted-foreground sm:text-sm">
                      {pkg.description}
                    </p>
                  )}
                  {pkg.courses.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {pkg.courses.slice(0, 3).map((c) => (
                        <Badge
                          key={c.id}
                          variant="outline"
                          className="max-w-full truncate text-[10px] font-normal sm:text-xs"
                        >
                          {c.title}
                        </Badge>
                      ))}
                      {pkg.courses.length > 3 && (
                        <Badge variant="outline" className="text-[10px] font-normal sm:text-xs">
                          +{pkg.courses.length - 3} more
                        </Badge>
                      )}
                    </div>
                  )}
                </CardContent>
                <CardFooter className="flex items-center justify-between gap-2 border-t border-border/60 bg-muted/20 px-3 py-2.5 sm:px-5 sm:py-3">
                  <div className="flex items-baseline gap-1 sm:gap-1.5">
                    {Number(pkg.price) === 0 ? (
                      <span className="text-xs font-bold text-primary sm:text-base">Free</span>
                    ) : (
                      <>
                        <span className="text-xs font-bold text-foreground sm:text-base">
                          ₹{pkg.price}
                        </span>
                        {pkg.original_price && Number(pkg.original_price) > Number(pkg.price) && (
                          <span className="text-[10px] text-muted-foreground line-through sm:text-xs">
                            ₹{pkg.original_price}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                  <Button
                    asChild
                    size="sm"
                    className="h-7 px-2.5 text-[11px] sm:h-9 sm:px-3 sm:text-sm"
                  >
                    <Link href={`/courses/package/${pkg.slug}`}>View Bundle</Link>
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
