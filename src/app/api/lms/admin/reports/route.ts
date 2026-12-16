import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest, hasLmsRole } from "@/lib/lms-auth";
import { ensurePackagesSchema } from "@/lib/lms-packages-schema";

const SORT_SQL_MAP: Record<string, string> = {
  newest: "e.enrolled_at DESC",
  oldest: "e.enrolled_at ASC",
  progress_desc: "COALESCE(cp.percent_complete, 0) DESC, e.enrolled_at DESC",
  progress_asc: "COALESCE(cp.percent_complete, 0) ASC, e.enrolled_at DESC",
  amount_desc: "COALESCE(e.amount_paid, 0) DESC, e.enrolled_at DESC",
};

const DEFAULT_SORT_SQL = "e.enrolled_at DESC";

export const GET = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await ensurePackagesSchema();

  const sp = req.nextUrl.searchParams;
  const search = sp.get("q")?.trim() ?? "";
  const courseId = sp.get("courseId")?.trim() ?? "all";
  const paymentType = sp.get("paymentType")?.trim() ?? "all";
  const progressFilter = sp.get("progress")?.trim() ?? "all";
  const statusFilter = sp.get("status")?.trim() ?? "all";
  const fromDate = sp.get("from")?.trim() ?? "";
  const toDate = sp.get("to")?.trim() ?? "";
  const sortKey = sp.get("sort")?.trim() ?? "newest";

  const page = Math.max(1, Number(sp.get("page") ?? 1) || 1);
  const rawLimit = Number(sp.get("limit") ?? 20);
  const limit = [20, 50, 100].includes(rawLimit)
    ? rawLimit
    : Math.min(100, Math.max(10, rawLimit || 20));
  const offset = (page - 1) * limit;

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    conditions.push(
      `(u.name ILIKE $${idx} OR u.email ILIKE $${idx} OR COALESCE(u.phone, '') ILIKE $${idx} OR c.title ILIKE $${idx})`,
    );
  }

  if (courseId && courseId !== "all") {
    params.push(courseId);
    conditions.push(`e.course_id::text = $${params.length}`);
  }

  if (paymentType === "paid") {
    conditions.push("COALESCE(e.amount_paid, 0) > 0");
  } else if (paymentType === "free") {
    conditions.push("COALESCE(e.amount_paid, 0) = 0");
  }

  if (progressFilter === "not_started") {
    conditions.push("COALESCE(cp.percent_complete, 0) = 0");
  } else if (progressFilter === "in_progress") {
    conditions.push(
      "COALESCE(cp.percent_complete, 0) > 0 AND COALESCE(cp.percent_complete, 0) < 100",
    );
  } else if (progressFilter === "completed") {
    conditions.push("COALESCE(cp.percent_complete, 0) >= 100");
  }

  if (statusFilter !== "all") {
    params.push(statusFilter);
    conditions.push(`e.status = $${params.length}`);
  }

  if (fromDate && /^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
    params.push(fromDate);
    conditions.push(`e.enrolled_at >= $${params.length}::date`);
  }

  if (toDate && /^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
    params.push(toDate);
    conditions.push(
      `e.enrolled_at < ($${params.length}::date + INTERVAL '1 day')`,
    );
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const orderBy = SORT_SQL_MAP[sortKey] ?? DEFAULT_SORT_SQL;

  const fromAndJoins = `
    FROM lms.enrollments e
    JOIN rsp.users u ON u.id = e.user_id
    JOIN lms.courses c ON c.id = e.course_id
    LEFT JOIN lms.course_progress cp ON cp.user_id = e.user_id AND cp.course_id = e.course_id
  `;

  const [statsRes, coursesRes, summaryRes, enrollmentsRes, paymentsRes] =
    await Promise.all([
      query(`
        SELECT
          (SELECT COUNT(*)::int FROM lms.courses) AS total_courses,
          (SELECT COUNT(*)::int FROM lms.courses WHERE status = 'published') AS published_courses,
          (SELECT COUNT(*)::int FROM rsp.users) AS total_students,
          (SELECT COUNT(*)::int FROM lms.enrollments WHERE status = 'active') AS active_enrollments,
          (SELECT COALESCE(SUM(final_amount), 0)::numeric FROM lms.lms_payments WHERE status = 'success') AS total_revenue,
          (SELECT COUNT(*)::int FROM lms.quiz_attempts WHERE status = 'pending_grade') AS pending_grading
      `),
      query(`
        SELECT id::text AS id, title
        FROM lms.courses
        ORDER BY title ASC
      `),
      query(
        `SELECT
          COUNT(*)::int AS total,
          COALESCE(SUM(e.amount_paid), 0)::numeric AS total_paid,
          COALESCE(AVG(COALESCE(cp.percent_complete, 0)), 0)::numeric AS avg_progress,
          COUNT(*) FILTER (WHERE COALESCE(cp.percent_complete, 0) >= 100)::int AS completed_count
         ${fromAndJoins}
         ${whereClause}`,
        params,
      ),
      query(
        `SELECT e.id, e.enrolled_at, e.amount_paid, e.status,
                u.name AS student_name, u.email AS student_email, u.phone AS student_phone,
                c.id::text AS course_id, c.title AS course_title,
                COALESCE(cp.percent_complete, 0) AS percent_complete,
                COALESCE(cp.lessons_completed, 0) AS lessons_completed,
                COALESCE(
                  NULLIF(cp.total_lessons, 0),
                  (SELECT COUNT(*)::int FROM lms.lessons l WHERE l.course_id = c.id),
                  0
                ) AS total_lessons
         ${fromAndJoins}
         ${whereClause}
         ORDER BY ${orderBy}
         LIMIT ${limit} OFFSET ${offset}`,
        params,
      ),
      query(`
        SELECT p.id, p.final_amount, p.status, p.razorpay_payment_id, p.created_at,
               u.name AS student_name, u.email AS student_email,
               COALESCE(c.title, CASE WHEN pkg.id IS NOT NULL THEN pkg.title || ' (Bundle)' ELSE 'Course' END) AS course_title
        FROM lms.lms_payments p
        JOIN rsp.users u ON u.id = p.user_id
        LEFT JOIN lms.courses c ON c.id = p.course_id
        LEFT JOIN lms.packages pkg ON pkg.id = p.package_id
        ORDER BY p.created_at DESC
        LIMIT 25
      `),
    ]);

  const summaryRow = summaryRes.rows[0];
  const total = Number(summaryRow?.total ?? 0);

  return NextResponse.json({
    stats: statsRes.rows[0],
    courses: coursesRes.rows,
    enrollments: enrollmentsRes.rows,
    recentEnrollments: enrollmentsRes.rows,
    recentPayments: paymentsRes.rows,
    total,
    filteredSummary: {
      count: total,
      totalPaid: Number(summaryRow?.total_paid ?? 0),
      avgProgress: Math.round(Number(summaryRow?.avg_progress ?? 0)),
      completedCount: Number(summaryRow?.completed_count ?? 0),
    },
    page,
    limit,
  });
};
