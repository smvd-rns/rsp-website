"use client";

import "@/app/lms-theme.css";
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  ClipboardCheck,
  FileText,
  Loader2,
  Lock,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Send,
  Star,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { CourseReviews } from "../../_components/course-reviews";
import {
  extractYouTubeId,
  type LmsCourse,
  type LmsDiscussion,
  type LmsLesson,
  type LmsModule,
  type LmsQuiz,
  type LmsQuizQuestion,
} from "@/lib/lms-types";
import { type QuizAttemptResult, QuizPlayer, type QuizReviewItem } from "./quiz-player";

type FlatItem =
  | ({ itemType: "lesson"; moduleId: string } & LmsLesson)
  | ({ itemType: "quiz"; moduleId: string } & LmsQuiz);

const getGoogleDriveEmbedUrl = (url: string | null | undefined) => {
  if (!url) return "";
  if (url.includes("/preview")) return url;
  return url.replace(/\/view(\?.*)?$/, "/preview").replace(/\/edit(\?.*)?$/, "/preview");
};

export const CoursePlayer = ({
  slug,
  initialLessonId,
}: {
  slug: string;
  initialLessonId?: string;
}) => {
  const [course, setCourse] = useState<LmsCourse | null>(null);
  const [modules, setModules] = useState<LmsModule[]>([]);
  const [quizzes, setQuizzes] = useState<LmsQuiz[]>([]);
  const [activeLesson, setActiveLesson] = useState<LmsLesson | null>(null);
  const [activeQuiz, setActiveQuiz] = useState<LmsQuiz | null>(null);
  const [quizQuestions, setQuizQuestions] = useState<LmsQuizQuestion[]>([]);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttemptResult[]>([]);
  const [quizReview, setQuizReview] = useState<QuizReviewItem[]>([]);
  const [quizLoading, setQuizLoading] = useState(false);

  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth >= 1024) {
      setSidebarOpen(true);
    }
  }, []);
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({});
  const [activeTab, setActiveTab] = useState<"about" | "discussion">("about");
  const [discussions, setDiscussions] = useState<LmsDiscussion[]>([]);
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [passedQuizIds, setPassedQuizIds] = useState<string[]>([]);
  const [reviewOpen, setReviewOpen] = useState(false);

  // Build per-module ordered items (lessons + quizzes together) and flat playlist
  const { moduleItemsMap, flatItems } = useMemo(() => {
    const map = new Map<string, FlatItem[]>();
    const flat: FlatItem[] = [];
    const sortedModules = [...modules].sort((a, b) => a.order_index - b.order_index);

    for (const mod of sortedModules) {
      const modLessons: FlatItem[] = (mod.lessons ?? []).map((l) => ({
        ...l,
        itemType: "lesson" as const,
        moduleId: mod.id,
      }));
      const modQuizzes: FlatItem[] = quizzes
        .filter((q) => q.module_id === mod.id)
        .map((q) => ({
          ...q,
          itemType: "quiz" as const,
          moduleId: mod.id,
        }));

      const combined = [...modLessons, ...modQuizzes].sort((a, b) => {
        if (a.order_index === b.order_index) {
          return a.itemType === "lesson" ? -1 : 1;
        }
        return a.order_index - b.order_index;
      });
      map.set(mod.id, combined);
      flat.push(...combined);
    }

    // Any course-level quizzes not attached to a module go at the end
    const unattached = quizzes.filter((q) => !q.module_id);
    for (const q of unattached) {
      flat.push({ ...q, itemType: "quiz", moduleId: "" });
    }

    return { moduleItemsMap: map, flatItems: flat };
  }, [modules, quizzes]);

  const lockedIds = useMemo(() => {
    const locked = new Set<string>();
    if (!course?.is_sequential) return locked;
    let blocked = false;
    for (const item of flatItems) {
      if (blocked) {
        locked.add(item.id);
      } else {
        const done =
          item.itemType === "lesson"
            ? Boolean(item.completed)
            : passedQuizIds.includes(item.id);
        if (!done) blocked = true;
      }
    }
    return locked;
  }, [course?.is_sequential, flatItems, passedQuizIds]);

  const loadCourse = useCallback(async () => {
    try {
      const res = await fetch(`/api/lms/courses/${encodeURIComponent(slug)}`);
      if (!res.ok) return;
      const data = await res.json();
      const loadedMods: LmsModule[] = data.modules ?? [];
      setCourse(data.course);
      setModules(loadedMods);
      setQuizzes(data.quizzes ?? []);
      setPassedQuizIds(data.passed_quiz_ids ?? []);

      const initialExpanded: Record<string, boolean> = {};
      loadedMods.forEach((m) => {
        initialExpanded[m.id] = true;
      });
      setExpandedModules((prev) => (Object.keys(prev).length > 0 ? prev : initialExpanded));

      const allLessons: LmsLesson[] = loadedMods.flatMap((m) => m.lessons ?? []);
      if (allLessons.length > 0) {
        const matched = initialLessonId
          ? allLessons.find((l) => l.id === initialLessonId)
          : undefined;
        const firstIncomplete = matched ?? allLessons.find((l) => !l.completed) ?? allLessons[0];
        setActiveLesson((prev) => prev ?? firstIncomplete ?? null);
      }
    } finally {
      setLoading(false);
    }
  }, [slug, initialLessonId]);

  useEffect(() => {
    loadCourse();
  }, [loadCourse]);

  useEffect(() => {
    if (!activeLesson) return;
    fetch(`/api/lms/discussions?lessonId=${encodeURIComponent(activeLesson.id)}`)
      .then((r) => (r.ok ? r.json() : { discussions: [] }))
      .then((d) => setDiscussions(d.discussions ?? []))
      .catch(() => setDiscussions([]));
  }, [activeLesson]);

  const openLesson = (lesson: LmsLesson) => {
    setActiveQuiz(null);
    setQuizReview([]);
    setActiveLesson(lesson);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
  };

  const openQuiz = async (quiz: LmsQuiz) => {
    setActiveLesson(null);
    setActiveQuiz(quiz);
    setQuizReview([]);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
    setQuizLoading(true);
    try {
      const res = await fetch(`/api/lms/quizzes/${quiz.id}`);
      if (res.ok) {
        const data = await res.json();
        setQuizQuestions(data.questions ?? []);
        setQuizAttempts(data.attempts ?? []);
        setQuizReview(data.review ?? []);
      } else {
        setQuizQuestions([]);
        setQuizAttempts([]);
        setQuizReview([]);
        toast.error("Please sign in and enroll to take this quiz.");
      }
    } finally {
      setQuizLoading(false);
    }
  };

  const currentIndex = flatItems.findIndex((it) =>
    activeLesson
      ? it.itemType === "lesson" && it.id === activeLesson.id
      : activeQuiz
        ? it.itemType === "quiz" && it.id === activeQuiz.id
        : false
  );
  const prevItem = currentIndex > 0 ? flatItems[currentIndex - 1] : null;
  const nextItem =
    currentIndex >= 0 && currentIndex < flatItems.length - 1 ? flatItems[currentIndex + 1] : null;

  const navigateToItem = (item: FlatItem | null | undefined, bypassLock = false) => {
    if (!item) return;
    if (!bypassLock && lockedIds.has(item.id)) {
      toast.info("Complete the previous lesson or quiz first to unlock this item.");
      return;
    }
    if (item.moduleId) {
      setExpandedModules((p) => ({ ...p, [item.moduleId]: true }));
    }
    if (item.itemType === "lesson") openLesson(item);
    else void openQuiz(item);
  };

  const handleMarkComplete = async () => {
    if (!activeLesson || !course) return;
    setSaving(true);
    try {
      const res = await fetch("/api/lms/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lessonId: activeLesson.id,
          courseId: course.id,
          completed: true,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        toast.error(err.error || "Could not update progress");
        return;
      }
      const data = await res.json();
      setModules((prev) =>
        prev.map((m) => ({
          ...m,
          lessons: m.lessons.map((l) =>
            l.id === activeLesson.id ? { ...l, completed: true } : l
          ),
        }))
      );
      setActiveLesson((prev) => (prev ? { ...prev, completed: true } : null));
      toast.success(
        data.certificateIssued
          ? "Course completed! Certificate unlocked."
          : "Lesson completed!"
      );
      if (nextItem) {
        navigateToItem(nextItem, true);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitQuiz = async (
    submittedAnswers: Record<string, string | string[]>
  ): Promise<QuizAttemptResult | null> => {
    if (!activeQuiz) return null;
    setSaving(true);
    try {
      const res = await fetch(`/api/lms/quizzes/${activeQuiz.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: submittedAnswers }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to submit quiz");
        return null;
      }
      const att = data.attempt as QuizAttemptResult;
      setQuizAttempts((p) => [att, ...p]);
      setQuizReview(data.review ?? []);
      if (att.passed) {
        setPassedQuizIds((p) => (p.includes(activeQuiz.id) ? p : [...p, activeQuiz.id]));
      }
      toast.success(
        att.status === "pending_grade"
          ? "Submitted! An evaluator will grade your subjective answers."
          : `Score: ${att.score}/${att.total_marks} (${att.passed ? "Passed" : "Not Passed"})`
      );
      return att;
    } finally {
      setSaving(false);
    }
  };

  const handlePostDiscussion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLesson || !course || !comment.trim()) return;
    const res = await fetch("/api/lms/discussions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lessonId: activeLesson.id,
        courseId: course.id,
        message: comment.trim(),
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setDiscussions((prev) => [...prev, data.discussion]);
      setComment("");
    } else {
      toast.error("Please sign in to post a comment.");
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl space-y-4 px-4 py-8">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-[460px] w-full" />
      </div>
    );
  }

  if (!course) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="text-[#6B7280]">Course not found.</p>
        <Link href="/courses" className="lms-btn-gold mt-4 inline-flex">
          Back to Courses
        </Link>
      </div>
    );
  }

  const allLessons = modules.flatMap((m) => m.lessons);
  const completedCount = allLessons.filter((l) => l.completed).length;
  const percent = allLessons.length > 0 ? Math.round((completedCount / allLessons.length) * 100) : 0;
  const ytId = extractYouTubeId(activeLesson?.content_url);
  const driveUrl =
    activeLesson?.type === "gdrive" ? getGoogleDriveEmbedUrl(activeLesson.content_url) : "";

  return (
    <div className="lms-theme flex min-h-[calc(100vh-60px)] w-full flex-col bg-[#F9FAFB] lg:h-[calc(100dvh-60px)] lg:flex-row lg:overflow-hidden">
      {/* Left Collapsible Outline Sidebar (Edulms style) */}
      {sidebarOpen && (
        <aside className="flex w-full shrink-0 flex-col border-b border-[#E5E7EB] bg-white lg:h-full lg:w-[320px] lg:overflow-hidden lg:border-b-0 lg:border-r">
          <div className="border-b border-[#F3F4F6] p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <Link
                href={`/courses/${course.slug}`}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] hover:text-[#1A1B4B]"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Course Info
              </Link>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close outline"
                className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2 py-1 text-[11px] font-bold text-[#374151] lg:hidden"
              >
                <X className="h-3.5 w-3.5" /> Close
              </button>
            </div>
            <h2 className="text-base font-extrabold leading-snug text-[#1A1B4B]">
              {course.title}
            </h2>

            <div className="mt-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#6B7280]">
                <span>Your Progress</span>
                <span className="text-[#1A1B4B]">{percent}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-[#F3F4F6]">
                <div
                  className="h-full rounded-full bg-[#16A34A] transition-all"
                  style={{ width: `${percent}%` }}
                />
              </div>
            </div>

            {course.has_certificate && percent >= 100 && (
              <Link
                href={`/certificates/${course.id}`}
                className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#FFFBEB] px-3 py-2 text-xs font-bold text-[#B45309] ring-1 ring-[#FDE68A]"
              >
                <Award className="h-4 w-4" /> View Certificate
              </Link>
            )}

            <button
              type="button"
              onClick={() => setReviewOpen(true)}
              className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#1A1B4B] transition hover:bg-slate-50"
            >
              <Star className="h-3.5 w-3.5 text-amber-500" /> Rate &amp; Review Course
            </button>
          </div>

          {/* Per-Module Accordion with Lessons & Quizzes in sequence */}
          <div className="flex-1 space-y-2.5 overflow-y-auto bg-[#F3F4F6]/80 p-2.5 lg:p-3">
            {modules.map((mod, mIdx) => {
              const isExpanded = Boolean(expandedModules[mod.id]);
              const items = moduleItemsMap.get(mod.id) ?? [];
              const modDone = items.filter((it) =>
                it.itemType === "lesson" ? Boolean(it.completed) : passedQuizIds.includes(it.id)
              ).length;
              const isModComplete = items.length > 0 && modDone === items.length;
              return (
                <div
                  key={mod.id}
                  className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-white shadow-xs"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedModules((p) => ({ ...p, [mod.id]: !p[mod.id] }))
                    }
                    className={`flex w-full items-center justify-between gap-2 bg-[#F8FAFC] px-3 py-2.5 text-left transition-colors hover:bg-[#F1F5F9] lg:px-3.5 lg:py-3 ${
                      isExpanded ? "border-b border-[#E5E7EB]" : ""
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="shrink-0 rounded-md bg-[#1A1B4B] px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                        M{mIdx + 1}
                      </span>
                      <span className="truncate text-xs font-extrabold text-[#1A1B4B]">
                        {mod.title}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          isModComplete
                            ? "bg-[#DCFCE7] text-[#166534]"
                            : "bg-white text-[#6B7280] ring-1 ring-[#E5E7EB]"
                        }`}
                      >
                        {modDone}/{items.length}
                      </span>
                      {isExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5 text-[#6B7280] lg:h-4 lg:w-4" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 text-[#6B7280] lg:h-4 lg:w-4" />
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="my-1.5 ml-3.5 space-y-0.5 border-l-2 border-[#E5E7EB] pl-2 pr-2 lg:my-0 lg:ml-0 lg:space-y-0 lg:divide-y lg:divide-[#F3F4F6] lg:border-l-0 lg:p-0">
                      {items.map((item, itemIdx) => {
                        const isLocked = lockedIds.has(item.id);
                        if (item.itemType === "lesson") {
                          const isActive = activeLesson?.id === item.id;
                          return (
                            <button
                              key={`lesson-${item.id}`}
                              type="button"
                              onClick={() => {
                                if (isLocked) {
                                  toast.info(
                                    "Complete the previous lesson or quiz first to unlock this lesson."
                                  );
                                  return;
                                }
                                openLesson(item);
                              }}
                              className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors lg:gap-2.5 lg:rounded-none lg:px-4 lg:py-2.5 ${
                                isLocked
                                  ? "cursor-not-allowed text-[#9CA3AF] opacity-65"
                                  : isActive
                                    ? "bg-[#FFFBEB] font-bold text-[#1A1B4B] ring-1 ring-[#FDE68A] lg:border-l-4 lg:border-l-[#FF9F1C] lg:ring-0"
                                    : "text-[#374151] hover:bg-[#F9FAFB]"
                              }`}
                            >
                              <span className="shrink-0">
                                {isLocked ? (
                                  <Lock className="h-3.5 w-3.5 text-[#9CA3AF]" />
                                ) : item.completed ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A] lg:h-4 lg:w-4" />
                                ) : (
                                  <Circle className="h-3.5 w-3.5 text-[#D1D5DB] lg:h-4 lg:w-4" />
                                )}
                              </span>
                              <span className="min-w-0 flex-1 truncate">
                                <span className="mr-1 font-semibold text-[#9CA3AF] lg:hidden">
                                  {itemIdx + 1}.
                                </span>
                                {item.title}
                              </span>
                              <span className="shrink-0 text-[#9CA3AF]">
                                {item.type === "text" || item.type === "gdrive" ? (
                                  <FileText className="h-3 w-3 lg:h-3.5 lg:w-3.5" />
                                ) : (
                                  <Play className="h-3 w-3 lg:h-3.5 lg:w-3.5" />
                                )}
                              </span>
                            </button>
                          );
                        }

                        const isQuizActive = activeQuiz?.id === item.id;
                        const isPassed = passedQuizIds.includes(item.id);
                        return (
                          <button
                            key={`quiz-${item.id}`}
                            type="button"
                            onClick={() => {
                              if (isLocked) {
                                toast.info(
                                  "Complete the previous lessons first to unlock this quiz."
                                );
                                return;
                              }
                              void openQuiz(item);
                            }}
                            className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors lg:gap-2.5 lg:rounded-none lg:px-4 lg:py-2.5 ${
                              isLocked
                                ? "cursor-not-allowed text-[#9CA3AF] opacity-65"
                                : isQuizActive
                                  ? "bg-[#EEF2FF] font-bold text-[#1A1B4B] ring-1 ring-[#C7D2FE] lg:border-l-4 lg:border-l-[#4F46E5] lg:ring-0"
                                  : "text-[#4F46E5] hover:bg-[#EEF2FF]/60"
                            }`}
                          >
                            <span className="shrink-0">
                              {isLocked ? (
                                <Lock className="h-3.5 w-3.5 text-[#9CA3AF]" />
                              ) : isPassed ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A] lg:h-4 lg:w-4" />
                              ) : (
                                <ClipboardCheck className="h-3.5 w-3.5 text-[#4F46E5] lg:h-4 lg:w-4" />
                              )}
                            </span>
                            <span className="min-w-0 flex-1 truncate font-semibold">
                              <span className="mr-1 font-bold opacity-60 lg:hidden">
                                {itemIdx + 1}.
                              </span>
                              {item.title}
                            </span>
                            <span className="shrink-0 rounded bg-[#EEF2FF] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#4F46E5] lg:text-[10px]">
                              Quiz
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>
      )}

      {/* Main Content Area */}
      <main className="flex-1 lg:h-full lg:overflow-y-auto">
        {/* Top Bar (Outline toggle + Complete + Prev/Next) */}
        <div className="flex items-center justify-between gap-2 border-b border-[#E5E7EB] bg-white px-3 py-2.5 sm:px-6 sm:py-3">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#374151] hover:bg-[#F9FAFB] sm:px-3"
          >
            {sidebarOpen ? (
              <>
                <PanelLeftClose className="h-4 w-4" />
                <span className="hidden sm:inline">Hide Outline</span>
                <span className="sm:hidden">Hide</span>
              </>
            ) : (
              <>
                <PanelLeftOpen className="h-4 w-4" />
                <span className="hidden sm:inline">Show Outline</span>
                <span className="sm:hidden">Outline</span>
              </>
            )}
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {activeLesson && (
              <button
                type="button"
                onClick={handleMarkComplete}
                disabled={saving}
                className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors sm:px-3 ${
                  activeLesson.completed
                    ? "bg-[#DCFCE7] text-[#166534] hover:bg-[#BBF7D0]"
                    : "lms-btn-gold !py-1.5 !px-2.5 !text-xs sm:!px-3"
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span className="sm:hidden">
                  {activeLesson.completed ? "Done" : "Complete"}
                </span>
                <span className="hidden sm:inline">
                  {activeLesson.completed
                    ? nextItem
                      ? "Completed · Next →"
                      : "Completed"
                    : nextItem
                      ? "Mark Complete & Next →"
                      : "Mark Complete"}
                </span>
              </button>
            )}
            <button
              type="button"
              disabled={!prevItem}
              onClick={() => navigateToItem(prevItem)}
              aria-label="Previous"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2 py-1.5 text-xs font-semibold text-[#374151] hover:bg-[#F9FAFB] disabled:opacity-40 sm:px-3"
            >
              <ChevronLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Previous</span>
            </button>
            <button
              type="button"
              disabled={!nextItem || lockedIds.has(nextItem.id)}
              onClick={() => navigateToItem(nextItem)}
              aria-label="Next"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#1A1B4B] px-2.5 py-1.5 text-xs font-bold text-white hover:bg-[#2A2B6B] disabled:opacity-40 sm:px-3"
            >
              <span>Next</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="w-full space-y-5 p-4 sm:p-6">
          {activeQuiz ? (
            <QuizPlayer
              quiz={activeQuiz}
              questions={quizQuestions}
              attempts={quizAttempts}
              review={quizReview}
              loading={quizLoading}
              saving={saving}
              onSubmit={handleSubmitQuiz}
              canContinueNext={Boolean(nextItem && !lockedIds.has(nextItem.id))}
              onContinueNext={() => navigateToItem(nextItem)}
            />
          ) : activeLesson ? (
            <>
              <div className="lms-card overflow-hidden">
                {ytId ? (
                  <div className="aspect-video w-full bg-black">
                    <iframe
                      src={`https://www.youtube-nocookie.com/embed/${ytId}?rel=0`}
                      className="h-full w-full"
                      allowFullScreen
                      title={activeLesson.title}
                    />
                  </div>
                ) : driveUrl ? (
                  <div className="aspect-video w-full bg-[#111827]">
                    <iframe
                      src={driveUrl}
                      className="h-full w-full"
                      allowFullScreen
                      title={activeLesson.title}
                    />
                  </div>
                ) : activeLesson.content_url ? (
                  <div className="border-b border-[#F3F4F6] p-6">
                    <a
                      href={activeLesson.content_url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-[#4F46E5] underline"
                    >
                      Open Lesson Material
                    </a>
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
                  <h1 className="text-base font-extrabold leading-snug text-[#1A1B4B] sm:text-xl">
                    {activeLesson.title}
                  </h1>
                  <div className="hidden lg:block">
                    <button
                      type="button"
                      onClick={handleMarkComplete}
                      disabled={saving}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                        activeLesson.completed
                          ? "bg-[#DCFCE7] text-[#166534] hover:bg-[#BBF7D0]"
                          : "lms-btn-gold"
                      }`}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {activeLesson.completed
                        ? nextItem
                          ? "Completed · Next →"
                          : "Completed"
                        : nextItem
                          ? "Mark Complete & Next →"
                          : "Mark Complete"}
                    </button>
                  </div>
                </div>
              </div>

              {/* About / Lesson Q&A Tabs (Edulms style) */}
              <div className="lms-card overflow-hidden">
                <div className="flex border-b border-[#F3F4F6] px-4">
                  <button
                    type="button"
                    onClick={() => setActiveTab("about")}
                    className={`border-b-2 px-4 py-3 text-xs font-bold ${
                      activeTab === "about"
                        ? "border-[#FF9F1C] text-[#1A1B4B]"
                        : "border-transparent text-[#6B7280]"
                    }`}
                  >
                    About This Lesson
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("discussion")}
                    className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-3 text-xs font-bold ${
                      activeTab === "discussion"
                        ? "border-[#FF9F1C] text-[#1A1B4B]"
                        : "border-transparent text-[#6B7280]"
                    }`}
                  >
                    <MessageSquare className="h-3.5 w-3.5" /> Lesson Q&amp;A ({discussions.length})
                  </button>
                </div>

                {activeTab === "about" ? (
                  <div className="space-y-2 p-5 text-sm text-[#374151]">
                    {activeLesson.content_text ? (
                      <div className="whitespace-pre-line">{activeLesson.content_text}</div>
                    ) : null}
                    {activeLesson.description ? (
                      <p className="text-[#6B7280]">{activeLesson.description}</p>
                    ) : null}
                    {!activeLesson.content_text && !activeLesson.description && (
                      <p className="text-xs text-[#9CA3AF]">
                        No additional notes for this lesson. Use the Q&amp;A tab to ask a question.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4 p-5">
                    <form onSubmit={handlePostDiscussion} className="flex gap-2">
                      <textarea
                        rows={2}
                        placeholder="Ask a question or share a reflection..."
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        className="flex-1 rounded-lg border border-[#E5E7EB] p-2.5 text-sm"
                      />
                      <button type="submit" className="lms-btn-gold self-end" aria-label="Send">
                        <Send className="h-4 w-4" />
                      </button>
                    </form>
                    <div className="space-y-2">
                      {discussions.map((d) => (
                        <div
                          key={d.id}
                          className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-3 text-sm"
                        >
                          <div className="font-bold text-[#1A1B4B]">{d.user_name}</div>
                          <p className="mt-1 text-[#4B5563]">{d.message}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="lms-card p-10 text-center text-sm text-[#6B7280]">
              Select a lesson or quiz from the outline to begin.
            </div>
          )}
        </div>
      </main>

      <Dialog open={reviewOpen} onOpenChange={setReviewOpen}>
        <DialogContent className="max-h-[85vh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-[#1A1B4B]">{course.title}</DialogTitle>
          </DialogHeader>
          <CourseReviews slug={slug} isEnrolled={true} />
        </DialogContent>
      </Dialog>
    </div>
  );
};
