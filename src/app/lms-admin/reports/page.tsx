"use client";

import { BarChart2, BookOpen, CreditCard, TrendingUp, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Progress } from "@/components/ui/progress";

interface EnrollmentRow {
  id: string;
  student_name: string;
  student_email: string;
  course_title: string;
  amount_paid: string;
  percent_complete: number;
  enrolled_at: string;
}

interface Stats {
  total_courses: number;
  total_students: number;
  active_enrollments: number;
  total_revenue: string;
}

export default function LmsAdminReportsPage() {
  const [enrollments, setEnrollments] = useState<EnrollmentRow[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    fetch("/api/lms/admin/reports")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.recentEnrollments) setEnrollments(d.recentEnrollments);
        if (d?.stats) setStats(d.stats);
      });
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[22px] font-extrabold text-[#1A1B4B]">Reports &amp; Analytics</h1>
        <p className="mt-0.5 text-[13px] text-[#6B7280]">
          Monitor student enrollments, amounts paid, and course completion progress.
        </p>
      </div>

      {stats && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lms-card flex items-center gap-3.5 p-5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <div className="text-2xl font-extrabold text-[#1A1B4B]">{stats.total_courses}</div>
              <div className="text-xs text-[#6B7280]">Courses</div>
            </div>
          </div>
          <div className="lms-card flex items-center gap-3.5 p-5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-50 text-cyan-600">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <div className="text-2xl font-extrabold text-[#1A1B4B]">{stats.total_students}</div>
              <div className="text-xs text-[#6B7280]">Students</div>
            </div>
          </div>
          <div className="lms-card flex items-center gap-3.5 p-5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <TrendingUp className="h-5 w-5" />
            </div>
            <div>
              <div className="text-2xl font-extrabold text-[#1A1B4B]">{stats.active_enrollments}</div>
              <div className="text-xs text-[#6B7280]">Enrollments</div>
            </div>
          </div>
          <div className="lms-card flex items-center gap-3.5 p-5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <CreditCard className="h-5 w-5" />
            </div>
            <div>
              <div className="text-2xl font-extrabold text-[#1A1B4B]">₹{stats.total_revenue}</div>
              <div className="text-xs text-[#6B7280]">Revenue</div>
            </div>
          </div>
        </div>
      )}

      {enrollments.length === 0 ? (
        <div className="lms-card py-16 text-center">
          <BarChart2 className="mx-auto mb-3 h-12 w-12 text-[#E5E7EB]" />
          <p className="text-sm text-[#9CA3AF]">No enrollments logged yet.</p>
        </div>
      ) : (
        <div className="lms-card overflow-hidden">
          <div className="responsive-table-wrapper">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-[#F3F4F6] bg-[#F9FAFB] text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                <tr>
                  <th className="px-5 py-3">Student</th>
                  <th className="px-4 py-3">Course</th>
                  <th className="px-4 py-3">Paid</th>
                  <th className="px-4 py-3">Progress</th>
                  <th className="px-5 py-3">Enrolled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {enrollments.map((e) => {
                  const pct = Math.round(Number(e.percent_complete ?? 0));
                  return (
                    <tr key={e.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-[#111827]">{e.student_name}</div>
                        <div className="text-xs text-[#9CA3AF]">{e.student_email}</div>
                      </td>
                      <td className="px-4 py-3.5 font-medium text-[#374151]">{e.course_title}</td>
                      <td className="px-4 py-3.5 text-[#374151]">
                        {Number(e.amount_paid ?? 0) === 0 ? (
                          <span className="font-semibold text-[#16A34A]">Free</span>
                        ) : (
                          `₹${e.amount_paid}`
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <Progress value={pct} className="h-2 w-24" />
                          <span className="rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[11px] font-bold text-[#4F46E5]">
                            {pct}%
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#6B7280]">
                        {e.enrolled_at ? new Date(e.enrolled_at).toLocaleDateString() : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
