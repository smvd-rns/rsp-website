"use client";

import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Loader2,
  Search,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface GradingQuestion {
  id: string;
  question_text: string;
  type: "mcq" | "mcq_multi" | "subjective";
  options: string[] | null;
  correct_answer: string | null;
  marks: number;
}

interface PendingAttempt {
  id: string;
  student_name: string;
  student_email?: string;
  quiz_title: string;
  course_title: string;
  pass_score_percent: number;
  attempt_number?: number;
  answers: Record<string, string | string[]>;
  score: number;
  total_marks: number;
  submitted_at?: string;
  questions: GradingQuestion[];
}

export default function LmsAdminGradingPage() {
  const [attempts, setAttempts] = useState<PendingAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [pageSize, setPageSize] = useState<10 | 30 | 50>(10);
  const [page, setPage] = useState(1);

  const [score, setScore] = useState<Record<string, string>>({});
  const [subjScores, setSubjScores] = useState<Record<string, Record<string, string>>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const updateSubjMark = (att: PendingAttempt, qId: string, val: string) => {
    const nextMap = { ...(subjScores[att.id] ?? {}), [qId]: val };
    setSubjScores((p) => ({ ...p, [att.id]: nextMap }));
    const subjSum = (att.questions ?? [])
      .filter((q) => q.type === "subjective")
      .reduce((s, q) => s + (Number(nextMap[q.id] ?? 0) || 0), 0);
    setScore((p) => ({ ...p, [att.id]: String(Number(att.score ?? 0) + subjSum) }));
  };

  useEffect(() => {
    fetch("/api/lms/admin/grading")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.attempts) {
          setAttempts(d.attempts);
          const initialScores: Record<string, string> = {};
          for (const a of d.attempts as PendingAttempt[]) {
            initialScores[a.id] = String(Number(a.score ?? 0));
          }
          setScore(initialScores);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return attempts;
    return attempts.filter(
      (a) =>
        a.student_name.toLowerCase().includes(q) ||
        a.quiz_title.toLowerCase().includes(q) ||
        a.course_title.toLowerCase().includes(q) ||
        (a.student_email ?? "").toLowerCase().includes(q)
    );
  }, [attempts, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleGrade = async (att: PendingAttempt, passed?: boolean) => {
    const finalScore = Number(score[att.id] ?? att.score ?? 0);
    const pct = att.total_marks > 0 ? (finalScore / att.total_marks) * 100 : 0;
    const isPassed = passed ?? pct >= Number(att.pass_score_percent ?? 60);

    setSavingId(att.id);
    try {
      const res = await fetch("/api/lms/admin/grading", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attemptId: att.id,
          score: finalScore,
          passed: isPassed,
          feedback: feedback[att.id] ?? "",
        }),
      });
      if (res.ok) {
        toast.success(`Graded: ${finalScore}/${att.total_marks} (${isPassed ? "Passed" : "Failed"})`);
        setAttempts((prev) => prev.filter((a) => a.id !== att.id));
        if (expandedId === att.id) setExpandedId(null);
      } else {
        toast.error("Failed to save grade");
      }
    } finally {
      setSavingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-[#6B7280]">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#FF9F1C]" /> Loading Grading Queue...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-extrabold text-[#1A1B4B]">Grading Queue</h1>
          <p className="mt-0.5 text-[13px] text-[#6B7280]">
            {attempts.length} pending submission{attempts.length !== 1 ? "s" : ""} · click any
            paper to review &amp; grade
          </p>
        </div>
      </div>

      {/* Filter & Page Size Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
          <Input
            placeholder="Search student, quiz, course..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="bg-white pl-9"
          />
        </div>

        <div className="flex items-center gap-2 text-xs text-[#6B7280]">
          <span>Show:</span>
          {([10, 30, 50] as const).map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => {
                setPageSize(sz);
                setPage(1);
              }}
              className={`rounded-lg px-2.5 py-1 font-bold transition-colors ${
                pageSize === sz
                  ? "bg-[#1A1B4B] text-white"
                  : "border border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F9FAFB]"
              }`}
            >
              {sz}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="lms-card py-16 text-center">
          <CheckCircle2 className="mx-auto mb-3 h-12 w-12 text-[#16A34A]" />
          <h2 className="text-base font-bold text-[#1A1B4B]">All Caught Up!</h2>
          <p className="mt-1 text-sm text-[#9CA3AF]">No pending subjective submissions.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {paginated.map((att) => {
            const isOpen = expandedId === att.id;
            const mcqMax = (att.questions ?? [])
              .filter((q) => q.type !== "subjective")
              .reduce((s, q) => s + Number(q.marks ?? 1), 0);
            const mcqScored = Number(att.score ?? 0);

            return (
              <div key={att.id} className="lms-card overflow-hidden">
                {/* Collapsed Summary Row */}
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? null : att.id)}
                  className="flex w-full flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-[#F9FAFB]"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[#1A1B4B]">{att.student_name}</span>
                      {att.attempt_number && (
                        <span className="rounded bg-[#F3F4F6] px-2 py-0.5 text-[10px] font-bold text-[#4B5563]">
                          Attempt #{att.attempt_number}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#6B7280]">
                      {att.course_title} • <strong>{att.quiz_title}</strong>
                      {att.submitted_at && (
                        <span className="ml-2 text-[#9CA3AF]">
                          · {new Date(att.submitted_at).toLocaleString()}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#EEF2FF] px-3 py-1 text-xs font-bold text-[#4F46E5]">
                      Auto MCQ: {mcqScored}/{mcqMax}
                    </span>
                    <span className="rounded-full bg-[#FEF3C7] px-3 py-1 text-xs font-bold text-[#B45309]">
                      Max: {att.total_marks}m
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-bold text-[#1A1B4B]">
                      {isOpen ? (
                        <>
                          Close <ChevronUp className="h-3.5 w-3.5" />
                        </>
                      ) : (
                        <>
                          Review &amp; Grade <ChevronDown className="h-3.5 w-3.5" />
                        </>
                      )}
                    </span>
                  </div>
                </button>

                {/* Expanded Subjective Answer Paper */}
                {isOpen && (
                  <div className="space-y-4 border-t border-[#E5E7EB] bg-[#FAFAFA] p-5">
                    {(() => {
                      const subjectiveQs = (att.questions ?? []).filter(
                        (q) => q.type === "subjective"
                      );
                      return (
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B7280]">
                            <span>
                              Auto-graded MCQs:{" "}
                              <strong className="text-[#1A1B4B]">
                                {mcqScored} / {mcqMax} marks
                              </strong>
                            </span>
                            <span>
                              Reviewing{" "}
                              <strong className="text-[#1A1B4B]">
                                {subjectiveQs.length} subjective question
                                {subjectiveQs.length !== 1 ? "s" : ""}
                              </strong>
                            </span>
                          </div>

                          {subjectiveQs.map((q, idx) => {
                            const ans = att.answers?.[q.id];
                            const displayAns = ans ? String(ans) : "No answer submitted";
                            const qMark = subjScores[att.id]?.[q.id] ?? "";
                            return (
                              <div
                                key={q.id}
                                className="space-y-2.5 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-xs"
                              >
                                <div className="flex flex-wrap items-start justify-between gap-2 font-bold text-[#1A1B4B]">
                                  <span>
                                    Subjective Q{idx + 1}. {q.question_text}
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-[11px] font-semibold text-[#92400E]">
                                      Marks:
                                    </span>
                                    <Input
                                      type="number"
                                      min={0}
                                      max={q.marks}
                                      step="0.5"
                                      value={qMark}
                                      onChange={(e) => updateSubjMark(att, q.id, e.target.value)}
                                      placeholder="0"
                                      className="h-7 w-16 bg-white px-2 text-xs"
                                    />
                                    <span className="text-[11px] text-[#92400E]">
                                      / {q.marks}m
                                    </span>
                                  </div>
                                </div>
                                <div className="whitespace-pre-wrap rounded-lg border border-[#E5E7EB] bg-white p-3 text-[#374151]">
                                  {displayAns}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}

                    {(() => {
                      const totalVal = Number(score[att.id] ?? att.score ?? 0);
                      const pct =
                        att.total_marks > 0 ? Math.round((totalVal / att.total_marks) * 100) : 0;
                      const willPass = pct >= Number(att.pass_score_percent ?? 60);
                      return (
                        <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-[#E5E7EB] bg-white p-3.5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-[#374151]">
                              Total: {totalVal} / {att.total_marks} ({pct}%)
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                willPass
                                  ? "bg-[#DCFCE7] text-[#166534]"
                                  : "bg-[#FEE2E2] text-[#991B1B]"
                              }`}
                            >
                              {willPass ? "Pass" : "Fail"}
                            </span>
                          </div>
                          <Input
                            className="min-w-[200px] flex-1"
                            placeholder="Evaluator feedback (optional)"
                            value={feedback[att.id] ?? ""}
                            onChange={(e) =>
                              setFeedback((p) => ({ ...p, [att.id]: e.target.value }))
                            }
                          />
                          <Button
                            size="sm"
                            disabled={savingId === att.id}
                            onClick={() => handleGrade(att)}
                            className="bg-[#1A1B4B] text-white hover:bg-[#2A2B6B]"
                          >
                            {savingId === att.id ? "Submitting..." : "Submit Grade"}
                          </Button>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            );
          })}

          {/* Pagination Footer */}
          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-[#6B7280]">
              <span>
                Showing {(safePage - 1) * pageSize + 1}–
                {Math.min(safePage * pageSize, filtered.length)} of {filtered.length}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 font-semibold text-[#374151] disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Prev
                </button>
                <span className="px-2 font-bold text-[#1A1B4B]">
                  Page {safePage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 font-semibold text-[#374151] disabled:opacity-40"
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
