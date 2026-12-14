"use client";

import { Plus, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface CouponRow {
  id: string;
  code: string;
  description: string | null;
  type: string;
  discount_value: string;
  applies_to: string;
  uses_count: number;
  max_uses: number | null;
  is_active: boolean;
}

export default function LmsAdminCouponsPage() {
  const [coupons, setCoupons] = useState<CouponRow[]>([]);
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [code, setCode] = useState("");
  const [type, setType] = useState<"percent" | "fixed" | "free">("percent");
  const [val, setVal] = useState("100");

  const load = async () => {
    const res = await fetch("/api/lms/admin/coupons");
    if (res.ok) setCoupons((await res.json()).coupons ?? []);
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return coupons;
    return coupons.filter(
      (c) => c.code.toLowerCase().includes(q) || (c.description ?? "").toLowerCase().includes(q)
    );
  }, [coupons, search]);

  const handleCreate = async () => {
    if (!code.trim()) return;
    const res = await fetch("/api/lms/admin/coupons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, type, discountValue: Number(val || 0) }),
    });
    if (res.ok) {
      toast.success("Coupon created");
      setCode("");
      setShowCreate(false);
      await load();
    } else {
      toast.error("Failed to create coupon");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#1e293b]">Coupons &amp; Offers</h1>
          <p className="text-sm text-slate-500">
            Manage promo codes, direct discounts, and free entry vouchers
          </p>
        </div>
        <Link
          href="/lms-admin/coupons/new"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" /> Create Coupon / Bulk Generate
        </Link>
      </div>

      {showCreate && (
        <Card className="bg-white p-4">
          <div className="flex flex-wrap gap-2">
            <Input
              placeholder="COUPONCODE"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className="w-48"
            />
            <Select value={type} onValueChange={(v) => setType(v as "percent" | "fixed" | "free")}>
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="percent">Percent %</SelectItem>
                <SelectItem value="fixed">Fixed ₹</SelectItem>
                <SelectItem value="free">100% Free</SelectItem>
              </SelectContent>
            </Select>
            <Input type="number" value={val} onChange={(e) => setVal(e.target.value)} className="w-28" />
            <Button onClick={handleCreate}>Save Coupon</Button>
          </div>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder="Search coupon code or description..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="bg-white pl-9"
          />
        </div>
        <span className="text-xs text-slate-500">{filtered.length} coupons found</span>
      </div>

      <Card className="overflow-hidden bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Code / Campaign</th>
                <th className="px-4 py-3">Discount</th>
                <th className="px-4 py-3">Scope</th>
                <th className="px-4 py-3">Usage</th>
                <th className="px-4 py-3">Validity</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No coupons created yet.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <span className="inline-block rounded bg-amber-50 px-2.5 py-1 font-mono text-xs font-bold text-amber-700">
                        {c.code}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {c.type === "free"
                        ? "100% Free"
                        : c.type === "percent"
                          ? `${c.discount_value}% Off`
                          : `₹${c.discount_value} Off`}
                    </td>
                    <td className="px-4 py-3">
                      <Badge className="bg-indigo-50 text-indigo-700 hover:bg-indigo-50">
                        {c.applies_to === "specific" ? "Specific" : "All Courses"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {c.uses_count} {c.max_uses ? `/ ${c.max_uses} max` : ""}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">Always Valid</td>
                    <td className="px-4 py-3">
                      <Badge className="bg-emerald-50 text-emerald-700 hover:bg-emerald-50">
                        Active
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={async () => {
                          await fetch(`/api/lms/admin/coupons?id=${c.id}`, { method: "DELETE" });
                          setCoupons((prev) => prev.filter((x) => x.id !== c.id));
                        }}
                      >
                        <Trash2 className="h-4 w-4 text-slate-400 hover:text-destructive" />
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
