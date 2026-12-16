"use client";

import {
  BookOpen,
  Calendar,
  CheckCircle2,
  GraduationCap,
  Loader2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface UserSummary {
  id: number;
  name: string;
  email: string;
  phone: string | null;
}

interface EnrolledCourse {
  id: string;
  course_id: string;
  title: string;
  slug: string;
  category: string | null;
  level: string | null;
  price: number;
  amount_paid: number;
  course_status: string;
  enrolled_at: string | null;
  percent_complete: number;
  lessons_completed: number;
  total_lessons: number;
}

interface AvailableCourse {
  id: string;
  title: string;
  slug: string;
  price: number;
  status: string;
  category: string | null;
  level: string | null;
  total_lessons: number;
}

interface UserEnrollmentsDialogProps {
  user: UserSummary | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEnrollmentsChanged: () => void;
}

export const UserEnrollmentsDialog = ({
  user,
  open,
  onOpenChange,
  onEnrollmentsChanged,
}: UserEnrollmentsDialogProps) => {
  const [enrollments, setEnrollments] = useState<EnrolledCourse[]>([]);
  const [availableCourses, setAvailableCourses] = useState<AvailableCourse[]>(
    [],
  );
  const [selectedCourseId, setSelectedCourseId] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [removingCourseId, setRemovingCourseId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  const loadEnrollments = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/lms/admin/users/${user.id}/enrollments`);
      if (!res.ok) {
        toast.error("Failed to load user courses");
        return;
      }
      const data = await res.json();
      setEnrollments(data.enrollments ?? []);
      setAvailableCourses(data.availableCourses ?? []);
      setSelectedCourseId("");
      setConfirmRemoveId(null);
    } catch {
      toast.error("Failed to load user courses");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (open && user) {
      loadEnrollments();
    }
  }, [open, user, loadEnrollments]);

  const stats = useMemo(() => {
    const count = enrollments.length;
    const totalPaid = enrollments.reduce(
      (sum, e) => sum + Number(e.amount_paid || 0),
      0,
    );
    const avgProgress =
      count > 0
        ? Math.round(
            enrollments.reduce(
              (sum, e) => sum + Number(e.percent_complete || 0),
              0,
            ) / count,
          )
        : 0;
    return { count, totalPaid, avgProgress };
  }, [enrollments]);

  const handleAddCourse = async () => {
    if (!user || !selectedCourseId) return;
    setAdding(true);
    try {
      const res = await fetch(`/api/lms/admin/users/${user.id}/enrollments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId: selectedCourseId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Failed to add course");
        return;
      }
      toast.success(
        `Added "${data.courseTitle || "course"}" to ${user.name || user.email}`,
      );
      await loadEnrollments();
      onEnrollmentsChanged();
    } catch {
      toast.error("Failed to add course");
    } finally {
      setAdding(false);
    }
  };

  const handleRemoveCourse = async (courseId: string, courseTitle: string) => {
    if (!user) return;
    setRemovingCourseId(courseId);
    try {
      const res = await fetch(
        `/api/lms/admin/users/${user.id}/enrollments?courseId=${encodeURIComponent(courseId)}`,
        { method: "DELETE" },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Failed to remove course");
        return;
      }
      toast.success(`Removed "${courseTitle}" from ${user.name || user.email}`);
      await loadEnrollments();
      onEnrollmentsChanged();
    } catch {
      toast.error("Failed to remove course");
    } finally {
      setRemovingCourseId(null);
      setConfirmRemoveId(null);
    }
  };

  const initial = (user?.name || user?.email || "?")
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        maxW="42rem"
        className="max-h-[88vh] overflow-x-hidden overflow-y-auto p-0"
      >
        <DialogHeader className="border-b border-border bg-muted/35 px-6 py-4">
          <div className="flex min-w-0 items-center gap-3.5 pr-8">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-base font-bold text-primary ring-1 ring-primary/20">
              {initial}
            </div>
            <div className="min-w-0 flex-1">
              <DialogTitle className="truncate text-base font-bold text-foreground">
                {user?.name || "Unnamed User"}
              </DialogTitle>
              <DialogDescription className="truncate text-xs text-muted-foreground">
                {user?.email}
                {user?.phone ? ` · ${user.phone}` : ""}
              </DialogDescription>
            </div>
          </div>

          {/* Quick Profile Stats */}
          <div className="mt-3 grid grid-cols-3 gap-2 pt-1">
            <div className="rounded-lg border border-border bg-background px-3 py-2">
              <div className="text-[11px] font-medium text-muted-foreground">
                Courses
              </div>
              <div className="text-sm font-bold text-foreground">
                {stats.count}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-background px-3 py-2">
              <div className="text-[11px] font-medium text-muted-foreground">
                Avg Progress
              </div>
              <div className="text-sm font-bold text-foreground">
                {stats.avgProgress}%
              </div>
            </div>
            <div className="rounded-lg border border-border bg-background px-3 py-2">
              <div className="text-[11px] font-medium text-muted-foreground">
                Total Paid
              </div>
              <div className="text-sm font-bold text-foreground">
                ₹{stats.totalPaid}
              </div>
            </div>
          </div>
        </DialogHeader>

        <div className="min-w-0 space-y-5 px-6 py-5">
          {/* Add Course Section */}
          <div className="min-w-0 rounded-xl border border-border bg-muted/25 p-4">
            <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <Plus className="h-3.5 w-3.5 text-primary" />
              <span>Grant Course Access</span>
            </div>
            {availableCourses.length === 0 && !loading ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>
                  This user is already enrolled in all available courses.
                </span>
              </div>
            ) : (
              <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
                <div className="min-w-0 flex-1">
                  <Select
                    value={selectedCourseId}
                    onValueChange={setSelectedCourseId}
                    disabled={loading || adding}
                  >
                    <SelectTrigger className="w-full min-w-0 bg-background">
                      <SelectValue placeholder="Select a course to enroll..." />
                    </SelectTrigger>
                    <SelectContent className="max-w-[calc(100vw-3rem)]">
                      {availableCourses.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.title}
                          {c.status !== "published" ? ` (${c.status})` : ""}
                          {c.price > 0 ? ` — ₹${c.price}` : " — Free"}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={!selectedCourseId || adding || loading}
                  onClick={handleAddCourse}
                  className="h-9 shrink-0 px-4"
                >
                  {adding ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  Add Course
                </Button>
              </div>
            )}
          </div>

          {/* Enrolled Courses List */}
          <div className="min-w-0">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-foreground">
                Enrolled Courses ({enrollments.length})
              </h3>
            </div>

            {loading ? (
              <div className="flex items-center justify-center rounded-xl border border-border py-10 text-sm text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading courses...
              </div>
            ) : enrollments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border py-10 text-center">
                <BookOpen className="mx-auto mb-2 h-7 w-7 text-muted-foreground/50" />
                <p className="text-sm font-medium text-muted-foreground">
                  No enrolled courses yet
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Select a course above to grant access to this user.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {enrollments.map((enr) => {
                  const isConfirming = confirmRemoveId === enr.course_id;
                  const isRemoving = removingCourseId === enr.course_id;
                  const pct = Math.min(
                    100,
                    Math.max(0, Number(enr.percent_complete || 0)),
                  );

                  return (
                    <div
                      key={enr.id}
                      className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-3.5 shadow-2xs transition-colors hover:border-border/80 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                          <GraduationCap className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold leading-snug text-foreground">
                              {enr.title}
                            </span>
                            <Badge
                              variant="outline"
                              className={
                                enr.amount_paid > 0
                                  ? "border-emerald-200 bg-emerald-50 text-[11px] text-emerald-700"
                                  : "text-[11px] text-muted-foreground"
                              }
                            >
                              {enr.amount_paid > 0
                                ? `Paid ₹${enr.amount_paid}`
                                : "Free / Granted"}
                            </Badge>
                          </div>

                          {/* Progress bar */}
                          <div className="flex items-center gap-2.5">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                              <div
                                className="h-full rounded-full bg-primary transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="shrink-0 text-[11px] font-semibold text-foreground">
                              {pct}%
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3" />
                              Joined{" "}
                              {enr.enrolled_at
                                ? new Date(enr.enrolled_at).toLocaleDateString()
                                : "—"}
                            </span>
                            <span>
                              {enr.lessons_completed}/{enr.total_lessons}{" "}
                              lessons
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center justify-end gap-1.5">
                        {isConfirming ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              disabled={isRemoving}
                              onClick={() =>
                                handleRemoveCourse(enr.course_id, enr.title)
                              }
                              className="h-8 px-2.5 text-xs"
                            >
                              {isRemoving ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                "Confirm"
                              )}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={isRemoving}
                              onClick={() => setConfirmRemoveId(null)}
                              className="h-8 px-2 text-xs"
                              aria-label="Cancel remove"
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setConfirmRemoveId(enr.course_id)}
                            className="h-8 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                          >
                            <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                            Remove
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
