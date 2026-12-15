"use client";

import "@/app/lms-theme.css";
import {
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  Layers,
  Loader2,
  Tag,
  X,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AuthModal } from "@/components/auth-modal";
import { SuggestedCoursesRow } from "@/components/suggested-courses-row";
import { Input } from "@/components/ui/input";
import { formatImageUrl } from "@/lib/lms-image-url";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

interface PackageCourseItem {
  id: string;
  title: string;
  slug: string;
  thumbnail_url?: string | null;
  category?: string | null;
  level?: string | null;
  has_certificate?: boolean | null;
  is_enrolled?: boolean;
}

interface PackageDetail {
  id: string;
  title: string;
  slug: string;
  short_description?: string | null;
  description: string | null;
  thumbnail_url: string | null;
  price: string | number;
  original_price: string | number | null;
  courses: PackageCourseItem[];
}

interface CouponResultState {
  success?: boolean;
  code?: string;
  discount_amount?: number;
  final_price?: number;
  description?: string;
  error?: string;
}

export default function PublicPackagePage() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const [pkg, setPkg] = useState<PackageDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [enrolling, setEnrolling] = useState(false);
  const [couponCode, setCouponCode] = useState("");
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [couponResult, setCouponResult] = useState<CouponResultState | null>(null);
  const [authOpen, setAuthOpen] = useState(false);

  useEffect(() => {
    fetch("/api/lms/packages")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const list: PackageDetail[] = d?.packages ?? [];
        setPkg(list.find((p) => p.slug === slug || p.id === slug) ?? null);
      })
      .finally(() => setLoading(false));
  }, [slug]);

  const handleApplyCoupon = async () => {
    if (!pkg || !couponCode.trim()) return;
    setApplyingCoupon(true);
    setCouponResult(null);
    try {
      const res = await fetch("/api/lms/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: couponCode.trim(), packageId: pkg.id }),
      });
      const data = await res.json();
      if (res.ok && data.valid) {
        setCouponResult({
          success: true,
          code: data.code,
          discount_amount: data.discount_amount,
          final_price: data.final_price,
          description: data.description,
        });
        toast.success(`Coupon ${data.code} applied!`);
      } else {
        setCouponResult({ error: data.error || "Invalid coupon code" });
      }
    } catch {
      setCouponResult({ error: "Could not validate coupon" });
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setCouponCode("");
    setCouponResult(null);
  };

  const handleEnrollBundle = async () => {
    if (!pkg || pkg.courses.length === 0) return;

    const allOwned = pkg.courses.every((c) => Boolean(c.is_enrolled));
    if (allOwned) {
      router.push("/dashboard");
      return;
    }

    const appliedCode = couponResult?.success ? couponResult.code || couponCode : couponCode;

    setEnrolling(true);
    try {
      const res = await fetch("/api/lms/enroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packageId: pkg.id, couponCode: appliedCode }),
      });
      const data = await res.json();

      if (res.status === 401) {
        toast.info("Please sign in to enroll in this package.");
        setAuthOpen(true);
        return;
      }
      if (!res.ok) {
        toast.error(data.error || "Could not enroll in package");
        return;
      }
      if (data.enrolled) {
        if (data.alreadyEnrolled) {
          toast.info("You already own all courses in this bundle! Opening My Learning...");
        } else {
          toast.success(
            `Enrolled! All ${data.enrolledCount ?? pkg.courses.length} courses are now unlocked.`
          );
        }
        router.push("/dashboard");
        return;
      }

      if (!window.Razorpay) {
        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        document.body.appendChild(script);
        await new Promise((resolve) => {
          script.onload = resolve;
          script.onerror = resolve;
        });
      }

      if (!window.Razorpay) {
        toast.error("Could not load Razorpay checkout.");
        return;
      }

      const rzp = new window.Razorpay({
        key: data.keyId,
        amount: data.amount,
        currency: data.currency,
        name: "Radheshyam Das Courses",
        description: `${data.courseTitle} (${pkg.courses.length} Courses Bundle)`,
        order_id: data.orderId,
        prefill: data.user,
        handler: async (response: Record<string, string>) => {
          const verifyRes = await fetch("/api/lms/verify-payment", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(response),
          });
          if (verifyRes.ok) {
            toast.success(
              `Payment verified! All ${pkg.courses.length} courses in this bundle are now unlocked.`
            );
            router.push("/dashboard");
          } else {
            toast.error("Payment verification failed.");
          }
        },
      });
      rzp.open();
    } finally {
      setEnrolling(false);
    }
  };

  if (loading) {
    return (
      <div className="lms-theme flex min-h-[60vh] items-center justify-center text-sm text-[#6B7280]">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#FF9F1C]" /> Loading package...
      </div>
    );
  }

  if (!pkg) {
    return (
      <div className="lms-theme mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-[#1A1B4B]">Package not found</h1>
        <Link href="/courses" className="lms-btn-gold mt-4 inline-flex">
          Back to Courses
        </Link>
      </div>
    );
  }

  const priceNum = Number(pkg.price || 0);
  const origNum = pkg.original_price ? Number(pkg.original_price) : 0;
  const hasDiscount = origNum > priceNum;
  const savings = hasDiscount ? origNum - priceNum : 0;
  const couponDiscount = couponResult?.success ? Number(couponResult.discount_amount ?? 0) : 0;
  const finalPayable = couponResult?.success
    ? Number(couponResult.final_price ?? Math.max(0, priceNum - couponDiscount))
    : priceNum;
  const heroThumb = pkg.thumbnail_url ? formatImageUrl(pkg.thumbnail_url, 900) : "";
  const allOwned = pkg.courses.length > 0 && pkg.courses.every((c) => Boolean(c.is_enrolled));

  return (
    <div className="lms-theme mx-auto max-w-[1100px] px-3.5 py-5 sm:px-6 sm:py-8">
      {/* Back Link */}
      <Link
        href="/courses"
        className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] transition-colors hover:text-[#1A1B4B] sm:mb-6 sm:text-sm"
      >
        <ArrowLeft className="h-4 w-4" /> Back to All Courses
      </Link>

      {/* Hero Section */}
      <div className="mb-6 flex flex-col gap-5 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-[0_4px_20px_rgba(0,0,0,0.03)] sm:mb-10 sm:gap-7 sm:rounded-3xl md:flex-row md:p-8">
        <div className="aspect-[16/10] w-full shrink-0 overflow-hidden rounded-xl border border-[#F3F4F6] bg-[#FAF8F5] md:h-[200px] md:w-[300px] md:rounded-2xl">
          {heroThumb ? (
            <img
              src={heroThumb}
              alt={pkg.title}
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-amber-50 to-orange-100/80 text-amber-700">
              <Layers className="mb-2 h-10 w-10 opacity-75" />
              <span className="text-xs font-bold uppercase tracking-wider opacity-75">
                Course Bundle
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-1 flex-col justify-center">
          <div className="mb-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-[#FF9F1C]/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-[#D97706] sm:mb-4">
            <Layers className="h-3.5 w-3.5" /> Course Bundle Package
          </div>
          <h1 className="m-0 mb-2 text-xl font-extrabold text-[#1A1B4B] sm:mb-3 sm:text-3xl">
            {pkg.title}
          </h1>
          <p className="m-0 text-sm leading-relaxed text-[#4B5563] sm:text-[15px]">
            {pkg.short_description ||
              pkg.description ||
              "Get complete access to a curated series of courses with this special package bundle."}
          </p>

          <div className="mt-4 border-t border-[#F3F4F6] pt-3.5">
            <div className="flex items-baseline gap-2.5">
              <span className="text-2xl font-extrabold text-[#1A1B4B] sm:text-[26px]">
                {priceNum === 0 ? "Free" : `₹${priceNum.toLocaleString("en-IN")}`}
              </span>
              {hasDiscount && (
                <span className="text-sm text-[#9CA3AF] line-through sm:text-base">
                  ₹{origNum.toLocaleString("en-IN")}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs font-bold text-[#16A34A] sm:text-[13px]">
              {hasDiscount
                ? `Save ₹${savings.toLocaleString("en-IN")} on this bundle package deal!`
                : "Best value bundle deal"}
            </p>
          </div>
        </div>
      </div>

      {/* Two Column Layout */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.6fr_1fr] lg:gap-8">
        {/* Right: Checkout Sidebar (first on mobile right under hero) */}
        <div className="order-first lg:order-last lg:sticky lg:top-24">
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-[0_4px_20px_rgba(0,0,0,0.03)] sm:rounded-[20px] sm:p-6">
            <h3 className="m-0 mb-4 text-base font-extrabold text-[#1A1B4B] sm:mb-5 sm:text-lg">
              Purchase Package
            </h3>

            <div className="mb-4 flex flex-col gap-2.5 sm:mb-5 sm:gap-3">
              <div className="flex justify-between text-sm text-[#4B5563]">
                <span>Included Courses:</span>
                <strong className="text-[#1A1B4B]">{pkg.courses.length}</strong>
              </div>
              {hasDiscount && (
                <div className="flex justify-between text-sm text-[#4B5563]">
                  <span>Total Value:</span>
                  <span className="text-[#9CA3AF] line-through">
                    ₹{origNum.toLocaleString("en-IN")}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-sm text-[#4B5563]">
                <span>Bundle Price:</span>
                <span className={couponResult?.success ? "text-[#9CA3AF] line-through" : "font-bold text-[#1A1B4B]"}>
                  {priceNum === 0 ? "Free" : `₹${priceNum.toLocaleString("en-IN")}`}
                </span>
              </div>
              {couponResult?.success && (
                <div className="flex justify-between text-sm font-semibold text-[#16A34A]">
                  <span>Coupon ({couponResult.code}):</span>
                  <span>- ₹{couponDiscount.toLocaleString("en-IN")}</span>
                </div>
              )}
              <div className="flex items-baseline justify-between border-t border-[#F3F4F6] pt-3 text-sm text-[#4B5563]">
                <span className="font-bold text-[#1A1B4B]">Total Payable:</span>
                <div className="flex items-baseline gap-2">
                  <span className={`text-xl font-extrabold ${finalPayable === 0 ? "text-[#16A34A]" : "text-[#1A1B4B]"}`}>
                    {finalPayable === 0 ? "Free" : `₹${finalPayable.toLocaleString("en-IN")}`}
                  </span>
                </div>
              </div>
            </div>

            {allOwned ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2 rounded-xl bg-[#DCFCE7] p-3 text-xs font-semibold text-[#166534] sm:text-sm">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
                  You already have access to all {pkg.courses.length} courses in this bundle.
                </div>
                <Link
                  href="/dashboard"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[#FF9F1C] to-[#E07A5F] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:opacity-95 sm:text-[15px]"
                >
                  <BookOpen className="h-4 w-4" /> Go to My Learning
                </Link>
              </div>
            ) : (
              <>
                {priceNum > 0 && (
                  <div className="mb-3 space-y-2">
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <Tag className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
                        <Input
                          placeholder="Coupon code"
                          value={couponCode}
                          disabled={Boolean(couponResult?.success)}
                          onChange={(e) => {
                            setCouponCode(e.target.value.toUpperCase());
                            if (couponResult) setCouponResult(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleApplyCoupon();
                            }
                          }}
                          className="h-10 pl-9 font-mono text-xs uppercase tracking-wider sm:text-sm"
                        />
                      </div>
                      {couponResult?.success ? (
                        <button
                          type="button"
                          onClick={handleRemoveCoupon}
                          className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-3 text-xs font-bold text-[#DC2626] hover:bg-[#FEE2E2]"
                        >
                          <X className="h-3.5 w-3.5" /> Remove
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleApplyCoupon}
                          disabled={applyingCoupon || !couponCode.trim()}
                          className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#1A1B4B]/15 bg-[#1A1B4B] px-4 text-xs font-bold text-white transition hover:bg-[#252766] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {applyingCoupon ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            "Apply"
                          )}
                        </button>
                      )}
                    </div>

                    {couponResult?.error && (
                      <p className="m-0 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#DC2626]">
                        {couponResult.error}
                      </p>
                    )}

                    {couponResult?.success && (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-[#86EFAC] bg-[#F0FDF4] px-3 py-2 text-xs font-semibold text-[#15803D]">
                        <span>
                          ✓ Coupon <strong>{couponResult.code}</strong> ({couponResult.description})
                        </span>
                        <span className="shrink-0 rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[11px] font-bold">
                          Save ₹{couponDiscount.toLocaleString("en-IN")}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleEnrollBundle}
                  disabled={enrolling || pkg.courses.length === 0}
                  className="mb-4 flex w-full cursor-pointer items-center justify-center rounded-xl bg-gradient-to-br from-[#FF9F1C] to-[#E07A5F] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60 sm:py-3.5 sm:text-[15px]"
                >
                  {enrolling
                    ? "Processing..."
                    : finalPayable === 0
                      ? `Enroll in All ${pkg.courses.length} Courses (Free)`
                      : `Buy Bundle (₹${finalPayable.toLocaleString("en-IN")})`}
                </button>

                <div className="mb-3 flex gap-2.5 rounded-xl bg-[#DCFCE7] p-3">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
                  <p className="m-0 text-xs leading-snug text-[#4B5563] sm:text-[13px]">
                    Purchasing this package unlocks instant enrollment in{" "}
                    <strong>all {pkg.courses.length} courses</strong> at the bundle price.
                  </p>
                </div>
              </>
            )}

            <p className="m-0 rounded-lg border border-dashed border-[#E5E7EB] bg-[#F9FAFB] p-3 text-center text-[11px] leading-relaxed text-[#6B7280] sm:text-xs">
              Click any course below to preview its curriculum. Once purchased, all{" "}
              {pkg.courses.length} courses appear in your My Learning dashboard.
            </p>
          </div>
        </div>

        {/* Left: Courses Included */}
        <div className="order-last flex flex-col gap-4 lg:order-first lg:gap-5">
          <h2 className="m-0 flex items-center gap-2 text-lg font-extrabold text-[#1A1B4B] sm:text-xl">
            <BookOpen className="h-5 w-5 text-[#FF9F1C]" />
            Courses Included in this Package ({pkg.courses.length})
          </h2>

          {pkg.description && pkg.short_description && pkg.description !== pkg.short_description && (
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 text-xs leading-relaxed text-[#4B5563] sm:p-5 sm:text-sm">
              {pkg.description}
            </div>
          )}

          <div className="flex flex-col gap-3 sm:gap-4">
            {pkg.courses.map((course) => {
              const courseThumb = course.thumbnail_url
                ? formatImageUrl(course.thumbnail_url, 400)
                : "";
              return (
                <div
                  key={course.id}
                  className="flex flex-col gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-3.5 transition-colors hover:border-[#FF9F1C]/60 sm:flex-row sm:gap-4 sm:p-4"
                >
                  <Link
                    href={course.is_enrolled ? `/courses/${course.slug}/learn` : `/courses/${course.slug}`}
                    className="aspect-[16/10] w-full shrink-0 overflow-hidden rounded-lg bg-[#FAF9F6] sm:h-[90px] sm:w-[130px] sm:aspect-auto"
                  >
                    {courseThumb ? (
                      <img
                        src={courseThumb}
                        alt={course.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-slate-100 text-slate-400">
                        <BookOpen className="h-6 w-6" />
                      </div>
                    )}
                  </Link>

                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#9CA3AF]">
                        {course.category || "Course"}
                      </span>
                      {course.is_enrolled && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" /> Enrolled
                        </span>
                      )}
                    </div>
                    <Link
                      href={course.is_enrolled ? `/courses/${course.slug}/learn` : `/courses/${course.slug}`}
                      className="mt-1 mb-1.5 text-sm font-bold text-[#1A1B4B] transition-colors hover:text-[#D97706] sm:mb-2 sm:text-[15px]"
                    >
                      {course.title}
                    </Link>

                    <div className="mb-2 flex flex-wrap gap-3">
                      {course.level && (
                        <span className="inline-flex items-center gap-1 text-xs capitalize text-[#6B7280]">
                          <Clock className="h-3 w-3" /> {course.level}
                        </span>
                      )}
                      {course.has_certificate && (
                        <span className="inline-flex items-center gap-1 text-xs text-[#6B7280]">
                          <Award className="h-3 w-3" /> Certificate
                        </span>
                      )}
                    </div>

                    <div className="mt-auto flex justify-end">
                      <Link
                        href={course.is_enrolled ? `/courses/${course.slug}/learn` : `/courses/${course.slug}`}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#D97706] hover:text-[#B45309]"
                      >
                        {course.is_enrolled ? "Open Course" : "View Course Details"}{" "}
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <SuggestedCoursesRow
        excludeCourseIds={pkg.courses.map((c) => c.id)}
        title="Suggested Individual Courses"
        subtitle="Explore other courses you can take alongside this bundle"
        className="mt-10"
      />

      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} />
    </div>
  );
}
