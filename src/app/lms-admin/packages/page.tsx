"use client";

import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  Edit2,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { formatImageUrl } from "@/lib/lms-image-url";
import type { LmsCourse } from "@/lib/lms-types";

interface PackageRow {
  id: string;
  title: string;
  slug: string;
  short_description: string | null;
  description: string | null;
  thumbnail_url: string | null;
  price: string | number;
  original_price: string | number | null;
  status: "draft" | "published" | "archived";
  is_active: boolean;
  courses: { id: string; title: string; slug: string }[];
}

interface LibraryFile {
  id: string;
  file_name: string;
  url: string;
  thumbnailUrl?: string;
}

const resizeAndCompressImage = (
  file: File,
  maxWidth = 1600,
  quality = 0.8
): Promise<File> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new window.Image();
      img.src = String(event.target?.result ?? "");
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas context unavailable."));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            if (blob) {
              const resizedFile = new File(
                [blob],
                file.name.replace(/\.[^/.]+$/, "") + ".jpg",
                {
                  type: "image/jpeg",
                  lastModified: Date.now(),
                }
              );
              resolve(resizedFile);
            } else {
              reject(new Error("Canvas conversion to Blob failed."));
            }
          },
          "image/jpeg",
          quality
        );
      };
      img.onerror = (err) => reject(err);
    };
    reader.onerror = (err) => reject(err);
  });
};

