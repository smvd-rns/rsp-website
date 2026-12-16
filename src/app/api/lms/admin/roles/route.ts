import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import {
  getLmsUserFromRequest,
  hasLmsRole,
  type LmsRole,
} from "@/lib/lms-auth";

export const GET = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const search = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  const roleFilter = req.nextUrl.searchParams.get("role")?.trim() ?? "all";
  const enrollmentFilter =
    req.nextUrl.searchParams.get("enrollment")?.trim() ?? "all";
  const page = Math.max(1, Number(req.nextUrl.searchParams.get("page") ?? 1));
  const limit = Math.min(
    100,
    Math.max(5, Number(req.nextUrl.searchParams.get("limit") ?? 10)),
  );
  const offset = (page - 1) * limit;
  const pattern = search ? `%${search}%` : "%";

  const roleCondition =
    roleFilter !== "all"
      ? "AND COALESCE(ur.lms_role, CASE WHEN u.role = 1 THEN 'admin' ELSE 'student' END) = $2"
      : "";
  const enrollmentCondition =
    enrollmentFilter === "enrolled"
      ? "AND EXISTS (SELECT 1 FROM lms.enrollments e WHERE e.user_id = u.id AND e.status = 'active')"
      : enrollmentFilter === "none"
        ? "AND NOT EXISTS (SELECT 1 FROM lms.enrollments e WHERE e.user_id = u.id AND e.status = 'active')"
        : "";
  const params: unknown[] =
    roleFilter !== "all" ? [pattern, roleFilter] : [pattern];

  const [usersRes, countRes, roleCountsRes, enrolledUsersRes] =
    await Promise.all([
      query(
        `SELECT u.id, u.name, u.email, u.phone, u.status, u.created_at, u.role AS platform_role,
              COALESCE(ur.lms_role, CASE WHEN u.role = 1 THEN 'admin' ELSE 'student' END) AS lms_role,
              (SELECT COUNT(*)::int FROM lms.enrollments e WHERE e.user_id = u.id AND e.status = 'active') AS enrolled_count
       FROM rsp.users u
       LEFT JOIN lms.user_roles ur ON ur.user_id = u.id
       WHERE (u.email ILIKE $1 OR u.name ILIKE $1)
         ${roleCondition}
         ${enrollmentCondition}
       ORDER BY (u.role = 1) DESC, (ur.lms_role IS NOT NULL) DESC, u.id DESC
       LIMIT ${limit} OFFSET ${offset}`,
        params,
      ),
      query(
        `SELECT COUNT(*)::int AS total
       FROM rsp.users u
       LEFT JOIN lms.user_roles ur ON ur.user_id = u.id
       WHERE (u.email ILIKE $1 OR u.name ILIKE $1)
         ${roleCondition}
         ${enrollmentCondition}`,
        params,
      ),
      query(
        `SELECT
         COALESCE(ur.lms_role, CASE WHEN u.role = 1 THEN 'admin' ELSE 'student' END) AS effective_role,
         COUNT(*)::int AS cnt
       FROM rsp.users u
       LEFT JOIN lms.user_roles ur ON ur.user_id = u.id
       GROUP BY effective_role`,
      ),
      query(
        `SELECT COUNT(DISTINCT user_id)::int AS enrolled_users_count
       FROM lms.enrollments
       WHERE status = 'active'`,
      ),
    ]);

  const roleCounts: Record<string, number> = {
    admin: 0,
    course_builder: 0,
    evaluator: 0,
    student: 0,
  };
  for (const r of roleCountsRes.rows) {
    roleCounts[String(r.effective_role)] = Number(r.cnt ?? 0);
  }

  return NextResponse.json({
    users: usersRes.rows,
    total: Number(countRes.rows[0]?.total ?? 0),
    roleCounts,
    enrolledUsersCount: Number(
      enrolledUsersRes.rows[0]?.enrolled_users_count ?? 0,
    ),
    page,
    limit,
  });
};

export const POST = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { userId, lmsRole } = (await req.json()) as {
      userId: number;
      lmsRole: LmsRole;
    };
    if (
      !userId ||
      !["admin", "course_builder", "evaluator", "student"].includes(lmsRole)
    ) {
      return NextResponse.json(
        { error: "Invalid userId or lmsRole" },
        { status: 400 },
      );
    }

    await query(
      `INSERT INTO lms.user_roles (user_id, lms_role, assigned_by, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         lms_role = $2, assigned_by = $3, updated_at = NOW()`,
      [Number(userId), lmsRole, user!.userId],
    );

    return NextResponse.json({ updated: true });
  } catch (error) {
    console.error("POST /api/lms/admin/roles error:", error);
    return NextResponse.json(
      { error: "Failed to update role" },
      { status: 500 },
    );
  }
};
