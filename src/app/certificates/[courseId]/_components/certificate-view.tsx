"use client";

import "@/app/lms-theme.css";
import { ArrowLeft, Award, Printer } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface CertificateData {
  studentName: string;
  courseTitle: string;
  issuedAt: string;
  certificateCode: string;
}

export const CertificateView = ({ courseId }: { courseId: string }) => {
  const [cert, setCert] = useState<CertificateData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/lms/certificates/${encodeURIComponent(courseId)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Certificate not available");
          return;
        }
        setCert(data.certificate);
      })
      .finally(() => setLoading(false));
  }, [courseId]);

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (error || !cert) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="text-muted-foreground">{error || "Certificate not found"}</p>
        <Button asChild className="mt-4" variant="outline">
          <Link href="/dashboard">Back to My Learning</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="lms-theme mx-auto max-w-4xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between print:hidden">
        <Button asChild variant="ghost" size="sm">
          <Link href="/dashboard">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            My Learning
          </Link>
        </Button>
        <Button size="sm" onClick={() => window.print()}>
          <Printer className="mr-1.5 h-4 w-4" />
          Print / Save PDF
        </Button>
      </div>

      <Card className="border-4 border-primary/30 bg-card p-10 text-center shadow-lg">
        <Award className="mx-auto mb-4 h-14 w-14 text-primary" />
        <div className="text-xs font-semibold uppercase tracking-[0.25em] text-muted-foreground">
          Certificate of Completion
        </div>
        <h1 className="mt-4 text-3xl font-bold text-foreground">{cert.studentName}</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          has successfully completed all lessons and requirements for
        </p>
        <h2 className="mt-3 text-2xl font-semibold text-primary">{cert.courseTitle}</h2>
        <div className="mt-8 flex flex-wrap items-center justify-between border-t border-border pt-6 text-xs text-muted-foreground">
          <span>Issued: {new Date(cert.issuedAt).toLocaleDateString()}</span>
          <span>Radheshyam Das Learning Academy</span>
          <span>ID: {cert.certificateCode}</span>
        </div>
      </Card>
    </div>
  );
};
