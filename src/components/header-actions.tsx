"use client";

import { Home, Search, Shield } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ADMIN_ROLE_ID } from "@/constants";
import { cn } from "@/lib/utils";
import { NotificationCenter } from "./notification-center";
import { useSession } from "./providers";
import { buttonVariants } from "./ui/button";
import { UserNav } from "./user-nav";

export const HeaderActions = () => {
  const pathname = usePathname();
  const { session } = useSession();
  const userRole = Number(
    session?.user?.app_metadata?.["role_id"] ??
      session?.user?.user_metadata?.["role"] ??
      0,
  );
  const isAdmin =
    userRole === ADMIN_ROLE_ID ||
    userRole === 1 ||
    session?.user?.user_metadata?.["role"] === "admin";

  const isAboutActive = pathname === "/about";
  const isBooksActive = pathname?.startsWith("/books");
  const isFaqActive = pathname?.startsWith("/faq");
  const isCoursesActive =
    pathname?.startsWith("/courses") ||
    pathname?.startsWith("/dashboard") ||
    pathname?.startsWith("/certificates");
  const isContactActive = pathname === "/contact-us";
  const isCalendarActive = pathname === "/calendar";
  const isGalleryActive = pathname?.startsWith("/photo-gallery");
  const isAdminActive = pathname?.startsWith("/admin");
  const isHomeActive =
    pathname === "/" ||
    pathname?.startsWith("/library") ||
    (!isAboutActive &&
      !isBooksActive &&
      !isFaqActive &&
      !isCoursesActive &&
      !isContactActive &&
      !isCalendarActive &&
      !isGalleryActive &&
      !isAdminActive &&
      pathname !== "/profile" &&
      pathname !== "/settings" &&
      pathname !== "/queries");

  return (
    <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 text-white">
      {/* Quick Search Trigger on Mobile */}
      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent("open-search"))}
        className="md:hidden flex items-center justify-center w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white transition-all cursor-pointer active:scale-95"
        aria-label="Search"
      >
        <Search className="w-4 h-4" />
      </button>

      {/* Primary Top Navigation on Desktop / Laptop */}
      <nav className="hidden md:flex items-center gap-1 text-xs font-semibold mr-1">
        <Link
          href="/"
          className={cn(
            "px-2.5 py-1.5 rounded-lg transition-all",
            isHomeActive
              ? "bg-white/25 text-white font-bold ring-1 ring-white/40 shadow-xs drop-shadow-xs"
              : "text-white/90 hover:text-white hover:bg-white/15",
          )}
          prefetch={false}
        >
          Home
        </Link>
        <Link
          href="/about"
          className={cn(
            "px-2.5 py-1.5 rounded-lg transition-all",
            isAboutActive
              ? "bg-white/25 text-white font-bold ring-1 ring-white/40 shadow-xs drop-shadow-xs"
              : "text-white/90 hover:text-white hover:bg-white/15",
          )}
          prefetch={false}
        >
          About
        </Link>
        <Link
          href="/books"
          className={cn(
            "px-2.5 py-1.5 rounded-lg transition-all",
            isBooksActive
              ? "bg-white/25 text-white font-bold ring-1 ring-white/40 shadow-xs drop-shadow-xs"
              : "text-white/90 hover:text-white hover:bg-white/15",
          )}
        >
          Books
        </Link>
        <Link
          href="/faq"
          className={cn(
            "px-2.5 py-1.5 rounded-lg transition-all",
            isFaqActive
              ? "bg-white/25 text-white font-bold ring-1 ring-white/40 shadow-xs drop-shadow-xs"
              : "text-white/90 hover:text-white hover:bg-white/15",
          )}
          prefetch={false}
        >
          FAQ
        </Link>
        <Link
          href="/courses"
          className={cn(
            "px-2.5 py-1.5 rounded-lg transition-all",
            isCoursesActive
              ? "bg-white/25 text-white font-bold ring-1 ring-white/40 shadow-xs drop-shadow-xs"
              : "text-white/90 hover:text-white hover:bg-white/15",
          )}
          prefetch={false}
        >
          Courses
        </Link>
        <Link
          href="/calendar"
          className={cn(
            "px-2.5 py-1.5 rounded-lg transition-all",
            isCalendarActive
              ? "bg-white/25 text-white font-bold ring-1 ring-white/40 shadow-xs drop-shadow-xs"
              : "text-white/90 hover:text-white hover:bg-white/15",
          )}
          prefetch={false}
        >
          Calendar
        </Link>
        <Link
          href="/photo-gallery"
          className={cn(
            "px-2.5 py-1.5 rounded-lg transition-all",
            isGalleryActive
              ? "bg-white/25 text-white font-bold ring-1 ring-white/40 shadow-xs drop-shadow-xs"
              : "text-white/90 hover:text-white hover:bg-white/15",
          )}
          prefetch={false}
        >
          Photo Gallery
        </Link>
        <a
          href="http://cvms.radheshyamdas.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="px-3 py-1.5 rounded-full bg-white text-orange-700 hover:bg-amber-50 font-bold transition-all shadow-xs text-xs active:scale-95"
        >
          Donate
        </a>
        <Link
          href="/contact-us"
          className={cn(
            "px-2.5 py-1.5 rounded-lg transition-all",
            isContactActive
              ? "bg-white/25 text-white font-bold ring-1 ring-white/40 shadow-xs drop-shadow-xs"
              : "text-white/90 hover:text-white hover:bg-white/15",
          )}
          prefetch={false}
        >
          Contact
        </Link>
      </nav>

      {isAdmin && (
        <Link
          href="/admin"
          className={cn(
            "inline-flex items-center gap-1.5 font-medium border text-white transition-all shadow-xs rounded-lg px-2.5 h-8 text-xs",
            isAdminActive
              ? "bg-white/30 border-white/50 font-bold ring-1 ring-white/40"
              : "border-white/30 bg-white/15 hover:bg-white/25",
          )}
          title="Admin Dashboard"
          prefetch={false}
        >
          <Shield className="w-3.5 h-3.5 text-white" />
          <span className="hidden sm:inline">Admin</span>
        </Link>
      )}

      <NotificationCenter />
      <div className="hidden md:flex items-center">
        <UserNav />
      </div>
    </div>
  );
};
