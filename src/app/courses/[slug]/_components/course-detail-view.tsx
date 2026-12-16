"use client";

import "@/app/lms-theme.css";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AuthModal } from "@/components/auth-modal";
import SpecialCourseLanding from "@/components/special-course-landing";
import { SuggestedCoursesRow } from "@/components/suggested-courses-row";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { buildDefaultSpecialLayout } from "@/lib/lms-default-special-layout";
import type { LmsCourse, LmsModule, LmsQuiz } from "@/lib/lms-types";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

interface CouponResultState {
  success?: boolean;
  code?: string;
  discount_amount?: number;
  final_price?: number;
  description?: string;
  error?: string;
}

export const CourseDetailView = ({ slug }: { slug: string }) => {
  const router = useRouter();
  const [course, setCourse] = useState<LmsCourse | null>(null);
  const [modules, setModules] = useState<LmsModule[]>([]);
  const [quizzes, setQuizzes] = useState<LmsQuiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [couponCode, setCouponCode] = useState("");
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [couponResult, setCouponResult] = useState<CouponResultState | null>(
    null,
  );
  const [enrolling, setEnrolling] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/lms/courses/${encodeURIComponent(slug)}`);
        if (!active) return;
        if (res.ok) {
          const data = await res.json();
          setCourse(data.course);
          setModules(data.modules ?? []);
          setQuizzes(data.quizzes ?? []);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [slug]);

  const handleApplyCoupon = async () => {
    if (!course || !couponCode.trim()) return;
    setApplyingCoupon(true);
    setCouponResult(null);
    try {
      const res = await fetch("/api/lms/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: couponCode.trim(), courseId: course.id }),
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

  const handleEnroll = async () => {
    if (!course) return;
    if (course.is_enrolled) {
      router.push(`/courses/${course.slug}/learn`);
      return;
    }
    const appliedCode = couponResult?.success
      ? couponResult.code || couponCode
      : couponCode;
    setEnrolling(true);
    try {
      const res = await fetch("/api/lms/enroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId: course.id, couponCode: appliedCode }),
      });
      const data = await res.json();

      if (res.status === 401) {
        toast.info("Please sign in to enroll in this course.");
        setAuthOpen(true);
        return;
      }
      if (!res.ok) {
        toast.error(data.error || "Could not enroll");
        return;
      }
      if (data.enrolled) {
        if (data.alreadyEnrolled) {
          toast.info("You are already enrolled! Opening course...");
        } else {
          toast.success("Enrolled successfully!");
        }
        router.push(`/courses/${course.slug}/learn`);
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
        description: data.courseTitle,
        order_id: data.orderId,
        prefill: data.user,
        handler: async (response: Record<string, string>) => {
          const verifyRes = await fetch("/api/lms/verify-payment", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(response),
          });
          if (verifyRes.ok) {
            toast.success("Payment verified! Welcome to the course.");
            router.push(`/courses/${course.slug}/learn`);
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
      <div className="mx-auto max-w-5xl space-y-4 px-4 py-8">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!course) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-foreground">Course not found</h1>
        <Button asChild className="mt-4" variant="outline">
          <Link href="/courses">Back to Courses</Link>
        </Button>
      </div>
    );
  }

  const special = course.is_special ? course.custom_layout : null;
  const savedBlocks = Array.isArray(special?.blocks) ? special.blocks : null;
  const effectiveCustomLayout =
    savedBlocks && savedBlocks.length > 0
      ? special
      : buildDefaultSpecialLayout(course);

  return (
    <div className="lms-theme">
      <SpecialCourseLanding
        course={{
          ...course,
          custom_layout: effectiveCustomLayout,
          modules,
          quizzes,
        }}
        user={null}
        isEnrolled={Boolean(course.is_enrolled)}
        enrolling={enrolling}
        onEnroll={handleEnroll}
        coupon={couponCode}
        setCoupon={setCouponCode}
        couponResult={couponResult}
        setCouponResult={setCouponResult}
        applyingCoupon={applyingCoupon}
        onApplyCoupon={handleApplyCoupon}
        slug={course.slug}
      />
      <div className="bg-[#F0F2F5] px-3.5 pb-10 sm:px-6">
        <div className="mx-auto max-w-[1100px]">
          <SuggestedCoursesRow
            excludeCourseIds={[course.id]}
            preferredCategory={course.category}
            title="More Courses You May Like"
          />
        </div>
      </div>
      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} />
    </div>
  );
};
