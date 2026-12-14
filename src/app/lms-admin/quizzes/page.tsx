"use client";

import { AlertTriangle, Edit3, HelpCircle, Loader2, Plus, Search, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  type DraftQuestion,
  ModuleQuizPanel,
  type QuizFormState,
  toDraftQuestion,
} from "@/app/lms-admin/courses/[id]/builder/_components/module-quiz-panel";
import { Input } from "@/components/ui/input";
import type { LmsQuiz, LmsQuizQuestion } from "@/lib/lms-types";

interface QuizRow extends LmsQuiz {
  course_title: string;
  question_count: number;
  attempt_count: number;
}

export default function LmsAdminQuizzesPage() {
  const [quizzes, setQuizzes] = useState<QuizRow[]>([]);
  const [search, setSearch] = useState("");

  // Create / Edit quiz & questions modal state
  const [creatingQuiz, setCreatingQuiz] = useState(false);
  const [editingQuiz, setEditingQuiz] = useState<QuizRow | null>(null);
  const [editMode, setEditMode] = useState<"create" | "questions">("questions");
  const [quizForm, setQuizForm] = useState<QuizFormState>({
    title: "",
    description: "",
    pass_score_percent: "60",
    time_limit_mins: "",
    max_attempts: "3",
    show_correct_answers: true,
  });
  const [draftQuestions, setDraftQuestions] = useState<DraftQuestion[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<QuizRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = async () => {
    const qRes = await fetch("/api/lms/admin/quizzes");
    if (qRes.ok) {
      const qd = await qRes.json();
      setQuizzes(qd.quizzes ?? []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return quizzes;
    return quizzes.filter(
      (x) => x.title.toLowerCase().includes(q) || x.course_title.toLowerCase().includes(q)
    );
  }, [quizzes, search]);

  const openCreateModal = () => {
    setEditingQuiz(null);
    setCreatingQuiz(true);
    setEditMode("create");
    setDraftQuestions([]);
    setQuizForm({
      title: "",
      description: "",
      pass_score_percent: "60",
      time_limit_mins: "",
      max_attempts: "3",
      show_correct_answers: true,
    });
  };

  const openEditModal = async (quiz: QuizRow, mode: "create" | "questions") => {
    setCreatingQuiz(false);
    setEditingQuiz(quiz);
    setEditMode(mode);
    setQuizForm({
      title: quiz.title,
      description: quiz.description ?? "",
      pass_score_percent: String(quiz.pass_score_percent ?? 60),
      time_limit_mins: quiz.time_limit_mins ? String(quiz.time_limit_mins) : "",
      max_attempts: String(quiz.max_attempts ?? 3),
      show_correct_answers: quiz.show_correct_answers !== false,
    });
    const res = await fetch(`/api/lms/admin/quizzes?id=${quiz.id}`);
    if (res.ok) {
      const data = (await res.json()) as { quiz?: { questions?: LmsQuizQuestion[] } };
      setDraftQuestions((data.quiz?.questions ?? []).map(toDraftQuestion));
    }
  };

  const handleSaveQuizSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quizForm.title.trim()) return;
    setSavingEdit(true);
    try {
      const payload = {
        title: quizForm.title.trim(),
        description: quizForm.description.trim() || null,
        pass_score_percent: Number.parseInt(quizForm.pass_score_percent, 10) || 60,
        time_limit_mins: quizForm.time_limit_mins
          ? Number.parseInt(quizForm.time_limit_mins, 10)
          : null,
        max_attempts: Number.parseInt(quizForm.max_attempts, 10) || 3,
        show_correct_answers: quizForm.show_correct_answers,
      };

      if (editingQuiz) {
        const res = await fetch("/api/lms/admin/quizzes", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: editingQuiz.id, ...payload }),
        });
        if (res.ok) {
          toast.success("Quiz settings updated");
          setEditingQuiz(null);
          await load();
        }
      } else {
        const res = await fetch("/api/lms/admin/quizzes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ course_id: null, module_id: null, ...payload }),
        });
        const data = await res.json();
        if (res.ok && data.quiz) {
          toast.success("Quiz created! Now add your questions.");
          setCreatingQuiz(false);
          setEditingQuiz({
            ...data.quiz,
            course_title: "Library (Unassigned)",
            question_count: 0,
            attempt_count: 0,
          });
          setEditMode("questions");
          setDraftQuestions([]);
          await load();
        }
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSaveQuizQuestions = async () => {
    if (!editingQuiz) return;
    setSavingEdit(true);
    try {
      const res = await fetch("/api/lms/admin/quizzes/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quiz_id: editingQuiz.id, questions: draftQuestions }),
      });
      if (res.ok) {
        toast.success("Quiz questions saved!");
        setEditingQuiz(null);
        await load();
      } else {
        toast.error("Failed to save questions.");
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteQuiz = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/lms/admin/quizzes?id=${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success("Quiz deleted");
        setDeleteTarget(null);
        await load();
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="lms-page-header flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-extrabold text-[#1A1B4B]">Quiz Library</h1>
          <p className="mt-0.5 text-[13px] text-[#6B7280]">
            {quizzes.length} assessment{quizzes.length !== 1 ? "s" : ""} · create MCQ &amp; subjective exams
          </p>
        </div>
        <button type="button" onClick={openCreateModal} className="lms-btn-gold">
          <Plus className="h-4 w-4" /> New Quiz
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
          <Input
            placeholder="Search quizzes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="bg-white pl-9"
          />
        </div>
        <span className="text-xs text-[#6B7280]">{filtered.length} quizzes</span>
      </div>

      {filtered.length === 0 ? (
        <div className="lms-card py-16 text-center">
          <HelpCircle className="mx-auto mb-3 h-12 w-12 text-[#E5E7EB]" />
          <p className="text-sm text-[#9CA3AF]">
            No quizzes created yet.{" "}
            <button type="button" onClick={openCreateModal} className="font-semibold text-[#FF9F1C] hover:underline">
              Create your first quiz →
            </button>
          </p>
        </div>
      ) : (
        <div className="lms-card overflow-hidden">
          <div className="responsive-table-wrapper">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-[#F3F4F6] bg-[#F9FAFB] text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                <tr>
                  <th className="px-5 py-3">Quiz Title</th>
                  <th className="px-4 py-3">Course</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Questions</th>
                  <th className="px-4 py-3">Attempts</th>
                  <th className="px-4 py-3">Pass %</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {filtered.map((q) => (
                  <tr key={q.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-semibold text-[#111827]">{q.title}</td>
                    <td className="px-4 py-3.5 text-[#374151]">{q.course_title}</td>
                    <td className="px-4 py-3.5">
                      <span className="rounded-full bg-[#EEF2FF] px-2.5 py-1 text-[11px] font-bold uppercase text-[#4F46E5]">
                        {q.type}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-[#374151]">{q.question_count}</td>
                    <td className="px-4 py-3.5 text-[#374151]">{q.attempt_count}</td>
                    <td className="px-4 py-3.5 font-semibold text-[#16A34A]">{q.pass_score_percent}%</td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(q, "questions")}
                          className="inline-flex items-center rounded-md bg-[#1A1B4B] px-2.5 py-1 text-xs font-bold text-white hover:bg-[#2A2B6B]"
                        >
                          Questions
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(q, "create")}
                          title="Edit Quiz Settings"
                          className="inline-flex items-center rounded-md border border-[#E5E7EB] bg-white p-1.5 text-[#6B7280] hover:text-[#1A1B4B]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <Link
                          href={`/lms-admin/quizzes/${q.id}/grade`}
                          className="inline-flex items-center rounded-md bg-[#EEF2FF] px-2.5 py-1 text-xs font-bold text-[#4F46E5]"
                        >
                          Grade
                        </Link>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(q)}
                          title="Delete Quiz"
                          className="inline-flex items-center rounded-md border border-[#FEE2E2] bg-white p-1.5 text-[#EF4444] hover:bg-[#FEF2F2]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Quiz & Questions Modal */}
      {(editingQuiz || creatingQuiz) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
          onClick={() => {
            setEditingQuiz(null);
            setCreatingQuiz(false);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-[#F9FAFB] p-5 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-extrabold text-[#1A1B4B]">
                  {editingQuiz ? editingQuiz.title : "Create New Quiz"}
                </h3>
                {editingQuiz && (
                  <div className="flex rounded-lg border border-[#E5E7EB] bg-white p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setEditMode("questions")}
                      className={`rounded-md px-2.5 py-1 font-semibold ${
                        editMode === "questions"
                          ? "bg-[#1A1B4B] text-white"
                          : "text-[#6B7280] hover:text-[#1A1B4B]"
                      }`}
                    >
                      Questions
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditMode("create")}
                      className={`rounded-md px-2.5 py-1 font-semibold ${
                        editMode === "create"
                          ? "bg-[#1A1B4B] text-white"
                          : "text-[#6B7280] hover:text-[#1A1B4B]"
                      }`}
                    >
                      Settings
                    </button>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingQuiz(null);
                  setCreatingQuiz(false);
                }}
                className="rounded-lg p-1 text-[#9CA3AF] hover:bg-white hover:text-[#1A1B4B]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <ModuleQuizPanel
              courseId={editingQuiz?.course_id ?? ""}
              moduleId={editingQuiz?.module_id ?? ""}
              mode={editingQuiz ? editMode : "create"}
              setMode={(m) => {
                if (m === "list") {
                  setEditingQuiz(null);
                  setCreatingQuiz(false);
                } else if (m === "create" || m === "questions") {
                  setEditMode(m);
                }
              }}
              moduleQuizzes={editingQuiz ? [editingQuiz] : []}
              allQuizzes={quizzes}
              quizForm={quizForm}
              setQuizForm={setQuizForm}
              editingQuizId={editingQuiz?.id ?? null}
              saving={savingEdit}
              onSaveQuizForm={handleSaveQuizSettings}
              onEditQuizSettings={() => setEditMode("create")}
              onRemoveQuizFromModule={() => {}}
              onAssignQuiz={() => {}}
              onOpenQuestions={() => setEditMode("questions")}
              activeQuiz={editingQuiz}
              questions={draftQuestions}
              setQuestions={setDraftQuestions}
              savingQuestions={savingEdit}
              onSaveQuestions={handleSaveQuizQuestions}
            />
          </div>
        </div>
      )}

      {/* Styled Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FEF2F2] text-[#EF4444]">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-extrabold text-[#1A1B4B]">Delete Quiz</h3>
                <p className="text-sm leading-relaxed text-[#6B7280]">
                  Permanently delete &ldquo;{deleteTarget.title}&rdquo; and all of its questions?
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2 text-xs font-semibold text-[#4B5563]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteQuiz}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#EF4444] px-4 py-2 text-xs font-bold text-white hover:bg-[#DC2626]"
              >
                {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Delete Quiz
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
