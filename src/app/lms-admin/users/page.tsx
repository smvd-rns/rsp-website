"use client";

import { RefreshCw, Search } from "lucide-react";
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

interface RoleUserRow {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  status: string | null;
  created_at: string | null;
  platform_role: number;
  lms_role: LmsRole;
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
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [loading, setLoading] = useState(true);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        q,
        role: roleFilter,
        page: String(page),
        limit: String(limit),
      });
      const res = await fetch(`/api/lms/admin/roles?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users ?? []);
        setTotal(Number(data.total ?? 0));
        if (data.roleCounts) setRoleCounts(data.roleCounts);
      }
    } finally {
      setLoading(false);
    }
  }, [q, roleFilter, page, limit]);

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

  const totalAccounts =
    roleCounts.admin + roleCounts.course_builder + roleCounts.evaluator + roleCounts.student;
  const startRow = total === 0 ? 0 : (page - 1) * limit + 1;
  const endRow = Math.min(total, page * limit);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-extrabold text-[#1A1B4B]">User Management</h1>
          <p className="text-sm text-slate-500">
            {totalAccounts} registered accounts · manage roles and access
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadUsers} className="bg-white">
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
          Refresh
        </Button>
      </div>

      {/* Role Summary Pills */}
      <div className="flex flex-wrap gap-2">
        <Badge variant="outline" className="bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 border-amber-200">
          Admin · {roleCounts.admin}
        </Badge>
        <Badge variant="outline" className="bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700 border-blue-200">
          Builder · {roleCounts.course_builder}
        </Badge>
        <Badge variant="outline" className="bg-purple-50 px-3 py-1 text-xs font-medium text-purple-700 border-purple-200">
          Evaluator · {roleCounts.evaluator}
        </Badge>
        <Badge variant="outline" className="bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 border-emerald-200">
          Student · {roleCounts.student}
        </Badge>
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

          <div className="flex items-center gap-2 text-sm text-slate-600">
            <span>Role:</span>
            <Select
              value={roleFilter}
              onValueChange={(v) => {
                setPage(1);
                setRoleFilter(v);
              }}
            >
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Users</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
                <SelectItem value="course_builder">Course Builder</SelectItem>
                <SelectItem value="evaluator">Evaluator</SelectItem>
                <SelectItem value="student">Student</SelectItem>
              </SelectContent>
            </Select>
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
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    Loading users...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    No users found.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const initial = (u.name || u.email || "?").trim().charAt(0).toUpperCase();
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                            {initial}
                          </div>
                          <span className="font-semibold text-slate-900">{u.name || "—"}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{u.email}</td>
                      <td className="px-4 py-3 text-slate-600">{u.phone || "—"}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {u.created_at ? new Date(u.created_at).toLocaleDateString() : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <Select
                          value={u.lms_role}
                          disabled={u.platform_role === 1}
                          onValueChange={(v) => handleRoleChange(u.id, v as LmsRole)}
                        >
                          <SelectTrigger
                            className={`h-8 w-36 text-xs font-medium ${ROLE_PILL_STYLE[u.lms_role]}`}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="student">Student</SelectItem>
                            <SelectItem value="evaluator">Evaluator</SelectItem>
                            <SelectItem value="course_builder">Course Builder</SelectItem>
                            <SelectItem value="admin">Admin</SelectItem>
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant="outline"
                          className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs"
                        >
                          ● {u.status || "Active"}
                        </Badge>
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
    </div>
  );
}
