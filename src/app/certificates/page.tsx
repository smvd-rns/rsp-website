"use client";

import "@/app/lms-theme.css";
import { Award, ExternalLink, Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

interface CertCourse {
  id: string;
  title: string;
  slug: string;
  certificate_issued: boolean;
  percent_complete: number;
}

export default function CertificatesIndexPage() {
  const [certs, setCerts] = useState<CertCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [unauth, setUnauth] = useState(false);

  useEffect(() => {
    fetch("/api/lms/student/dashboard")
      .then(async (r) => {
        if (r.status === 401) {
          setUnauth(true);
          return;
        }
        if (r.ok) {
          const d = await r.json();
          const list: CertCourse[] = (d.enrollments ?? []).filter(
            (e: CertCourse) => e.certificate_issued || e.percent_complete >= 100
          );
          setCerts(list);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="lms-theme flex min-h-[60vh] items-center justify-center text-sm text-[#6B7280]">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#FF9F1C]" /> Loading certificates...
      </div>
    );
  }

  if (unauth) {
    return (
      <div className="lms-theme mx-auto max-w-xl px-4 py-16 text-center">
        <Award className="mx-auto mb-3 h-10 w-10 text-[#FF9F1C]" />
        <h1 className="text-2xl font-bold text-[#1A1B4B]">Sign in to view certificates</h1>
        <Link href="/courses" className="lms-btn-gold mt-4">
          Browse Courses
        </Link>
      </div>
    );
  }

  return (
    <div className="lms-theme mx-auto max-w-4xl space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1A1B4B]">My Certificates</h1>
          <p className="text-sm text-[#6B7280]">
            Verified completion certificates earned from your courses.
          </p>
        </div>
        <Link href="/dashboard" className="lms-btn-navy !py-2 !text-xs">
          Back to Dashboard
        </Link>
      </div>

      {certs.length === 0 ? (
        <div className="lms-card py-16 text-center">
          <Award className="mx-auto mb-3 h-12 w-12 text-[#E5E7EB]" />
          <p className="text-sm text-[#6B7280]">
            Complete 100% of any certified course to unlock your certificate here.
          </p>
          <Link href="/courses" className="lms-btn-gold mt-4">
            Explore Courses
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {certs.map((c) => (
            <div key={c.id} className="lms-card flex items-center justify-between p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#B45309]">
                  <Award className="h-6 w-6" />
                </div>
                <div>
                  <div className="font-bold text-[#1A1B4B]">{c.title}</div>
                  <div className="text-xs text-[#16A34A]">100% Completed</div>
                </div>
              </div>
              <Link href={`/certificates/${c.id}`} className="lms-btn-gold !py-2 !px-3.5 !text-xs">
                View <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
