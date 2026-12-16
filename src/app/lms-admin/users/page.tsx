"use client";

import {
  BookOpen,
  ChevronRight,
  Filter,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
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
import type { LmsRole } from "@/lib/lms-auth";
import { UserEnrollmentsDialog } from "./_components/user-enrollments-dialog";

interface RoleUserRow {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  status: string | null;
  created_at: string | null;
  platform_role: number;
  lms_role: LmsRole;
  enrolled_count: number;
}

const ROLE_PILL_STYLE: Record<LmsRole, string> = {
  admin: "bg-amber-50 text-amber-700 border-amber-200",
  course_builder: "bg-blue-50 text-blue-700 border-blue-200",
  evaluator: "bg-purple-50 text-purple-700 border-purple-200",
  student: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

export default function LmsAdminUsersPage() {
  const [users, setUsers] = useState<RoleUserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [roleCounts, setRoleCounts] = useState<{
    admin: number;
    course_builder: number;
    evaluator: number;
    student: number;
  }>({
    admin: 0,
    course_builder: 0,
    evaluator: 0,
    student: 0,
  });
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [enrollmentFilter, setEnrollmentFilter] = useState<
    "all" | "enrolled" | "none"
  >("all");
  const [enrolledUsersCount, setEnrolledUsersCount] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [loading, setLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState<RoleUserRow | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        q,
        role: roleFilter,
        enrollment: enrollmentFilter,
        page: String(page),
        limit: String(limit),
      });
      const res = await fetch(`/api/lms/admin/roles?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users ?? []);
        setTotal(Number(data.total ?? 0));
        if (data.roleCounts) setRoleCounts(data.roleCounts);
        if (typeof data.enrolledUsersCount === "number") {
          setEnrolledUsersCount(data.enrolledUsersCount);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [q, roleFilter, enrollmentFilter, page, limit]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleRoleChange = async (userId: number, lmsRole: LmsRole) => {
    const res = await fetch("/api/lms/admin/roles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, lmsRole }),
    });
    if (res.ok) {
      toast.success("Role updated");
      await loadUsers();
    } else {
      toast.error("Failed to update role");
    }
  };

  const toggleRoleFilter = (role: string) => {
    setPage(1);
    setRoleFilter((prev) => (prev === role ? "all" : role));
  };

  const hasActiveFilters =
    q.trim().length > 0 || roleFilter !== "all" || enrollmentFilter !== "all";

  const clearAllFilters = () => {
    setPage(1);
    setQ("");
    setRoleFilter("all");
    setEnrollmentFilter("all");
  };

  const totalAccounts =
    roleCounts.admin +
    roleCounts.course_builder +
    roleCounts.evaluator +
    roleCounts.student;
  const startRow = total === 0 ? 0 : (page - 1) * limit + 1;
  const endRow = Math.min(total, page * limit);

  const rolePills: Array<{
    key: string;
    label: string;
    count: number;
    activeClass: string;
    idleClass: string;
  }> = [
    {
      key: "all",
      label: "All",
      count: totalAccounts,
      activeClass: "bg-slate-900 text-white border-slate-900 shadow-xs",
      idleClass: "bg-white text-slate-700 border-slate-200 hover:bg-slate-50",
    },
    {
      key: "admin",
      label: "Admin",
      count: roleCounts.admin,
      activeClass: "bg-amber-600 text-white border-amber-600 shadow-xs",
      idleClass:
        "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100/70",
    },
    {
      key: "course_builder",
      label: "Builder",
      count: roleCounts.course_builder,
      activeClass: "bg-blue-600 text-white border-blue-600 shadow-xs",
      idleClass:
        "bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100/70",
    },
    {
      key: "evaluator",
      label: "Evaluator",
      count: roleCounts.evaluator,
      activeClass: "bg-purple-600 text-white border-purple-600 shadow-xs",
      idleClass:
        "bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100/70",
    },
    {
      key: "student",
      label: "Student",
      count: roleCounts.student,
      activeClass: "bg-emerald-600 text-white border-emerald-600 shadow-xs",
      idleClass:
        "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100/70",
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-extrabold text-[#1A1B4B]">
            User Management
          </h1>
          <p className="text-sm text-slate-500">
            {totalAccounts} registered accounts · click any user to view or
            manage their courses
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={loadUsers}
          className="bg-white"
        >
          <RefreshCw
            className={`mr-1.5 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
          />
          Refresh
        </Button>
      </div>

      {/* Interactive Role Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {rolePills.map((pill) => {
          const isActive = roleFilter === pill.key;
          return (
            <button
              key={pill.key}
              type="button"
              onClick={() =>
                pill.key === "all"
                  ? (() => {
                      setPage(1);
                      setRoleFilter("all");
                    })()
                  : toggleRoleFilter(pill.key)
              }
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all cursor-pointer ${
                isActive ? pill.activeClass : pill.idleClass
              }`}
            >
              <span>{pill.label}</span>
              <span className="opacity-75">· {pill.count}</span>
            </button>
          );
        })}
      </div>

      <Card className="lms-card overflow-hidden bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
          <div className="relative w-full max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search by name or email..."
              value={q}
              onChange={(e) => {
                setPage(1);
                setQ(e.target.value);
              }}
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-sm text-slate-600">
            {/* Enrollment Filter Toggle */}
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              <span className="hidden items-center gap-1 px-2 text-slate-400 sm:inline-flex">
                <Filter className="h-3 w-3" />
              </span>
              {(
                [
                  { id: "all", label: "All" },
                  { id: "enrolled", label: `Enrolled (${enrolledUsersCount})` },
                  { id: "none", label: "No Courses" },
                ] as const
              ).map((opt) => {
                const active = enrollmentFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setPage(1);
                      setEnrollmentFilter(opt.id);
                    }}
                    className={`rounded-md px-2.5 py-1 font-medium transition-all cursor-pointer ${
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
              value={roleFilter}
              onValueChange={(v) => {
                setPage(1);
                setRoleFilter(v);
              }}
            >
              <SelectTrigger className="h-8 w-36 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Roles</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
                <SelectItem value="course_builder">Course Builder</SelectItem>
                <SelectItem value="evaluator">Evaluator</SelectItem>
                <SelectItem value="student">Student</SelectItem>
              </SelectContent>
            </Select>

            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearAllFilters}
                className="h-8 px-2 text-xs text-slate-500 hover:text-slate-900"
              >
                <X className="mr-1 h-3.5 w-3.5" />
                Clear
              </Button>
            )}
          </div>
        </div>

        <div className="responsive-table-wrapper">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Joined</th>
                <th className="px-4 py-3">Courses</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody
              className={`divide-y divide-slate-100 transition-opacity duration-150 ${
                loading && users.length > 0 ? "opacity-55" : "opacity-100"
              }`}
            >
              {loading && users.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-slate-400"
                  >
                    Loading users...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-slate-400"
                  >
                    No users found.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const initial = (u.name || u.email || "?")
                    .trim()
                    .charAt(0)
                    .toUpperCase();
                  return (
                    <tr
                      key={u.id}
                      onClick={() => setSelectedUser(u)}
                      className="group cursor-pointer transition-colors hover:bg-slate-50/80"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                            {initial}
                          </div>
                          <span className="font-semibold text-slate-900">
                            {u.name || "—"}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{u.email}</td>
                      <td className="px-4 py-3 text-slate-600">
                        {u.phone || "—"}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {u.created_at
                          ? new Date(u.created_at).toLocaleDateString()
                          : "—"}
                      </td>
                      <td className="px-4 py-3">
                        {(() => {
                          const count = Number(u.enrolled_count ?? 0);
                          return (
                            <Badge
                              variant="outline"
                              className={
                                count > 0
                                  ? "border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-medium"
                                  : "border-slate-200 bg-slate-50 text-slate-500 text-xs font-medium"
                              }
                            >
                              <BookOpen className="mr-1 h-3 w-3" />
                              {count} {count === 1 ? "course" : "courses"}
                            </Badge>
                          );
                        })()}
                      </td>
                      <td
                        className="px-4 py-3"
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                      >
                        <Select
                          value={u.lms_role}
                          disabled={u.platform_role === 1}
                          onValueChange={(v) =>
                            handleRoleChange(u.id, v as LmsRole)
                          }
                        >
                          <SelectTrigger
                            className={`h-8 w-36 text-xs font-medium ${ROLE_PILL_STYLE[u.lms_role]}`}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="student">Student</SelectItem>
                            <SelectItem value="evaluator">Evaluator</SelectItem>
                            <SelectItem value="course_builder">
                              Course Builder
                            </SelectItem>
                            <SelectItem value="admin">Admin</SelectItem>
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-between gap-2">
                          <Badge
                            variant="outline"
                            className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs"
                          >
                            ● {u.status || "Active"}
                          </Badge>
                          <ChevronRight className="h-4 w-4 text-slate-300 transition-transform group-hover:translate-x-0.5" />
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span>Show</span>
            <Select
              value={String(limit)}
              onValueChange={(v) => {
                setPage(1);
                setLimit(Number(v));
              }}
            >
              <SelectTrigger className="h-7 w-16 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="10">10</SelectItem>
                <SelectItem value="25">25</SelectItem>
                <SelectItem value="50">50</SelectItem>
              </SelectContent>
            </Select>
            <span>per page</span>
          </div>

          <div className="flex items-center gap-2">
            <span>
              Showing {startRow}–{endRow} of {total}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={endRow >= total}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </Card>

      <UserEnrollmentsDialog
        user={selectedUser}
        open={selectedUser !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedUser(null);
        }}
        onEnrollmentsChanged={loadUsers}
      />
    </div>
  );
}
