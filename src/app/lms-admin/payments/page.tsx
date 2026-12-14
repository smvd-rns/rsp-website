"use client";

import { CreditCard, DollarSign, Search, Tag, TrendingUp } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface PaymentRow {
  id: string;
  student_name: string;
  student_email: string;
  student_phone: string | null;
  course_title: string;
  original_amount: string;
  discount_amount: string;
  final_amount: string;
  coupon_code: string | null;
  razorpay_payment_id: string | null;
  status: string;
  created_at: string;
}

export default function LmsAdminPaymentsPage() {
  const [summary, setSummary] = useState({ totalIncome: 0, totalSales: 0, totalDiscount: 0 });
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [search, setSearch] = useState("");

  useEffect(() => {
    fetch("/api/lms/admin/payments")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setSummary(d.summary ?? { totalIncome: 0, totalSales: 0, totalDiscount: 0 });
          setPayments(d.payments ?? []);
        }
      });
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return payments;
    return payments.filter(
      (p) =>
        p.student_name.toLowerCase().includes(q) ||
        p.student_email.toLowerCase().includes(q) ||
        p.course_title.toLowerCase().includes(q) ||
        (p.coupon_code ?? "").toLowerCase().includes(q) ||
        (p.razorpay_payment_id ?? "").toLowerCase().includes(q)
    );
  }, [payments, search]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[22px] font-extrabold text-[#1A1B4B]">Payments &amp; Sales Ledger</h1>
        <p className="text-sm text-slate-500">
          Track course enrollments, coupon codes applied, and revenue transactions
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="flex items-center justify-between p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <DollarSign className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[11px] font-semibold uppercase text-slate-400">Total Income</div>
              <div className="text-2xl font-bold text-slate-900">₹{summary.totalIncome}</div>
            </div>
          </div>
          <Badge className="bg-emerald-50 text-emerald-700 hover:bg-emerald-50">
            <TrendingUp className="mr-1 h-3 w-3" /> Live
          </Badge>
        </Card>

        <Card className="flex items-center gap-3 p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
            <CreditCard className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase text-slate-400">Total Sales</div>
            <div className="text-2xl font-bold text-slate-900">
              {summary.totalSales} enrollments
            </div>
          </div>
        </Card>

        <Card className="flex items-center gap-3 p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-600">
            <Tag className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase text-slate-400">
              Total Discount Given
            </div>
            <div className="text-2xl font-bold text-slate-900">₹{summary.totalDiscount}</div>
          </div>
        </Card>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder="Search student, course, coupon, or payment ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="bg-white pl-9"
          />
        </div>
        <span className="text-xs text-slate-500">{filtered.length} transactions logged</span>
      </div>

      <Card className="lms-card overflow-hidden bg-white">
        <div className="responsive-table-wrapper">
        <table className="w-full min-w-[780px] text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Student</th>
              <th className="px-4 py-3">Course Title</th>
              <th className="px-4 py-3">Final Amount</th>
              <th className="px-4 py-3">Breakdown</th>
              <th className="px-4 py-3">Promo Code</th>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                  No transactions found.
                </td>
              </tr>
            ) : (
              filtered.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{p.student_name}</div>
                    <div className="text-xs text-slate-400">{p.student_email}</div>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-800">{p.course_title}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    {Number(p.final_amount) === 0 ? "Free" : `₹${p.final_amount}`}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div className="text-slate-500">Original: ₹{p.original_amount}</div>
                    {Number(p.discount_amount) > 0 && (
                      <div className="text-emerald-600">Discount: -₹{p.discount_amount}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs font-mono text-slate-600">
                    {p.coupon_code || "—"}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {new Date(p.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3">
                    <Badge
                      className={
                        p.status === "success"
                          ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-100"
                          : "bg-amber-100 text-amber-700 hover:bg-amber-100"
                      }
                    >
                      {p.status.toUpperCase()}
                    </Badge>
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
