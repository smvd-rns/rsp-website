"use client";

import {
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  DollarSign,
  Download,
  Package,
  RefreshCw,
  Search,
  Tag,
  TrendingUp,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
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

const formatINR = (value: number | string) => {
  const num = Number(value || 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
};

const toISODate = (d: Date) => d.toISOString().slice(0, 10);

const STATUS_STYLE: Record<string, string> = {
  success: "border-emerald-200 bg-emerald-50 text-emerald-700",
  failed: "border-rose-200 bg-rose-50 text-rose-700",
  pending: "border-amber-200 bg-amber-50 text-amber-700",
  created: "border-slate-200 bg-slate-50 text-slate-600",
};

export default function LmsAdminPaymentsPage() {
  const [summary, setSummary] = useState({
    totalIncome: 0,
    totalSales: 0,
    totalDiscount: 0,
  });
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "paid" | "free">("all");
  const [couponFilter, setCouponFilter] = useState<
    "all" | "with_coupon" | "without_coupon"
  >("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        q: search,
        status: statusFilter,
        type: typeFilter,
        coupon: couponFilter,
        from: fromDate,
        to: toDate,
        page: String(page),
        limit: String(limit),
      });
      const res = await fetch(`/api/lms/admin/payments?${params.toString()}`);
      if (res.ok) {
        const d = await res.json();
        setSummary(
          d.summary ?? { totalIncome: 0, totalSales: 0, totalDiscount: 0 },
        );
        setPayments(d.payments ?? []);
        setTotal(Number(d.total ?? 0));
      }
    } finally {
      setLoading(false);
    }
  }, [
    search,
    statusFilter,
    typeFilter,
    couponFilter,
    fromDate,
    toDate,
    page,
    limit,
  ]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const hasActiveFilters =
    search.trim().length > 0 ||
    statusFilter !== "all" ||
    typeFilter !== "all" ||
    couponFilter !== "all" ||
    fromDate.length > 0 ||
    toDate.length > 0;

  const clearFilters = () => {
    setPage(1);
    setSearch("");
    setStatusFilter("all");
    setTypeFilter("all");
    setCouponFilter("all");
    setFromDate("");
    setToDate("");
  };

  const applyDatePreset = (days: number | null) => {
    setPage(1);
    if (days === null) {
      setFromDate("");
      setToDate("");
      return;
    }
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - days);
    setFromDate(toISODate(start));
    setToDate(toISODate(end));
  };

  const handleExportCsv = () => {
    const headers = [
      "Student Name",
      "Student Email",
      "Course",
      "Original Amount",
      "Discount Amount",
      "Final Amount",
      "Coupon Code",
      "Payment ID",
      "Status",
      "Date",
    ];
    const escapeCsv = (v: string | number | null | undefined) =>
      `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = payments.map((p) =>
      [
        p.student_name,
        p.student_email,
        p.course_title,
        p.original_amount,
        p.discount_amount,
        p.final_amount,
        p.coupon_code ?? "",
        p.razorpay_payment_id ?? "",
        p.status,
        p.created_at,
      ]
        .map(escapeCsv)
        .join(","),
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `lms-payments-page-${page}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const startRow = total === 0 ? 0 : (page - 1) * limit + 1;
  const endRow = Math.min(total, page * limit);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-extrabold text-[#1A1B4B]">
            Payments &amp; Sales Ledger
          </h1>
          <p className="text-sm text-slate-500">
            Track course enrollments, coupon codes applied, and revenue
            transactions
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={payments.length === 0}
            className="bg-white"
          >
            <Download className="mr-1.5 h-3.5 w-3.5" />
            Export CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={loadPayments}
            className="bg-white"
          >
            <RefreshCw
              className={`mr-1.5 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="lms-card flex items-center justify-between border-l-4 border-l-amber-500 bg-white p-5">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-200/70">
              <DollarSign className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Total Income
              </div>
              <div className="text-2xl font-extrabold text-slate-900">
                {formatINR(summary.totalIncome)}
              </div>
              <div className="text-[11px] text-slate-400">
                Verified successful revenue
              </div>
            </div>
          </div>
          <Badge className="bg-emerald-50 text-emerald-700 hover:bg-emerald-50">
            <TrendingUp className="mr-1 h-3 w-3" /> Live
          </Badge>
        </Card>

        <Card className="lms-card flex items-center gap-3.5 border-l-4 border-l-blue-500 bg-white p-5">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-200/70">
            <CreditCard className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Total Sales
            </div>
            <div className="text-2xl font-extrabold text-slate-900">
              {summary.totalSales}{" "}
              <span className="text-sm font-semibold text-slate-500">
                enrollments
              </span>
            </div>
            <div className="text-[11px] text-slate-400">
              Completed course checkouts
            </div>
          </div>
        </Card>

        <Card className="lms-card flex items-center gap-3.5 border-l-4 border-l-teal-500 bg-white p-5">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-600 ring-1 ring-teal-200/70">
            <Tag className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Total Discount Given
            </div>
            <div className="text-2xl font-extrabold text-slate-900">
              {formatINR(summary.totalDiscount)}
            </div>
            <div className="text-[11px] text-slate-400">
              Promo &amp; coupon savings
            </div>
          </div>
        </Card>
      </div>

      {/* Main Ledger Card */}
      <Card className="lms-card overflow-hidden bg-white">
        {/* Status Pills + Quick Date Presets */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/50 px-4 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-slate-400">
              Status:
            </span>
            {[
              { key: "all", label: "All" },
              { key: "success", label: "Success" },
              { key: "pending", label: "Pending" },
              { key: "failed", label: "Failed" },
            ].map((s) => {
              const active = statusFilter === s.key;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => {
                    setPage(1);
                    setStatusFilter(s.key);
                  }}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-all ${
                    active
                      ? "border-slate-900 bg-slate-900 text-white shadow-2xs"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="mr-1 inline-flex items-center gap-1 text-slate-400">
              <Calendar className="h-3.5 w-3.5" />
              Range:
            </span>
            {[
              { label: "All Time", days: null },
              { label: "Today", days: 0 },
              { label: "7D", days: 7 },
              { label: "30D", days: 30 },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyDatePreset(preset.days)}
                className="cursor-pointer rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search & Secondary Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
          <div className="relative w-full max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search student, course, coupon, or payment ID..."
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              className="bg-white pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Paid / Free Toggle */}
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "paid", label: "Paid" },
                  { id: "free", label: "Free" },
                ] as const
              ).map((opt) => {
                const active = typeFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setPage(1);
                      setTypeFilter(opt.id);
                    }}
                    className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-all ${
                      active
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <Select
              value={couponFilter}
              onValueChange={(v) => {
                setPage(1);
                setCouponFilter(v as "all" | "with_coupon" | "without_coupon");
              }}
            >
              <SelectTrigger className="h-8 w-36 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Coupons</SelectItem>
                <SelectItem value="with_coupon">With Coupon</SelectItem>
                <SelectItem value="without_coupon">No Coupon</SelectItem>
              </SelectContent>
            </Select>

            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Input
                type="date"
                aria-label="From date"
                value={fromDate}
                onChange={(e) => {
                  setPage(1);
                  setFromDate(e.target.value);
                }}
                className="h-8 w-34 text-xs text-slate-700"
              />
              <span>–</span>
              <Input
                type="date"
                aria-label="To date"
                value={toDate}
                onChange={(e) => {
                  setPage(1);
                  setToDate(e.target.value);
                }}
                className="h-8 w-34 text-xs text-slate-700"
              />
            </div>

            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearFilters}
                className="h-8 px-2 text-xs text-slate-500 hover:text-slate-900"
              >
                <X className="mr-1 h-3.5 w-3.5" />
                Clear
              </Button>
            )}
          </div>
        </div>

        {/* Table */}
        <div className="responsive-table-wrapper">
          <table className="w-full min-w-[880px] table-fixed text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="w-[22%] px-4 py-3">Student</th>
                <th className="w-[24%] px-4 py-3">Course / Bundle</th>
                <th className="w-[11%] px-4 py-3">Final Amount</th>
                <th className="w-[13%] px-4 py-3">Breakdown</th>
                <th className="w-[11%] px-4 py-3">Promo Code</th>
                <th className="w-[11%] px-4 py-3">Date &amp; Ref</th>
                <th className="w-[8%] px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody
              className={`divide-y divide-slate-100 transition-opacity duration-150 ${
                loading && payments.length > 0 ? "opacity-55" : "opacity-100"
              }`}
            >
              {loading && payments.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-slate-400"
                  >
                    Loading transactions...
                  </td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-slate-400"
                  >
                    No transactions match the current filters.
                  </td>
                </tr>
              ) : (
                payments.map((p) => {
                  const initial = (p.student_name || p.student_email || "?")
                    .trim()
                    .charAt(0)
                    .toUpperCase();
                  const isBundle = p.course_title.includes("(Bundle)");
                  const isFree = Number(p.final_amount) === 0;
                  const dt = new Date(p.created_at);

                  return (
                    <tr
                      key={p.id}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                            {initial}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-slate-900">
                              {p.student_name || "—"}
                            </div>
                            <div className="truncate text-xs text-slate-400">
                              {p.student_email}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                              isBundle
                                ? "bg-purple-50 text-purple-600"
                                : "bg-indigo-50 text-indigo-600"
                            }`}
                          >
                            {isBundle ? (
                              <Package className="h-3.5 w-3.5" />
                            ) : (
                              <BookOpen className="h-3.5 w-3.5" />
                            )}
                          </span>
                          <span className="font-medium text-slate-800">
                            {p.course_title}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {isFree ? (
                          <Badge
                            variant="outline"
                            className="border-slate-200 bg-slate-50 text-xs font-medium text-slate-600"
                          >
                            Free
                          </Badge>
                        ) : (
                          <span className="font-bold text-slate-900">
                            {formatINR(p.final_amount)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="text-slate-500">
                          Orig: {formatINR(p.original_amount)}
                        </div>
                        {Number(p.discount_amount) > 0 && (
                          <div className="font-medium text-emerald-600">
                            Disc: -{formatINR(p.discount_amount)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {p.coupon_code ? (
                          <Badge
                            variant="outline"
                            className="border-teal-200 bg-teal-50 font-mono text-[11px] font-semibold text-teal-700"
                          >
                            <Tag className="mr-1 h-2.5 w-2.5" />
                            {p.coupon_code}
                          </Badge>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-medium text-slate-700">
                          {dt.toLocaleDateString()}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {dt.toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                          {p.razorpay_payment_id
                            ? ` · ${p.razorpay_payment_id}`
                            : ""}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant="outline"
                          className={`text-[11px] font-semibold capitalize ${
                            STATUS_STYLE[p.status] ?? STATUS_STYLE.created
                          }`}
                        >
                          ● {p.status}
                        </Badge>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/40 px-4 py-3 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span>Show</span>
            <Select
              value={String(limit)}
              onValueChange={(v) => {
                setPage(1);
                setLimit(Number(v));
              }}
            >
              <SelectTrigger className="h-7 w-18 bg-white text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="20">20</SelectItem>
                <SelectItem value="50">50</SelectItem>
                <SelectItem value="100">100</SelectItem>
              </SelectContent>
            </Select>
            <span>per page</span>
          </div>

          <div className="flex items-center gap-2">
            <span>
              Showing <strong className="text-slate-700">{startRow}</strong>–
              <strong className="text-slate-700">{endRow}</strong> of{" "}
              <strong className="text-slate-700">{total}</strong> (Page {page}{" "}
              of {totalPages})
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-7 bg-white px-2.5 text-xs"
            >
              <ChevronLeft className="mr-1 h-3.5 w-3.5" />
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={endRow >= total}
              onClick={() => setPage((p) => p + 1)}
              className="h-7 bg-white px-2.5 text-xs"
            >
              Next
              <ChevronRight className="ml-1 h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
