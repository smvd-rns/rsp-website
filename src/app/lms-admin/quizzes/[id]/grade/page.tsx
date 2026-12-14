"use client";

import { ArrowLeft, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface AttemptRow {
  id: string;
  quiz_id: string;
  student_name: string;
  quiz_title: string;
  course_title: string;
  answers: Record<string, string>;
  total_marks: number;
}

export default function QuizSpecificGradingPage() {
  const { id: quizId } = useParams<{ id: string }>();
  const [attempts, setAttempts] = useState<AttemptRow[]>([]);
  const [score, setScore] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});

  useEffect(() => {
    fetch("/api/lms/admin/grading")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const list: AttemptRow[] = d?.attempts ?? [];
        setAttempts(list.filter((a) => a.quiz_id === quizId));
      });
  }, [quizId]);

  const handleGrade = async (att: AttemptRow, passed: boolean) => {
    const res = await fetch("/api/lms/admin/grading", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        attemptId: att.id,
        score: Number(score[att.id] ?? 0),
        passed,
        feedback: feedback[att.id] ?? "",
      }),
    });
    if (res.ok) {
      toast.success("Attempt graded!");
      setAttempts((prev) => prev.filter((a) => a.id !== att.id));
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <Link
          href="/lms-admin/quizzes"
          className="mb-1.5 inline-flex items-center gap-1.5 text-xs text-[#6B7280] hover:text-[#1A1B4B]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Quiz Library
        </Link>
        <h1 className="text-[22px] font-extrabold text-[#1A1B4B]">Grade Quiz Submissions</h1>
      </div>

      {attempts.length === 0 ? (
        <div className="lms-card py-14 text-center">
          <CheckCircle2 className="mx-auto mb-2 h-10 w-10 text-[#16A34A]" />
          <p className="text-sm text-[#6B7280]">No pending submissions for this quiz.</p>
        </div>
      ) : (
        attempts.map((att) => (
          <div key={att.id} className="lms-card space-y-3 p-5">
            <div className="flex justify-between">
              <div>
                <div className="font-bold text-[#1A1B4B]">{att.student_name}</div>
                <div className="text-xs text-[#6B7280]">{att.quiz_title}</div>
              </div>
              <span className="rounded-full bg-[#FEF3C7] px-3 py-1 text-xs font-bold text-[#B45309]">
                Max: {att.total_marks}
              </span>
            </div>
            <pre className="overflow-x-auto rounded-lg bg-[#F9FAFB] p-3 text-xs">
              {JSON.stringify(att.answers, null, 2)}
            </pre>
            <div className="flex flex-wrap gap-2">
              <Input
                type="number"
                className="w-28"
                placeholder="Score"
                value={score[att.id] ?? ""}
                onChange={(e) => setScore((p) => ({ ...p, [att.id]: e.target.value }))}
              />
              <Input
                className="flex-1"
                placeholder="Feedback"
                value={feedback[att.id] ?? ""}
                onChange={(e) => setFeedback((p) => ({ ...p, [att.id]: e.target.value }))}
              />
              <Button size="sm" onClick={() => handleGrade(att, true)} className="bg-[#16A34A]">
                Pass
              </Button>
              <Button size="sm" variant="destructive" onClick={() => handleGrade(att, false)}>
                Fail
              </Button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
