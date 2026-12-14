"use client";

import "@/app/lms-theme.css";
import { ArrowLeft, CheckCircle2, ClipboardCheck, Loader2 } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { LmsQuiz, LmsQuizQuestion } from "@/lib/lms-types";

interface QuizAttemptRow {
  id: string;
  score: number;
  total_marks: number;
  passed: boolean;
  status: string;
  attempt_number: number;
  evaluator_feedback?: string | null;
}

export default function DedicatedQuizPage() {
  const { slug, quizId } = useParams<{ slug: string; quizId: string }>();
  const [quiz, setQuiz] = useState<LmsQuiz | null>(null);
  const [questions, setQuestions] = useState<LmsQuizQuestion[]>([]);
  const [attempts, setAttempts] = useState<QuizAttemptRow[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const loadQuiz = async () => {
    try {
      const res = await fetch(`/api/lms/quizzes/${encodeURIComponent(quizId)}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to load quiz");
        return;
      }
      setQuiz(data.quiz);
      setQuestions(data.questions ?? []);
      setAttempts(data.attempts ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQuiz();
  }, [quizId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch(`/api/lms/quizzes/${encodeURIComponent(quizId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to submit quiz");
        return;
      }
      const att = data.attempt;
      toast.success(
        att.status === "pending_grade"
          ? "Submitted! Waiting for evaluator review."
          : `Score: ${att.score}/${att.total_marks} (${att.passed ? "Passed" : "Not Passed"})`
      );
      await loadQuiz();
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="lms-theme flex min-h-[60vh] items-center justify-center text-sm text-[#6B7280]">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#FF9F1C]" /> Loading quiz...
      </div>
    );
  }

  if (error || !quiz) {
    return (
      <div className="lms-theme mx-auto max-w-xl px-4 py-16 text-center">
        <p className="text-sm text-[#6B7280]">{error || "Quiz not found"}</p>
        <Link href={`/courses/${slug}`} className="lms-btn-gold mt-4">
          Back to Course
        </Link>
      </div>
    );
  }

  return (
    <div className="lms-theme mx-auto max-w-3xl space-y-6 px-4 py-8">
      <Link
        href={`/courses/${slug}/learn`}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] hover:text-[#1A1B4B]"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Course Player
      </Link>

      <div className="lms-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <ClipboardCheck className="h-6 w-6 text-[#FF9F1C]" />
            <h1 className="text-2xl font-extrabold text-[#1A1B4B]">{quiz.title}</h1>
          </div>
          <span className="rounded-full bg-[#EEF2FF] px-3 py-1 text-xs font-bold text-[#4F46E5]">
            Pass: {quiz.pass_score_percent}% • Max Attempts: {quiz.max_attempts}
          </span>
        </div>
        {quiz.description && <p className="mt-2 text-sm text-[#6B7280]">{quiz.description}</p>}
      </div>

      {attempts.length > 0 && (
        <div className="lms-card space-y-2 p-5">
          <h2 className="text-sm font-bold text-[#1A1B4B]">Your Previous Attempts</h2>
          {attempts.map((a) => (
            <div
              key={a.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] px-3 py-2 text-xs"
            >
              <span className="font-semibold text-[#111827]">Attempt #{a.attempt_number}</span>
              <span>
                Score: {a.score} / {a.total_marks}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 font-bold ${
                  a.status === "pending_grade"
                    ? "bg-[#FEF3C7] text-[#B45309]"
                    : a.passed
                      ? "bg-[#DCFCE7] text-[#16A34A]"
                      : "bg-[#FEE2E2] text-[#DC2626]"
                }`}
              >
                {a.status === "pending_grade"
                  ? "Pending Grading"
                  : a.passed
                    ? "Passed"
                    : "Not Passed"}
              </span>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {questions.map((q, idx) => (
          <div key={q.id} className="lms-card space-y-3 p-5">
            <div className="font-semibold text-[#1A1B4B]">
              {idx + 1}. {q.question_text}{" "}
              <span className="text-xs font-normal text-[#6B7280]">({q.marks} marks)</span>
            </div>
            {q.type === "mcq" && Array.isArray(q.options) ? (
              <div className="space-y-2">
                {q.options.map((opt) => (
                  <label
                    key={opt}
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[#E5E7EB] px-3.5 py-2.5 text-sm hover:bg-[#F9FAFB]"
                  >
                    <input
                      type="radio"
                      name={q.id}
                      value={opt}
                      checked={answers[q.id] === opt}
                      onChange={() => setAnswers((p) => ({ ...p, [q.id]: opt }))}
                    />
                    <span>{opt}</span>
                  </label>
                ))}
              </div>
            ) : (
              <textarea
                placeholder="Write your detailed answer..."
                value={answers[q.id] ?? ""}
                onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                rows={4}
                className="w-full rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-3 text-sm"
              />
            )}
          </div>
        ))}

        {questions.length > 0 && (
          <button type="submit" disabled={submitting} className="lms-btn-gold">
            <CheckCircle2 className="h-4 w-4" />
            {submitting ? "Submitting..." : "Submit Quiz"}
          </button>
        )}
      </form>
    </div>
  );
}
