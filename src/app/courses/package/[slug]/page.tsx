"use client";

import "@/app/lms-theme.css";
import { ArrowLeft, Award, BookOpen, CheckCircle2, Loader2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AuthModal } from "@/components/auth-modal";

interface PackageDetail {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  thumbnail_url: string | null;
  price: string;
  original_price: string | null;
  courses: { id: string; title: string; slug: string }[];
}

export default function PublicPackagePage() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const [pkg, setPkg] = useState<PackageDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [enrolling, setEnrolling] = useState(false);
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

  const handleEnrollBundle = async () => {
    if (!pkg || pkg.courses.length === 0) return;
    setEnrolling(true);
    try {
      const res = await fetch("/api/lms/enroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId: pkg.courses[0].id }),
      });
      if (res.status === 401) {
        toast.info("Please sign in to enroll in this package.");
        setAuthOpen(true);
        return;
      }
      const data = await res.json();
      if (data.enrolled) {
        toast.success("Enrolled! Redirecting to your courses.");
        router.push("/dashboard");
      } else {
        toast.info("Open individual courses or use a coupon to complete bundle checkout.");
        router.push(`/courses/${pkg.courses[0].slug}`);
      }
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
        <Link href="/courses" className="lms-btn-gold mt-4">
          Back to Courses
        </Link>
      </div>
    );
  }

  return (
    <div className="lms-theme mx-auto max-w-4xl space-y-6 px-4 py-8">
      <Link
        href="/courses"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] hover:text-[#1A1B4B]"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Courses
      </Link>

      <div className="lms-card grid gap-6 p-6 sm:grid-cols-[1fr_280px]">
        <div className="space-y-4">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-3 py-1 text-xs font-bold text-[#B45309]">
            <Award className="h-3.5 w-3.5" /> Course Bundle
          </span>
          <h1 className="text-3xl font-extrabold text-[#1A1B4B]">{pkg.title}</h1>
          {pkg.description && <p className="text-sm text-[#6B7280]">{pkg.description}</p>}

          <div className="space-y-2 pt-2">
            <h2 className="text-sm font-bold text-[#1A1B4B]">
              Included Courses ({pkg.courses.length})
            </h2>
            {pkg.courses.map((c) => (
              <Link
                key={c.id}
                href={`/courses/${c.slug}`}
                className="flex items-center justify-between rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-sm hover:border-[#FF9F1C]"
              >
                <span className="flex items-center gap-2 font-semibold text-[#1A1B4B]">
                  <BookOpen className="h-4 w-4 text-[#FF9F1C]" /> {c.title}
                </span>
                <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
              </Link>
            ))}
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-5">
          <div>
            <div className="text-xs font-bold uppercase text-[#6B7280]">Bundle Price</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-[#1A1B4B]">₹{pkg.price}</span>
              {pkg.original_price && (
                <span className="text-sm text-[#9CA3AF] line-through">₹{pkg.original_price}</span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={handleEnrollBundle}
            disabled={enrolling}
            className="lms-btn-gold mt-6 w-full justify-center"
          >
            {enrolling ? "Processing..." : "Enroll in Bundle"}
          </button>
        </div>
      </div>
      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} />
    </div>
  );
}
