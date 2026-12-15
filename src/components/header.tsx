"use client";

import { ArrowLeft, Award, BookOpen, GraduationCap } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { HeaderActions } from "./header-actions";
import { MobileDrawer } from "./mobile-drawer";
import { SearchBar } from "./search-bar";

export function Header() {
  const pathname = usePathname();
  const router = useRouter();

  // Do not render public website header on admin dashboard
  if (pathname?.startsWith("/admin") || pathname?.startsWith("/lms-admin")) {
    return null;
  }

  const isCoursesArea =
    pathname?.startsWith("/courses") ||
    pathname?.startsWith("/dashboard") ||
    pathname?.startsWith("/certificates");
  const isCourseSubPage = Boolean(isCoursesArea && pathname !== "/courses");
  const isCoursePlayer =
    Boolean(pathname?.startsWith("/courses/")) && Boolean(pathname?.includes("/learn"));

  return (
    <header
      className="sticky top-0 z-50 w-full border-b shadow-md transition-colors"
      style={{
        background: "var(--header-bg, linear-gradient(135deg, #c2410c 0%, #ea580c 50%, #d97706 100%))",
        borderColor: "var(--header-border, rgba(180, 83, 9, 0.4))",
        color: "var(--header-foreground, #ffffff)",
      }}
    >
      <div className="px-3 sm:px-6 py-2 sm:py-2.5 flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0">
          {isCourseSubPage && (
            <button
              type="button"
              onClick={() => {
                if (typeof window !== "undefined" && window.history.length > 1) {
                  router.back();
                } else {
                  router.push("/courses");
                }
              }}
              aria-label="Go back"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 active:scale-95"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          {/* Brand */}
          <Link
            href={isCoursesArea ? "/courses" : "/"}
            className="flex items-center gap-2 transition-all shrink-0"
            aria-label={isCoursesArea ? "Courses Home" : "Home"}
            prefetch={false}
          >
            <div className="w-8 h-8 rounded-full overflow-hidden shrink-0 ring-2 ring-white/30 shadow-xs flex">
              <picture>
                <source srcSet="/icon-192x192.avif" type="image/avif" />
                <img
                  src="/icon-192x192.webp"
                  alt="Radheshyam Das"
                  width={32}
                  height={32}
                  className="w-full h-full object-cover"
                  loading="eager"
                  fetchPriority="high"
                />
              </picture>
            </div>
            <div className="flex flex-col">
              <span className="font-bold text-xs sm:text-sm font-heading leading-tight text-white drop-shadow-xs">
                {isCoursesArea ? "Courses Portal" : "Radheshyam Das"}
              </span>
              <span className="text-[10px] text-white/80 font-medium leading-none">
                {isCoursesArea ? "Radheshyam Das LMS" : "Spiritual Discourses"}
              </span>
            </div>
          </Link>
        </div>

        {/* Search on Desktop */}
        <div className="hidden md:flex flex-1 max-w-md mx-4">
          <SearchBar />
        </div>

        {/* Actions */}
        <HeaderActions />
      </div>

      {/* Contextual LMS Sub-Bar on Mobile/Tablet inside Courses section */}
      {isCoursesArea && !isCoursePlayer && (
        <nav
          aria-label="Courses Navigation"
          className="grid grid-cols-3 gap-1.5 border-t border-white/15 bg-black/10 px-3 py-1.5 text-[11px] font-semibold md:hidden"
        >
          <Link
            href="/courses"
            className={cn(
              "inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-full px-2 py-1 transition-colors",
              pathname === "/courses"
                ? "bg-white text-orange-700 font-bold shadow-xs"
                : "text-white/90 hover:bg-white/15"
            )}
          >
            <GraduationCap className="h-3.5 w-3.5 shrink-0" /> Catalog
          </Link>
          <Link
            href="/dashboard"
            className={cn(
              "inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-full px-2 py-1 transition-colors",
              pathname === "/dashboard"
                ? "bg-white text-orange-700 font-bold shadow-xs"
                : "text-white/90 hover:bg-white/15"
            )}
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0" /> My Learning
          </Link>
          <Link
            href="/certificates"
            className={cn(
              "inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-full px-2 py-1 transition-colors",
              pathname?.startsWith("/certificates")
                ? "bg-white text-orange-700 font-bold shadow-xs"
                : "text-white/90 hover:bg-white/15"
            )}
          >
            <Award className="h-3.5 w-3.5 shrink-0" /> Certificates
          </Link>
        </nav>
      )}
    </header>
  );
}
