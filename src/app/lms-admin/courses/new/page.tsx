"use client";

import {
  ArrowLeft,
  Award,
  BookOpen,
  DollarSign,
  Image as ImageIcon,
  Loader2,
  Tag,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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

interface LibraryImage {
  id: string;
  file_name: string;
  url: string | null;
}

export default function NewCoursePage() {
  const router = useRouter();
  const [categories, setCategories] = useState<string[]>(DEFAULT_CATEGORIES);
  const [newCatName, setNewCatName] = useState("");
  const [form, setForm] = useState({
    title: "",
    short_description: "",
    description: "",
    thumbnail_url: "",
    price: "",
    original_price: "",
    category: "General",
    level: "beginner",
    has_certificate: false,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);

  const [showLibrary, setShowLibrary] = useState(false);
  const [libraryFiles, setLibraryFiles] = useState<LibraryImage[]>([]);
  const [loadingLibrary, setLoadingLibrary] = useState(false);

  useEffect(() => {
    try {
      const savedCats = localStorage.getItem("lms_custom_categories");
      if (savedCats) {
        const parsed = JSON.parse(savedCats) as string[];
        setCategories(Array.from(new Set([...DEFAULT_CATEGORIES, ...parsed])));
      }
    } catch {
      // ignore localStorage errors
    }
  }, []);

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

  const handleDeleteCategory = (catName: string) => {
    setCategories((prev) => {
      const next = prev.filter((c) => c !== catName);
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
    if (form.category === catName) set("category", "General");
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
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
        setError(data.error || "Upload failed");
      }
    } catch (err: unknown) {
      setError(
        "Error uploading image: " +
          (err instanceof Error ? err.message : "Unknown error")
      );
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const res = await fetch("/api/lms/courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          price: Number.parseFloat(form.price) || 0,
          original_price: form.original_price
            ? Number.parseFloat(form.original_price)
            : null,
          status: "draft",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to create course.");
        return;
      }
      toast.success("Course created!");
      router.push(`/lms-admin/courses/${data.course.id}`);
    } catch {
      setError("An unexpected error occurred.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="mb-6">
        <Link
          href="/lms-admin/courses"
          className="mb-3 inline-flex items-center gap-1.5 text-[13px] text-[#6B7280] hover:text-[#1A1B4B]"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Courses
        </Link>
        <h1 className="text-[22px] font-extrabold text-[#111827]">
          Create New Course
        </h1>
        <p className="mt-1 text-[13px] text-[#9CA3AF]">
          Fill in the details below. You can add lessons after saving.
        </p>
      </div>

      {error && (
        <div className="mb-5 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#DC2626]">
          ⚠️ {error}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div
          className="courses-edit-grid grid items-start gap-5"
          style={{ gridTemplateColumns: "1fr 380px" }}
        >
          {/* Left column - main info */}
          <div className="flex flex-col gap-4">
            <div className="lms-card p-5">
              <h2 className="mb-4 flex items-center gap-2 border-b border-[#F3F4F6] pb-3 text-sm font-bold text-[#374151]">
                <BookOpen className="h-4 w-4" /> Course Information
              </h2>

              <div className="mb-3.5">
                <label className="mb-1.5 block text-xs font-bold text-[#374151]">
                  Course Title *
                </label>
                <input
                  value={form.title}
                  onChange={(e) => set("title", e.target.value)}
                  placeholder="e.g. Universal Human Values"
                  required
                  className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2.5 text-sm text-[#111827]"
                />
              </div>

              <div className="mb-3.5">
                <label className="mb-1.5 block text-xs font-bold text-[#374151]">
                  Short Description
                </label>
                <input
                  value={form.short_description}
                  onChange={(e) => set("short_description", e.target.value)}
                  placeholder="One line summary shown on course cards"
                  maxLength={150}
                  className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2.5 text-sm text-[#111827]"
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
                  placeholder="Detailed description of what students will learn…"
                  className="min-h-[160px] w-full resize-y rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2.5 text-sm text-[#111827]"
                />
              </div>
            </div>

            <div className="lms-card p-5">
              <h2 className="mb-4 flex items-center gap-2 border-b border-[#F3F4F6] pb-3 text-sm font-bold text-[#374151]">
                <ImageIcon className="h-4 w-4" /> Thumbnail
              </h2>

              <div className="mb-2">
                <label className="mb-1.5 block text-xs font-bold text-[#374151]">
                  Thumbnail Image URL / Upload
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={form.thumbnail_url}
                    onChange={(e) => set("thumbnail_url", e.target.value)}
                    placeholder="https://… (paste direct image URL or click Upload)"
                    type="url"
                    className="min-w-[200px] flex-1 rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2.5 text-sm text-[#111827]"
                  />
                  <label className="lms-heading-font inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#1A1B4B] px-4 py-2.5 text-[13px] font-semibold text-white">
                    {uploading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Uploading...
                      </>
                    ) : (
                      "🖼️ Upload"
                    )}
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
                    className="lms-heading-font inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#E5E7EB] px-4 py-2.5 text-[13px] font-semibold text-[#1F2937] hover:bg-[#D1D5DB]"
                  >
                    🗂️ Library
                  </button>
                </div>
              </div>

              {form.thumbnail_url && (
                <img
                  src={form.thumbnail_url}
                  alt="Preview"
                  className="mt-2 h-44 w-full rounded-[10px] object-cover"
                />
              )}
            </div>
          </div>

          {/* Right column - settings */}
          <div className="flex flex-col gap-4">
            <div className="lms-card p-5">
              <h2 className="mb-4 flex items-center gap-2 border-b border-[#F3F4F6] pb-3 text-sm font-bold text-[#374151]">
                <Tag className="h-4 w-4" /> Category &amp; Level
              </h2>

              <div className="mb-3.5">
                <label className="mb-1.5 block text-xs font-bold text-[#374151]">
                  Category
                </label>
                <div className="flex flex-col gap-2">
                  <select
                    value={form.category}
                    onChange={(e) => set("category", e.target.value)}
                    className="w-full cursor-pointer rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2.5 text-sm text-[#111827]"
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
                      className="flex-1 rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-2.5 py-1.5 text-[12.5px]"
                    />
                    <button
                      type="button"
                      onClick={handleAddCategory}
                      disabled={!newCatName.trim()}
                      className="rounded-lg bg-[#1A1B4B] px-3.5 py-1.5 text-[12.5px] font-semibold text-white disabled:opacity-50"
                    >
                      Add
                    </button>
                  </div>

                  {categories.filter((c) => !DEFAULT_CATEGORIES.includes(c))
                    .length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {categories
                        .filter((c) => !DEFAULT_CATEGORIES.includes(c))
                        .map((cat) => (
                          <span
                            key={cat}
                            className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-[#F3F4F6] px-2 py-0.5 text-[11.5px] text-[#374151]"
                          >
                            {cat}
                            <button
                              type="button"
                              onClick={() => handleDeleteCategory(cat)}
                              className="text-[10px] font-bold text-[#EF4444]"
                            >
                              ✕
                            </button>
                          </span>
                        ))}
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#374151]">
                  Level
                </label>
                <select
                  value={form.level}
                  onChange={(e) => set("level", e.target.value)}
                  className="w-full cursor-pointer rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2.5 text-sm text-[#111827]"
                >
                  {LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {l.charAt(0).toUpperCase() + l.slice(1)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="lms-card p-5">
              <h2 className="mb-4 flex items-center gap-2 border-b border-[#F3F4F6] pb-3 text-sm font-bold text-[#374151]">
                <DollarSign className="h-4 w-4" /> Pricing
              </h2>

              <div className="mb-3.5">
                <label className="mb-1.5 block text-xs font-bold text-[#374151]">
                  Price (₹)
                </label>
                <input
                  value={form.price}
                  onChange={(e) => set("price", e.target.value)}
                  placeholder="0 for free"
                  type="number"
                  min="0"
                  step="1"
                  className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2.5 text-sm text-[#111827]"
                />
                <span className="mt-1 block text-[11px] text-[#9CA3AF]">
                  Enter 0 to make this course free
                </span>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#374151]">
                  Original Price (₹){" "}
                  <span className="font-normal text-[#9CA3AF]">
                    (optional — shows as crossed out)
                  </span>
                </label>
                <input
                  value={form.original_price}
                  onChange={(e) => set("original_price", e.target.value)}
                  placeholder="e.g. 999"
                  type="number"
                  min="0"
                  step="1"
                  className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2.5 text-sm text-[#111827]"
                />
              </div>
            </div>

            <div className="lms-card p-5">
              <h2 className="mb-4 flex items-center gap-2 border-b border-[#F3F4F6] pb-3 text-sm font-bold text-[#374151]">
                <Award className="h-4 w-4" /> Certificate
              </h2>
              <label className="flex cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={form.has_certificate}
                  onChange={(e) => set("has_certificate", e.target.checked)}
                  className="hidden"
                />
                <div
                  className="relative h-6 w-11 shrink-0 rounded-full transition-colors"
                  style={{
                    background: form.has_certificate ? "#22C55E" : "#D1D5DB",
                  }}
                >
                  <div
                    className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-xs transition-transform"
                    style={{
                      transform: form.has_certificate
                        ? "translateX(22px)"
                        : "translateX(2px)",
                    }}
                  />
                </div>
                <span className="text-[13px] font-medium text-[#374151]">
                  {form.has_certificate
                    ? "✅ Award certificate on completion"
                    : "No certificate for this course"}
                </span>
              </label>
              {form.has_certificate && (
                <p className="mt-2.5 rounded-lg bg-[#F0FDF4] px-3 py-2 text-xs text-[#6B7280]">
                  You can configure certificate &amp; special page settings after
                  creating the course.
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={saving || !form.title}
              className="lms-heading-font flex w-full items-center justify-center gap-2 rounded-[10px] px-5 py-3.5 text-[15px] font-bold text-white disabled:opacity-60"
              style={{
                background: "linear-gradient(135deg, #1A1B4B, #2D1B69)",
              }}
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Creating…
                </>
              ) : (
                "Create Course & Go to Settings →"
              )}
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
            className="w-full max-w-[680px] rounded-[20px] bg-white p-7 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-[#111827]">
                  Media Library
                </h3>
                <p className="mt-0.5 text-xs text-[#6B7280]">
                  Choose an existing image for your course thumbnail.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLibrary(false)}
                className="text-xl text-[#9CA3AF]"
              >
                ×
              </button>
            </div>

            {loadingLibrary ? (
              <div className="flex h-48 items-center justify-center gap-2 text-sm text-[#9CA3AF]">
                <Loader2 className="h-5 w-5 animate-spin text-[#FF9F1C]" />
                Loading media library...
              </div>
            ) : libraryFiles.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#9CA3AF]">
                No images found in library yet.
              </div>
            ) : (
              <div className="grid max-h-80 grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-3 overflow-y-auto p-1">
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
                      className="overflow-hidden rounded-[10px] border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] text-left hover:border-[#FF9F1C]"
                    >
                      <img
                        src={file.url!}
                        alt={file.file_name || "Image"}
                        className="h-24 w-full object-cover"
                      />
                      <div className="truncate p-2 text-[11px] text-[#374151]">
                        {file.file_name || "Course Photo"}
                      </div>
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
