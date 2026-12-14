"use client";

import {
  ChevronDown,
  ChevronUp,
  Edit3,
  HelpCircle,
  Link2,
  Loader2,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { LmsQuiz, LmsQuizQuestion } from "@/lib/lms-types";

export interface DraftQuestion {
  id?: string;
  question_text: string;
  type: "mcq" | "mcq_multi" | "subjective";
  options: string[] | null;
  correct_answer: string;
  explanation: string;
  marks: number;
}

export interface QuizFormState {
  title: string;
  description: string;
  pass_score_percent: string;
  time_limit_mins: string;
  max_attempts: string;
  show_correct_answers: boolean;
}

interface ModuleQuizPanelProps {
  courseId: string;
  moduleId: string;
  mode: "list" | "create" | "questions" | "assign";
  setMode: (mode: "list" | "create" | "questions" | "assign") => void;
  moduleQuizzes: LmsQuiz[];
  allQuizzes: LmsQuiz[];
  quizForm: QuizFormState;
  setQuizForm: React.Dispatch<React.SetStateAction<QuizFormState>>;
  editingQuizId: string | null;
  saving: boolean;
  onSaveQuizForm: (e: React.FormEvent) => void;
  onEditQuizSettings: (quiz: LmsQuiz) => void;
  onRemoveQuizFromModule: (quizId: string) => void;
  onAssignQuiz: (quizId: string) => void;
  onOpenQuestions: (quiz: LmsQuiz) => void;
  activeQuiz: LmsQuiz | null;
  questions: DraftQuestion[];
  setQuestions: React.Dispatch<React.SetStateAction<DraftQuestion[]>>;
  savingQuestions: boolean;
  onSaveQuestions: () => void;
}

export const toDraftQuestion = (q: LmsQuizQuestion): DraftQuestion => ({
  id: q.id,
  question_text: q.question_text ?? "",
  type: q.type ?? "mcq",
  options: Array.isArray(q.options) ? q.options : null,
  correct_answer: q.correct_answer ?? (q.type === "mcq_multi" ? "[]" : "0"),
  explanation: q.explanation ?? "",
  marks: q.marks ?? 1,
});

export const ModuleQuizPanel = ({
  courseId,
  moduleId,
  mode,
  setMode,
  moduleQuizzes,
  allQuizzes,
  quizForm,
  setQuizForm,
  editingQuizId,
  saving,
  onSaveQuizForm,
  onEditQuizSettings,
  onRemoveQuizFromModule,
  onAssignQuiz,
  onOpenQuestions,
  activeQuiz,
  questions,
  setQuestions,
  savingQuestions,
  onSaveQuestions,
}: ModuleQuizPanelProps) => {
  const [assignSearch, setAssignSearch] = useState("");
  const [confirmImport, setConfirmImport] = useState<DraftQuestion[] | null>(null);

  const assignableQuizzes = allQuizzes.filter((q) => {
    if (q.module_id === moduleId) return false;
    if (!assignSearch.trim()) return true;
    return q.title.toLowerCase().includes(assignSearch.toLowerCase());
  });

  // ── Question editor helpers ────────────────────────────────
  const addQuestion = () =>
    setQuestions((p) => [
      ...p,
      {
        question_text: "",
        type: "mcq",
        options: ["Option A", "Option B", "Option C", "Option D"],
        correct_answer: "0",
        explanation: "",
        marks: 1,
      },
    ]);

  const updateQ = <K extends keyof DraftQuestion>(index: number, key: K, val: DraftQuestion[K]) =>
    setQuestions((p) => p.map((q, i) => (i === index ? { ...q, [key]: val } : q)));

  const updateQuestionType = (index: number, type: DraftQuestion["type"]) =>
    setQuestions((p) =>
      p.map((q, i) => {
        if (i !== index) return q;
        const defaultOpts = ["Option A", "Option B", "Option C", "Option D"];
        if (type === "mcq") return { ...q, type, options: defaultOpts, correct_answer: "0" };
        if (type === "mcq_multi")
          return { ...q, type, options: defaultOpts, correct_answer: "[]" };
        return { ...q, type, options: null, correct_answer: "" };
      })
    );

  const toggleMultiCorrect = (qIdx: number, optIdx: number) =>
    setQuestions((p) =>
      p.map((q, i) => {
        if (i !== qIdx) return q;
        let current: string[] = [];
        try {
          current = JSON.parse(q.correct_answer || "[]");
        } catch {
          current = [];
        }
        const key = String(optIdx);
        const next = current.includes(key)
          ? current.filter((k) => k !== key)
          : [...current, key];
        return { ...q, correct_answer: JSON.stringify(next) };
      })
    );

  const updateMcqOption = (qIdx: number, optIdx: number, val: string) =>
    setQuestions((p) =>
      p.map((q, i) =>
        i === qIdx
          ? { ...q, options: (q.options ?? []).map((o, oi) => (oi === optIdx ? val : o)) }
          : q
      )
    );

  const addMcqOption = (qIdx: number) =>
    setQuestions((p) =>
      p.map((q, i) => {
        if (i !== qIdx) return q;
        const opts = q.options ?? [];
        return { ...q, options: [...opts, `Option ${String.fromCharCode(65 + opts.length)}`] };
      })
    );

  const removeMcqOption = (qIdx: number, optIdx: number) =>
    setQuestions((p) =>
      p.map((q, i) => {
        if (i !== qIdx) return q;
        const filtered = (q.options ?? []).filter((_, oi) => oi !== optIdx);
        if (q.type === "mcq_multi") {
          let current: string[] = [];
          try {
            current = JSON.parse(q.correct_answer || "[]");
          } catch {
            current = [];
          }
          const removed = String(optIdx);
          const updated = current
            .filter((k) => k !== removed)
            .map((k) => (Number.parseInt(k, 10) > optIdx ? String(Number.parseInt(k, 10) - 1) : k));
          return { ...q, options: filtered, correct_answer: JSON.stringify(updated) };
        }
        let correct = Number.parseInt(q.correct_answer, 10) || 0;
        if (correct >= filtered.length) correct = Math.max(0, filtered.length - 1);
        return { ...q, options: filtered, correct_answer: String(correct) };
      })
    );

  const moveQuestion = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= questions.length) return;
    const list = [...questions];
    [list[index], list[target]] = [list[target]!, list[index]!];
    setQuestions(list);
  };

  // ── CSV Helpers ────────────────────────────────────────────
  const downloadCsv = (filename: string, content: string) => {
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadTemplate = () => {
    const headers = [
      "question_text",
      "type",
      "marks",
      "option_a",
      "option_b",
      "option_c",
      "option_d",
      "correct_answer_indices_or_index",
      "explanation",
    ];
    const sampleRows = [
      [
        '"What is the capital of France?"',
        "mcq",
        1,
        '"London"',
        '"Paris"',
        '"Berlin"',
        '"Madrid"',
        '"1"',
        '"Paris is the capital of France."',
      ],
      [
        '"Which of the following are prime numbers?"',
        "mcq_multi",
        2,
        '"2"',
        '"4"',
        '"5"',
        '"9"',
        '"[0,2]"',
        '"2 and 5 are prime numbers."',
      ],
      [
        '"Write a brief essay describing the water cycle."',
        "subjective",
        5,
        '""',
        '""',
        '""',
        '""',
        '""',
        '"Should describe evaporation, condensation, precipitation, and runoff."',
      ],
    ];
    downloadCsv(
      "quiz_questions_sample_template.csv",
      [headers.join(","), ...sampleRows.map((r) => r.join(","))].join("\n")
    );
  };

  const handleExportCSV = () => {
    const headers = [
      "question_text",
      "type",
      "marks",
      "option_a",
      "option_b",
      "option_c",
      "option_d",
      "correct_answer_indices_or_index",
      "explanation",
    ];
    const rows = questions.map((q) => {
      const opts = q.options ?? [];
      return [
        `"${(q.question_text || "").replace(/"/g, '""')}"`,
        q.type || "mcq",
        q.marks || 1,
        `"${(opts[0] || "").replace(/"/g, '""')}"`,
        `"${(opts[1] || "").replace(/"/g, '""')}"`,
        `"${(opts[2] || "").replace(/"/g, '""')}"`,
        `"${(opts[3] || "").replace(/"/g, '""')}"`,
        `"${(q.correct_answer || "").replace(/"/g, '""')}"`,
        `"${(q.explanation || "").replace(/"/g, '""')}"`,
      ].join(",");
    });
    const slug = (activeQuiz?.title ?? "quiz").toLowerCase().replace(/[^a-z0-9]+/g, "_");
    downloadCsv(`${slug}_questions.csv`, [headers.join(","), ...rows].join("\n"));
  };

  const handleImportCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const text = String(ev.target?.result ?? "");
        const lines: string[][] = [];
        let row = [""];
        let inQuotes = false;

        for (let i = 0; i < text.length; i++) {
          const ch = text[i]!;
          const next = text[i + 1];
          if (ch === '"') {
            if (inQuotes && next === '"') {
              row[row.length - 1] += '"';
              i++;
            } else {
              inQuotes = !inQuotes;
            }
          } else if (ch === "," && !inQuotes) {
            row.push("");
          } else if ((ch === "\r" || ch === "\n") && !inQuotes) {
            if (ch === "\r" && next === "\n") i++;
            lines.push(row);
            row = [""];
          } else {
            row[row.length - 1] += ch;
          }
        }
        if (row.length > 1 || row[0] !== "") lines.push(row);
        if (lines.length < 2) {
          toast.error("CSV file is empty or invalid.");
          return;
        }

        const headers = lines[0]!.map((h) => h.trim().toLowerCase());
        const qIdx = headers.indexOf("question_text");
        const tIdx = headers.indexOf("type");
        const mIdx = headers.indexOf("marks");
        const aIdx = headers.indexOf("option_a");
        const bIdx = headers.indexOf("option_b");
        const cIdx = headers.indexOf("option_c");
        const dIdx = headers.indexOf("option_d");
        const ansIdx = headers.indexOf("correct_answer_indices_or_index");
        const expIdx = headers.indexOf("explanation");

        if (qIdx === -1 || tIdx === -1 || ansIdx === -1) {
          toast.error(
            "Invalid CSV headers. Required: question_text, type, correct_answer_indices_or_index"
          );
          return;
        }

        const imported: DraftQuestion[] = [];
        for (let idx = 1; idx < lines.length; idx++) {
          const r = lines[idx]!;
          if (r.length < 3 || !r[qIdx]?.trim()) continue;
          const questionText = r[qIdx]?.trim() ?? "";
          const rawType = (r[tIdx]?.trim() ?? "mcq") as DraftQuestion["type"];
          const type: DraftQuestion["type"] =
            rawType === "mcq_multi" || rawType === "subjective" ? rawType : "mcq";
          const marks = Number.parseInt(r[mIdx] ?? "1", 10) || 1;
          const explanation = expIdx !== -1 ? (r[expIdx]?.trim() ?? "") : "";
          const options =
            type === "mcq" || type === "mcq_multi"
              ? [
                  r[aIdx]?.trim() || "Option A",
                  r[bIdx]?.trim() || "Option B",
                  r[cIdx]?.trim() || "Option C",
                  r[dIdx]?.trim() || "Option D",
                ]
              : null;

          let correctAnswer = r[ansIdx]?.trim() ?? "0";
          if (type === "mcq" && options) {
            const up = correctAnswer.toUpperCase();
            if (up === "A" || up === "0") correctAnswer = "0";
            else if (up === "B" || up === "1") correctAnswer = "1";
            else if (up === "C" || up === "2") correctAnswer = "2";
            else if (up === "D" || up === "3") correctAnswer = "3";
            else {
              const match = options.findIndex(
                (opt) => opt.toLowerCase() === correctAnswer.toLowerCase()
              );
              if (match !== -1) correctAnswer = String(match);
            }
          } else if (type === "mcq_multi" && options) {
            let parsedArr: unknown[] = [];
            try {
              parsedArr =
                correctAnswer.startsWith("[") && correctAnswer.endsWith("]")
                  ? JSON.parse(correctAnswer)
                  : correctAnswer.split(",").map((s) => s.trim());
            } catch {
              parsedArr = correctAnswer.split(",").map((s) => s.trim());
            }
            const mapped = parsedArr
              .map((item) => {
                const s = String(item).trim().toUpperCase();
                if (s === "A" || s === "0") return "0";
                if (s === "B" || s === "1") return "1";
                if (s === "C" || s === "2") return "2";
                if (s === "D" || s === "3") return "3";
                const match = options.findIndex(
                  (opt) => opt.toLowerCase() === String(item).trim().toLowerCase()
                );
                return match !== -1 ? String(match) : null;
              })
              .filter((v): v is string => v !== null);
            correctAnswer = JSON.stringify(mapped);
          }

          imported.push({
            question_text: questionText,
            type,
            options,
            correct_answer: correctAnswer,
            explanation,
            marks,
          });
        }

        if (imported.length === 0) {
          toast.error("No valid questions found in CSV.");
          return;
        }
        if (questions.length === 0) {
          setQuestions(imported);
          toast.success(`Added ${imported.length} questions. Remember to click Save Quiz.`);
        } else {
          setConfirmImport(imported);
        }
      } catch {
        toast.error("Failed to parse CSV. Please verify formatting.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const totalMarks = questions.reduce((s, q) => s + (q.marks || 1), 0);

  return (
    <div className="mt-2 space-y-3 rounded-xl border border-[#E5E7EB] bg-white p-4">
      {/* LIST / ASSIGN MODE */}
      {(mode === "list" || mode === "assign") && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#4F46E5]">
              📋 Module Quizzes
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMode(mode === "assign" ? "list" : "assign")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#C7D2FE] bg-white px-3 py-1.5 text-xs font-semibold text-[#4F46E5] hover:bg-[#EEF2FF]"
              >
                <Link2 className="h-3.5 w-3.5" />
                {mode === "assign" ? "Hide" : "Assign / Move Existing"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuizForm({
                    title: "",
                    description: "",
                    pass_score_percent: "60",
                    time_limit_mins: "",
                    max_attempts: "3",
                    show_correct_answers: true,
                  });
                  setMode("create");
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-[#1A1B4B] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#2A2B6B]"
              >
                <Plus className="h-3.5 w-3.5" /> New Quiz
              </button>
            </div>
          </div>

          {mode === "assign" && (
            <div className="space-y-3 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF]/50 p-3.5">
              <div className="text-xs font-bold text-[#4F46E5]">
                📚 Assign or Move a quiz from course library / another module:
              </div>
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[#9CA3AF]" />
                <input
                  value={assignSearch}
                  onChange={(e) => setAssignSearch(e.target.value)}
                  placeholder="Search quizzes by title..."
                  className="w-full rounded-lg border border-[#C7D2FE] bg-white py-2 pl-8 pr-3 text-xs outline-none focus:border-[#4F46E5]"
                />
              </div>
              <div className="max-h-52 space-y-2 overflow-y-auto">
                {assignableQuizzes.length === 0 ? (
                  <p className="py-2 text-center text-xs text-[#6B7280]">
                    No other quizzes found to assign.
                  </p>
                ) : (
                  assignableQuizzes.map((q) => {
                    const fromOtherCourse = String(q.course_id) !== String(courseId);
                    return (
                      <div
                        key={q.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2.5"
                      >
                        <div>
                          <div className="text-xs font-bold text-[#1A1B4B]">{q.title}</div>
                          <div className="text-[11px] font-medium text-[#D97706]">
                            {fromOtherCourse
                              ? "From another course (Will be cloned)"
                              : q.module_id
                                ? "From another module in this course"
                                : "Unassigned in course library"}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onAssignQuiz(q.id)}
                          className="rounded-lg bg-[#1A1B4B] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#2A2B6B]"
                        >
                          Move here
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {moduleQuizzes.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#9CA3AF]">
              <HelpCircle className="mx-auto mb-2 h-7 w-7 text-[#9CA3AF]" />
              <div className="font-semibold text-[#6B7280]">No quizzes in this module yet.</div>
              <div>Create a new quiz or assign one from the course library.</div>
            </div>
          ) : (
            <div className="space-y-2">
              {moduleQuizzes.map((q) => (
                <div
                  key={q.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#C7D2FE] bg-[#EEF2FF]/60 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-bold text-[#1A1B4B]">{q.title}</div>
                    <div className="text-[11px] text-[#6B7280]">
                      {(q.type || "mcq").toUpperCase()} · Pass {q.pass_score_percent}% ·{" "}
                      {q.question_count ?? 0} questions
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenQuestions(q)}
                      className="rounded-lg bg-[#1A1B4B] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2A2B6B]"
                    >
                      Questions
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditQuizSettings(q)}
                      title="Edit Quiz Settings"
                      className="rounded p-1.5 text-[#6B7280] hover:bg-white hover:text-[#1A1B4B]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveQuizFromModule(q.id)}
                      title="Remove from module"
                      className="rounded p-1.5 text-[#EF4444] hover:bg-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* CREATE / EDIT QUIZ FORM */}
      {mode === "create" && (
        <form onSubmit={onSaveQuizForm} className="space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="text-sm font-bold text-[#4F46E5]">
              {editingQuizId ? "Edit Quiz Settings" : "+ Create New Quiz"}
            </div>
            <button type="button" onClick={() => setMode("list")}>
              <X className="h-4 w-4 text-[#9CA3AF]" />
            </button>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#374151]">Quiz Title *</label>
            <input
              required
              placeholder="e.g. Module 1 Assessment"
              value={quizForm.title}
              onChange={(e) => setQuizForm((p) => ({ ...p, title: e.target.value }))}
              className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#374151]">
              Description / Instructions
            </label>
            <textarea
              rows={2}
              placeholder="Instructions for students..."
              value={quizForm.description}
              onChange={(e) => setQuizForm((p) => ({ ...p, description: e.target.value }))}
              className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#374151]">
                Passing Score (%)
              </label>
              <input
                type="number"
                value={quizForm.pass_score_percent}
                onChange={(e) =>
                  setQuizForm((p) => ({ ...p, pass_score_percent: e.target.value }))
                }
                className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#374151]">
                Time Limit (mins, empty = none)
              </label>
              <input
                type="number"
                placeholder="No limit"
                value={quizForm.time_limit_mins}
                onChange={(e) => setQuizForm((p) => ({ ...p, time_limit_mins: e.target.value }))}
                className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#374151]">Max Attempts</label>
              <input
                type="number"
                value={quizForm.max_attempts}
                onChange={(e) => setQuizForm((p) => ({ ...p, max_attempts: e.target.value }))}
                className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
              CORRECT ANSWER VISIBILITY
            </div>
            <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] p-3">
              <input
                type="checkbox"
                checked={quizForm.show_correct_answers}
                onChange={(e) =>
                  setQuizForm((p) => ({ ...p, show_correct_answers: e.target.checked }))
                }
                className="h-4 w-4 accent-[#16A34A]"
              />
              <div>
                <div className="text-xs font-bold text-[#166534]">
                  Show correct answers after submission
                </div>
                <div className="text-[11px] text-[#15803D]">
                  Students will see which answers were right/wrong.
                </div>
              </div>
            </label>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button type="submit" disabled={saving} className="lms-btn-gold !py-2 !text-xs">
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              {editingQuizId ? "Save Settings" : "✓ Create & Add Questions →"}
            </button>
            <button
              type="button"
              onClick={() => setMode("list")}
              className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2 text-xs font-semibold text-[#4B5563]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* QUESTIONS EDITOR MODE */}
      {mode === "questions" && activeQuiz && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMode("list")}
                className="text-xs font-semibold text-[#6B7280] hover:text-[#1A1B4B]"
              >
                ← Back to Quizzes
              </button>
              <span className="text-sm font-bold text-[#111827]">{activeQuiz.title}</span>
              <span className="rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-bold text-[#92400E]">
                Total: {totalMarks} marks
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-1.5 text-xs font-semibold text-[#4B5563] hover:bg-[#F3F4F6]"
              >
                📄 Sample CSV
              </button>
              <button
                type="button"
                onClick={handleExportCSV}
                className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-1.5 text-xs font-semibold text-[#4B5563] hover:bg-[#F3F4F6]"
              >
                📤 Export CSV
              </button>
              <label className="cursor-pointer rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-1.5 text-xs font-semibold text-[#4B5563] hover:bg-[#F3F4F6]">
                📥 Import CSV
                <input type="file" accept=".csv" onChange={handleImportCSV} className="hidden" />
              </label>
              <button
                type="button"
                onClick={addQuestion}
                className="inline-flex items-center gap-1 rounded-lg border border-[#C7D2FE] bg-white px-3 py-1.5 text-xs font-bold text-[#4F46E5] hover:bg-[#EEF2FF]"
              >
                <Plus className="h-3.5 w-3.5" /> Add Question
              </button>
              <button
                type="button"
                disabled={savingQuestions}
                onClick={onSaveQuestions}
                className="lms-btn-gold !py-1.5 !text-xs"
              >
                {savingQuestions ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Save Quiz
              </button>
            </div>
          </div>

          {questions.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#9CA3AF]">
              <HelpCircle className="mx-auto mb-2 h-7 w-7 text-[#9CA3AF]" />
              <div>No questions yet. Click &ldquo;Add Question&rdquo; to start building.</div>
            </div>
          ) : (
            <div className="space-y-3">
              {questions.map((q, qIdx) => {
                let multiCorrect: string[] = [];
                if (q.type === "mcq_multi") {
                  try {
                    multiCorrect = JSON.parse(q.correct_answer || "[]");
                  } catch {
                    multiCorrect = [];
                  }
                }
                return (
                  <div
                    key={qIdx}
                    className="space-y-3 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#1A1B4B]">Q{qIdx + 1}</span>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={q.type}
                          onChange={(e) =>
                            updateQuestionType(qIdx, e.target.value as DraftQuestion["type"])
                          }
                          className="rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#111827]"
                        >
                          <option value="mcq">MCQ — Single Answer •</option>
                          <option value="mcq_multi">Multi-Answer ☑ (multiple correct)</option>
                          <option value="subjective">Subjective (Evaluator)</option>
                        </select>
                        <label className="flex items-center gap-1 text-xs text-[#6B7280]">
                          Marks:
                          <input
                            type="number"
                            min={1}
                            value={q.marks}
                            onChange={(e) =>
                              updateQ(qIdx, "marks", Number.parseInt(e.target.value, 10) || 1)
                            }
                            className="w-14 rounded border border-[#D1D5DB] bg-white px-2 py-1 text-xs text-[#111827]"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => moveQuestion(qIdx, -1)}
                          disabled={qIdx === 0}
                          className="rounded border border-[#E5E7EB] bg-white p-1 disabled:opacity-30"
                        >
                          <ChevronUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveQuestion(qIdx, 1)}
                          disabled={qIdx === questions.length - 1}
                          className="rounded border border-[#E5E7EB] bg-white p-1 disabled:opacity-30"
                        >
                          <ChevronDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setQuestions((p) => p.filter((_, i) => i !== qIdx))}
                          className="rounded border border-[#FEE2E2] bg-white p-1 text-[#EF4444]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <textarea
                      rows={2}
                      placeholder="Type the question here..."
                      value={q.question_text}
                      onChange={(e) => updateQ(qIdx, "question_text", e.target.value)}
                      className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm"
                    />

                    {(q.type === "mcq" || q.type === "mcq_multi") && (
                      <div className="space-y-2">
                        <div className="text-[11px] font-bold text-[#374151]">
                          {q.type === "mcq"
                            ? "Answer Options — select the ONE correct answer (•)"
                            : "Answer Options — select ALL correct answers (☑)"}
                        </div>
                        {(q.options ?? []).map((opt, optIdx) => {
                          const isSelected =
                            q.type === "mcq"
                              ? String(q.correct_answer) === String(optIdx)
                              : multiCorrect.includes(String(optIdx));
                          return (
                            <div
                              key={optIdx}
                              className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 ${
                                isSelected
                                  ? "border-[#10B981] bg-[#ECFDF5]"
                                  : "border-[#E5E7EB] bg-white"
                              }`}
                            >
                              {q.type === "mcq" ? (
                                <input
                                  type="radio"
                                  name={`q-${qIdx}-ans`}
                                  checked={isSelected}
                                  onChange={() => updateQ(qIdx, "correct_answer", String(optIdx))}
                                  className="accent-[#16A34A]"
                                />
                              ) : (
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleMultiCorrect(qIdx, optIdx)}
                                  className="accent-[#16A34A]"
                                />
                              )}
                              <input
                                value={opt}
                                onChange={(e) => updateMcqOption(qIdx, optIdx, e.target.value)}
                                className="flex-1 bg-transparent text-xs outline-none"
                              />
                              {(q.options?.length ?? 0) > 2 && (
                                <button
                                  type="button"
                                  onClick={() => removeMcqOption(qIdx, optIdx)}
                                  className="text-[#9CA3AF] hover:text-[#EF4444]"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => addMcqOption(qIdx)}
                          className="text-xs font-bold text-[#D97706] hover:underline"
                        >
                          + Add Option
                        </button>
                      </div>
                    )}

                    <div>
                      <div className="mb-1 text-[11px] font-bold text-[#374151]">
                        💡 Answer Explanation (optional)
                      </div>
                      <textarea
                        rows={2}
                        placeholder="Explain why this answer is correct..."
                        value={q.explanation}
                        onChange={(e) => updateQ(qIdx, "explanation", e.target.value)}
                        className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {confirmImport && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
              <div className="w-full max-w-md space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-2xl">
                <h4 className="text-base font-extrabold text-[#1A1B4B]">Import CSV Questions</h4>
                <p className="text-sm leading-relaxed text-[#4B5563]">
                  Found <strong>{confirmImport.length}</strong> question
                  {confirmImport.length !== 1 ? "s" : ""} in the CSV. Would you like to add them
                  to your existing {questions.length} question{questions.length !== 1 ? "s" : ""}, or
                  replace all? Remember to click <strong>Save Quiz</strong> afterward.
                </p>
                <div className="flex flex-wrap justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setConfirmImport(null)}
                    className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2 text-xs font-semibold text-[#4B5563] hover:bg-[#F3F4F6]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuestions(confirmImport);
                      setConfirmImport(null);
                      toast.success(`Replaced with ${confirmImport.length} questions`);
                    }}
                    className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2 text-xs font-bold text-[#DC2626] hover:bg-[#FEE2E2]"
                  >
                    Replace All
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuestions((p) => [...p, ...confirmImport]);
                      setConfirmImport(null);
                      toast.success(`Added ${confirmImport.length} questions`);
                    }}
                    className="lms-btn-gold !py-2 !text-xs"
                  >
                    Add to Existing
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
