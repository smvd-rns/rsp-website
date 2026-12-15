"use client";

import {
  ArrowLeft,
  BookOpen,
  Check,
  Clipboard,
  Download,
  Layers,
  Loader2,
  Save,
  Search,
  Sparkles,
  Tag,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { LmsCourse } from "@/lib/lms-types";

interface PackageOption {
  id: string;
  title: string;
  price: string | number;
  courses: { id: string; title: string }[];
}

interface GeneratedCoupon {
  id: string;
  code: string;
  type: string;
  discount_value: string;
  max_uses?: number | null;
  valid_until?: string | null;
}

export default function NewCouponPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"single" | "bulk">("single");
  const [courses, setCourses] = useState<LmsCourse[]>([]);
  const [packages, setPackages] = useState<PackageOption[]>([]);
  const [loadingTargets, setLoadingTargets] = useState(true);
  const [selectedCourses, setSelectedCourses] = useState<string[]>([]);
  const [selectedPackages, setSelectedPackages] = useState<string[]>([]);
  const [courseSearch, setCourseSearch] = useState("");
  const [saving, setSaving] = useState(false);

  const [singleForm, setSingleForm] = useState({
    code: "",
    description: "",
    type: "percent",
    discount_value: "50",
    applies_to: "all",
    max_uses: "",
    valid_until: "",
  });

  const [bulkForm, setBulkForm] = useState({
    prefix: "RSP",
    quantity: "25",
    type: "free",
    discount_value: "0",
    applies_to: "all",
    max_uses: "1",
    valid_until: "",
  });

  const [bulkResult, setBulkResult] = useState<GeneratedCoupon[] | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/lms/courses?all=1").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/lms/packages?all=1").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([cData, pData]) => {
        if (cData?.courses) setCourses(cData.courses);
        if (pData?.packages) setPackages(pData.packages);
      })
      .finally(() => setLoadingTargets(false));
  }, []);

  const toggleCourse = (id: string) => {
    setSelectedCourses((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  };

  const togglePackage = (id: string) => {
    setSelectedPackages((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  };

  const generateRandomCode = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let rand = "";
    for (let i = 0; i < 6; i++) {
      rand += chars[Math.floor(Math.random() * chars.length)];
    }
    setSingleForm((p) => ({ ...p, code: `RSP${rand}` }));
  };

  const handleCreateSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleForm.code.trim()) return;
    if (
      singleForm.applies_to === "specific" &&
      selectedCourses.length === 0 &&
      selectedPackages.length === 0
    ) {
      toast.error("Select at least one course or package");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/lms/admin/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...singleForm,
          discount_value: Number.parseFloat(singleForm.discount_value) || 0,
          max_uses: singleForm.max_uses ? Number.parseInt(singleForm.max_uses, 10) : null,
          course_ids: singleForm.applies_to === "specific" ? selectedCourses : [],
          package_ids: singleForm.applies_to === "specific" ? selectedPackages : [],
        }),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success("Coupon created successfully!");
        router.push("/lms-admin/coupons");
      } else {
        toast.error(data.error || "Failed to create coupon");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleBulkGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      bulkForm.applies_to === "specific" &&
      selectedCourses.length === 0 &&
      selectedPackages.length === 0
    ) {
      toast.error("Select at least one course or package");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/lms/admin/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "bulk_generate",
          ...bulkForm,
          quantity: Number.parseInt(bulkForm.quantity, 10) || 10,
          discount_value: Number.parseFloat(bulkForm.discount_value) || 0,
          max_uses: bulkForm.max_uses ? Number.parseInt(bulkForm.max_uses, 10) : null,
          course_ids: bulkForm.applies_to === "specific" ? selectedCourses : [],
          package_ids: bulkForm.applies_to === "specific" ? selectedPackages : [],
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setBulkResult(data.coupons ?? []);
        toast.success(`Generated ${data.coupons?.length ?? 0} coupons!`);
      } else {
        toast.error(data.error || "Bulk generation failed");
      }
    } finally {
      setSaving(false);
    }
  };

  const downloadCsv = () => {
    if (!bulkResult) return;
    const csv = ["Code,Type,Discount,Max Uses,Valid Until"]
      .concat(
        bulkResult.map(
          (c) =>
            `${c.code},${c.type},${c.discount_value},${c.max_uses ?? "unlimited"},${
              c.valid_until ? new Date(c.valid_until).toLocaleDateString() : "never"
            }`
        )
      )
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vouchers-${bulkForm.prefix}-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeAppliesTo = mode === "single" ? singleForm.applies_to : bulkForm.applies_to;
  const filteredCourses = courses.filter((c) => {
    const q = courseSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      c.title.toLowerCase().includes(q) ||
      (c.category ?? "").toLowerCase().includes(q)
    );
  });

  const renderEligibilitySelector = () => (
    <div className="space-y-5 rounded-xl border-[1.5px] border-[#FF9F1C] bg-[#FAF9F6] p-4 sm:p-5">
      {/* Packages & Bundles Section */}
      <div>
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#1A1B4B]">
            <Layers className="h-4 w-4 text-[#FF9F1C]" />
            Eligible Packages &amp; Bundles
            {selectedPackages.length > 0 && (
              <span className="rounded-full bg-[#FF9F1C] px-2.5 py-0.5 text-[11px] font-bold text-[#1A1B4B]">
                {selectedPackages.length} selected
              </span>
            )}
          </div>
          {packages.length > 0 && (
            <button
              type="button"
              onClick={() =>
                setSelectedPackages(
                  selectedPackages.length === packages.length ? [] : packages.map((p) => p.id)
                )
              }
              className="cursor-pointer text-xs font-bold text-[#1A1B4B] hover:underline"
            >
              {selectedPackages.length === packages.length ? "Clear Packages" : "Select All Packages"}
            </button>
          )}
        </div>

        {loadingTargets ? (
          <div className="flex items-center gap-2 text-xs text-[#6B7280]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FF9F1C]" /> Loading packages...
          </div>
        ) : packages.length === 0 ? (
          <p className="text-xs text-[#6B7280]">No packages created yet.</p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {packages.map((pkg) => {
              const checked = selectedPackages.includes(pkg.id);
              return (
                <label
                  key={pkg.id}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition ${
                    checked
                      ? "border-[#FF9F1C] bg-[#FFFBEB]"
                      : "border-[#E5E7EB] bg-white hover:border-[#D1D5DB]"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => togglePackage(pkg.id)}
                    className="mt-1 h-4 w-4 shrink-0 accent-[#FF9F1C]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-bold leading-snug text-[#1A1B4B]">
                      {pkg.title}
                    </div>
                    <div className="mt-1 text-[11px] font-semibold uppercase text-[#6B7280]">
                      Bundle • {pkg.courses?.length ?? 0} courses • ₹{pkg.price}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        )}
      </div>

      {/* Individual Courses Section */}
      <div className="border-t border-[#E5E7EB] pt-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#1A1B4B]">
            <BookOpen className="h-4 w-4 text-[#FF9F1C]" />
            Eligible Individual Courses
            {selectedCourses.length > 0 && (
              <span className="rounded-full bg-[#FF9F1C] px-2.5 py-0.5 text-[11px] font-bold text-[#1A1B4B]">
                {selectedCourses.length} selected
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {courses.length > 6 && (
              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
                <input
                  type="text"
                  value={courseSearch}
                  onChange={(e) => setCourseSearch(e.target.value)}
                  placeholder="Filter courses..."
                  className="w-full rounded-lg border border-[#E5E7EB] bg-white py-1.5 pl-8 pr-3 text-xs text-[#111827] outline-none focus:border-[#FF9F1C]"
                />
              </div>
            )}
            {courses.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setSelectedCourses(
                    selectedCourses.length === courses.length ? [] : courses.map((c) => c.id)
                  )
                }
                className="cursor-pointer text-xs font-bold text-[#1A1B4B] hover:underline"
              >
                {selectedCourses.length === courses.length ? "Clear Courses" : "Select All"}
              </button>
            )}
          </div>
        </div>

        {loadingTargets ? (
          <div className="flex items-center gap-2 text-xs text-[#6B7280]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FF9F1C]" /> Loading courses...
          </div>
        ) : courses.length === 0 ? (
          <p className="text-xs text-[#6B7280]">No courses available.</p>
        ) : filteredCourses.length === 0 ? (
          <p className="text-xs text-[#6B7280]">No courses match &ldquo;{courseSearch}&rdquo;.</p>
        ) : (
          <div className="grid max-h-[300px] grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCourses.map((c) => {
              const checked = selectedCourses.includes(c.id);
              return (
                <label
                  key={c.id}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition ${
                    checked
                      ? "border-[#FF9F1C] bg-[#FFFBEB]"
                      : "border-[#E5E7EB] bg-white hover:border-[#D1D5DB]"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleCourse(c.id)}
                    className="mt-1 h-4 w-4 shrink-0 accent-[#FF9F1C]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-bold leading-snug text-[#1A1B4B]">
                      {c.title}
                    </div>
                    <div className="mt-1 text-[11px] font-semibold uppercase text-[#6B7280]">
                      {c.category || "General"} • {Number(c.price) === 0 ? "Free" : `₹${c.price}`}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-[1000px] px-2 py-2 sm:px-6 sm:py-6">
      {/* Header */}
      <div className="mb-6 border-b border-[#E5E7EB] pb-5">
        <Link
          href="/lms-admin/coupons"
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#6B7280] transition-colors hover:text-[#1A1B4B]"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Coupons
        </Link>
        <h1 className="mt-3 flex items-center gap-2 text-[24px] font-extrabold text-[#1A1B4B] sm:text-[28px]">
          <Tag className="h-6 w-6 text-[#FF9F1C]" /> Create Promo Vouchers
        </h1>
        <p className="mt-1 text-sm text-[#6B7280]">
          Create discount coupons or bulk free-entry vouchers for individual courses or bundle packages.
        </p>
      </div>

      {/* Mode Switcher Tabs */}
      {!bulkResult && (
        <div className="mb-6 inline-flex flex-wrap gap-1 rounded-xl border border-[#E5E7EB] bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setMode("single")}
            className={`cursor-pointer rounded-lg px-4 py-2 text-xs font-bold transition sm:text-sm ${
              mode === "single"
                ? "bg-[#1A1B4B] text-white shadow-xs"
                : "text-[#6B7280] hover:text-[#1A1B4B]"
            }`}
          >
            Single Coupon Code
          </button>
          <button
            type="button"
            onClick={() => setMode("bulk")}
            className={`cursor-pointer rounded-lg px-4 py-2 text-xs font-bold transition sm:text-sm ${
              mode === "bulk"
                ? "bg-[#1A1B4B] text-white shadow-xs"
                : "text-[#6B7280] hover:text-[#1A1B4B]"
            }`}
          >
            Bulk Generate Vouchers
          </button>
        </div>
      )}

      {/* Main Card */}
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-[0_4px_20px_rgba(0,0,0,0.05)] sm:p-8">
        {bulkResult ? (
          <div className="space-y-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#DCFCE7]">
              <Check className="h-7 w-7 text-[#10B981]" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-[#1A1B4B]">
                Bulk Generation Successful!
              </h2>
              <p className="mt-1 text-sm text-[#6B7280]">
                Successfully generated {bulkResult.length} unique voucher codes.
              </p>
            </div>

            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={downloadCsv}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#1A1B4B] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#252766] sm:text-sm"
              >
                <Download className="h-4 w-4" /> Download as CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(bulkResult.map((c) => c.code).join("\n"));
                  toast.success("Copied all generated codes!");
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2.5 text-xs font-bold text-[#1A1B4B] hover:bg-[#F3F4F6] sm:text-sm"
              >
                <Clipboard className="h-4 w-4" /> Copy All Codes
              </button>
            </div>

            <div className="grid max-h-60 grid-cols-2 gap-2 overflow-y-auto rounded-xl border border-[#E5E7EB] bg-[#FAF9F6] p-4 sm:grid-cols-4 md:grid-cols-5">
              {bulkResult.map((c) => (
                <div
                  key={c.id}
                  className="rounded-lg border border-amber-200 bg-[#FEF3C7] px-2.5 py-1.5 text-center font-mono text-xs font-bold text-[#92400E]"
                >
                  {c.code}
                </div>
              ))}
            </div>

            <div className="flex justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setBulkResult(null)}
                className="cursor-pointer rounded-lg bg-[#F3F4F6] px-5 py-2.5 text-xs font-bold text-[#4B5563] hover:bg-[#E5E7EB]"
              >
                Generate More
              </button>
              <Link
                href="/lms-admin/coupons"
                className="inline-flex items-center rounded-lg bg-[#FF9F1C] px-5 py-2.5 text-xs font-bold text-[#1A1B4B] hover:bg-[#f5930e]"
              >
                Done &amp; View All Coupons
              </Link>
            </div>
          </div>
        ) : mode === "single" ? (
          <form onSubmit={handleCreateSingle} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[13px] font-bold text-[#4B5563]">
                  Coupon Code *
                </label>
                <div className="flex gap-2">
                  <input
                    required
                    placeholder="e.g. WISDOM50"
                    value={singleForm.code}
                    onChange={(e) =>
                      setSingleForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))
                    }
                    className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3.5 py-2.5 font-mono text-sm text-[#111827] outline-none focus:border-[#FF9F1C]"
                  />
                  <button
                    type="button"
                    onClick={generateRandomCode}
                    title="Generate random code"
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#F3F4F6] px-3 text-xs font-bold text-[#1A1B4B] hover:bg-[#E5E7EB]"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#FF9F1C]" /> Random
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[13px] font-bold text-[#4B5563]">
                  Discount Type
                </label>
                <select
                  value={singleForm.type}
                  onChange={(e) => setSingleForm((p) => ({ ...p, type: e.target.value }))}
                  className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#111827] outline-none focus:border-[#FF9F1C]"
                >
                  <option value="percent">Percentage Off (%)</option>
                  <option value="fixed">Fixed Amount Off (₹)</option>
                  <option value="free">100% Free Entry (0 price)</option>
                </select>
              </div>

              {singleForm.type !== "free" && (
                <div>
                  <label className="mb-1.5 block text-[13px] font-bold text-[#4B5563]">
                    Discount Value *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    placeholder={singleForm.type === "percent" ? "e.g. 50" : "e.g. 200"}
                    value={singleForm.discount_value}
                    onChange={(e) =>
                      setSingleForm((p) => ({ ...p, discount_value: e.target.value }))
                    }
                    className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-[#111827] outline-none focus:border-[#FF9F1C]"
                  />
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-[13px] font-bold text-[#4B5563]">
                  Campaign Description
                </label>
                <input
                  placeholder="e.g. GAME Bundle Festival Offer"
                  value={singleForm.description}
                  onChange={(e) =>
                    setSingleForm((p) => ({ ...p, description: e.target.value }))
                  }
                  className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-[#111827] outline-none focus:border-[#FF9F1C]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[13px] font-bold text-[#4B5563]">
                  Max Uses Limit (empty for unlimited)
                </label>
                <input
                  type="number"
                  min="1"
                  placeholder="Unlimited"
                  value={singleForm.max_uses}
                  onChange={(e) => setSingleForm((p) => ({ ...p, max_uses: e.target.value }))}
                  className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-[#111827] outline-none focus:border-[#FF9F1C]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[13px] font-bold text-[#4B5563]">
                  Expiration Date (empty for never)
                </label>
                <input
                  type="date"
                  value={singleForm.valid_until}
                  onChange={(e) =>
                    setSingleForm((p) => ({ ...p, valid_until: e.target.value }))
                  }
                  className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-[#111827] outline-none focus:border-[#FF9F1C]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-[13px] font-bold text-[#4B5563]">
                  Coupon Scope
                </label>
                <select
                  value={singleForm.applies_to}
                  onChange={(e) =>
                    setSingleForm((p) => ({ ...p, applies_to: e.target.value }))
                  }
                  className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#111827] outline-none focus:border-[#FF9F1C]"
                >
                  <option value="all">Applies to All Courses &amp; Packages</option>
                  <option value="specific">Applies Only to Specific Courses / Packages</option>
                </select>
              </div>
            </div>

            {activeAppliesTo === "specific" && renderEligibilitySelector()}

            <div className="flex justify-end gap-3 border-t border-[#F3F4F6] pt-5">
              <Link
                href="/lms-admin/coupons"
                className="rounded-lg bg-[#F3F4F6] px-6 py-2.5 text-[13px] font-bold text-[#4B5563] hover:bg-[#E5E7EB]"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#1A1B4B] px-7 py-2.5 text-[13px] font-bold text-white hover:bg-[#242663] disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Create Coupon
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleBulkGenerate} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[13px] font-bold text-[#4B5563]">
                  Batch Prefix *
                </label>
                <input
                  required
                  placeholder="e.g. RSP"
                  value={bulkForm.prefix}
                  onChange={(e) =>
                    setBulkForm((p) => ({ ...p, prefix: e.target.value.toUpperCase() }))
                  }
                  className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3.5 py-2.5 font-mono text-sm text-[#111827] outline-none focus:border-[#FF9F1C]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[13px] font-bold text-[#4B5563]">
                  Quantity (max 200)
                </label>
                <input
                  type="number"
                  min="1"
                  max="200"
                  value={bulkForm.quantity}
                  onChange={(e) => setBulkForm((p) => ({ ...p, quantity: e.target.value }))}
                  className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-[#111827] outline-none focus:border-[#FF9F1C]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[13px] font-bold text-[#4B5563]">
                  Voucher Type
                </label>
                <select
                  value={bulkForm.type}
                  onChange={(e) => setBulkForm((p) => ({ ...p, type: e.target.value }))}
                  className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#111827] outline-none focus:border-[#FF9F1C]"
                >
                  <option value="free">100% Free Entry</option>
                  <option value="percent">Percentage Off (%)</option>
                  <option value="fixed">Fixed Amount Off (₹)</option>
                </select>
              </div>

              {bulkForm.type !== "free" && (
                <div>
                  <label className="mb-1.5 block text-[13px] font-bold text-[#4B5563]">
                    Discount Value *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={bulkForm.discount_value}
                    onChange={(e) =>
                      setBulkForm((p) => ({ ...p, discount_value: e.target.value }))
                    }
                    className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-[#111827] outline-none focus:border-[#FF9F1C]"
                  />
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-[13px] font-bold text-[#4B5563]">
                  Max Uses per Voucher
                </label>
                <input
                  type="number"
                  min="1"
                  placeholder="1"
                  value={bulkForm.max_uses}
                  onChange={(e) => setBulkForm((p) => ({ ...p, max_uses: e.target.value }))}
                  className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-[#111827] outline-none focus:border-[#FF9F1C]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[13px] font-bold text-[#4B5563]">
                  Expiration Date (optional)
                </label>
                <input
                  type="date"
                  value={bulkForm.valid_until}
                  onChange={(e) =>
                    setBulkForm((p) => ({ ...p, valid_until: e.target.value }))
                  }
                  className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-[#111827] outline-none focus:border-[#FF9F1C]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-[13px] font-bold text-[#4B5563]">
                  Voucher Scope
                </label>
                <select
                  value={bulkForm.applies_to}
                  onChange={(e) =>
                    setBulkForm((p) => ({ ...p, applies_to: e.target.value }))
                  }
                  className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#111827] outline-none focus:border-[#FF9F1C]"
                >
                  <option value="all">Applies to All Courses &amp; Packages</option>
                  <option value="specific">Applies Only to Specific Courses / Packages</option>
                </select>
              </div>
            </div>

            {activeAppliesTo === "specific" && renderEligibilitySelector()}

            <div className="flex justify-end gap-3 border-t border-[#F3F4F6] pt-5">
              <Link
                href="/lms-admin/coupons"
                className="rounded-lg bg-[#F3F4F6] px-6 py-2.5 text-[13px] font-bold text-[#4B5563] hover:bg-[#E5E7EB]"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#FF9F1C] px-7 py-2.5 text-[13px] font-bold text-[#1A1B4B] hover:bg-[#f5930e] disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  "Generate Voucher Batch"
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
