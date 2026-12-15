"use client";

import "@/app/lms-theme.css";
import { AuthModal } from "@/components/auth-modal";
import SpecialCourseLanding from "@/components/special-course-landing";
import { SuggestedCoursesRow } from "@/components/suggested-courses-row";
import { CourseReviews } from "./course-reviews";
import {
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  FileText,
  Loader2,
  Lock,
  PlayCircle,
  Tag,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  extractYouTubeId,
  type LmsCourse,
  type LmsLesson,
  type LmsModule,
  type LmsQuiz,
} from "@/lib/lms-types";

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
  const [couponResult, setCouponResult] = useState<CouponResultState | null>(null);
  const [enrolling, setEnrolling] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [previewLesson, setPreviewLesson] = useState<LmsLesson | null>(null);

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
    const appliedCode = couponResult?.success ? couponResult.code || couponCode : couponCode;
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

  const totalLessons = modules.reduce((acc, m) => acc + m.lessons.length, 0);
  const previewYtId = extractYouTubeId(previewLesson?.content_url);
  const special = course.is_special ? course.custom_layout : null;
  const specialBlocks = Array.isArray(special?.blocks) ? special.blocks : null;

  if (specialBlocks && specialBlocks.length > 0) {
    return (
      <div className="lms-theme">
        <SpecialCourseLanding
          course={{ ...course, modules, quizzes }}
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
  }

  return (
    <div className="lms-theme mx-auto w-full max-w-5xl px-3.5 py-4 sm:px-6 sm:py-8">
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2.5 h-8 px-2.5 text-xs sm:mb-4 sm:text-sm">
        <Link href="/courses">
          <ArrowLeft className="mr-1.5 h-3.5 w-3.5 sm:h-4 sm:w-4" />
          All Courses
        </Link>
      </Button>

      <div className="grid gap-5 lg:grid-cols-3 lg:gap-8">
        <div className="order-last space-y-4 sm:space-y-6 lg:order-first lg:col-span-2">
          <div>
            <div className="mb-2 flex flex-wrap gap-1.5 sm:gap-2">
              <Badge variant="secondary" className="text-[11px] sm:text-xs">{course.category}</Badge>
              <Badge variant="outline" className="text-[11px] capitalize sm:text-xs">
                {course.level}
              </Badge>
              {course.has_certificate && (
                <Badge variant="outline" className="text-[11px] sm:text-xs">
                  <Award className="mr-1 h-3 w-3" />
                  Certificate Included
                </Badge>
              )}
            </div>
            <h1 className="text-xl font-extrabold leading-snug text-[#1A1B4B] sm:text-3xl">
              {course.title}
            </h1>
            {course.short_description && (
              <p className="mt-1.5 text-sm leading-relaxed text-[#6B7280] sm:mt-2 sm:text-base">
                {course.short_description}
              </p>
            )}
          </div>

          {course.description && (
            <Card className="lms-card">
              <CardHeader className="p-4 pb-2 sm:p-6 sm:pb-3">
                <CardTitle className="text-base sm:text-lg">About This Course</CardTitle>
              </CardHeader>
              <CardContent className="whitespace-pre-line p-4 pt-0 text-xs leading-relaxed text-[#6B7280] sm:p-6 sm:pt-0 sm:text-sm">
                {course.description}
              </CardContent>
            </Card>
          )}

          {Array.isArray(course.highlights) && course.highlights.length > 0 && (
            <Card className="lms-card">
              <CardHeader className="p-4 pb-2 sm:p-6 sm:pb-3">
                <CardTitle className="text-base sm:text-lg">What You Will Learn</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-2.5 p-4 pt-0 sm:grid-cols-2 sm:gap-3 sm:p-6 sm:pt-0">
                {course.highlights.map((h, i) => (
                  <div key={i} className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
                    <div className="text-sm font-bold text-[#1A1B4B]">{h.title}</div>
                    {h.description && <p className="mt-0.5 text-xs text-[#6B7280]">{h.description}</p>}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {course.instructor_name && (
            <Card className="lms-card">
              <CardHeader className="p-4 pb-2 sm:p-6 sm:pb-3">
                <CardTitle className="text-base sm:text-lg">Course Mentor</CardTitle>
              </CardHeader>
              <CardContent className="flex items-start gap-3 p-4 pt-0 sm:gap-4 sm:p-6 sm:pt-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1A1B4B] text-sm font-bold text-[#FF9F1C] sm:h-12 sm:w-12 sm:text-base">
                  {course.instructor_initials || course.instructor_name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#1A1B4B] sm:text-base">{course.instructor_name}</div>
                  {course.instructor_title && (
                    <div className="text-xs font-medium text-[#FF9F1C]">
                      {course.instructor_title}
                    </div>
                  )}
                  {course.instructor_bio && (
                    <p className="mt-1.5 text-xs leading-relaxed text-[#6B7280] sm:mt-2 sm:text-sm">
                      {course.instructor_bio}
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          <Card className="lms-card">
            <CardHeader className="p-4 pb-2 sm:p-6 sm:pb-3">
              <CardTitle className="flex flex-col items-start gap-1 text-base sm:flex-row sm:items-center sm:justify-between sm:text-lg">
                <span>Course Curriculum</span>
                <span className="text-xs font-normal text-[#6B7280]">
                  {modules.length} modules • {totalLessons} lessons • {quizzes.length} quizzes
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
              {modules.length === 0 ? (
                <p className="text-sm text-[#6B7280]">Curriculum coming soon.</p>
              ) : (
                <Accordion type="multiple" defaultValue={modules.map((m) => m.id)}>
                  {modules.map((mod) => (
                    <AccordionItem key={mod.id} value={mod.id}>
                      <AccordionTrigger className="text-left font-medium">
                        {mod.title} ({mod.lessons.length})
                      </AccordionTrigger>
                      <AccordionContent className="space-y-2">
                        {mod.lessons.map((lesson) => {
                          const canPreview =
                            Boolean(lesson.is_free_preview) || Boolean(course.is_enrolled);
                          return (
                            <div
                              key={lesson.id}
                              className="flex items-center justify-between rounded-md border border-[#E5E7EB] bg-white px-3 py-2 text-sm"
                            >
                              <div className="flex items-center gap-2">
                                {lesson.type === "text" ? (
                                  <FileText className="h-4 w-4 text-[#6B7280]" />
                                ) : (
                                  <PlayCircle className="h-4 w-4 text-[#FF9F1C]" />
                                )}
                                <span className="text-[#111827]">{lesson.title}</span>
                              </div>
                              {canPreview ? (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setPreviewLesson(lesson)}
                                >
                                  Preview
                                </Button>
                              ) : (
                                <Lock className="h-3.5 w-3.5 text-[#9CA3AF]" />
                              )}
                            </div>
                          );
                        })}
                        {quizzes
                          .filter((q) => q.module_id === mod.id)
                          .map((quiz) => (
                            <div
                              key={quiz.id}
                              className="flex items-center justify-between rounded-md border border-[#C7D2FE] bg-[#EEF2FF]/50 px-3 py-2 text-sm"
                            >
                              <div className="flex items-center gap-2">
                                <span className="rounded bg-[#EEF2FF] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#4F46E5]">
                                  Quiz
                                </span>
                                <span className="font-medium text-[#1A1B4B]">{quiz.title}</span>
                              </div>
                              <span className="text-xs text-[#6B7280]">
                                Pass {quiz.pass_score_percent}%
                              </span>
                            </div>
                          ))}
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              )}
            </CardContent>
          </Card>

          {Array.isArray(course.faqs) && course.faqs.length > 0 && (
            <Card className="lms-card">
              <CardHeader>
                <CardTitle className="text-lg">Frequently Asked Questions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {course.faqs.map((f, i) => (
                  <div key={i} className="rounded-lg border border-[#E5E7EB] p-3.5">
                    <div className="font-semibold text-[#1A1B4B]">{f.question}</div>
                    <p className="mt-1 text-sm text-[#6B7280]">{f.answer}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          <CourseReviews slug={slug} isEnrolled={Boolean(course.is_enrolled)} />
        </div>

        <div className="order-first lg:order-last">
          <Card className="lms-card overflow-hidden lg:sticky lg:top-20">
            {course.thumbnail_url && (
              <div className="aspect-[16/10] w-full overflow-hidden bg-[#FAF8F5]">
                <img
                  src={course.thumbnail_url}
                  alt={course.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
              </div>
            )}
            <CardContent className="space-y-3 p-4 sm:space-y-4 sm:p-5">
              {course.is_enrolled ? (
                <>
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#16A34A]">
                    <CheckCircle2 className="h-4 w-4" />
                    You are enrolled in this course
                  </div>
                  <Link
                    href={`/courses/${course.slug}/learn`}
                    className="lms-btn-gold w-full justify-center"
                  >
                    <BookOpen className="h-4 w-4" />
                    Go to Course Player
                  </Link>
                </>
              ) : (
                <>
                  {(() => {
                    const basePrice = Number(course.price || 0);
                    const couponDiscount = couponResult?.success
                      ? Number(couponResult.discount_amount ?? 0)
                      : 0;
                    const finalPayable = couponResult?.success
                      ? Number(couponResult.final_price ?? Math.max(0, basePrice - couponDiscount))
                      : basePrice;

                    return (
                      <>
                        <div>
                          {finalPayable === 0 ? (
                            <div className="flex items-baseline gap-2">
                              <span className="text-2xl font-extrabold text-[#16A34A]">Free</span>
                              {basePrice > 0 && (
                                <span className="text-sm text-[#9CA3AF] line-through">
                                  ₹{basePrice}
                                </span>
                              )}
                            </div>
                          ) : (
                            <div className="flex items-baseline gap-2">
                              <span className="text-2xl font-extrabold text-[#1A1B4B]">
                                ₹{finalPayable.toLocaleString("en-IN")}
                              </span>
                              {(couponResult?.success ||
                                (course.original_price && course.original_price > basePrice)) && (
                                <span className="text-sm text-[#9CA3AF] line-through">
                                  ₹
                                  {(couponResult?.success
                                    ? basePrice
                                    : Number(course.original_price)
                                  ).toLocaleString("en-IN")}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {basePrice > 0 && (
                          <div className="space-y-2">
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
                                  className="h-9 pl-9 font-mono text-xs uppercase tracking-wider"
                                />
                              </div>
                              {couponResult?.success ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCouponCode("");
                                    setCouponResult(null);
                                  }}
                                  className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-2.5 text-xs font-bold text-[#DC2626] hover:bg-[#FEE2E2]"
                                >
                                  <X className="h-3.5 w-3.5" /> Remove
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={handleApplyCoupon}
                                  disabled={applyingCoupon || !couponCode.trim()}
                                  className="inline-flex h-9 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#1A1B4B] px-3.5 text-xs font-bold text-white hover:bg-[#252766] disabled:cursor-not-allowed disabled:opacity-50"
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
                              <p className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1.5 text-xs font-semibold text-[#DC2626]">
                                {couponResult.error}
                              </p>
                            )}

                            {couponResult?.success && (
                              <div className="flex items-center justify-between gap-2 rounded-lg border border-[#86EFAC] bg-[#F0FDF4] px-2.5 py-1.5 text-xs font-semibold text-[#15803D]">
                                <span>
                                  ✓ {couponResult.code} ({couponResult.description})
                                </span>
                                <span className="shrink-0 font-bold">
                                  -₹{couponDiscount.toLocaleString("en-IN")}
                                </span>
                              </div>
                            )}
                          </div>
                        )}

                        <button
                          type="button"
                          className="lms-btn-gold w-full justify-center"
                          onClick={handleEnroll}
                          disabled={enrolling}
                        >
                          {enrolling
                            ? "Processing..."
                            : finalPayable === 0
                              ? "Enroll for Free"
                              : `Enroll Now (₹${finalPayable.toLocaleString("en-IN")})`}
                        </button>
                      </>
                    );
                  })()}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <SuggestedCoursesRow
        excludeCourseIds={[course.id]}
        preferredCategory={course.category}
        title="More Courses You May Like"
        className="mt-10"
      />

      <Dialog
        open={Boolean(previewLesson)}
        onOpenChange={(open) => !open && setPreviewLesson(null)}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{previewLesson?.title}</DialogTitle>
          </DialogHeader>
          {previewYtId ? (
            <div className="aspect-video w-full overflow-hidden rounded-md bg-black">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${previewYtId}`}
                className="h-full w-full"
                allowFullScreen
                title={previewLesson?.title ?? "Preview"}
              />
            </div>
          ) : (
            <div className="max-h-96 overflow-y-auto whitespace-pre-line text-sm text-[#374151]">
              {previewLesson?.content_text ||
                previewLesson?.description ||
                "No preview content."}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} />
    </div>
  );
};
