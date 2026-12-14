"use client";

import {
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  Shield,
  Tag,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { LmsRole } from "@/lib/lms-auth";
import type { LmsCourse, LmsModule, LmsQuiz } from "@/lib/lms-types";

interface EnrollmentReportRow {
  id: string;
  student_name: string;
  student_email: string;
  course_title: string;
  percent_complete: number;
}

interface AdminStats {
  total_courses: number;
  published_courses: number;
  active_enrollments: number;
  total_revenue: string;
  pending_grading: number;
}

interface PendingAttempt {
  id: string;
  student_name: string;
  student_email: string;
  quiz_title: string;
  course_title: string;
  answers: Record<string, string>;
  total_marks: number;
}

interface CouponRow {
  id: string;
  code: string;
  type: string;
  discount_value: string;
  uses_count: number;
  max_uses: number | null;
  is_active: boolean;
}

interface RoleUserRow {
  id: number;
  name: string;
  email: string;
  platform_role: number;
  lms_role: LmsRole;
}

export const LmsAdminPanel = () => {
  const [meRole, setMeRole] = useState<LmsRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState<LmsCourse[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string>("");
  const [modules, setModules] = useState<LmsModule[]>([]);
  const [quizzes, setQuizzes] = useState<LmsQuiz[]>([]);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [enrollments, setEnrollments] = useState<EnrollmentReportRow[]>([]);
  const [attempts, setAttempts] = useState<PendingAttempt[]>([]);
  const [coupons, setCoupons] = useState<CouponRow[]>([]);
  const [roleUsers, setRoleUsers] = useState<RoleUserRow[]>([]);
  const [userSearch, setUserSearch] = useState("");

  // New Course Form
  const [newTitle, setNewTitle] = useState("");
  const [newPrice, setNewPrice] = useState("0");
  const [newDesc, setNewDesc] = useState("");
  const [newHasCert, setNewHasCert] = useState(true);

  // Module / Lesson / Quiz Forms
  const [modTitle, setModTitle] = useState("");
  const [lessonModId, setLessonModId] = useState("");
  const [lessonTitle, setLessonTitle] = useState("");
  const [lessonType, setLessonType] = useState<"youtube" | "text" | "gdrive">("youtube");
  const [lessonUrl, setLessonUrl] = useState("");
  const [lessonText, setLessonText] = useState("");
  const [quizTitle, setQuizTitle] = useState("");
  const [quizType, setQuizType] = useState<"mcq" | "subjective" | "mixed">("mcq");
  const [questionQuizId, setQuestionQuizId] = useState("");
  const [questionText, setQuestionText] = useState("");
  const [questionOptions, setQuestionOptions] = useState("Option A, Option B, Option C, Option D");
  const [questionAnswer, setQuestionAnswer] = useState("Option A");

  // Coupon Form
  const [couponCode, setCouponCode] = useState("");
  const [couponType, setCouponType] = useState<"percent" | "fixed" | "free">("percent");
  const [couponVal, setCouponVal] = useState("50");

  // Grading state
  const [gradeScore, setGradeScore] = useState<Record<string, string>>({});
  const [gradeFeedback, setGradeFeedback] = useState<Record<string, string>>({});

  const loadAll = useCallback(async () => {
    try {
      const meRes = await fetch("/api/lms/me");
      const meData = await meRes.json();
      const role: LmsRole | null = meData.user?.lmsRole ?? null;
      setMeRole(role);

      if (!role || role === "student") return;

      const coursesRes = await fetch("/api/lms/courses?all=1");
      if (coursesRes.ok) {
        const cData = await coursesRes.json();
        setCourses(cData.courses ?? []);
        if (cData.courses?.length > 0) {
          setSelectedSlug((prev) => prev || cData.courses[0].slug);
        }
      }

      const gradingRes = await fetch("/api/lms/admin/grading");
      if (gradingRes.ok) {
        const gData = await gradingRes.json();
        setAttempts(gData.attempts ?? []);
      }

      if (role === "admin") {
        const [repRes, coupRes, roleRes] = await Promise.all([
          fetch("/api/lms/admin/reports"),
          fetch("/api/lms/admin/coupons"),
          fetch("/api/lms/admin/roles"),
        ]);
        if (repRes.ok) {
          const rData = await repRes.json();
          setStats(rData.stats);
          setEnrollments(rData.recentEnrollments ?? []);
        }
        if (coupRes.ok) {
          const coData = await coupRes.json();
          setCoupons(coData.coupons ?? []);
        }
        if (roleRes.ok) {
          const uData = await roleRes.json();
          setRoleUsers(uData.users ?? []);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const loadSelectedCourse = useCallback(async (slug: string) => {
    if (!slug) return;
    const res = await fetch(`/api/lms/courses/${encodeURIComponent(slug)}`);
    if (res.ok) {
      const data = await res.json();
      setModules(data.modules ?? []);
      setQuizzes(data.quizzes ?? []);
      if (data.modules?.[0]?.id) setLessonModId(data.modules[0].id);
      if (data.quizzes?.[0]?.id) setQuestionQuizId(data.quizzes[0].id);
    }
  }, []);

  useEffect(() => {
    if (selectedSlug) loadSelectedCourse(selectedSlug);
  }, [selectedSlug, loadSelectedCourse]);

  const selectedCourse = courses.find((c) => c.slug === selectedSlug) ?? null;

  const handleCreateCourse = async () => {
    if (!newTitle.trim()) return;
    const res = await fetch("/api/lms/courses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newTitle,
        price: Number(newPrice || 0),
        short_description: newDesc,
        has_certificate: newHasCert,
        status: "published",
      }),
    });
    if (res.ok) {
      const data = await res.json();
      toast.success("Course created!");
      setNewTitle("");
      setNewDesc("");
      setSelectedSlug(data.course.slug);
      await loadAll();
    } else {
      toast.error("Failed to create course");
    }
  };

  const handleToggleStatus = async (course: LmsCourse) => {
    const nextStatus = course.status === "published" ? "draft" : "published";
    const res = await fetch(`/api/lms/courses/${course.slug}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      toast.success(`Course marked as ${nextStatus}`);
      await loadAll();
    }
  };

  const handleAddModule = async () => {
    if (!selectedCourse || !modTitle.trim()) return;
    const res = await fetch("/api/lms/admin/curriculum", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_module",
        courseId: selectedCourse.id,
        title: modTitle,
        orderIndex: modules.length,
      }),
    });
    if (res.ok) {
      toast.success("Module added");
      setModTitle("");
      await loadSelectedCourse(selectedCourse.slug);
    }
  };

  const handleAddLesson = async () => {
    if (!selectedCourse || !lessonModId || !lessonTitle.trim()) return;
    const res = await fetch("/api/lms/admin/curriculum", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_lesson",
        courseId: selectedCourse.id,
        moduleId: lessonModId,
        title: lessonTitle,
        type: lessonType,
        contentUrl: lessonUrl,
        contentText: lessonText,
      }),
    });
    if (res.ok) {
      toast.success("Lesson added");
      setLessonTitle("");
      setLessonUrl("");
      setLessonText("");
      await loadSelectedCourse(selectedCourse.slug);
    }
  };

  const handleAddQuiz = async () => {
    if (!selectedCourse || !quizTitle.trim()) return;
    const res = await fetch("/api/lms/admin/curriculum", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_quiz",
        courseId: selectedCourse.id,
        title: quizTitle,
        type: quizType,
      }),
    });
    if (res.ok) {
      toast.success("Quiz added");
      setQuizTitle("");
      await loadSelectedCourse(selectedCourse.slug);
    }
  };

  const handleAddQuestion = async () => {
    if (!questionQuizId || !questionText.trim()) return;
    const opts = questionOptions
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await fetch("/api/lms/admin/curriculum", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_question",
        quizId: questionQuizId,
        questionText,
        type: "mcq",
        options: opts,
        correctAnswer: questionAnswer,
        marks: 1,
      }),
    });
    if (res.ok) {
      toast.success("Question added");
      setQuestionText("");
    }
  };

  const handleGrade = async (att: PendingAttempt, passed: boolean) => {
    const res = await fetch("/api/lms/admin/grading", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        attemptId: att.id,
        score: Number(gradeScore[att.id] ?? 0),
        passed,
        feedback: gradeFeedback[att.id] ?? "",
      }),
    });
    if (res.ok) {
      toast.success("Attempt graded");
      setAttempts((prev) => prev.filter((a) => a.id !== att.id));
    }
  };

  const handleCreateCoupon = async () => {
    if (!couponCode.trim()) return;
    const res = await fetch("/api/lms/admin/coupons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: couponCode,
        type: couponType,
        discountValue: Number(couponVal || 0),
      }),
    });
    if (res.ok) {
      toast.success("Coupon created");
      setCouponCode("");
      await loadAll();
    } else {
      const err = await res.json();
      toast.error(err.error || "Failed to create coupon");
    }
  };

  const handleSearchUsers = async () => {
    const res = await fetch(`/api/lms/admin/roles?q=${encodeURIComponent(userSearch)}`);
    if (res.ok) {
      const data = await res.json();
      setRoleUsers(data.users ?? []);
    }
  };

  const handleRoleChange = async (userId: number, lmsRole: LmsRole) => {
    const res = await fetch("/api/lms/admin/roles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, lmsRole }),
    });
    if (res.ok) {
      toast.success("Role updated");
      setRoleUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, lms_role: lmsRole } : u)));
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-8">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (!meRole || meRole === "student") {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <Shield className="mx-auto mb-3 h-10 w-10 text-destructive" />
        <h1 className="text-2xl font-bold text-foreground">Access Restricted</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Only LMS Admins, Course Builders, or Evaluators can access this panel.
        </p>
        <Button asChild className="mt-4">
          <Link href="/courses">Back to Courses</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">LMS Administration</h1>
          <p className="text-sm text-muted-foreground">
            Signed in as <Badge variant="secondary">{meRole}</Badge>
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/courses">View Public Catalog</Link>
        </Button>
      </div>

      <Tabs defaultValue={meRole === "evaluator" ? "grading" : "courses"}>
        <TabsList className="flex-wrap">
          {meRole === "admin" && (
            <TabsTrigger value="reports">
              <BarChart3 className="mr-1.5 h-4 w-4" />
              Reports
            </TabsTrigger>
          )}
          {(meRole === "admin" || meRole === "course_builder") && (
            <TabsTrigger value="courses">
              <BookOpen className="mr-1.5 h-4 w-4" />
              Courses &amp; Builder
            </TabsTrigger>
          )}
          <TabsTrigger value="grading">
            <ClipboardCheck className="mr-1.5 h-4 w-4" />
            Grading ({attempts.length})
          </TabsTrigger>
          {meRole === "admin" && (
            <>
              <TabsTrigger value="coupons">
                <Tag className="mr-1.5 h-4 w-4" />
                Coupons
              </TabsTrigger>
              <TabsTrigger value="roles">
                <Shield className="mr-1.5 h-4 w-4" />
                Roles
              </TabsTrigger>
            </>
          )}
        </TabsList>

        {meRole === "admin" && (
          <TabsContent value="reports" className="space-y-6 pt-4">
            {stats && (
              <div className="grid gap-4 sm:grid-cols-4">
                <Card className="p-4">
                  <div className="text-xs text-muted-foreground">Courses (Published)</div>
                  <div className="text-2xl font-bold text-foreground">
                    {stats.total_courses} ({stats.published_courses})
                  </div>
                </Card>
                <Card className="p-4">
                  <div className="text-xs text-muted-foreground">Active Enrollments</div>
                  <div className="text-2xl font-bold text-foreground">
                    {stats.active_enrollments}
                  </div>
                </Card>
                <Card className="p-4">
                  <div className="text-xs text-muted-foreground">Total Revenue</div>
                  <div className="text-2xl font-bold text-foreground">₹{stats.total_revenue}</div>
                </Card>
                <Card className="p-4">
                  <div className="text-xs text-muted-foreground">Pending Grading</div>
                  <div className="text-2xl font-bold text-foreground">{stats.pending_grading}</div>
                </Card>
              </div>
            )}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Recent Enrollments</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {enrollments.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No enrollments yet.</p>
                ) : (
                  enrollments.map((e, i) => (
                    <div
                      key={String(e.id ?? i)}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-border px-3 py-2 text-sm"
                    >
                      <div>
                        <span className="font-medium text-foreground">
                          {String(e.student_name)}
                        </span>{" "}
                        <span className="text-xs text-muted-foreground">
                          ({String(e.student_email)})
                        </span>
                        <div className="text-xs text-muted-foreground">
                          {String(e.course_title)}
                        </div>
                      </div>
                      <Badge variant="outline">
                        {Math.round(Number(e.percent_complete ?? 0))}% complete
                      </Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {(meRole === "admin" || meRole === "course_builder") && (
          <TabsContent value="courses" className="space-y-6 pt-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Create New Course</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-3">
                <Input
                  placeholder="Course title"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                />
                <Input
                  type="number"
                  placeholder="Price (INR, 0 for free)"
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                />
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1.5 text-sm">
                    <input
                      type="checkbox"
                      checked={newHasCert}
                      onChange={(e) => setNewHasCert(e.target.checked)}
                    />
                    Certificate
                  </label>
                  <Button onClick={handleCreateCourse} size="sm" className="ml-auto">
                    <Plus className="mr-1 h-4 w-4" />
                    Create
                  </Button>
                </div>
                <Textarea
                  className="sm:col-span-3"
                  placeholder="Short description..."
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  rows={2}
                />
              </CardContent>
            </Card>

            <div className="grid gap-6 lg:grid-cols-3">
              <Card className="p-4">
                <h3 className="mb-3 font-semibold text-foreground">Courses ({courses.length})</h3>
                <div className="space-y-2">
                  {courses.map((c) => (
                    <div
                      key={c.id}
                      className={`flex items-center justify-between rounded-md border px-3 py-2 text-sm ${
                        selectedSlug === c.slug ? "border-primary bg-primary/5" : "border-border"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedSlug(c.slug)}
                        className="truncate text-left font-medium text-foreground"
                      >
                        {c.title}
                      </button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleToggleStatus(c)}
                        className="h-7 px-2 text-xs"
                      >
                        {c.status}
                      </Button>
                    </div>
                  ))}
                </div>
              </Card>

              {selectedCourse && (
                <Card className="space-y-5 p-4 lg:col-span-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-foreground">
                      Curriculum: {selectedCourse.title}
                    </h3>
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/courses/${selectedCourse.slug}`}>Preview</Link>
                    </Button>
                  </div>

                  <div className="flex gap-2">
                    <Input
                      placeholder="New module title..."
                      value={modTitle}
                      onChange={(e) => setModTitle(e.target.value)}
                    />
                    <Button onClick={handleAddModule} size="sm">
                      Add Module
                    </Button>
                  </div>

                  {modules.length > 0 && (
                    <div className="space-y-3 rounded-md border border-border p-3">
                      <Label className="text-xs font-semibold uppercase">Add Lesson</Label>
                      <div className="grid gap-2 sm:grid-cols-3">
                        <Select value={lessonModId} onValueChange={setLessonModId}>
                          <SelectTrigger>
                            <SelectValue placeholder="Module" />
                          </SelectTrigger>
                          <SelectContent>
                            {modules.map((m) => (
                              <SelectItem key={m.id} value={m.id}>
                                {m.title}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Input
                          placeholder="Lesson title"
                          value={lessonTitle}
                          onChange={(e) => setLessonTitle(e.target.value)}
                        />
                        <Select
                          value={lessonType}
                          onValueChange={(v) => setLessonType(v as "youtube" | "text" | "gdrive")}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="youtube">YouTube Video</SelectItem>
                            <SelectItem value="text">Text / Notes</SelectItem>
                            <SelectItem value="gdrive">Drive Link</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      {lessonType === "text" ? (
                        <Textarea
                          placeholder="Lesson text content..."
                          value={lessonText}
                          onChange={(e) => setLessonText(e.target.value)}
                          rows={2}
                        />
                      ) : (
                        <Input
                          placeholder="YouTube URL or Drive URL"
                          value={lessonUrl}
                          onChange={(e) => setLessonUrl(e.target.value)}
                        />
                      )}
                      <Button onClick={handleAddLesson} size="sm">
                        Add Lesson
                      </Button>
                    </div>
                  )}

                  <div className="space-y-3 rounded-md border border-border p-3">
                    <Label className="text-xs font-semibold uppercase">Quizzes</Label>
                    <div className="flex flex-wrap gap-2">
                      <Input
                        className="flex-1"
                        placeholder="New quiz title..."
                        value={quizTitle}
                        onChange={(e) => setQuizTitle(e.target.value)}
                      />
                      <Select
                        value={quizType}
                        onValueChange={(v) => setQuizType(v as "mcq" | "subjective" | "mixed")}
                      >
                        <SelectTrigger className="w-36">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="mcq">MCQ</SelectItem>
                          <SelectItem value="subjective">Subjective</SelectItem>
                          <SelectItem value="mixed">Mixed</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button onClick={handleAddQuiz} size="sm">
                        Add Quiz
                      </Button>
                    </div>

                    {quizzes.length > 0 && (
                      <div className="space-y-2 border-t border-border pt-3">
                        <Select value={questionQuizId} onValueChange={setQuestionQuizId}>
                          <SelectTrigger>
                            <SelectValue placeholder="Select quiz to add MCQ" />
                          </SelectTrigger>
                          <SelectContent>
                            {quizzes.map((q) => (
                              <SelectItem key={q.id} value={q.id}>
                                {q.title}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Input
                          placeholder="Question text..."
                          value={questionText}
                          onChange={(e) => setQuestionText(e.target.value)}
                        />
                        <div className="grid gap-2 sm:grid-cols-2">
                          <Input
                            placeholder="Comma-separated options"
                            value={questionOptions}
                            onChange={(e) => setQuestionOptions(e.target.value)}
                          />
                          <Input
                            placeholder="Exact correct option"
                            value={questionAnswer}
                            onChange={(e) => setQuestionAnswer(e.target.value)}
                          />
                        </div>
                        <Button onClick={handleAddQuestion} size="sm" variant="outline">
                          Add MCQ Question
                        </Button>
                      </div>
                    )}
                  </div>
                </Card>
              )}
            </div>
          </TabsContent>
        )}

        <TabsContent value="grading" className="space-y-4 pt-4">
          {attempts.length === 0 ? (
            <Card className="p-8 text-center text-sm text-muted-foreground">
              <CheckCircle2 className="mx-auto mb-2 h-6 w-6 text-primary" />
              No pending subjective quiz submissions.
            </Card>
          ) : (
            attempts.map((att) => (
              <Card key={att.id} className="space-y-3 p-4">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <div className="font-semibold text-foreground">{att.student_name}</div>
                    <div className="text-xs text-muted-foreground">
                      {att.course_title} • {att.quiz_title}
                    </div>
                  </div>
                  <Badge variant="outline">Max: {att.total_marks} marks</Badge>
                </div>
                <pre className="overflow-x-auto rounded bg-muted p-3 text-xs">
                  {JSON.stringify(att.answers, null, 2)}
                </pre>
                <div className="flex flex-wrap gap-2">
                  <Input
                    type="number"
                    className="w-28"
                    placeholder="Score"
                    value={gradeScore[att.id] ?? ""}
                    onChange={(e) =>
                      setGradeScore((p) => ({ ...p, [att.id]: e.target.value }))
                    }
                  />
                  <Input
                    className="flex-1"
                    placeholder="Evaluator feedback"
                    value={gradeFeedback[att.id] ?? ""}
                    onChange={(e) =>
                      setGradeFeedback((p) => ({ ...p, [att.id]: e.target.value }))
                    }
                  />
                  <Button size="sm" onClick={() => handleGrade(att, true)}>
                    Pass
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => handleGrade(att, false)}>
                    Fail
                  </Button>
                </div>
              </Card>
            ))
          )}
        </TabsContent>

        {meRole === "admin" && (
          <TabsContent value="coupons" className="space-y-4 pt-4">
            <Card className="p-4">
              <div className="flex flex-wrap gap-2">
                <Input
                  placeholder="COUPONCODE"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  className="w-44"
                />
                <Select
                  value={couponType}
                  onValueChange={(v) => setCouponType(v as "percent" | "fixed" | "free")}
                >
                  <SelectTrigger className="w-36">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percent">Percent %</SelectItem>
                    <SelectItem value="fixed">Fixed ₹</SelectItem>
                    <SelectItem value="free">100% Free</SelectItem>
                  </SelectContent>
                </Select>
                <Input
                  type="number"
                  placeholder="Value"
                  value={couponVal}
                  onChange={(e) => setCouponVal(e.target.value)}
                  className="w-28"
                />
                <Button onClick={handleCreateCoupon} size="sm">
                  Create Coupon
                </Button>
              </div>
            </Card>
            <div className="space-y-2">
              {coupons.map((c) => (
                <Card key={c.id} className="flex items-center justify-between p-3 text-sm">
                  <div>
                    <span className="font-mono font-bold text-foreground">{c.code}</span>{" "}
                    <Badge variant="secondary">
                      {c.type === "free"
                        ? "Free"
                        : c.type === "percent"
                          ? `${c.discount_value}% off`
                          : `₹${c.discount_value} off`}
                    </Badge>
                    <span className="ml-2 text-xs text-muted-foreground">
                      Used {c.uses_count} times
                    </span>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={async () => {
                      await fetch(`/api/lms/admin/coupons?id=${c.id}`, { method: "DELETE" });
                      setCoupons((prev) => prev.filter((x) => x.id !== c.id));
                    }}
                    aria-label="Delete coupon"
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </Card>
              ))}
            </div>
          </TabsContent>
        )}

        {meRole === "admin" && (
          <TabsContent value="roles" className="space-y-4 pt-4">
            <div className="flex gap-2">
              <Input
                placeholder="Search user by name or email..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
              />
              <Button onClick={handleSearchUsers} size="sm">
                Search
              </Button>
            </div>
            <div className="space-y-2">
              {roleUsers.map((u) => (
                <Card key={u.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                  <div>
                    <div className="font-medium text-foreground">{u.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {u.email} {u.platform_role === 1 && "• Platform Admin"}
                    </div>
                  </div>
                  <Select
                    value={u.lms_role}
                    disabled={u.platform_role === 1}
                    onValueChange={(v) => handleRoleChange(u.id, v as LmsRole)}
                  >
                    <SelectTrigger className="w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="student">student</SelectItem>
                      <SelectItem value="evaluator">evaluator</SelectItem>
                      <SelectItem value="course_builder">course_builder</SelectItem>
                      <SelectItem value="admin">admin</SelectItem>
                    </SelectContent>
                  </Select>
                </Card>
              ))}
            </div>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
};
