"use client";

import {
  BookOpen,
  Calendar,
  ExternalLink,
  GraduationCap,
  Grid,
  Heart,
  HelpCircle,
  Home,
  Images,
  Info,
  LogIn,
  LogOut,
  PhoneCall,
  Search,
  Shield,
  User,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { CurrentUserAvatar } from "@/components/current-user-avatar";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
} from "@/components/ui/sheet";
import { ADMIN_ROLE_ID } from "@/constants";
import { getSupabaseClient } from "@/lib/supabase-browser";
import { cn } from "@/lib/utils";
import { AuthModal } from "./auth-modal";
import { useSession } from "./providers";

export const BottomNav = () => {
  const pathname = usePathname();
  const router = useRouter();
  const { session } = useSession();
  const [authOpen, setAuthOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  // Do not show public bottom navbar on admin dashboard
  if (pathname?.startsWith("/admin") || pathname?.startsWith("/lms-admin")) {
    return null;
  }

  const userRole = Number(
    session?.user?.app_metadata?.["role_id"] ??
      session?.user?.user_metadata?.["role"] ??
      0,
  );
  const isAdmin =
    userRole === ADMIN_ROLE_ID ||
    userRole === 1 ||
    session?.user?.user_metadata?.["role"] === "admin";

  const handleSearchClick = () => {
    window.dispatchEvent(new CustomEvent("open-search"));
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // ignore
    }
    try {
      const supabase = getSupabaseClient();
      await supabase.auth.signOut({ scope: "local" });
    } catch {
      // ignore
    }
    window.dispatchEvent(new Event("auth-changed"));
    setMoreOpen(false);
    router.refresh();
  };

  const isAboutActive = pathname === "/about";
  const isBooksActive = pathname?.startsWith("/books");
  const isCoursesActive =
    pathname?.startsWith("/courses") ||
    pathname?.startsWith("/dashboard") ||
    pathname?.startsWith("/certificates");
  const isContactActive = pathname === "/contact-us";
  const isCalendarActive = pathname === "/calendar";
  const isGalleryActive = pathname?.startsWith("/photo-gallery");
  const isProfileActive = pathname === "/profile";
  const isQueriesActive = pathname === "/queries";
  const isAdminActive = pathname.startsWith("/admin");
  const isHomeActive =
    pathname === "/" ||
    pathname.startsWith("/library") ||
    (!isAboutActive &&
      !isBooksActive &&
      !isCoursesActive &&
      !isContactActive &&
      !isCalendarActive &&
      !isGalleryActive &&
      !isProfileActive &&
      !isQueriesActive &&
      !isAdminActive);
  const isMoreActive =
    moreOpen ||
    isAboutActive ||
    isContactActive ||
    isCalendarActive ||
    isProfileActive ||
    isQueriesActive ||
    isAdminActive;

  return (
    <>
      {/* Symmetrical 7-Item Mobile Navigation Bar (Milky White with Dark Blue active highlight) */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed bottom-0 inset-x-0 z-40 border-t border-slate-200/90 bg-[#f8fafc]/95 backdrop-blur-md shadow-[0_-6px_24px_-6px_rgba(15,23,42,0.12)] md:hidden flex items-center justify-between px-1.5 h-16 pb-[env(safe-area-inset-bottom)] select-none"
      >
        {/* 1. Home (Left 1) */}
        <Link
          href="/"
          className={cn(
            "flex flex-col items-center justify-center flex-1 h-full py-1 text-[10px] transition-all active:scale-95",
            isHomeActive
              ? "text-[#1e3a8a] font-bold"
              : "text-slate-500 hover:text-slate-800 font-medium",
          )}
          prefetch={false}
        >
          <span
            className={cn(
              "flex items-center justify-center rounded-full px-2.5 py-0.5 mb-0.5 transition-all",
              isHomeActive && "bg-[#1e3a8a]/12",
            )}
          >
            <Home
              className={cn(
                "w-4 h-4",
                isHomeActive ? "stroke-[2.5]" : "stroke-[1.9]",
              )}
            />
          </span>
          <span>Home</span>
        </Link>

        {/* 2. Courses (Left 2) */}
        <Link
          href="/courses"
          className={cn(
            "flex flex-col items-center justify-center flex-1 h-full py-1 text-[10px] transition-all active:scale-95",
            isCoursesActive
              ? "text-[#1e3a8a] font-bold"
              : "text-slate-500 hover:text-slate-800 font-medium",
          )}
        >
          <span
            className={cn(
              "flex items-center justify-center rounded-full px-2.5 py-0.5 mb-0.5 transition-all",
              isCoursesActive && "bg-[#1e3a8a]/12",
            )}
          >
            <GraduationCap
              className={cn(
                "w-4 h-4",
                isCoursesActive ? "stroke-[2.5]" : "stroke-[1.9]",
              )}
            />
          </span>
          <span>Courses</span>
        </Link>

        {/* 3. Books (Left 3) */}
        <Link
          href="/books"
          className={cn(
            "flex flex-col items-center justify-center flex-1 h-full py-1 text-[10px] transition-all active:scale-95",
            isBooksActive
              ? "text-[#1e3a8a] font-bold"
              : "text-slate-500 hover:text-slate-800 font-medium",
          )}
        >
          <span
            className={cn(
              "flex items-center justify-center rounded-full px-2.5 py-0.5 mb-0.5 transition-all",
              isBooksActive && "bg-[#1e3a8a]/12",
            )}
          >
            <BookOpen
              className={cn(
                "w-4 h-4",
                isBooksActive ? "stroke-[2.5]" : "stroke-[1.9]",
              )}
            />
          </span>
          <span>Books</span>
        </Link>

        {/* 4. SEARCH (DEAD CENTER - Elevated Dark Blue Button) */}
        <button
          type="button"
          onClick={handleSearchClick}
          className="flex flex-col items-center justify-center flex-1 h-full py-0.5 group active:scale-95 transition-transform cursor-pointer"
          aria-label="Search discourses"
        >
          <div className="w-11 h-11 rounded-full bg-[#1e3a8a] text-white shadow-lg shadow-blue-950/25 ring-4 ring-[#f8fafc] flex items-center justify-center -translate-y-2 transition-all">
            <Search className="w-5 h-5 stroke-[2.5]" />
          </div>
          <span className="text-[10px] font-bold text-[#1e3a8a] -translate-y-1">
            Search
          </span>
        </button>

        {/* 5. Gallery (Right 1) */}
        <Link
          href="/photo-gallery"
          className={cn(
            "flex flex-col items-center justify-center flex-1 h-full py-1 text-[10px] transition-all active:scale-95",
            isGalleryActive
              ? "text-[#1e3a8a] font-bold"
              : "text-slate-500 hover:text-slate-800 font-medium",
          )}
          prefetch={false}
        >
          <span
            className={cn(
              "flex items-center justify-center rounded-full px-2.5 py-0.5 mb-0.5 transition-all",
              isGalleryActive && "bg-[#1e3a8a]/12",
            )}
          >
            <Images
              className={cn(
                "w-4 h-4",
                isGalleryActive ? "stroke-[2.5]" : "stroke-[1.9]",
              )}
            />
          </span>
          <span>Gallery</span>
        </Link>

        {/* 6. Donate (Right 2) */}
        <a
          href="http://cvms.radheshyamdas.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="flex flex-col items-center justify-center flex-1 h-full py-1 text-[10px] font-medium text-slate-500 hover:text-slate-800 transition-all active:scale-95"
        >
          <span className="flex items-center justify-center rounded-full px-2.5 py-0.5 mb-0.5">
            <Heart className="w-4 h-4 stroke-[1.9]" />
          </span>
          <span>Donate</span>
        </a>

        {/* 7. More (Right 3) */}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className={cn(
            "flex flex-col items-center justify-center flex-1 h-full py-1 text-[10px] transition-all active:scale-95 cursor-pointer",
            isMoreActive
              ? "text-[#1e3a8a] font-bold"
              : "text-slate-500 hover:text-slate-800 font-medium",
          )}
        >
          <span
            className={cn(
              "flex items-center justify-center rounded-full px-2.5 py-0.5 mb-0.5 transition-all",
              isMoreActive && "bg-[#1e3a8a]/12",
            )}
          >
            <Grid
              className={cn(
                "w-4 h-4",
                isMoreActive ? "stroke-[2.5]" : "stroke-[1.9]",
              )}
            />
          </span>
          <span>More</span>
        </button>
      </nav>

      {/* Guest Sign-in Modal */}
      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} />

      {/* Adaptive Mobile 'More' Drawer Sheet (Clean, uncluttered, no redundant top header) */}
      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          side="bottom"
          showCloseButton={false}
          className="rounded-t-3xl border-t border-border/70 bg-card p-0 max-h-[82dvh] overflow-hidden flex flex-col z-50 shadow-2xl"
        >
          {/* Top handle bar with discreet close button */}
          <div className="w-full flex items-center justify-between px-5 pt-3 pb-2">
            <div className="w-6" />
            <div className="w-10 h-1.5 rounded-full bg-muted-foreground/30" />
            <SheetClose asChild>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="w-7 h-7 rounded-full bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </SheetClose>
          </div>

          <SheetTitle className="sr-only">More Options</SheetTitle>

          {/* Clean List of Nav Options */}
          <div className="px-4 pb-6 flex flex-col gap-2.5 overflow-y-auto">
            {/* Account / Profile Quick Tile */}
            {session ? (
              <Link
                href="/profile"
                onClick={() => setMoreOpen(false)}
                className={cn(
                  "flex items-center justify-between p-3.5 rounded-2xl transition-all active:scale-[0.99]",
                  isProfileActive
                    ? "bg-primary/20 border-2 border-primary text-foreground font-bold shadow-sm"
                    : "bg-primary/10 border border-primary/20 text-foreground",
                )}
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full overflow-hidden ring-1 ring-primary/40">
                    <CurrentUserAvatar />
                  </div>
                  <div className="flex flex-col">
                    <span className="font-bold text-sm">
                      {session.user?.user_metadata?.["full_name"] ||
                        session.user?.email?.split("@")[0] ||
                        "My Profile"}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      View profile & study history
                    </span>
                  </div>
                </div>
                <User className="w-4 h-4 text-primary" />
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  setAuthOpen(true);
                }}
                className="flex items-center justify-between p-3.5 rounded-2xl bg-linear-to-r from-amber-500/15 via-orange-500/15 to-primary/15 border border-primary/25 text-primary font-bold text-sm transition-all active:scale-[0.99] cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-primary/20 flex items-center justify-center text-primary">
                    <LogIn className="w-4.5 h-4.5" />
                  </div>
                  <div className="flex flex-col text-left">
                    <span>Sign In / Register</span>
                    <span className="text-[11px] font-normal text-muted-foreground">
                      Save favorite discourses & access study materials
                    </span>
                  </div>
                </div>
              </button>
            )}

            {/* Core Sections */}
            <div className="flex flex-col gap-1 rounded-2xl bg-muted/30 border border-border/50 p-1.5">
              <Link
                href="/faq"
                onClick={() => setMoreOpen(false)}
                className={cn(
                  "flex items-center justify-between p-3 rounded-xl text-sm font-medium transition-colors",
                  pathname?.startsWith("/faq")
                    ? "bg-primary/15 text-primary font-bold border border-primary/30"
                    : "hover:bg-muted/70 text-foreground",
                )}
                prefetch={false}
              >
                <div className="flex items-center gap-3">
                  <HelpCircle className="w-4.5 h-4.5 text-primary" />
                  <span>FAQ &amp; Spiritual Q&amp;A</span>
                </div>
              </Link>

              <Link
                href="/calendar"
                onClick={() => setMoreOpen(false)}
                className={cn(
                  "flex items-center justify-between p-3 rounded-xl text-sm font-medium transition-colors",
                  isCalendarActive
                    ? "bg-primary/15 text-primary font-bold border border-primary/30"
                    : "hover:bg-muted/70 text-foreground",
                )}
                prefetch={false}
              >
                <div className="flex items-center gap-3">
                  <Calendar className="w-4.5 h-4.5 text-primary" />
                  <span>Calendar &amp; Schedule</span>
                </div>
              </Link>

              <Link
                href="/about"
                onClick={() => setMoreOpen(false)}
                className={cn(
                  "flex items-center justify-between p-3 rounded-xl text-sm font-medium transition-colors",
                  isAboutActive
                    ? "bg-primary/15 text-primary font-bold border border-primary/30"
                    : "hover:bg-muted/70 text-foreground",
                )}
                prefetch={false}
              >
                <div className="flex items-center gap-3">
                  <Info className="w-4.5 h-4.5 text-primary" />
                  <span>About HG Radheshyam Das</span>
                </div>
              </Link>

              <Link
                href="/contact-us"
                onClick={() => setMoreOpen(false)}
                className={cn(
                  "flex items-center justify-between p-3 rounded-xl text-sm font-medium transition-colors",
                  isContactActive
                    ? "bg-primary/15 text-primary font-bold border border-primary/30"
                    : "hover:bg-muted/70 text-foreground",
                )}
                prefetch={false}
              >
                <div className="flex items-center gap-3">
                  <PhoneCall className="w-4.5 h-4.5 text-primary" />
                  <span>Contact & Feedback</span>
                </div>
              </Link>

              {isAdmin && (
                <Link
                  href="/admin"
                  onClick={() => setMoreOpen(false)}
                  className={cn(
                    "flex items-center justify-between p-3 rounded-xl text-sm font-bold transition-colors",
                    isAdminActive
                      ? "bg-primary/25 border-2 border-primary text-primary shadow-xs"
                      : "bg-primary/10 border border-primary/20 text-primary",
                  )}
                  prefetch={false}
                >
                  <div className="flex items-center gap-3">
                    <Shield className="w-4.5 h-4.5 text-primary" />
                    <span>Admin Dashboard</span>
                  </div>
                </Link>
              )}
            </div>

            {/* Logout (if authenticated) */}
            {session && (
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-3 p-3 rounded-xl text-destructive hover:bg-destructive/10 text-sm font-semibold transition-colors cursor-pointer w-full text-left"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
};
