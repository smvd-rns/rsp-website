"use client";

import { ArrowLeft, ClipboardCheck, HelpCircle, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import type { LmsCourse, LmsQuiz } from "@/lib/lms-types";

export default function CourseQuizzesPage() {
  const { id } = useParams<{ id: string }>();
  const [course, setCourse] = useState<LmsCourse | null>(null);
  const [quizzes, setQuizzes] = useState<LmsQuiz[]>([]);
  const [title, setTitle] = useState("");
  const [type, setType] = useState<"mcq" | "subjective" | "mixed">("mcq");
  const [passPercent, setPassPercent] = useState("60");

  const load = useCallback(async () => {
    const res = await fetch(`/api/lms/courses/${encodeURIComponent(id)}`);
    if (res.ok) {
      const data = await res.json();
      setCourse(data.course);
      setQuizzes(data.quizzes ?? []);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!course || !title.trim()) return;
    const res = await fetch("/api/lms/admin/curriculum", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_quiz",
        courseId: course.id,
        title: title.trim(),
        type,
        passScorePercent: Number(passPercent || 60),
      }),
    });
    if (res.ok) {
      toast.success("Quiz created!");
      setTitle("");
      await load();
    }
  };

  const handleDelete = async (quizId: string) => {
    await fetch(`/api/lms/admin/curriculum?kind=quiz&id=${quizId}`, { method: "DELETE" });
    toast.success("Quiz deleted");
    await load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href={`/lms-admin/courses/${id}`}
            className="mb-1.5 inline-flex items-center gap-1.5 text-xs text-[#6B7280] hover:text-[#1A1B4B]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Course Settings
          </Link>
          <h1 className="text-[22px] font-extrabold text-[#1A1B4B]">
            Quizzes — {course?.title || "Course"}
          </h1>
        </div>
        <Link href={`/lms-admin/courses/${id}/builder`} className="lms-btn-gold !py-2 !text-xs">
          Go to Builder
        </Link>
      </div>

      <form onSubmit={handleCreate} className="lms-card flex flex-wrap gap-2 p-4">
        <input
          required
          placeholder="New quiz title..."
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="min-w-[200px] flex-1 rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
        />
        <select
          value={type}
          onChange={(e) => setType(e.target.value as "mcq" | "subjective" | "mixed")}
          className="rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
        >
          <option value="mcq">MCQ</option>
          <option value="subjective">Subjective</option>
          <option value="mixed">Mixed</option>
        </select>
        <input
          type="number"
          value={passPercent}
          onChange={(e) => setPassPercent(e.target.value)}
          placeholder="Pass %"
          className="w-24 rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
        />
        <button type="submit" className="lms-btn-gold !py-2">
          <Plus className="h-4 w-4" /> Add Quiz
        </button>
      </form>

      {quizzes.length === 0 ? (
        <div className="lms-card py-12 text-center text-sm text-[#9CA3AF]">
          <HelpCircle className="mx-auto mb-2 h-10 w-10 text-[#E5E7EB]" />
          No quizzes yet for this course.
        </div>
      ) : (
        <div className="space-y-2.5">
          {quizzes.map((q) => (
            <div key={q.id} className="lms-card flex flex-wrap items-center justify-between gap-2 p-4">
              <div>
                <div className="font-bold text-[#1A1B4B]">{q.title}</div>
                <div className="text-xs text-[#6B7280]">
                  Type: {q.type.toUpperCase()} • Pass: {q.pass_score_percent}%
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href={`/lms-admin/quizzes/${q.id}/grade`}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#EEF2FF] px-3 py-1.5 text-xs font-bold text-[#4F46E5]"
                >
                  <ClipboardCheck className="h-3.5 w-3.5" /> Grade Submissions
                </Link>
                <button
                  type="button"
                  onClick={() => handleDelete(q.id)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#FEE2E2] text-[#EF4444]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
