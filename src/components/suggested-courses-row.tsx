"use client";

import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Star,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatImageUrl } from "@/lib/lms-image-url";
import type { LmsCourse } from "@/lib/lms-types";

interface SuggestedCoursesRowProps {
  excludeCourseIds?: string[];
  preferredCategory?: string | null;
  title?: string;
  subtitle?: string;
  className?: string;
}

export const SuggestedCoursesRow = ({
  excludeCourseIds = [],
  preferredCategory = null,
  title = "Suggested Courses",
  subtitle = "Students who explored this also liked",
  className = "",
}: SuggestedCoursesRowProps) => {
  const [courses, setCourses] = useState<LmsCourse[]>([]);
  const [loaded, setLoaded] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/lms/courses")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active) return;
        setCourses(Array.isArray(d?.courses) ? d.courses : []);
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const suggestions = useMemo(() => {
    const excluded = new Set(excludeCourseIds);
    const pool = courses.filter((c) => !excluded.has(c.id));
    const pref = (preferredCategory ?? "").trim().toLowerCase();

    return [...pool]
      .sort((a, b) => {
        if (pref) {
          const aMatch = (a.category ?? "").trim().toLowerCase() === pref ? 0 : 1;
          const bMatch = (b.category ?? "").trim().toLowerCase() === pref ? 0 : 1;
          if (aMatch !== bMatch) return aMatch - bMatch;
        }
        return a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: "base" });
      })
      .slice(0, 12);
  }, [courses, excludeCourseIds, preferredCategory]);

  const scrollByAmount = (direction: "left" | "right") => {
    const el = scrollRef.current;
    if (!el) return;
    const offset = direction === "left" ? -320 : 320;
    el.scrollBy({ left: offset, behavior: "smooth" });
  };

  if (!loaded || suggestions.length === 0) return null;

  return (
    <section className={`border-t border-slate-200/80 pt-7 sm:pt-9 ${className}`}>
      <div className="mb-4 flex items-end justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="mt-1 h-5 w-1 shrink-0 rounded-full bg-gradient-to-b from-[#FF9F1C] to-[#EA580C] sm:h-6" />
          <div>
            <h2 className="m-0 font-serif text-lg font-extrabold tracking-tight text-[#1A1B4B] sm:text-2xl">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[#6B7280] sm:text-sm">{subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden items-center gap-1.5 sm:flex">
            <button
              type="button"
              onClick={() => scrollByAmount("left")}
              aria-label="Scroll courses left"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-white text-[#1A1B4B] shadow-2xs transition hover:border-[#FF9F1C] hover:bg-amber-50"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollByAmount("right")}
              aria-label="Scroll courses right"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-white text-[#1A1B4B] shadow-2xs transition hover:border-[#FF9F1C] hover:bg-amber-50"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <Link
            href="/courses"
            className="shrink-0 text-xs font-semibold text-[#2563EB] hover:underline sm:text-sm"
          >
            View All →
          </Link>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="flex snap-x snap-mandatory gap-3.5 overflow-x-auto pb-3 pt-1 sm:gap-4"
        style={{ scrollbarWidth: "thin" }}
      >
        {suggestions.map((course) => {
          const thumb = course.thumbnail_url ? formatImageUrl(course.thumbnail_url, 500) : "";
          const priceNum = Number(course.price || 0);
          const origNum = course.original_price ? Number(course.original_price) : 0;

          return (
            <Link
              key={course.id}
              href={`/courses/${course.slug}`}
              className="group flex w-[210px] shrink-0 snap-start flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_2px_8px_rgba(0,0,0,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-300/80 hover:shadow-md sm:w-[248px]"
            >
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#FAF8F5]">
                {thumb ? (
                  <img
                    src={thumb}
                    alt={course.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-slate-100 text-slate-300">
                    <GraduationCap className="h-9 w-9" />
                  </div>
                )}
                {course.category && (
                  <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#1A1B4B] shadow-2xs backdrop-blur-xs">
                    {course.category}
                  </span>
                )}
              </div>

              <div className="flex flex-1 flex-col justify-between gap-2 p-3 sm:p-3.5">
                <h3 className="line-clamp-2 text-[13px] font-bold leading-snug text-[#1E293B] transition-colors group-hover:text-[#1A1B4B] sm:text-sm">
                  {course.title}
                </h3>

                <div className="space-y-1 text-xs">
                  {(course.review_count ?? 0) > 0 && course.avg_rating ? (
                    <div className="flex items-center gap-1 text-slate-500">
                      <Star className="h-3 w-3 fill-[#FF9F1C] text-[#FF9F1C]" />
                      <span className="text-[11px] font-semibold text-[#1A1B4B]">
                        {Number(course.avg_rating).toFixed(1)}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        ({course.review_count}) · {course.total_lessons} lessons
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 text-[11px] text-slate-500">
                      <BookOpen className="h-3 w-3 text-slate-400" />
                      <span>
                        {course.total_lessons}{" "}
                        {course.total_lessons === 1 ? "lesson" : "lessons"}
                      </span>
                    </div>
                  )}

                  <div className="truncate text-[11px] font-medium text-slate-400">
                    {course.instructor_name || "Radheshyam Das"}
                  </div>

                  {course.is_enrolled ? (
                    <div className="flex items-center gap-1 pt-0.5 text-[11px] font-bold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Enrolled
                    </div>
                  ) : (
                    <div className="pt-0.5 text-[13px] font-bold text-[#2563EB]">
                      {priceNum === 0 ? (
                        <span className="text-emerald-600">Free</span>
                      ) : (
                        <span className="inline-flex items-baseline gap-1.5">
                          <span>₹{priceNum.toLocaleString("en-IN")}</span>
                          {origNum > priceNum && (
                            <span className="text-[11px] font-normal text-slate-400 line-through">
                              ₹{origNum.toLocaleString("en-IN")}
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
        })}
      </div>
    </section>
  );
};
