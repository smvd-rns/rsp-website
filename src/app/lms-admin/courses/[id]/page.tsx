"use client";

import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BookOpen,
  DollarSign,
  FileText,
  HelpCircle,
  Image as ImageIcon,
  LayoutGrid,
  Loader2,
  Package,
  Plus,
  Save,
  Settings,
  Sparkles,
  Tag,
  Trash2,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

const LEVELS = ["beginner", "intermediate", "advanced"];
const DEFAULT_CATEGORIES = [
  "Spirituality",
  "Philosophy",
  "Values Education",
  "Meditation",
  "General",
  "Other",
];

interface HighlightItem {
  title: string;
  description: string;
}

interface FaqItem {
  question: string;
  answer: string;
}

interface LibraryImage {
  id: string;
  file_name: string;
  url: string | null;
}

const ToggleSwitch = ({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) => (
  <label className="flex cursor-pointer items-center gap-3">
    <input
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="hidden"
    />
    <div
      className="relative h-6 w-11 shrink-0 rounded-full transition-colors"
      style={{ background: checked ? "#22C55E" : "#D1D5DB" }}
    >
      <div
        className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-xs transition-transform"
        style={{ transform: checked ? "translateX(22px)" : "translateX(2px)" }}
      />
    </div>
    <span className="text-[13px] font-medium text-[#374151]">{label}</span>
  </label>
);

export default function EditCourseSettingsPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [categories, setCategories] = useState<string[]>(DEFAULT_CATEGORIES);
  const [newCatName, setNewCatName] = useState("");
  const [showLibrary, setShowLibrary] = useState(false);
  const [libraryFiles, setLibraryFiles] = useState<LibraryImage[]>([]);
  const [loadingLibrary, setLoadingLibrary] = useState(false);

  const [form, setForm] = useState({
    id: "",
    slug: "",
    title: "",
    short_description: "",
    description: "",
    thumbnail_url: "",
    price: "0",
    original_price: "",
    category: "General",
    level: "beginner",
    status: "draft",
    has_certificate: false,
    is_sequential: false,
    show_correct_answers: true,
    has_materials: false,
    instructor_name: "",
    instructor_title: "",
    instructor_initials: "RD",
    instructor_bio: "",
  });

  const [highlights, setHighlights] = useState<HighlightItem[]>([]);
  const [faqs, setFaqs] = useState<FaqItem[]>([]);

  useEffect(() => {
    try {
      const savedCats = localStorage.getItem("lms_custom_categories");
      if (savedCats) {
        const parsed = JSON.parse(savedCats) as string[];
        setCategories(Array.from(new Set([...DEFAULT_CATEGORIES, ...parsed])));
      }
    } catch {
      // ignore
    }

    fetch(`/api/lms/courses/${encodeURIComponent(id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d?.course) return;
        const c = d.course;
        setForm({
          id: c.id,
          slug: c.slug,
          title: c.title ?? "",
          short_description: c.short_description ?? "",
          description: c.description ?? "",
          thumbnail_url: c.thumbnail_url ?? "",
          price: String(c.price ?? 0),
          original_price: c.original_price ? String(c.original_price) : "",
          category: c.category ?? "General",
          level: c.level ?? "beginner",
          status: c.status ?? "draft",
          has_certificate: Boolean(c.has_certificate),
          is_sequential: Boolean(c.is_sequential),
          show_correct_answers: c.show_correct_answers !== false,
          has_materials: Boolean(c.has_materials),
          instructor_name: c.instructor_name ?? "",
          instructor_title: c.instructor_title ?? "",
          instructor_initials: c.instructor_initials ?? "RD",
          instructor_bio: c.instructor_bio ?? "",
        });
        if (Array.isArray(c.highlights)) setHighlights(c.highlights);
        if (Array.isArray(c.faqs)) setFaqs(c.faqs);
      })
      .finally(() => setLoading(false));
  }, [id]);

  const set = (k: keyof typeof form, v: string | boolean) =>
    setForm((p) => ({ ...p, [k]: v }));

  const handleAddCategory = () => {
    const trimmed = newCatName.trim();
    if (!trimmed) return;
    setCategories((prev) => {
      const next = prev.includes(trimmed) ? prev : [...prev, trimmed];
      try {
        localStorage.setItem(
          "lms_custom_categories",
          JSON.stringify(next.filter((c) => !DEFAULT_CATEGORIES.includes(c)))
        );
      } catch {
        // ignore
      }
      return next;
    });
    set("category", trimmed);
    setNewCatName("");
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", "lms_thumbnails");
      const res = await fetch("/api/lms/media", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (res.ok && (data.url || data.fileId)) {
        const url =
          data.url || `https://lh3.googleusercontent.com/d/${data.fileId}=s1600`;
        set("thumbnail_url", url);
        toast.success("Thumbnail uploaded!");
      } else {
        toast.error(data.error || "Upload failed");
      }
    } finally {
      setUploading(false);
    }
  };

  const loadLibraryFiles = async () => {
    setLoadingLibrary(true);
    try {
      const res = await fetch("/api/lms/media");
      if (res.ok) {
        const data = await res.json();
        setLibraryFiles(Array.isArray(data.files) ? data.files : []);
      }
    } finally {
      setLoadingLibrary(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/lms/courses/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title,
          short_description: form.short_description,
          description: form.description,
          thumbnail_url: form.thumbnail_url || null,
          price: Number.parseFloat(form.price) || 0,
          original_price: form.original_price
            ? Number.parseFloat(form.original_price)
            : null,
          category: form.category,
          level: form.level,
          status: form.status,
          has_certificate: form.has_certificate,
          is_sequential: form.is_sequential,
          show_correct_answers: form.show_correct_answers,
          has_materials: form.has_materials,
          instructor_name: form.instructor_name || null,
          instructor_title: form.instructor_title || null,
          instructor_initials: form.instructor_initials || null,
          instructor_bio: form.instructor_bio || null,
          highlights,
          faqs,
        }),
      });
      if (res.ok) toast.success("Course settings saved!");
      else toast.error("Failed to update course");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm("Delete this course? This permanently removes all modules, lessons, and enrollments.")) {
      return;
    }
    const res = await fetch(`/api/lms/courses/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      toast.success("Course deleted");
      router.push("/lms-admin/courses");
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-[#6B7280]">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#FF9F1C]" /> Loading course...
      </div>
    );
  }

  return (
    <div>
      {/* Header matching Edulms Edit Course */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/lms-admin/courses"
            className="mb-1.5 inline-flex items-center gap-1.5 text-[13px] text-[#6B7280] hover:text-[#1A1B4B]"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Courses
          </Link>
          <h1 className="text-[22px] font-extrabold text-[#111827]">Edit Course</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/lms-admin/courses/${form.id || id}/quizzes`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#374151] hover:bg-slate-50"
          >
            <FileText className="h-4 w-4 text-[#DC2626]" /> Manage Quizzes
          </Link>
          <Link
            href={`/lms-admin/courses/${form.id || id}/builder`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF9F1C] px-3.5 py-2 text-xs font-bold text-[#1A1B4B] hover:bg-[#F28F00]"
          >
            <LayoutGrid className="h-4 w-4" /> Go to Builder
          </Link>
          <Link
            href={`/lms-admin/courses/${form.slug || id}/page-builder`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#5B21B6] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#4C1D95]"
          >
            <Sparkles className="h-4 w-4" /> Special Page Builder
          </Link>
        </div>
      </div>

      <form onSubmit={handleSave}>
        <div
          className="courses-edit-grid grid items-start gap-5"
          style={{ gridTemplateColumns: "1fr 380px" }}
        >
          {/* Left Column */}
          <div className="flex flex-col gap-4">
            <div className="lms-card p-5">
              <h2 className="mb-4 flex items-center gap-2 border-b border-[#F3F4F6] pb-3 text-sm font-bold text-[#374151]">
                <BookOpen className="h-4 w-4" /> Course Information
              </h2>

              <div className="mb-3.5">
                <label className="mb-1.5 block text-xs font-bold text-[#374151]">Title *</label>
                <input
                  value={form.title}
                  onChange={(e) => set("title", e.target.value)}
                  required
                  className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2.5 text-sm"
                />
              </div>

              <div className="mb-3.5">
                <label className="mb-1.5 block text-xs font-bold text-[#374151]">
                  Short Description
                </label>
                <input
                  value={form.short_description}
                  onChange={(e) => set("short_description", e.target.value)}
                  maxLength={150}
                  className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2.5 text-sm"
                />
                <span className="mt-1 block text-[11px] text-[#9CA3AF]">
                  {form.short_description.length}/150
                </span>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#374151]">
                  Full Description
                </label>
                <textarea
                  value={form.description}
                  onChange={(e) => set("description", e.target.value)}
                  className="min-h-[150px] w-full resize-y rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="lms-card p-5">
              <h2 className="mb-4 flex items-center gap-2 border-b border-[#F3F4F6] pb-3 text-sm font-bold text-[#374151]">
                <ImageIcon className="h-4 w-4" /> Thumbnail
              </h2>
              <label className="mb-1.5 block text-xs font-bold text-[#374151]">
                Thumbnail Image URL / Upload
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={form.thumbnail_url}
                  onChange={(e) => set("thumbnail_url", e.target.value)}
                  placeholder="https://..."
                  className="min-w-[200px] flex-1 rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2.5 text-sm"
                />
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#1A1B4B] px-4 py-2.5 text-xs font-semibold text-white">
                  {uploading ? "Uploading..." : "🖼️ Upload"}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleUpload}
                    className="hidden"
                    disabled={uploading}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    loadLibraryFiles();
                    setShowLibrary(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#E5E7EB] px-4 py-2.5 text-xs font-semibold text-[#1F2937]"
                >
                  🗂️ Library
                </button>
              </div>
              {form.thumbnail_url && (
                <img
                  src={form.thumbnail_url}
                  alt="Thumbnail"
                  className="mt-3 h-44 w-full rounded-[10px] object-cover"
                />
              )}
            </div>

            {/* Instructor & Landing Page Details */}
            <div className="lms-card space-y-4 p-5">
              <div className="border-b border-[#F3F4F6] pb-3">
                <h2 className="flex items-center gap-2 text-sm font-bold text-[#374151]">
                  <Users className="h-4 w-4" /> Instructor &amp; Landing Page Details
                </h2>
                <p className="mt-1 text-xs text-[#9CA3AF]">
                  These settings configure the mentor profile, learning highlights, and FAQs shown on
                  the course landing page.
                </p>
              </div>

              <div className="text-xs font-bold text-[#1A1B4B]">Mentor Profile</div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#374151]">
                  Instructor Name
                </label>
                <input
                  value={form.instructor_name}
                  onChange={(e) => set("instructor_name", e.target.value)}
                  placeholder="e.g. Radheshyam Das"
                  className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-sm"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-[1fr_90px]">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#374151]">
                    Instructor Title
                  </label>
                  <input
                    value={form.instructor_title}
                    onChange={(e) => set("instructor_title", e.target.value)}
                    placeholder="e.g. Renowned Vedic Educator"
                    className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#374151]">Initials</label>
                  <input
                    value={form.instructor_initials}
                    onChange={(e) => set("instructor_initials", e.target.value)}
                    maxLength={4}
                    className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#374151]">Biography</label>
                <textarea
                  value={form.instructor_bio}
                  onChange={(e) => set("instructor_bio", e.target.value)}
                  placeholder="Instructor bio details..."
                  rows={3}
                  className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-sm"
                />
              </div>

              {/* Highlights */}
              <div className="space-y-2 border-t border-[#F3F4F6] pt-3">
                <div className="text-xs font-bold text-[#1A1B4B]">
                  What You Will Learn (Highlights)
                </div>
                {highlights.map((h, i) => (
                  <div key={i} className="flex gap-2">
                    <input
                      placeholder="Highlight title"
                      value={h.title}
                      onChange={(e) =>
                        setHighlights((p) =>
                          p.map((x, idx) => (idx === i ? { ...x, title: e.target.value } : x))
                        )
                      }
                      className="flex-1 rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-2.5 py-1.5 text-xs"
                    />
                    <input
                      placeholder="Short note"
                      value={h.description}
                      onChange={(e) =>
                        setHighlights((p) =>
                          p.map((x, idx) =>
                            idx === i ? { ...x, description: e.target.value } : x
                          )
                        )
                      }
                      className="flex-1 rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setHighlights((p) => p.filter((_, idx) => idx !== i))}
                      className="text-xs font-bold text-[#EF4444]"
                    >
                      ✕
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setHighlights((p) => [...p, { title: "", description: "" }])}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-1.5 text-xs font-semibold text-[#374151]"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Highlight Card
                </button>
              </div>

              {/* FAQs */}
              <div className="space-y-2 border-t border-[#F3F4F6] pt-3">
                <div className="text-xs font-bold text-[#1A1B4B]">Frequently Asked Questions</div>
                {faqs.map((f, i) => (
                  <div key={i} className="space-y-1.5 rounded-lg border border-[#E5E7EB] p-2.5">
                    <div className="flex gap-2">
                      <input
                        placeholder="Question"
                        value={f.question}
                        onChange={(e) =>
                          setFaqs((p) =>
                            p.map((x, idx) => (idx === i ? { ...x, question: e.target.value } : x))
                          )
                        }
                        className="flex-1 rounded border border-[#E5E7EB] bg-[#FAFAFA] px-2.5 py-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setFaqs((p) => p.filter((_, idx) => idx !== i))}
                        className="text-xs font-bold text-[#EF4444]"
                      >
                        ✕
                      </button>
                    </div>
                    <input
                      placeholder="Answer"
                      value={f.answer}
                      onChange={(e) =>
                        setFaqs((p) =>
                          p.map((x, idx) => (idx === i ? { ...x, answer: e.target.value } : x))
                        )
                      }
                      className="w-full rounded border border-[#E5E7EB] bg-[#FAFAFA] px-2.5 py-1 text-xs"
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setFaqs((p) => [...p, { question: "", answer: "" }])}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-1.5 text-xs font-semibold text-[#374151]"
                >
                  <Plus className="h-3.5 w-3.5" /> Add FAQ Item
                </button>
              </div>
            </div>

            {/* Danger Zone */}
            <div className="rounded-2xl border border-[#FECACA] bg-white p-5">
              <div className="mb-2 flex items-center gap-2 text-sm font-bold text-[#DC2626]">
                <AlertTriangle className="h-4 w-4" /> Danger Zone
              </div>
              <p className="mb-3 text-xs text-[#6B7280]">
                Deleting a course permanently removes all modules, lessons, enrollments, and progress
                data.
              </p>
              <button
                type="button"
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2 text-xs font-bold text-[#DC2626] hover:bg-[#FEE2E2]"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete This Course
              </button>
            </div>
          </div>

          {/* Right Column */}
          <div className="flex flex-col gap-4">
            <div className="lms-card p-5">
              <h2 className="mb-4 flex items-center gap-2 border-b border-[#F3F4F6] pb-3 text-sm font-bold text-[#374151]">
                <Tag className="h-4 w-4" /> Category &amp; Level
              </h2>
              <div className="mb-3 space-y-2">
                <label className="block text-xs font-bold text-[#374151]">Category</label>
                <select
                  value={form.category}
                  onChange={(e) => set("category", e.target.value)}
                  className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-sm"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <div className="flex gap-1.5">
                  <input
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Add custom category..."
                    className="flex-1 rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddCategory}
                    className="rounded-lg bg-[#64748B] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Add
                  </button>
                </div>
              </div>
              <div className="mb-3">
                <label className="mb-1 block text-xs font-bold text-[#374151]">Level</label>
                <select
                  value={form.level}
                  onChange={(e) => set("level", e.target.value)}
                  className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-sm"
                >
                  {LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {l.charAt(0).toUpperCase() + l.slice(1)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#374151]">Status</label>
                <select
                  value={form.status}
                  onChange={(e) => set("status", e.target.value)}
                  className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-sm"
                >
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>

            <div className="lms-card p-5">
              <h2 className="mb-4 flex items-center gap-2 border-b border-[#F3F4F6] pb-3 text-sm font-bold text-[#374151]">
                <DollarSign className="h-4 w-4" /> Pricing
              </h2>
              <div className="mb-3">
                <label className="mb-1 block text-xs font-bold text-[#374151]">Price (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={form.price}
                  onChange={(e) => set("price", e.target.value)}
                  className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-sm"
                />
                <span className="mt-1 block text-[11px] text-[#9CA3AF]">0 = Free course</span>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#374151]">
                  Original Price (₹) (optional)
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder="Shown crossed out"
                  value={form.original_price}
                  onChange={(e) => set("original_price", e.target.value)}
                  className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="lms-card p-5">
              <h2 className="mb-3 flex items-center gap-2 border-b border-[#F3F4F6] pb-2.5 text-sm font-bold text-[#374151]">
                <Award className="h-4 w-4" /> Certificate
              </h2>
              <ToggleSwitch
                checked={form.has_certificate}
                onChange={(v) => set("has_certificate", v)}
                label={form.has_certificate ? "Award certificate on completion" : "No certificate"}
              />
            </div>

            <div className="lms-card space-y-2 p-5">
              <h2 className="mb-2 flex items-center gap-2 border-b border-[#F3F4F6] pb-2.5 text-sm font-bold text-[#374151]">
                <Settings className="h-4 w-4" /> Syllabus Progression settings
              </h2>
              <ToggleSwitch
                checked={form.is_sequential}
                onChange={(v) => set("is_sequential", v)}
                label={
                  form.is_sequential
                    ? "Sequential (must complete in order)"
                    : "Free Flow (Students can jump to any lesson / quiz)"
                }
              />
              <p className="text-[11px] text-[#9CA3AF]">
                If enabled, a student cannot view a lesson or take a quiz unless they have completed
                all previous items in sequence.
              </p>
            </div>

            <div className="lms-card space-y-2 p-5">
              <h2 className="mb-2 flex items-center gap-2 border-b border-[#F3F4F6] pb-2.5 text-sm font-bold text-[#374151]">
                <HelpCircle className="h-4 w-4 text-[#EC4899]" /> Quiz Answer Visibility
              </h2>
              <ToggleSwitch
                checked={form.show_correct_answers}
                onChange={(v) => set("show_correct_answers", v)}
                label="Show correct answers after submission"
              />
              <p className="text-[11px] text-[#9CA3AF]">
                Students will see a full review of which answers were right/wrong after submitting
                any quiz in this course.
              </p>
            </div>

            <div className="lms-card p-5">
              <h2 className="mb-3 flex items-center gap-2 border-b border-[#F3F4F6] pb-2.5 text-sm font-bold text-[#374151]">
                <Package className="h-4 w-4 text-[#B45309]" /> Course Reference Materials
              </h2>
              <ToggleSwitch
                checked={form.has_materials}
                onChange={(v) => set("has_materials", v)}
                label={form.has_materials ? "Reference materials enabled" : "No materials"}
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="lms-heading-font flex w-full items-center justify-center gap-2 rounded-[10px] py-3.5 text-sm font-bold text-white disabled:opacity-60"
              style={{ background: "linear-gradient(135deg, #1A1B4B, #2D1B69)" }}
            >
              <Save className="h-4 w-4" /> {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </div>
      </form>

      {showLibrary && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-5"
          onClick={() => setShowLibrary(false)}
        >
          <div
            className="w-full max-w-[680px] rounded-[20px] bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#111827]">Media Library</h3>
              <button type="button" onClick={() => setShowLibrary(false)} className="text-xl">
                ×
              </button>
            </div>
            {loadingLibrary ? (
              <div className="py-12 text-center text-sm text-[#9CA3AF]">Loading...</div>
            ) : (
              <div className="grid max-h-80 grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-3 overflow-y-auto">
                {libraryFiles
                  .filter((f) => f.url)
                  .map((file) => (
                    <button
                      type="button"
                      key={file.id}
                      onClick={() => {
                        if (file.url) set("thumbnail_url", file.url);
                        setShowLibrary(false);
                      }}
                      className="overflow-hidden rounded-lg border border-[#E5E7EB] text-left hover:border-[#FF9F1C]"
                    >
                      <img src={file.url!} alt="" className="h-24 w-full object-cover" />
                    </button>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
