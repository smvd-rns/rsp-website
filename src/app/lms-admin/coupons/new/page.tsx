"use client";

import { ArrowLeft, Clipboard, Download, Loader2, Save } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { LmsCourse } from "@/lib/lms-types";

interface GeneratedCoupon {
  id: string;
  code: string;
  type: string;
  discount_value: string;
}

export default function NewCouponPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"single" | "bulk">("single");
  const [courses, setCourses] = useState<LmsCourse[]>([]);
  const [selectedCourses, setSelectedCourses] = useState<string[]>([]);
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
    fetch("/api/lms/courses?all=1")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.courses && setCourses(d.courses));
  }, []);

  const toggleCourse = (id: string) => {
    setSelectedCourses((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  };

  const handleCreateSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleForm.code.trim()) return;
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
        }),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success("Coupon created!");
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
    const csv = ["Code,Type,Discount"]
      .concat(bulkResult.map((c) => `${c.code},${c.type},${c.discount_value}`))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `coupons-${bulkForm.prefix}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeAppliesTo = mode === "single" ? singleForm.applies_to : bulkForm.applies_to;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <Link
          href="/lms-admin/coupons"
          className="mb-2 inline-flex items-center gap-1.5 text-[13px] text-[#6B7280] hover:text-[#1A1B4B]"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Coupons
        </Link>
        <h1 className="text-[22px] font-extrabold text-[#111827]">
          Create Coupon / Bulk Generate
        </h1>
      </div>

      <div className="inline-flex rounded-xl bg-white p-1 shadow-xs">
        <button
          type="button"
          onClick={() => setMode("single")}
          className={`rounded-lg px-4 py-2 text-sm font-bold ${
            mode === "single" ? "bg-[#1A1B4B] text-white" : "text-[#6B7280]"
          }`}
        >
          Single Coupon
        </button>
        <button
          type="button"
          onClick={() => setMode("bulk")}
          className={`rounded-lg px-4 py-2 text-sm font-bold ${
            mode === "bulk" ? "bg-[#1A1B4B] text-white" : "text-[#6B7280]"
          }`}
        >
          Bulk Generate Vouchers
        </button>
      </div>

      {mode === "single" ? (
        <form onSubmit={handleCreateSingle} className="lms-card space-y-4 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#374151]">Coupon Code *</label>
              <input
                required
                placeholder="e.g. GITA100"
                value={singleForm.code}
                onChange={(e) => setSingleForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2.5 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#374151]">Discount Type</label>
              <select
                value={singleForm.type}
                onChange={(e) => setSingleForm((p) => ({ ...p, type: e.target.value }))}
                className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2.5 text-sm"
              >
                <option value="percent">Percentage (%)</option>
                <option value="fixed">Fixed Amount (₹)</option>
                <option value="free">100% Free Entry</option>
              </select>
            </div>
            {singleForm.type !== "free" && (
              <div>
                <label className="mb-1 block text-xs font-bold text-[#374151]">Discount Value</label>
                <input
                  type="number"
                  value={singleForm.discount_value}
                  onChange={(e) => setSingleForm((p) => ({ ...p, discount_value: e.target.value }))}
                  className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2.5 text-sm"
                />
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-bold text-[#374151]">Max Uses (optional)</label>
              <input
                type="number"
                placeholder="Unlimited"
                value={singleForm.max_uses}
                onChange={(e) => setSingleForm((p) => ({ ...p, max_uses: e.target.value }))}
                className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#374151]">Applies To</label>
              <select
                value={singleForm.applies_to}
                onChange={(e) => setSingleForm((p) => ({ ...p, applies_to: e.target.value }))}
                className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2.5 text-sm"
              >
                <option value="all">All Courses</option>
                <option value="specific">Specific Courses</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#374151]">Valid Until</label>
              <input
                type="date"
                value={singleForm.valid_until}
                onChange={(e) => setSingleForm((p) => ({ ...p, valid_until: e.target.value }))}
                className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2.5 text-sm"
              />
            </div>
          </div>

          {activeAppliesTo === "specific" && (
            <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3">
              <div className="mb-2 text-xs font-bold text-[#374151]">Select Courses:</div>
              <div className="flex flex-wrap gap-2">
                {courses.map((c) => (
                  <label key={c.id} className="flex cursor-pointer items-center gap-1.5 rounded border bg-white px-2.5 py-1 text-xs">
                    <input
                      type="checkbox"
                      checked={selectedCourses.includes(c.id)}
                      onChange={() => toggleCourse(c.id)}
                    />
                    {c.title}
                  </label>
                ))}
              </div>
            </div>
          )}

          <button type="submit" disabled={saving} className="lms-btn-gold">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Create Coupon
          </button>
        </form>
      ) : (
        <form onSubmit={handleBulkGenerate} className="lms-card space-y-4 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#374151]">Batch Prefix *</label>
              <input
                required
                value={bulkForm.prefix}
                onChange={(e) => setBulkForm((p) => ({ ...p, prefix: e.target.value.toUpperCase() }))}
                className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2.5 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#374151]">Quantity (max 200)</label>
              <input
                type="number"
                min="1"
                max="200"
                value={bulkForm.quantity}
                onChange={(e) => setBulkForm((p) => ({ ...p, quantity: e.target.value }))}
                className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#374151]">Voucher Type</label>
              <select
                value={bulkForm.type}
                onChange={(e) => setBulkForm((p) => ({ ...p, type: e.target.value }))}
                className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2.5 text-sm"
              >
                <option value="free">100% Free Entry</option>
                <option value="percent">Percentage (%)</option>
                <option value="fixed">Fixed Amount (₹)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#374151]">Applies To</label>
              <select
                value={bulkForm.applies_to}
                onChange={(e) => setBulkForm((p) => ({ ...p, applies_to: e.target.value }))}
                className="w-full rounded-lg border-[1.5px] border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2.5 text-sm"
              >
                <option value="all">All Courses</option>
                <option value="specific">Specific Courses</option>
              </select>
            </div>
          </div>

          {activeAppliesTo === "specific" && (
            <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3">
              <div className="mb-2 text-xs font-bold text-[#374151]">Select Courses:</div>
              <div className="flex flex-wrap gap-2">
                {courses.map((c) => (
                  <label key={c.id} className="flex cursor-pointer items-center gap-1.5 rounded border bg-white px-2.5 py-1 text-xs">
                    <input
                      type="checkbox"
                      checked={selectedCourses.includes(c.id)}
                      onChange={() => toggleCourse(c.id)}
                    />
                    {c.title}
                  </label>
                ))}
              </div>
            </div>
          )}

          <button type="submit" disabled={saving} className="lms-btn-gold">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Generate Voucher Batch"}
          </button>

          {bulkResult && (
            <div className="space-y-3 border-t pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-[#16A34A]">
                  Generated {bulkResult.length} codes
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(bulkResult.map((c) => c.code).join("\n"));
                      toast.success("Copied all codes!");
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold"
                  >
                    <Clipboard className="h-3.5 w-3.5" /> Copy All
                  </button>
                  <button
                    type="button"
                    onClick={downloadCsv}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#1A1B4B] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <Download className="h-3.5 w-3.5" /> Download CSV
                  </button>
                </div>
              </div>
              <div className="grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto sm:grid-cols-4">
                {bulkResult.map((c) => (
                  <div
                    key={c.id}
                    className="rounded bg-[#FEF3C7] px-2.5 py-1 text-center font-mono text-xs font-bold text-[#92400E]"
                  >
                    {c.code}
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