export default function LmsAdminPackagesPage() {
  const [packages, setPackages] = useState<PackageRow[]>([]);
  const [courses, setCourses] = useState<LmsCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Form states
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [shortDesc, setShortDesc] = useState("");
  const [desc, setDesc] = useState("");
  const [thumbnailUrl, setThumbnailUrl] = useState("");
  const [price, setPrice] = useState("");
  const [originalPrice, setOriginalPrice] = useState("");
  const [status, setStatus] = useState<"draft" | "published" | "archived">("draft");
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>([]);
  const [courseSearch, setCourseSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Media Library Modal
  const [showLibrary, setShowLibrary] = useState(false);
  const [libraryFiles, setLibraryFiles] = useState<LibraryFile[]>([]);
  const [loadingLibrary, setLoadingLibrary] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [pkgRes, courseRes] = await Promise.all([
        fetch("/api/lms/packages?all=1"),
        fetch("/api/lms/courses?all=1"),
      ]);

      if (pkgRes.ok) {
        const pkgData = await pkgRes.json();
        setPackages(pkgData.packages ?? []);
      } else {
        setError("Failed to load packages.");
      }

      if (courseRes.ok) {
        const courseData = await courseRes.json();
        setCourses(courseData.courses ?? []);
      }
    } catch {
      setError("An error occurred while fetching data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const loadLibraryFiles = async () => {
    setLoadingLibrary(true);
    try {
      const res = await fetch("/api/lms/media");
      if (res.ok) {
        const data = await res.json();
        setLibraryFiles(Array.isArray(data.files) ? data.files : []);
      }
    } catch {
      toast.error("Failed to load media library");
    } finally {
      setLoadingLibrary(false);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");

    try {
      const compressed = await resizeAndCompressImage(file);
      const formData = new FormData();
      formData.append("file", compressed);

      const res = await fetch("/api/lms/media", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Upload failed";
        setError(msg);
        toast.error(msg);
        return;
      }
      const uploadedUrl =
        data.url || (data.fileId ? `https://lh3.googleusercontent.com/d/${data.fileId}=s1600` : "");
      setThumbnailUrl(uploadedUrl);
      toast.success("Thumbnail uploaded!");
    } catch (err: unknown) {
      const msg =
        "Error compressing or uploading image: " +
        (err instanceof Error ? err.message : "Unknown error");
      setError(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const openCreateForm = () => {
    setEditingId(null);
    setTitle("");
    setShortDesc("");
    setDesc("");
    setThumbnailUrl("");
    setPrice("");
    setOriginalPrice("");
    setStatus("draft");
    setSelectedCourseIds([]);
    setCourseSearch("");
    setError("");
    setSuccess("");
    setFormOpen(true);
  };

  const openEditForm = async (pkg: PackageRow) => {
    setLoading(true);
    setEditingId(pkg.id);
    setError("");
    setSuccess("");
    setCourseSearch("");
    try {
      const res = await fetch(`/api/lms/packages/${pkg.id}`);
      if (res.ok) {
        const data = await res.json();
        const fullPkg = data.package;
        setTitle(fullPkg.title || "");
        setShortDesc(fullPkg.short_description || "");
        setDesc(fullPkg.description || "");
        setThumbnailUrl(fullPkg.thumbnail_url || "");
        setPrice(fullPkg.price !== null && fullPkg.price !== undefined ? String(fullPkg.price) : "");
        setOriginalPrice(
          fullPkg.original_price !== null && fullPkg.original_price !== undefined
            ? String(fullPkg.original_price)
            : ""
        );
        setStatus(
          fullPkg.status === "published" || fullPkg.status === "archived"
            ? fullPkg.status
            : fullPkg.is_active
              ? "published"
              : "draft"
        );
        setSelectedCourseIds(Array.isArray(data.course_ids) ? data.course_ids : []);
        setFormOpen(true);
      } else {
        setError("Failed to fetch package details.");
      }
    } catch {
      setError("Error opening edit form.");
    } finally {
      setLoading(false);
    }
  };

  const handleCheckboxChange = (courseId: string) => {
    setSelectedCourseIds((prev) =>
      prev.includes(courseId) ? prev.filter((id) => id !== courseId) : [...prev, courseId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Title is required");
      return;
    }

    setSubmitting(true);
    setError("");
    setSuccess("");

    const payload = {
      title: title.trim(),
      short_description: shortDesc.trim() || null,
      description: desc.trim() || null,
      thumbnail_url: thumbnailUrl.trim() || null,
      price: Number.parseFloat(price) || 0,
      original_price: originalPrice ? Number.parseFloat(originalPrice) : null,
      status,
      course_ids: selectedCourseIds,
    };

    try {
      const url = editingId ? `/api/lms/packages/${editingId}` : "/api/lms/packages";
      const method = editingId ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const msg = editingId
          ? "Package updated successfully!"
          : "Package created successfully!";
        setSuccess(msg);
        toast.success(msg);
        setFormOpen(false);
        await fetchData();
      } else {
        const data = await res.json();
        const msg = data.error || "Failed to save package.";
        setError(msg);
        toast.error(msg);
      }
    } catch {
      setError("Error submitting form.");
      toast.error("Error submitting form.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (pkgId: string) => {
    if (!window.confirm("Are you sure you want to delete this package?")) return;

    setError("");
    setSuccess("");
    try {
      const res = await fetch(`/api/lms/packages/${pkgId}`, {
        method: "DELETE",
      });

      if (res.ok) {
        setSuccess("Package deleted successfully.");
        toast.success("Package deleted successfully.");
        await fetchData();
      } else {
        setError("Failed to delete package.");
        toast.error("Failed to delete package.");
      }
    } catch {
      setError("Error deleting package.");
      toast.error("Error deleting package.");
    }
  };

  const filteredCourses = courses.filter((c) => {
    const q = courseSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      c.title.toLowerCase().includes(q) ||
      (c.category ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="mx-auto max-w-[1000px] px-2 py-2 sm:px-6 sm:py-6">
      {/* Header */}
      <div className="mb-6 border-b border-[#E5E7EB] pb-5">
        <Link
          href="/lms-admin"
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#6B7280] transition-colors hover:text-[#1A1B4B]"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Dashboard
        </Link>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-[26px] font-extrabold text-[#1A1B4B] sm:text-[28px]">
              <Layers className="h-6 w-6 text-[#1A1B4B]" /> Course Packages
            </h1>
            <p className="mt-1 text-sm text-[#6B7280]">
              Group multiple courses manually into bundles with custom pricing.
            </p>
          </div>
          {!formOpen && (
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#FF9F1C] px-6 py-2.5 text-[13px] font-bold text-[#1A1B4B] shadow-sm transition hover:bg-[#f5930e]"
            >
              <Plus className="h-4 w-4" /> New Package
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-5 flex items-center gap-2 rounded-lg border border-[#FCA5A5] bg-[#FEE2E2] px-4 py-3 text-sm font-semibold text-[#991B1B]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="mb-5 flex items-center gap-2 rounded-lg border border-[#6EE7B7] bg-[#D1FAE5] px-4 py-3 text-sm font-semibold text-[#065F46]">
          <Check className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20">
          <Loader2 className="h-9 w-9 animate-spin text-[#FF9F1C]" />
          <p className="mt-3 text-sm text-[#6B7280]">Loading data...</p>
        </div>
      ) : formOpen ? (
        /* Create / Edit Form View */
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-[0_4px_20px_rgba(0,0,0,0.05)] sm:p-8">
          <div className="mb-6 flex items-center justify-between border-b border-[#F3F4F6] pb-4">
            <h2 className="m-0 text-xl font-extrabold text-[#1A1B4B]">
              {editingId ? "Edit Package" : "Create New Package"}
            </h2>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="cursor-pointer rounded-md p-1 text-[#9CA3AF] hover:bg-[#F3F4F6] hover:text-[#4B5563]"
              aria-label="Close form"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-bold text-[#4B5563]">
                Package Title *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="e.g. Complete Wisdom Eye Series"
                className="rounded-lg border-[1.5px] border-[#E5E7EB] px-4 py-3 text-sm text-[#111827] outline-none focus:border-[#FF9F1C]"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-[13px] font-bold text-[#4B5563]">
                  Price (INR) *
                </label>
                <input
                  type="number"
                  min="0"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  required
                  placeholder="499"
                  className="rounded-lg border-[1.5px] border-[#E5E7EB] px-4 py-3 text-sm text-[#111827] outline-none focus:border-[#FF9F1C]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[13px] font-bold text-[#4B5563]">
                  Original Price (INR - Optional)
                </label>
                <input
                  type="number"
                  min="0"
                  value={originalPrice}
                  onChange={(e) => setOriginalPrice(e.target.value)}
                  placeholder="800"
                  className="rounded-lg border-[1.5px] border-[#E5E7EB] px-4 py-3 text-sm text-[#111827] outline-none focus:border-[#FF9F1C]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[13px] font-bold text-[#4B5563]">Status</label>
                <select
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value as "draft" | "published" | "archived")
                  }
                  className="rounded-lg border-[1.5px] border-[#E5E7EB] bg-white px-4 py-3 text-sm text-[#111827] outline-none focus:border-[#FF9F1C]"
                >
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-bold text-[#4B5563]">
                Thumbnail Image
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={thumbnailUrl}
                  onChange={(e) => setThumbnailUrl(e.target.value)}
                  placeholder="Paste Google Drive Link, web image URL, or upload"
                  className="min-w-[240px] flex-1 rounded-lg border-[1.5px] border-[#E5E7EB] px-4 py-3 text-sm text-[#111827] outline-none focus:border-[#FF9F1C]"
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-[1.5px] border-[#BFDBFE] bg-[#EFF6FF] px-[18px] py-3 text-[13px] font-bold text-[#1E40AF] transition hover:bg-[#DBEAFE] disabled:opacity-60"
                >
                  {uploading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Uploading...
                    </>
                  ) : (
                    <>
                      <ImageIcon className="h-3.5 w-3.5" /> Upload Image
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    loadLibraryFiles();
                    setShowLibrary(true);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-[1.5px] border-[#D1D5DB] bg-[#F3F4F6] px-[18px] py-3 text-[13px] font-bold text-[#374151] transition hover:bg-[#E5E7EB]"
                >
                  <FolderOpen className="h-3.5 w-3.5 text-amber-600" /> Library
                </button>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleUpload}
                  accept="image/*"
                  className="hidden"
                />
              </div>

              {thumbnailUrl && (
                <div className="mt-2.5 flex w-fit items-center gap-3 rounded-lg border border-[#E5E7EB] bg-[#FAF9F6] p-2.5">
                  <img
                    src={formatImageUrl(thumbnailUrl)}
                    alt="Thumbnail preview"
                    referrerPolicy="no-referrer"
                    className="h-[60px] w-[80px] rounded border border-[#D1D5DB] bg-white object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => setThumbnailUrl("")}
                    className="cursor-pointer text-xs font-bold text-[#EF4444] hover:underline"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-bold text-[#4B5563]">
                Short Description (Shown on cards)
              </label>
              <textarea
                value={shortDesc}
                onChange={(e) => setShortDesc(e.target.value)}
                rows={2}
                placeholder="Brief summary of the package..."
                className="resize-y rounded-lg border-[1.5px] border-[#E5E7EB] px-4 py-3 text-sm text-[#111827] outline-none focus:border-[#FF9F1C]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-bold text-[#4B5563]">
                Full Description (HTML or raw text)
              </label>
              <textarea
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                rows={4}
                placeholder="Detailed outline, benefits, and course details..."
                className="resize-y rounded-lg border-[1.5px] border-[#E5E7EB] px-4 py-3 text-sm text-[#111827] outline-none focus:border-[#FF9F1C]"
              />
            </div>

            {/* Manual Course Selection Checklist */}
            <div className="rounded-xl border-[1.5px] border-[#FF9F1C] bg-[#FAF9F6] p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-[15px] font-bold text-[#1A1B4B]">
                  <BookOpen className="h-[18px] w-[18px]" /> Select Courses to include in this
                  Package:
                  {selectedCourseIds.length > 0 && (
                    <span className="rounded-full bg-[#FF9F1C] px-2.5 py-0.5 text-xs font-bold text-[#1A1B4B]">
                      {selectedCourseIds.length} selected
                    </span>
                  )}
                </label>
                {courses.length > 6 && (
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
                    <input
                      type="text"
                      value={courseSearch}
                      onChange={(e) => setCourseSearch(e.target.value)}
                      placeholder="Filter courses..."
                      className="w-full rounded-lg border border-[#E5E7EB] bg-white py-1.5 pl-8 pr-3 text-xs text-[#111827] outline-none focus:border-[#FF9F1C]"
                    />
                  </div>
                )}
              </div>

              {courses.length === 0 ? (
                <p className="text-[13px] text-[#6B7280]">
                  No courses available. Create a course first!
                </p>
              ) : filteredCourses.length === 0 ? (
                <p className="text-[13px] text-[#6B7280]">
                  No courses match &ldquo;{courseSearch}&rdquo;.
                </p>
              ) : (
                <div className="mt-2 grid max-h-[340px] grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredCourses.map((course) => {
                    const checked = selectedCourseIds.includes(course.id);
                    return (
                      <label
                        key={course.id}
                        className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition ${
                          checked
                            ? "border-[#FF9F1C] bg-[#FFFBEB]"
                            : "border-[#E5E7EB] bg-white hover:border-[#D1D5DB]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleCheckboxChange(course.id)}
                          className="mt-1 h-4 w-4 shrink-0 accent-[#FF9F1C]"
                        />
                        <div className="flex min-w-0 flex-col">
                          <span className="text-[13px] font-bold leading-snug text-[#1A1B4B]">
                            {course.title}
                          </span>
                          <span className="mt-1 text-[11px] font-semibold uppercase text-[#6B7280]">
                            {course.category || "General"} •{" "}
                            {Number(course.price) === 0 ? "Free" : `₹${course.price}`}
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mt-3 flex justify-end gap-3 border-t border-[#F3F4F6] pt-5">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="cursor-pointer rounded-lg bg-[#F3F4F6] px-6 py-2.5 text-[13px] font-bold text-[#4B5563] hover:bg-[#E5E7EB]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#1A1B4B] px-7 py-2.5 text-[13px] font-bold text-white hover:bg-[#242663] disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  "Save Package"
                )}
              </button>
            </div>
          </form>
        </div>
      ) : (
        /* Package List View */
        <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-[0_2px_12px_rgba(0,0,0,0.04)]">
          {packages.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <Layers className="mx-auto mb-4 h-12 w-12 text-[#D1D5DB]" />
              <h3 className="mb-2 text-lg font-bold text-[#1A1B4B]">
                No Packages Created Yet
              </h3>
              <p className="mb-5 text-sm text-[#6B7280]">
                Create packages to bundle multiple courses for student enrollment.
              </p>
              <button
                type="button"
                onClick={openCreateForm}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#FF9F1C] px-6 py-2.5 text-[13px] font-bold text-[#1A1B4B] hover:bg-[#f5930e]"
              >
                <Plus className="h-4 w-4" /> Create Your First Package
              </button>
            </div>
          ) : (
            <div className="flex flex-col">
              <div className="hidden grid-cols-[2.5fr_1fr_1fr_1.2fr] gap-4 border-b border-[#E5E7EB] bg-[#FAF9F6] px-6 py-4 text-[11px] font-extrabold uppercase tracking-wider text-[#9CA3AF] md:grid">
                <span>Package Info</span>
                <span>Price</span>
                <span>Status</span>
                <span className="text-right">Actions</span>
              </div>
              {packages.map((pkg) => {
                const pkgStatus =
                  pkg.status || (pkg.is_active ? "published" : "draft");
                return (
                  <div
                    key={pkg.id}
                    className="grid grid-cols-1 items-center gap-3 border-b border-[#F3F4F6] px-4 py-4 last:border-b-0 md:grid-cols-[2.5fr_1fr_1fr_1.2fr] md:gap-4 md:px-6 md:py-5"
                  >
                    <div className="flex items-center gap-4">
                      {pkg.thumbnail_url && (
                        <img
                          src={formatImageUrl(pkg.thumbnail_url)}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="h-12 w-12 shrink-0 rounded-md border border-[#E5E7EB] bg-[#FAF8F5] object-contain"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="mb-1 text-[15px] font-bold text-[#1A1B4B]">
                          {pkg.title}
                        </div>
                        <div className="line-clamp-1 text-xs text-[#6B7280]">
                          {pkg.short_description ||
                            pkg.description ||
                            "No description provided"}
                        </div>
                      </div>
                    </div>

                    <div className="text-[15px] text-[#1A1B4B]">
                      <strong>₹{pkg.price}</strong>
                      {pkg.original_price && (
                        <span className="ml-1.5 text-xs text-[#9CA3AF] line-through">
                          ₹{pkg.original_price}
                        </span>
                      )}
                    </div>

                    <div>
                      <span
                        className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-bold uppercase ${
                          pkgStatus === "published"
                            ? "bg-[#D1FAE5] text-[#065F46]"
                            : pkgStatus === "archived"
                              ? "bg-[#F3F4F6] text-[#374151]"
                              : "bg-[#FEF3C7] text-[#92400E]"
                        }`}
                      >
                        {pkgStatus}
                      </span>
                    </div>

                    <div className="flex justify-start gap-2 md:justify-end">
                      <button
                        type="button"
                        onClick={() => openEditForm(pkg)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[#1A1B4B]/[0.06] px-3 py-1.5 text-xs font-bold text-[#1A1B4B] hover:bg-[#1A1B4B]/10"
                      >
                        <Edit2 className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(pkg.id)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[#EF4444]/10 px-3 py-1.5 text-xs font-bold text-[#EF4444] hover:bg-[#EF4444]/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Media Library Selector Modal */}
      {showLibrary && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-5"
          onClick={() => setShowLibrary(false)}
        >
          <div
            className="w-full max-w-[680px] rounded-[20px] bg-white p-7 shadow-[0_20px_60px_rgba(0,0,0,0.2)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h3 className="m-0 text-lg font-extrabold text-[#1A1B4B]">
                  Media Library
                </h3>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Choose a previously uploaded image for your package thumbnail.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLibrary(false)}
                className="cursor-pointer text-xl text-[#9CA3AF] hover:text-[#4B5563]"
              >
                ×
              </button>
            </div>

            {loadingLibrary ? (
              <div className="flex h-[200px] items-center justify-center gap-2 text-sm text-[#9CA3AF]">
                <Loader2 className="h-5 w-5 animate-spin text-[#FF9F1C]" />
                Loading media library...
              </div>
            ) : libraryFiles.length === 0 ? (
              <div className="px-5 py-10 text-center text-sm text-[#9CA3AF]">
                No uploaded files found in your library yet. Upload your first image
                above!
              </div>
            ) : (
              <div className="grid max-h-[320px] grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-3 overflow-y-auto p-1">
                {libraryFiles.map((file) => (
                  <button
                    type="button"
                    key={file.id}
                    onClick={() => {
                      setThumbnailUrl(file.url);
                      setShowLibrary(false);
                    }}
                    className="cursor-pointer overflow-hidden rounded-[10px] border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] text-left transition hover:border-[#FF9F1C]"
                  >
                    <img
                      src={formatImageUrl(file.url)}
                      alt={file.file_name}
                      referrerPolicy="no-referrer"
                      className="h-[90px] w-full object-cover"
                    />
                    <div className="truncate p-2 text-[11px] text-[#374151]">
                      {file.file_name}
                    </div>
                  </button>
                ))}
              </div>
            )}

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowLibrary(false)}
                className="cursor-pointer rounded-lg bg-[#F3F4F6] px-6 py-2.5 text-[13px] font-bold text-[#4B5563] hover:bg-[#E5E7EB]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
