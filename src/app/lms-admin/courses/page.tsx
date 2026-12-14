"use client";

import {
  BookOpen,
  Edit,
  ExternalLink,
  LayoutTemplate,
  Plus,
  Search,
  ToggleLeft,
  ToggleRight,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { LmsCourse, LmsModule } from "@/lib/lms-types";

interface CourseWithCounts extends LmsCourse {
  student_count?: number;
}

export default function LmsAdminCoursesPage() {
  const [courses, setCourses] = useState<CourseWithCounts[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [builderSlug, setBuilderSlug] = useState("");
  const [modules, setModules] = useState<LmsModule[]>([]);

  const [modTitle, setModTitle] = useState("");
  const [lessonModId, setLessonModId] = useState("");
  const [lessonTitle, setLessonTitle] = useState("");
  const [lessonType, setLessonType] = useState<"youtube" | "text" | "gdrive">("youtube");
  const [lessonUrl, setLessonUrl] = useState("");
  const [lessonText, setLessonText] = useState("");

  const loadCourses = useCallback(async () => {
    const res = await fetch("/api/lms/courses?all=1");
    if (res.ok) {
      const data = await res.json();
      setCourses(data.courses ?? []);
    }
  }, []);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  const loadCourseDetail = useCallback(async (slug: string) => {
    if (!slug) return;
    const res = await fetch(`/api/lms/courses/${encodeURIComponent(slug)}`);
    if (res.ok) {
      const data = await res.json();
      setModules(data.modules ?? []);
      if (data.modules?.[0]?.id) setLessonModId(data.modules[0].id);
    }
  }, []);

  useEffect(() => {
    if (builderSlug) loadCourseDetail(builderSlug);
  }, [builderSlug, loadCourseDetail]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return courses.filter((c) => {
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (!q) return true;
      return c.title.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q);
    });
  }, [courses, search, statusFilter]);

  const builderCourse = courses.find((c) => c.slug === builderSlug) ?? null;

  const handleToggleStatus = async (course: LmsCourse) => {
    const next = course.status === "published" ? "draft" : "published";
    const res = await fetch(`/api/lms/courses/${course.slug}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    if (res.ok) {
      toast.success(`Course marked as ${next}`);
      await loadCourses();
    }
  };

  const handleAddModule = async () => {
    if (!builderCourse || !modTitle.trim()) return;
    const res = await fetch("/api/lms/admin/curriculum", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_module",
        courseId: builderCourse.id,
        title: modTitle,
        orderIndex: modules.length,
      }),
    });
    if (res.ok) {
      toast.success("Module added");
      setModTitle("");
      await loadCourseDetail(builderCourse.slug);
    }
  };

  const handleAddLesson = async () => {
    if (!builderCourse || !lessonModId || !lessonTitle.trim()) return;
    const res = await fetch("/api/lms/admin/curriculum", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_lesson",
        courseId: builderCourse.id,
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
      await loadCourseDetail(builderCourse.slug);
      await loadCourses();
    }
  };

  return (
    <div className="space-y-5">
      <div className="lms-page-header flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-extrabold text-[#1A1B4B]">Courses</h1>
          <p className="mt-0.5 text-[13px] text-[#6B7280]">
            {courses.length} total course{courses.length !== 1 ? "s" : ""}
          </p>
        </div>
        <Link href="/lms-admin/courses/new" className="lms-btn-gold">
          <Plus className="h-4 w-4" /> New Course
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
          <Input
            placeholder="Search courses..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="bg-white pl-9"
          />
        </div>
        <div className="flex items-center gap-2 text-sm text-[#6B7280]">
          <span>Status:</span>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-36 bg-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="published">Published</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="archived">Archived</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="lms-card py-16 text-center">
          <BookOpen className="mx-auto mb-3 h-12 w-12 text-[#E5E7EB]" />
          <p className="text-sm text-[#9CA3AF]">
            No courses found.{" "}
            <Link
              href="/lms-admin/courses/new"
              className="font-semibold text-[#FF9F1C] hover:underline"
            >
              Create your first course →
            </Link>
          </p>
        </div>
      ) : (
        <div className="lms-card overflow-hidden">
          <div className="responsive-table-wrapper">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="border-b border-[#F3F4F6] bg-[#F9FAFB] text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                <tr>
                  <th className="px-5 py-3">Course</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Lessons</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#F3F4F6] text-[#9CA3AF]">
                          <BookOpen className="h-[18px] w-[18px]" />
                        </div>
                        <div>
                          <div className="font-semibold text-[#111827]">{c.title}</div>
                          <div className="text-[11px] text-[#9CA3AF]">/courses/{c.slug}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-[13px] text-[#374151]">{c.category}</td>
                    <td className="px-4 py-3.5 text-[13px] font-semibold">
                      {c.price === 0 ? (
                        <span className="text-[#16A34A]">Free</span>
                      ) : (
                        <span className="text-[#111827]">₹{c.price.toLocaleString("en-IN")}</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-[13px] text-[#374151]">{c.total_lessons}</td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(c)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold capitalize ${
                          c.status === "published"
                            ? "bg-[#DCFCE7] text-[#16A34A]"
                            : "bg-[#F3F4F6] text-[#6B7280]"
                        }`}
                      >
                        {c.status === "published" ? (
                          <ToggleRight className="h-3.5 w-3.5" />
                        ) : (
                          <ToggleLeft className="h-3.5 w-3.5" />
                        )}
                        {c.status}
                      </button>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end gap-1.5">
                        <Link
                          href={`/lms-admin/courses/${c.id}/builder`}
                          title="Build curriculum"
                          className="inline-flex h-8 items-center gap-1 rounded-[7px] bg-[#F3F4F6] px-2.5 text-xs font-semibold text-[#4B5563] hover:bg-[#E5E7EB]"
                        >
                          <Wrench className="h-3.5 w-3.5" /> Lessons
                        </Link>
                        <Link
                          href={`/lms-admin/courses/${c.slug}/page-builder`}
                          title="Special Page Builder"
                          className="inline-flex h-8 items-center gap-1 rounded-[7px] bg-[#FEF3C7] px-2.5 text-xs font-semibold text-[#B45309] hover:bg-[#FDE68A]"
                        >
                          <LayoutTemplate className="h-3.5 w-3.5" /> Special Page
                        </Link>
                        <Link
                          href={`/lms-admin/courses/${c.id}`}
                          title="Edit course settings"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[7px] bg-[#F3F4F6] text-[#6B7280] hover:bg-[#E5E7EB]"
                        >
                          <Edit className="h-3.5 w-3.5" />
                        </Link>
                        <Link
                          href={`/courses/${c.slug}`}
                          title="Preview course"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[7px] bg-[#F3F4F6] text-[#6B7280] hover:bg-[#E5E7EB]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {builderCourse && (
        <div className="lms-card space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#1A1B4B]">
              Curriculum Builder: {builderCourse.title}
            </h2>
            <button
              type="button"
              onClick={() => setBuilderSlug("")}
              className="text-xs font-semibold text-[#6B7280] hover:text-[#1A1B4B]"
            >
              Close
            </button>
          </div>

          <div className="flex gap-2">
            <Input
              placeholder="New module title..."
              value={modTitle}
              onChange={(e) => setModTitle(e.target.value)}
            />
            <button type="button" onClick={handleAddModule} className="lms-btn-navy !py-2 !text-[13px]">
              Add Module
            </button>
          </div>

          {modules.length > 0 && (
            <div className="space-y-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-[#6B7280]">
                Add Lesson ({modules.length} modules)
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <Select value={lessonModId} onValueChange={setLessonModId}>
                  <SelectTrigger className="bg-white">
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
                  className="bg-white"
                  placeholder="Lesson title"
                  value={lessonTitle}
                  onChange={(e) => setLessonTitle(e.target.value)}
                />
                <Select
                  value={lessonType}
                  onValueChange={(v) => setLessonType(v as "youtube" | "text" | "gdrive")}
                >
                  <SelectTrigger className="bg-white">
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
                  className="bg-white"
                  placeholder="Lesson text content..."
                  value={lessonText}
                  onChange={(e) => setLessonText(e.target.value)}
                  rows={3}
                />
              ) : (
                <Input
                  className="bg-white"
                  placeholder="YouTube URL or Google Drive URL"
                  value={lessonUrl}
                  onChange={(e) => setLessonUrl(e.target.value)}
                />
              )}
              <button type="button" onClick={handleAddLesson} className="lms-btn-gold !py-2 !px-4 !text-[13px]">
                Add Lesson
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
