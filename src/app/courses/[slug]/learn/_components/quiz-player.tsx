"use client";

import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  HelpCircle,
  Loader2,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { LmsQuiz, LmsQuizQuestion } from "@/lib/lms-types";

export interface QuizReviewItem {
  id: string;
  correct_answer: string | null;
  explanation: string;
}

export interface QuizAttemptResult {
  id: string;
  score: number;
  total_marks: number;
  passed: boolean;
  status: string;
  attempt_number: number;
  answers?: Record<string, string | string[]>;
  evaluator_feedback?: string | null;
  submitted_at?: string;
}

const fmtNum = (n: number | string | null | undefined) => Number(n ?? 0);

interface QuizPlayerProps {
  quiz: LmsQuiz;
  questions: LmsQuizQuestion[];
  attempts: QuizAttemptResult[];
  review: QuizReviewItem[];
  loading: boolean;
  saving: boolean;
  onSubmit: (answers: Record<string, string | string[]>) => Promise<QuizAttemptResult | null>;
  canContinueNext: boolean;
  onContinueNext: () => void;
}

export const QuizPlayer = ({
  quiz,
  questions,
  attempts,
  review,
  loading,
  saving,
  onSubmit,
  canContinueNext,
  onContinueNext,
}: QuizPlayerProps) => {
  const [quizState, setQuizState] = useState<"intro" | "active" | "result">(
    attempts.length > 0 ? "result" : "intro"
  );
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [selectedAttempt, setSelectedAttempt] = useState<QuizAttemptResult | null>(
    attempts[0] ?? null
  );
  const [timeLeft, setTimeLeft] = useState<number | null>(null);

  // Sync initial view when quiz or attempts load
  useEffect(() => {
    if (attempts.length > 0) {
      setSelectedAttempt(attempts[0] ?? null);
      setQuizState("result");
    } else {
      setSelectedAttempt(null);
      setQuizState("intro");
    }
    setCurrentIdx(0);
    setAnswers({});
    setTimeLeft(null);
  }, [quiz.id, attempts.length]);

  // Optional countdown timer during active quiz
  useEffect(() => {
    if (quizState !== "active" || timeLeft === null) return;
    if (timeLeft <= 0) {
      void handleFinish();
      return;
    }
    const timer = setTimeout(() => setTimeLeft((t) => (t !== null ? t - 1 : null)), 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quizState, timeLeft]);

  const startQuiz = () => {
    setAnswers({});
    setCurrentIdx(0);
    setTimeLeft(quiz.time_limit_mins ? quiz.time_limit_mins * 60 : null);
    setQuizState("active");
  };

  const handleFinish = async () => {
    const attempt = await onSubmit(answers);
    if (attempt) {
      setSelectedAttempt(attempt);
      setTimeLeft(null);
      setQuizState("result");
    }
  };

  if (loading) {
    return (
      <div className="lms-card flex items-center justify-center py-16 text-sm text-[#6B7280]">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#FF9F1C]" /> Loading quiz...
      </div>
    );
  }

  const totalMarks = questions.reduce((s, q) => s + Number(q.marks ?? 1), 0);
  const attemptsLeft = Math.max(0, Number(quiz.max_attempts ?? 3) - attempts.length);

  // ── INTRO SCREEN ───────────────────────────────────────────
  if (quizState === "intro") {
    return (
      <div className="lms-card space-y-6 p-6 sm:p-8">
        <div className="space-y-2 border-b border-[#F3F4F6] pb-5">
          <span className="inline-block rounded-full bg-[#EEF2FF] px-3 py-1 text-[11px] font-bold uppercase text-[#4F46E5]">
            Module Quiz
          </span>
          <h1 className="text-2xl font-extrabold text-[#1A1B4B]">{quiz.title}</h1>
          {quiz.description && <p className="text-sm text-[#6B7280]">{quiz.description}</p>}
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-3.5">
            <div className="text-[11px] font-bold uppercase text-[#6B7280]">Questions</div>
            <div className="mt-1 text-lg font-extrabold text-[#1A1B4B]">{questions.length}</div>
          </div>
          <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-3.5">
            <div className="text-[11px] font-bold uppercase text-[#6B7280]">Total Marks</div>
            <div className="mt-1 text-lg font-extrabold text-[#1A1B4B]">{totalMarks}</div>
          </div>
          <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-3.5">
            <div className="text-[11px] font-bold uppercase text-[#6B7280]">Passing Score</div>
            <div className="mt-1 text-lg font-extrabold text-[#16A34A]">
              {quiz.pass_score_percent}%
            </div>
          </div>
          <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-3.5">
            <div className="text-[11px] font-bold uppercase text-[#6B7280]">Attempts</div>
            <div className="mt-1 text-lg font-extrabold text-[#1A1B4B]">
              {attempts.length} / {quiz.max_attempts}
            </div>
          </div>
        </div>

        {questions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D1D5DB] py-8 text-center text-sm text-[#9CA3AF]">
            <HelpCircle className="mx-auto mb-2 h-7 w-7" />
            No questions have been added to this quiz yet.
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            {attemptsLeft > 0 ? (
              <button type="button" onClick={startQuiz} className="lms-btn-gold">
                {attempts.length > 0 ? `Retake Quiz (${attemptsLeft} left)` : "Start Quiz →"}
              </button>
            ) : (
              <div className="rounded-lg bg-[#FEF2F2] px-4 py-2 text-xs font-bold text-[#991B1B]">
                Maximum attempts ({quiz.max_attempts}) reached.
              </div>
            )}
            {attempts.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedAttempt(attempts[0] ?? null);
                  setQuizState("result");
                }}
                className="rounded-lg border border-[#E5E7EB] bg-white px-4 py-2.5 text-xs font-bold text-[#1A1B4B] hover:bg-[#F9FAFB]"
              >
                View Latest Results
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  // ── ACTIVE QUIZ SCREEN (Step-by-step like Edulms) ──────────
  if (quizState === "active") {
    const q = questions[currentIdx];
    if (!q) return null;
    const multiSelected = Array.isArray(answers[q.id]) ? (answers[q.id] as string[]) : [];
    const answeredCount = questions.filter((item) => {
      const a = answers[item.id];
      return Array.isArray(a) ? a.length > 0 : Boolean(a && String(a).trim());
    }).length;

    const formatTime = (secs: number) => {
      const m = Math.floor(secs / 60);
      const s = secs % 60;
      return `${m}:${String(s).padStart(2, "0")}`;
    };

    return (
      <div className="lms-card space-y-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F3F4F6] pb-4">
          <div>
            <div className="text-xs font-bold text-[#6B7280]">
              {quiz.title} · Question {currentIdx + 1} of {questions.length}
            </div>
            <div className="mt-1 text-xs text-[#9CA3AF]">
              {answeredCount} of {questions.length} answered
            </div>
          </div>

          <div className="flex items-center gap-2">
            {timeLeft !== null && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#FEF3C7] px-3 py-1.5 text-xs font-bold text-[#92400E]">
                <Clock className="h-3.5 w-3.5" /> {formatTime(timeLeft)}
              </span>
            )}
            <button
              type="button"
              onClick={handleFinish}
              disabled={saving}
              className="lms-btn-gold !py-1.5 !px-3.5 !text-xs"
            >
              {saving ? "Submitting..." : "Submit Quiz"}
            </button>
          </div>
        </div>

        {/* Question Navigator Pills */}
        <div className="flex flex-wrap gap-1.5">
          {questions.map((item, idx) => {
            const val = answers[item.id];
            const isAnswered = Array.isArray(val) ? val.length > 0 : Boolean(val && String(val).trim());
            const isCurrent = idx === currentIdx;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setCurrentIdx(idx)}
                className={`h-8 w-8 rounded-lg text-xs font-bold transition-colors ${
                  isCurrent
                    ? "bg-[#1A1B4B] text-white"
                    : isAnswered
                      ? "bg-[#DCFCE7] text-[#166534]"
                      : "border border-[#E5E7EB] bg-white text-[#6B7280] hover:bg-[#F9FAFB]"
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        {/* Active Question Card */}
        <div className="space-y-4 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-5">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-base font-bold text-[#1A1B4B]">
              Q{currentIdx + 1}. {q.question_text}
            </h2>
            <span className="shrink-0 rounded bg-white px-2.5 py-1 text-xs font-semibold text-[#6B7280] ring-1 ring-[#E5E7EB]">
              {q.marks} {q.marks === 1 ? "mark" : "marks"}
            </span>
          </div>

          {q.type === "mcq" && Array.isArray(q.options) ? (
            <div className="space-y-2">
              {q.options.map((opt, optIdx) => {
                const val = String(optIdx);
                const checked = answers[q.id] === val;
                return (
                  <label
                    key={optIdx}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition-colors ${
                      checked
                        ? "border-[#FF9F1C] bg-[#FFFBEB] font-semibold text-[#1A1B4B]"
                        : "border-[#E5E7EB] bg-white hover:bg-[#F9FAFB]"
                    }`}
                  >
                    <input
                      type="radio"
                      name={q.id}
                      checked={checked}
                      onChange={() => setAnswers((p) => ({ ...p, [q.id]: val }))}
                      className="accent-[#FF9F1C]"
                    />
                    <span>{opt}</span>
                  </label>
                );
              })}
            </div>
          ) : q.type === "mcq_multi" && Array.isArray(q.options) ? (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#6B7280]">Select all that apply</div>
              {q.options.map((opt, optIdx) => {
                const val = String(optIdx);
                const checked = multiSelected.includes(val);
                return (
                  <label
                    key={optIdx}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition-colors ${
                      checked
                        ? "border-[#FF9F1C] bg-[#FFFBEB] font-semibold text-[#1A1B4B]"
                        : "border-[#E5E7EB] bg-white hover:bg-[#F9FAFB]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        const next = checked
                          ? multiSelected.filter((v) => v !== val)
                          : [...multiSelected, val];
                        setAnswers((p) => ({ ...p, [q.id]: next }));
                      }}
                      className="accent-[#FF9F1C]"
                    />
                    <span>{opt}</span>
                  </label>
                );
              })}
            </div>
          ) : (
            <textarea
              rows={5}
              placeholder="Write your answer here..."
              value={String(answers[q.id] ?? "")}
              onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
              className="w-full rounded-xl border border-[#E5E7EB] bg-white p-3.5 text-sm"
            />
          )}
        </div>

        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            disabled={currentIdx === 0}
            onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-bold text-[#374151] hover:bg-[#F9FAFB] disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" /> Previous Question
          </button>

          {currentIdx < questions.length - 1 ? (
            <button
              type="button"
              onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
              className="inline-flex items-center gap-1 rounded-lg bg-[#1A1B4B] px-4 py-2 text-xs font-bold text-white hover:bg-[#2A2B6B]"
            >
              Next Question <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button type="button" onClick={handleFinish} disabled={saving} className="lms-btn-gold">
              {saving ? "Submitting..." : "Submit Quiz →"}
            </button>
          )}
        </div>
      </div>
    );
  }

  // ── RESULT & ANSWER REVIEW SCREEN ──────────────────────────
  const att = selectedAttempt ?? attempts[0];
  const pct =
    att && att.total_marks > 0 ? Math.round((Number(att.score) / Number(att.total_marks)) * 100) : 0;
  const submittedAnswers = att?.answers ?? {};

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="lms-card space-y-4 p-4 sm:space-y-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F3F4F6] pb-4 sm:gap-4 sm:pb-5">
          <div className="space-y-1">
            <span className="inline-block rounded-full bg-[#EEF2FF] px-3 py-0.5 text-[11px] font-bold uppercase text-[#4F46E5]">
              Quiz Results · Attempt #{att?.attempt_number ?? 1} of {quiz.max_attempts}
            </span>
            <h1 className="text-xl font-extrabold text-[#1A1B4B]">{quiz.title}</h1>
            <p className="text-xs text-[#6B7280]">
              Passing Score: {quiz.pass_score_percent}% · Attempts Used: {attempts.length} /{" "}
              {quiz.max_attempts}
            </p>
          </div>

          {att &&
            (att.status === "pending_grade" ? (
              <div className="flex w-full items-center justify-center gap-3 rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-[#92400E] sm:w-auto sm:justify-start">
                <Clock className="h-5 w-5 shrink-0" />
                <div>
                  <div className="text-sm font-extrabold">Pending Evaluator Review</div>
                  <div className="text-[11px] font-medium">
                    Final marks will be displayed after your subjective answers are graded.
                  </div>
                </div>
              </div>
            ) : (
              <div
                className={`flex w-full items-center justify-center gap-4 rounded-2xl border px-4 py-3 sm:w-auto sm:justify-start ${
                  att.passed
                    ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]"
                    : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
                }`}
              >
                <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
                  <svg className="h-14 w-14 -rotate-90" viewBox="0 0 56 56">
                    <circle
                      cx="28"
                      cy="28"
                      r="22"
                      fill="none"
                      stroke="currentColor"
                      strokeOpacity="0.18"
                      strokeWidth="5"
                    />
                    <circle
                      cx="28"
                      cy="28"
                      r="22"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 22}
                      strokeDashoffset={2 * Math.PI * 22 * (1 - Math.min(100, Math.max(0, pct)) / 100)}
                    />
                  </svg>
                  <span className="absolute text-xs font-extrabold">{pct}%</span>
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-sm font-extrabold">
                    {att.passed ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                    ) : (
                      <XCircle className="h-4 w-4 shrink-0" />
                    )}
                    {att.passed ? "Passed!" : "Not Passed"}
                  </div>
                  <div className="text-xs font-semibold opacity-85">
                    {fmtNum(att.score)} / {fmtNum(att.total_marks)} marks
                  </div>
                </div>
              </div>
            ))}
        </div>

        {att?.evaluator_feedback && (
          <div className="rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] px-4 py-3 text-xs text-[#1E40AF]">
            <strong>Evaluator Feedback:</strong> {att.evaluator_feedback}
          </div>
        )}

        {/* Attempt Switcher */}
        {attempts.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-bold text-[#6B7280]">Attempts:</span>
            {attempts.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setSelectedAttempt(a)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors ${
                  att?.id === a.id
                    ? "bg-[#1A1B4B] text-white"
                    : "border border-[#E5E7EB] bg-[#FAFAFA] text-[#374151] hover:bg-[#F3F4F6]"
                }`}
              >
                #{a.attempt_number} ·{" "}
                {a.status === "pending_grade"
                  ? "Review"
                  : `${fmtNum(a.score)}/${fmtNum(a.total_marks)}`}
              </button>
            ))}
          </div>
        )}

        {(attemptsLeft > 0 || canContinueNext) && (
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2.5">
              {attemptsLeft > 0 && !att?.passed && (
                <button
                  type="button"
                  onClick={startQuiz}
                  className="lms-btn-gold w-full justify-center !py-2.5 !text-xs sm:w-auto"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Retake Quiz ({attemptsLeft} left)
                </button>
              )}
              {attemptsLeft > 0 && att?.passed && (
                <button
                  type="button"
                  onClick={startQuiz}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-xs font-bold text-[#374151] hover:bg-[#F9FAFB] sm:w-auto"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Retake ({attemptsLeft} left)
                </button>
              )}
            </div>

            {canContinueNext && (
              <button
                type="button"
                onClick={onContinueNext}
                className="lms-btn-navy w-full justify-center !py-2.5 !text-xs sm:w-auto"
              >
                Continue Course <ChevronRight className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Answer Review */}
      <div className="lms-card space-y-4 p-4 sm:p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#6B7280] sm:text-sm">
            Answer Review
          </h2>
          <span className="rounded-full bg-[#F3F4F6] px-2.5 py-0.5 text-[11px] font-bold text-[#374151]">
            {questions.length} {questions.length === 1 ? "Question" : "Questions"}
          </span>
        </div>
        {questions.map((q, idx) => {
          const rev = review.find((r) => r.id === q.id);
          const userAns = submittedAnswers[q.id];
          let correctMulti: string[] = [];
          if (q.type === "mcq_multi" && rev?.correct_answer) {
            try {
              correctMulti = JSON.parse(rev.correct_answer).map(String);
            } catch {
              correctMulti = [];
            }
          }

          return (
            <div key={q.id} className="space-y-2.5 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="text-sm font-bold text-[#1A1B4B]">
                  Q{idx + 1}. {q.question_text}
                </div>
                <span className="shrink-0 text-xs font-semibold text-[#6B7280]">
                  {q.marks} {q.marks === 1 ? "mark" : "marks"}
                </span>
              </div>

              {(q.type === "mcq" || q.type === "mcq_multi") && Array.isArray(q.options) ? (
                <div className="space-y-1.5">
                  {q.options.map((opt, optIdx) => {
                    const key = String(optIdx);
                    const isUserPick =
                      q.type === "mcq"
                        ? String(userAns ?? "") === key ||
                          String(userAns ?? "").toLowerCase() === opt.toLowerCase()
                        : Array.isArray(userAns) && userAns.map(String).includes(key);
                    const isCorrectOpt =
                      rev &&
                      (q.type === "mcq"
                        ? String(rev.correct_answer ?? "") === key ||
                          String(rev.correct_answer ?? "").toLowerCase() === opt.toLowerCase()
                        : correctMulti.includes(key));

                    return (
                      <div
                        key={optIdx}
                        className={`flex items-center justify-between rounded-lg border px-3.5 py-2 text-xs ${
                          isCorrectOpt
                            ? "border-[#10B981] bg-[#ECFDF5] font-semibold text-[#065F46]"
                            : isUserPick
                              ? "border-[#EF4444] bg-[#FEF2F2] font-semibold text-[#991B1B]"
                              : "border-[#E5E7EB] bg-white text-[#4B5563]"
                        }`}
                      >
                        <span>{opt}</span>
                        <span className="flex items-center gap-1">
                          {isUserPick && (
                            <span className="rounded bg-black/5 px-1.5 py-0.5 text-[10px]">
                              Your Answer
                            </span>
                          )}
                          {isCorrectOpt && <CheckCircle2 className="h-4 w-4 text-[#10B981]" />}
                          {!isCorrectOpt && isUserPick && rev && (
                            <XCircle className="h-4 w-4 text-[#EF4444]" />
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-lg border border-[#E5E7EB] bg-white p-3 text-xs text-[#374151]">
                  <span className="font-bold text-[#6B7280]">Your Answer: </span>
                  {userAns ? String(userAns) : <em className="text-[#9CA3AF]">No answer submitted</em>}
                </div>
              )}

              {rev?.explanation && (
                <div className="rounded-lg border border-[#DBEAFE] bg-[#EFF6FF] p-3 text-xs text-[#1E40AF]">
                  <strong>Explanation:</strong> {rev.explanation}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
