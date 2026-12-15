import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest, hasLmsRole } from "@/lib/lms-auth";
import { ensurePackagesSchema } from "@/lib/lms-packages-schema";

export const GET = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await ensurePackagesSchema();

  const [statsRes, enrollmentsRes, paymentsRes] = await Promise.all([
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
      SELECT e.id, e.enrolled_at, e.amount_paid, u.name AS student_name, u.email AS student_email,
             c.title AS course_title, COALESCE(cp.percent_complete, 0) AS percent_complete
      FROM lms.enrollments e
      JOIN rsp.users u ON u.id = e.user_id
      JOIN lms.courses c ON c.id = e.course_id
      LEFT JOIN lms.course_progress cp ON cp.user_id = e.user_id AND cp.course_id = e.course_id
      ORDER BY e.enrolled_at DESC
      LIMIT 25
    `),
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

  return NextResponse.json({
    stats: statsRes.rows[0],
    recentEnrollments: enrollmentsRes.rows,
    recentPayments: paymentsRes.rows,
  });
};
