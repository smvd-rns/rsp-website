"use client";

import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Edit3,
  Eye,
  FileText,
  HelpCircle,
  Link2,
  Loader2,
  PlayCircle,
  Plus,
  Save,
  Settings,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  extractYouTubeId,
  type LmsCourse,
  type LmsLesson,
  type LmsModule,
  type LmsQuiz,
  type LmsQuizQuestion,
} from "@/lib/lms-types";
import {
  type DraftQuestion,
  ModuleQuizPanel,
  type QuizFormState,
  toDraftQuestion,
} from "./_components/module-quiz-panel";

const LESSON_TYPES = [
  { value: "youtube", label: "▶️ YouTube Lecture" },
] as const;

export default function CourseBuilderPage() {
  const { id } = useParams<{ id: string }>();

  const [course, setCourse] = useState<LmsCourse | null>(null);
  const [modules, setModules] = useState<LmsModule[]>([]);
  const [quizzes, setQuizzes] = useState<LmsQuiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [showAddModule, setShowAddModule] = useState(false);
  const [newModuleTitle, setNewModuleTitle] = useState("");
  const [editingModuleId, setEditingModuleId] = useState<string | null>(null);
  const [editingModuleTitle, setEditingModuleTitle] = useState("");

  const [addingLessonModuleId, setAddingLessonModuleId] = useState<
    string | null
  >(null);
  const [editingLesson, setEditingLesson] = useState<LmsLesson | null>(null);
  const [fetchingTitle, setFetchingTitle] = useState(false);
  const [lessonForm, setLessonForm] = useState({
    title: "",
    type: "youtube" as "youtube",
    content_url: "",
    content_text: "",
    description: "",
    duration_seconds: "",
    is_free_preview: false,
  });

  const [allQuizzes, setAllQuizzes] = useState<LmsQuiz[]>([]);
  const [quizPanel, setQuizPanel] = useState<{
    moduleId: string;
    mode: "list" | "create" | "questions" | "assign";
  } | null>(null);
  const [quizForm, setQuizForm] = useState<QuizFormState>({
    title: "",
    description: "",
    pass_score_percent: "60",
    time_limit_mins: "",
    max_attempts: "3",
    show_correct_answers: true,
  });
  const [editingQuizId, setEditingQuizId] = useState<string | null>(null);
  const [activeQuizForQuestions, setActiveQuizForQuestions] =
    useState<LmsQuiz | null>(null);
  const [draftQuestions, setDraftQuestions] = useState<DraftQuestion[]>([]);
  const [savingQuestions, setSavingQuestions] = useState(false);
  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    confirmLabel?: string;
    onConfirm: () => Promise<void> | void;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const loadCourse = useCallback(async () => {
    try {
      const [res, qRes] = await Promise.all([
        fetch(`/api/lms/courses/${encodeURIComponent(id)}`),
        fetch(`/api/lms/admin/quizzes?course_id=all`),
      ]);
      if (res.ok) {
        const data = await res.json();
        setCourse(data.course);
        setModules(data.modules ?? []);
        setQuizzes(data.quizzes ?? []);
      }
      if (qRes.ok) {
        const qData = await qRes.json();
        setAllQuizzes(qData.quizzes ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadCourse();
  }, [loadCourse]);

  const fetchYoutubeTitle = async (url: string, force = false) => {
    const videoId = extractYouTubeId(url);
    if (!videoId) return;
    setFetchingTitle(true);
    try {
      const res = await fetch(
        `/api/lms/youtube-meta?url=${encodeURIComponent(url)}`,
      );
      if (!res.ok) return;
      const data = (await res.json()) as { title?: string };
      if (data.title) {
        setLessonForm((p) => ({
          ...p,
          title: force || !p.title.trim() ? data.title! : p.title,
        }));
        if (force) toast.success("Title fetched from YouTube");
      }
    } catch {
      // ignore transient network errors during auto-fill
    } finally {
      setFetchingTitle(false);
    }
  };

  const handleLessonUrlChange = (url: string) => {
    const isYoutube = Boolean(extractYouTubeId(url));
    setLessonForm((p) => ({
      ...p,
      content_url: url,
      type: isYoutube ? "youtube" : p.type,
    }));
    if (isYoutube) {
      void fetchYoutubeTitle(url, false);
    }
  };

  const handleAddModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!course || !newModuleTitle.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/lms/admin/curriculum", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_module",
          courseId: course.id,
          title: newModuleTitle.trim(),
          orderIndex: modules.length,
        }),
      });
      if (res.ok) {
        toast.success("Module added");
        setNewModuleTitle("");
        setShowAddModule(false);
        await loadCourse();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleReorderModule = async (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= modules.length) return;
    const a = modules[idx];
    const b = modules[targetIdx];
    await Promise.all([
      fetch("/api/lms/admin/curriculum", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_module",
          id: a.id,
          orderIndex: targetIdx,
        }),
      }),
      fetch("/api/lms/admin/curriculum", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_module",
          id: b.id,
          orderIndex: idx,
        }),
      }),
    ]);
    await loadCourse();
  };

  const handleReorderLesson = async (
    mod: LmsModule,
    idx: number,
    dir: -1 | 1,
  ) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= mod.lessons.length) return;
    const a = mod.lessons[idx];
    const b = mod.lessons[targetIdx];
    await Promise.all([
      fetch("/api/lms/admin/curriculum", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_lesson",
          id: a.id,
          orderIndex: targetIdx,
        }),
      }),
      fetch("/api/lms/admin/curriculum", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_lesson",
          id: b.id,
          orderIndex: idx,
        }),
      }),
    ]);
    await loadCourse();
  };

  const handleRenameModule = async (moduleId: string) => {
    if (!editingModuleTitle.trim()) return;
    const res = await fetch("/api/lms/admin/curriculum", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_module",
        id: moduleId,
        title: editingModuleTitle.trim(),
      }),
    });
    if (res.ok) {
      toast.success("Module renamed");
      setEditingModuleId(null);
      await loadCourse();
    }
  };

  const handleDeleteModule = (moduleId: string) => {
    if (!course) return;
    setConfirmModal({
      title: "Delete Module",
      message:
        "Delete this module and all its lessons? Quizzes will remain in your library.",
      confirmLabel: "Delete Module",
      onConfirm: async () => {
        await fetch(
          `/api/lms/admin/curriculum?kind=module&id=${moduleId}&courseId=${course.id}`,
          { method: "DELETE" },
        );
        toast.success("Module deleted");
        await loadCourse();
      },
    });
  };

  const openAddLesson = (moduleId: string) => {
    setEditingLesson(null);
    setAddingLessonModuleId(moduleId);
    setLessonForm({
      title: "",
      type: "youtube",
      content_url: "",
      content_text: "",
      description: "",
      duration_seconds: "",
      is_free_preview: false,
    });
  };

  const openEditLesson = (lesson: LmsLesson) => {
    setAddingLessonModuleId(lesson.module_id);
    setEditingLesson(lesson);
    setLessonForm({
      title: lesson.title,
      type: lesson.type,
      content_url: lesson.content_url ?? "",
      content_text: lesson.content_text ?? "",
      description: lesson.description ?? "",
      duration_seconds: String(lesson.duration_seconds || ""),
      is_free_preview: Boolean(lesson.is_free_preview),
    });
  };

  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!course || !addingLessonModuleId || !lessonForm.title.trim()) return;
    setSaving(true);
    try {
      const mod = modules.find((m) => m.id === addingLessonModuleId);
      const res = await fetch("/api/lms/admin/curriculum", {
        method: editingLesson ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: editingLesson ? "update_lesson" : "create_lesson",
          id: editingLesson?.id,
          courseId: course.id,
          moduleId: addingLessonModuleId,
          title: lessonForm.title.trim(),
          type: lessonForm.type,
          contentUrl: lessonForm.content_url || null,
          contentText: lessonForm.content_text || null,
          description: lessonForm.description || null,
          durationSeconds: Number(lessonForm.duration_seconds || 0),
          isFreePreview: lessonForm.is_free_preview,
          orderIndex: editingLesson
            ? editingLesson.order_index
            : (mod?.lessons.length ?? 0),
        }),
      });
      if (res.ok) {
        toast.success(editingLesson ? "Lesson updated!" : "Lesson added!");
        setAddingLessonModuleId(null);
        setEditingLesson(null);
        await loadCourse();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLesson = (lessonId: string) => {
    if (!course) return;
    setConfirmModal({
      title: "Delete Lesson",
      message:
        "Are you sure you want to delete this lesson? This action cannot be undone.",
      confirmLabel: "Delete Lesson",
      onConfirm: async () => {
        await fetch(
          `/api/lms/admin/curriculum?kind=lesson&id=${lessonId}&courseId=${course.id}`,
          { method: "DELETE" },
        );
        toast.success("Lesson deleted");
        await loadCourse();
      },
    });
  };

  const openQuizPanel = (moduleId: string) => {
    if (quizPanel?.moduleId === moduleId) {
      setQuizPanel(null);
      setActiveQuizForQuestions(null);
      setDraftQuestions([]);
      return;
    }
    setQuizPanel({ moduleId, mode: "list" });
    setEditingQuizId(null);
    setActiveQuizForQuestions(null);
    setDraftQuestions([]);
  };

  const handleSaveQuizForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!course || !quizPanel || !quizForm.title.trim()) return;
    setSaving(true);
    try {
      const mod = modules.find((m) => m.id === quizPanel.moduleId);
      const modQuizzes = quizzes.filter(
        (q) => q.module_id === quizPanel.moduleId,
      );
      const payload = {
        course_id: course.id,
        module_id: quizPanel.moduleId,
        title: quizForm.title.trim(),
        description: quizForm.description.trim() || null,
        pass_score_percent:
          Number.parseInt(quizForm.pass_score_percent, 10) || 60,
        time_limit_mins: quizForm.time_limit_mins
          ? Number.parseInt(quizForm.time_limit_mins, 10)
          : null,
        max_attempts: Number.parseInt(quizForm.max_attempts, 10) || 3,
        show_correct_answers: quizForm.show_correct_answers,
      };

      if (editingQuizId) {
        const res = await fetch("/api/lms/admin/quizzes", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: editingQuizId, ...payload }),
        });
        if (res.ok) {
          toast.success("Quiz settings updated");
          setEditingQuizId(null);
          setQuizPanel((p) => (p ? { ...p, mode: "list" } : null));
          await loadCourse();
        }
      } else {
        const res = await fetch("/api/lms/admin/quizzes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...payload,
            order_index: (mod?.lessons.length ?? 0) + modQuizzes.length,
          }),
        });
        const data = await res.json();
        if (res.ok && data.quiz) {
          toast.success("Quiz created");
          setActiveQuizForQuestions(data.quiz);
          setDraftQuestions([]);
          setQuizPanel((p) => (p ? { ...p, mode: "questions" } : null));
          await loadCourse();
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const handleOpenQuestionsEditor = async (moduleId: string, quiz: LmsQuiz) => {
    setQuizPanel({ moduleId, mode: "questions" });
    setActiveQuizForQuestions(quiz);
    const res = await fetch(`/api/lms/admin/quizzes?id=${quiz.id}`);
    if (res.ok) {
      const data = (await res.json()) as {
        quiz?: { questions?: LmsQuizQuestion[] };
      };
      setDraftQuestions((data.quiz?.questions ?? []).map(toDraftQuestion));
    }
  };

  const handleEditQuizSettings = (moduleId: string, quiz: LmsQuiz) => {
    setQuizPanel({ moduleId, mode: "create" });
    setEditingQuizId(quiz.id);
    setQuizForm({
      title: quiz.title,
      description: quiz.description ?? "",
      pass_score_percent: String(quiz.pass_score_percent ?? 60),
      time_limit_mins: quiz.time_limit_mins ? String(quiz.time_limit_mins) : "",
      max_attempts: String(quiz.max_attempts ?? 3),
      show_correct_answers: quiz.show_correct_answers !== false,
    });
  };

  const handleRemoveQuizFromModule = (quizId: string) => {
    setConfirmModal({
      title: "Remove Quiz from Module",
      message:
        "Remove this quiz from the module? It will remain safely in your course quiz library.",
      confirmLabel: "Remove Quiz",
      onConfirm: async () => {
        const res = await fetch("/api/lms/admin/quizzes", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: quizId, module_id: null, order_index: 0 }),
        });
        if (res.ok) {
          toast.success("Quiz removed from module");
          await loadCourse();
        }
      },
    });
  };

  const handleAssignQuizToModule = async (
    quizId: string,
    targetModuleId: string,
  ) => {
    if (!course) return;
    const target = allQuizzes.find((q) => q.id === quizId);
    if (!target) return;
    const isOtherCourse = String(target.course_id) !== String(course.id);
    const mod = modules.find((m) => m.id === targetModuleId);
    const modQuizzes = quizzes.filter((q) => q.module_id === targetModuleId);
    const nextOrder = (mod?.lessons.length ?? 0) + modQuizzes.length;

    const res = isOtherCourse
      ? await fetch("/api/lms/admin/quizzes/duplicate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            quiz_id: quizId,
            target_course_id: course.id,
            target_module_id: targetModuleId,
          }),
        })
      : await fetch("/api/lms/admin/quizzes", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: quizId,
            module_id: targetModuleId,
            order_index: nextOrder,
          }),
        });

    if (res.ok) {
      toast.success(
        isOtherCourse ? "Quiz cloned into module" : "Quiz moved to module",
      );
      setQuizPanel((p) => (p ? { ...p, mode: "list" } : null));
      await loadCourse();
    }
  };

  const handleReorderModuleItem = async (
    mod: LmsModule,
    modQuizzes: LmsQuiz[],
    idx: number,
    dir: -1 | 1,
  ) => {
    const items = [
      ...mod.lessons.map((l) => ({
        kind: "lesson" as const,
        id: l.id,
        order_index: l.order_index,
      })),
      ...modQuizzes.map((q) => ({
        kind: "quiz" as const,
        id: q.id,
        order_index: q.order_index,
      })),
    ].sort((a, b) => {
      if (a.order_index === b.order_index) return a.kind === "lesson" ? -1 : 1;
      return a.order_index - b.order_index;
    });

    const target = idx + dir;
    if (target < 0 || target >= items.length) return;
    [items[idx], items[target]] = [items[target]!, items[idx]!];

    await Promise.all(
      items.map((item, orderIdx) =>
        item.kind === "lesson"
          ? fetch("/api/lms/admin/curriculum", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "update_lesson",
                id: item.id,
                orderIndex: orderIdx,
              }),
            })
          : fetch("/api/lms/admin/quizzes", {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id: item.id, order_index: orderIdx }),
            }),
      ),
    );
    await loadCourse();
  };

  const handleSaveQuestions = async () => {
    if (!activeQuizForQuestions) return;
    setSavingQuestions(true);
    try {
      const res = await fetch("/api/lms/admin/quizzes/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quiz_id: activeQuizForQuestions.id,
          questions: draftQuestions,
        }),
      });
      if (res.ok) {
        toast.success("Quiz questions saved!");
        setQuizPanel((p) => (p ? { ...p, mode: "list" } : null));
        setActiveQuizForQuestions(null);
        setDraftQuestions([]);
        await loadCourse();
      } else {
        toast.error("Failed to save questions.");
      }
    } finally {
      setSavingQuestions(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-[#6B7280]">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#FF9F1C]" /> Loading
        Course Builder...
      </div>
    );
  }

  if (!course) {
    return (
      <div className="lms-card p-10 text-center text-sm text-[#6B7280]">
        Course not found.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header matching Edulms Builder */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/lms-admin/courses"
            className="mb-1 inline-flex items-center gap-1.5 text-xs text-[#6B7280] hover:text-[#1A1B4B]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> All Courses
          </Link>
          <h1 className="text-[22px] font-extrabold text-[#111827]">
            {course.title}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[#6B7280]">
              {course.total_lessons} lessons
            </span>
            <span className="text-[#6B7280]">{modules.length} modules</span>
            <span className="rounded-full bg-[#EEF2FF] px-2.5 py-0.5 font-semibold text-[#4F46E5]">
              {quizzes.length} quizzes
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href={`/lms-admin/courses/${course.id}/quizzes`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#374151]"
          >
            <ClipboardCheck className="h-4 w-4" /> Quiz Library
          </Link>
          <Link
            href={`/lms-admin/courses/${course.id}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#374151]"
          >
            <Settings className="h-4 w-4" /> Settings
          </Link>
          <Link
            href={`/courses/${course.slug}`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF9F1C] px-3.5 py-2 text-xs font-bold text-[#1A1B4B]"
          >
            <Eye className="h-4 w-4" /> Preview
          </Link>
        </div>
      </div>

      {/* 2-Column Builder Grid + Guide Sidebar */}
      <div
        className="courses-edit-grid grid items-start gap-5"
        style={{ gridTemplateColumns: "1fr 280px" }}
      >
        <div className="space-y-4">
          {modules.map((mod, mIdx) => {
            const modQuizzes = quizzes.filter((q) => q.module_id === mod.id);
            return (
              <div key={mod.id} className="lms-card space-y-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {editingModuleId === mod.id ? (
                    <div className="flex flex-1 items-center gap-2">
                      <input
                        value={editingModuleTitle}
                        onChange={(e) => setEditingModuleTitle(e.target.value)}
                        className="flex-1 rounded border border-[#D1D5DB] px-2.5 py-1 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => handleRenameModule(mod.id)}
                        className="rounded bg-[#16A34A] p-1 text-white"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingModuleId(null)}
                        className="rounded bg-[#E5E7EB] p-1"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#FF9F1C]">
                        MODULE {mIdx + 1}
                      </span>
                      <span className="text-sm font-bold text-[#111827]">
                        {mod.title}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 text-[#6B7280]">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingModuleId(mod.id);
                        setEditingModuleTitle(mod.title);
                      }}
                      className="p-1 hover:text-[#1A1B4B]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReorderModule(mIdx, -1)}
                      disabled={mIdx === 0}
                      className="p-1 disabled:opacity-30"
                    >
                      <ChevronUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReorderModule(mIdx, 1)}
                      disabled={mIdx === modules.length - 1}
                      className="p-1 disabled:opacity-30"
                    >
                      <ChevronDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteModule(mod.id)}
                      className="p-1 text-[#EF4444]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Unified Lessons & Quizzes inside module (sorted by order_index) */}
                <div className="space-y-2">
                  {(() => {
                    const combinedItems = [
                      ...mod.lessons.map((l) => ({
                        kind: "lesson" as const,
                        order_index: l.order_index,
                        lesson: l,
                      })),
                      ...modQuizzes.map((q) => ({
                        kind: "quiz" as const,
                        order_index: q.order_index,
                        quiz: q,
                      })),
                    ].sort((a, b) => {
                      if (a.order_index === b.order_index)
                        return a.kind === "lesson" ? -1 : 1;
                      return a.order_index - b.order_index;
                    });

                    return combinedItems.map((item, idx) => {
                      if (item.kind === "lesson") {
                        const lesson = item.lesson;
                        return (
                          <div
                            key={`lesson-${lesson.id}`}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] border-l-4 border-l-[#3B82F6] bg-[#FAFAFA] px-3.5 py-2.5 text-sm"
                          >
                            <div className="flex items-center gap-2.5">
                              {lesson.type === "youtube" ? (
                                <PlayCircle className="h-4 w-4 text-[#2563EB]" />
                              ) : lesson.type === "gdrive" ? (
                                <Link2 className="h-4 w-4 text-[#2563EB]" />
                              ) : (
                                <FileText className="h-4 w-4 text-[#059669]" />
                              )}
                              <span className="font-semibold text-[#1A1B4B]">
                                {lesson.title}
                              </span>
                              {lesson.is_free_preview && (
                                <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-bold text-[#16A34A]">
                                  Free Preview
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 text-[#6B7280]">
                              <button
                                type="button"
                                onClick={() =>
                                  handleReorderModuleItem(
                                    mod,
                                    modQuizzes,
                                    idx,
                                    -1,
                                  )
                                }
                                disabled={idx === 0}
                                className="p-1 disabled:opacity-30"
                              >
                                <ChevronUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleReorderModuleItem(
                                    mod,
                                    modQuizzes,
                                    idx,
                                    1,
                                  )
                                }
                                disabled={idx === combinedItems.length - 1}
                                className="p-1 disabled:opacity-30"
                              >
                                <ChevronDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditLesson(lesson)}
                                className="p-1 hover:text-[#1A1B4B]"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteLesson(lesson.id)}
                                className="p-1 text-[#EF4444]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      }

                      const q = item.quiz;
                      return (
                        <div
                          key={`quiz-${q.id}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#C7D2FE] bg-[#EEF2FF]/60 px-3.5 py-2.5 text-sm"
                        >
                          <div className="flex items-center gap-2">
                            <ClipboardCheck className="h-4 w-4 text-[#4F46E5]" />
                            <div>
                              <div className="font-semibold text-[#1A1B4B]">
                                {q.title}
                              </div>
                              <div className="text-[11px] text-[#6B7280]">
                                {(q.type || "mcq").toUpperCase()} · Pass{" "}
                                {q.pass_score_percent}%
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 text-[#6B7280]">
                            <button
                              type="button"
                              onClick={() =>
                                handleReorderModuleItem(
                                  mod,
                                  modQuizzes,
                                  idx,
                                  -1,
                                )
                              }
                              disabled={idx === 0}
                              className="p-1 disabled:opacity-30"
                            >
                              <ChevronUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleReorderModuleItem(mod, modQuizzes, idx, 1)
                              }
                              disabled={idx === combinedItems.length - 1}
                              className="p-1 disabled:opacity-30"
                            >
                              <ChevronDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenQuestionsEditor(mod.id, q)
                              }
                              className="rounded bg-[#1A1B4B] px-2.5 py-1 text-xs font-semibold text-white"
                            >
                              Questions
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditQuizSettings(mod.id, q)}
                              className="p-1 text-[#6B7280] hover:text-[#1A1B4B]"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveQuizFromModule(q.id)}
                              className="p-1 text-[#EF4444]"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>

                {/* Dashed Add Lesson & Manage Quizzes buttons */}
                <div className="grid gap-2 pt-1 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => openAddLesson(mod.id)}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#D1D5DB] py-2 text-xs font-semibold text-[#6B7280] hover:border-[#FF9F1C] hover:text-[#1A1B4B]"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Lesson
                  </button>
                  <button
                    type="button"
                    onClick={() => openQuizPanel(mod.id)}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border border-dashed py-2 text-xs font-semibold ${
                      quizPanel?.moduleId === mod.id
                        ? "border-[#4F46E5] bg-[#EEF2FF]/70 text-[#4F46E5]"
                        : "border-[#C7D2FE] text-[#4F46E5] hover:bg-[#EEF2FF]/50"
                    }`}
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    {quizPanel?.moduleId === mod.id
                      ? "Close Quiz Panel"
                      : "Manage Quizzes"}
                  </button>
                </div>

                {quizPanel?.moduleId === mod.id && (
                  <ModuleQuizPanel
                    courseId={course.id}
                    moduleId={mod.id}
                    mode={quizPanel.mode}
                    setMode={(m) => setQuizPanel({ moduleId: mod.id, mode: m })}
                    moduleQuizzes={modQuizzes}
                    allQuizzes={allQuizzes}
                    quizForm={quizForm}
                    setQuizForm={setQuizForm}
                    editingQuizId={editingQuizId}
                    saving={saving}
                    onSaveQuizForm={handleSaveQuizForm}
                    onEditQuizSettings={(q) =>
                      handleEditQuizSettings(mod.id, q)
                    }
                    onRemoveQuizFromModule={handleRemoveQuizFromModule}
                    onAssignQuiz={(qId) =>
                      handleAssignQuizToModule(qId, mod.id)
                    }
                    onOpenQuestions={(q) =>
                      handleOpenQuestionsEditor(mod.id, q)
                    }
                    activeQuiz={activeQuizForQuestions}
                    questions={draftQuestions}
                    setQuestions={setDraftQuestions}
                    savingQuestions={savingQuestions}
                    onSaveQuestions={handleSaveQuestions}
                  />
                )}
              </div>
            );
          })}

          {showAddModule ? (
            <form
              onSubmit={handleAddModule}
              className="lms-card flex gap-2 p-4"
            >
              <input
                autoFocus
                value={newModuleTitle}
                onChange={(e) => setNewModuleTitle(e.target.value)}
                placeholder="Module title (e.g. Session 1)..."
                className="flex-1 rounded-lg border-[1.5px] border-[#E5E7EB] px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={saving}
                className="lms-btn-gold !py-2"
              >
                Save Module
              </button>
              <button
                type="button"
                onClick={() => setShowAddModule(false)}
                className="rounded-lg border px-3 text-xs"
              >
                Cancel
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setShowAddModule(true)}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[#D1D5DB] bg-white py-3.5 text-sm font-semibold text-[#6B7280] hover:border-[#FF9F1C] hover:text-[#1A1B4B]"
            >
              <Plus className="h-4 w-4" /> Add Module
            </button>
          )}
        </div>

        {/* Builder Guide Sidebar matching Screenshot 4 */}
        <div className="lms-card space-y-3.5 p-5 text-xs text-[#6B7280]">
          <div className="text-sm font-bold text-[#1A1B4B]">
            💡 Builder Guide
          </div>
          <div>
            <div className="font-bold text-[#374151]">Lessons</div>
            <p className="mt-0.5">
              Each module can have YouTube lecture videos and quizzes.
            </p>
          </div>
          <div>
            <div className="font-bold text-[#374151]">Quizzes Per Module</div>
            <p className="mt-0.5">
              Click &ldquo;Manage Quizzes&rdquo; on any module to create quizzes
              with MCQ or subjective questions.
            </p>
          </div>
          <div>
            <div className="font-bold text-[#374151]">Quiz Library</div>
            <p className="mt-0.5">
              Use &ldquo;Quiz Library&rdquo; in the header to manage all course
              quizzes across your academy.
            </p>
          </div>
          <div>
            <div className="font-bold text-[#374151]">Question Types</div>
            <p className="mt-0.5">
              MCQ — Single correct answer (auto-graded). Subjective —
              Evaluator-graded essays/long answers.
            </p>
          </div>
          <div>
            <div className="font-bold text-[#374151]">Free Preview</div>
            <p className="mt-0.5">
              Mark lessons as &ldquo;Free Preview&rdquo; to let non-enrolled
              students view them.
            </p>
          </div>
          <div>
            <div className="font-bold text-[#374151]">Reorder</div>
            <p className="mt-0.5">
              Use ↑↓ arrows to reorder modules and lessons.
            </p>
          </div>
        </div>
      </div>

      {/* Add / Edit Lesson Modal */}
      {addingLessonModuleId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setAddingLessonModuleId(null)}
        >
          <form
            onSubmit={handleSaveLesson}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#1A1B4B]">
                {editingLesson ? "Edit Lesson" : "Add New Lesson"}
              </h3>
              <button
                type="button"
                onClick={() => setAddingLessonModuleId(null)}
              >
                <X className="h-5 w-5 text-[#9CA3AF]" />
              </button>
            </div>

            <div className="flex items-center gap-2 rounded-lg border border-[#FF9F1C]/40 bg-[#FFFBEB] px-3 py-2 text-xs font-bold text-[#1A1B4B]">
              <span>{LESSON_TYPES[0].label}</span>
            </div>

            <input
              required
              placeholder="Lesson title *"
              value={lessonForm.title}
              onChange={(e) =>
                setLessonForm((p) => ({ ...p, title: e.target.value }))
              }
              className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2.5 text-sm"
            />

            <div className="space-y-1.5">
              <div className="flex gap-2">
                <input
                  required
                  placeholder="https://www.youtube.com/watch?v=... or Shorts URL"
                  value={lessonForm.content_url}
                  onChange={(e) => handleLessonUrlChange(e.target.value)}
                  className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2.5 text-sm"
                />
                {extractYouTubeId(lessonForm.content_url) && (
                  <button
                    type="button"
                    disabled={fetchingTitle}
                    onClick={() =>
                      void fetchYoutubeTitle(lessonForm.content_url, true)
                    }
                    title="Fetch video title from YouTube"
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#FFFBEB] px-3 py-2 text-xs font-semibold text-[#1A1B4B] hover:border-[#FF9F1C] disabled:opacity-50"
                  >
                    {fetchingTitle ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5 text-[#FF9F1C]" />
                    )}
                    Auto-fill
                  </button>
                )}
              </div>
              {fetchingTitle && (
                <p className="text-xs text-[#6B7280]">
                  Fetching YouTube video title...
                </p>
              )}
            </div>

            <label className="flex items-center gap-2 text-sm text-[#374151]">
              <input
                type="checkbox"
                checked={lessonForm.is_free_preview}
                onChange={(e) =>
                  setLessonForm((p) => ({
                    ...p,
                    is_free_preview: e.target.checked,
                  }))
                }
              />
              Allow Free Preview (visible without enrollment)
            </label>

            <button
              type="submit"
              disabled={saving}
              className="lms-btn-gold w-full justify-center"
            >
              <Save className="h-4 w-4" />{" "}
              {editingLesson ? "Update Lesson" : "Save Lesson"}
            </button>
          </form>
        </div>
      )}

      {/* Styled Confirmation Modal */}
      {confirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
          onClick={() => !confirmBusy && setConfirmModal(null)}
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
                <h3 className="text-base font-extrabold text-[#1A1B4B]">
                  {confirmModal.title}
                </h3>
                <p className="text-sm leading-relaxed text-[#6B7280]">
                  {confirmModal.message}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmModal(null)}
                className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2 text-xs font-semibold text-[#4B5563] hover:bg-[#F3F4F6] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={async () => {
                  setConfirmBusy(true);
                  try {
                    await confirmModal.onConfirm();
                    setConfirmModal(null);
                  } finally {
                    setConfirmBusy(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#EF4444] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#DC2626] disabled:opacity-50"
              >
                {confirmBusy && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                {confirmModal.confirmLabel ?? "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
