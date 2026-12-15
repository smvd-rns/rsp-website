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

  const [summaryRes, txRes] = await Promise.all([
    query(`
      SELECT
        COALESCE(SUM(final_amount) FILTER (WHERE status = 'success'), 0)::numeric AS total_income,
        COUNT(*) FILTER (WHERE status = 'success')::int AS total_sales,
        COALESCE(SUM(discount_amount) FILTER (WHERE status = 'success'), 0)::numeric AS total_discount
      FROM lms.lms_payments
    `),
    query(`
      SELECT p.*, u.name AS student_name, u.email AS student_email, u.phone AS student_phone,
             COALESCE(c.title, CASE WHEN pkg.id IS NOT NULL THEN pkg.title || ' (Bundle)' ELSE 'Course' END) AS course_title,
             cp.code AS coupon_code
      FROM lms.lms_payments p
      JOIN rsp.users u ON u.id = p.user_id
      LEFT JOIN lms.courses c ON c.id = p.course_id
      LEFT JOIN lms.packages pkg ON pkg.id = p.package_id
      LEFT JOIN lms.coupons cp ON cp.id = p.coupon_id
      ORDER BY p.created_at DESC
      LIMIT 100
    `),
  ]);

  return NextResponse.json({
    summary: {
      totalIncome: Number(summaryRes.rows[0]?.total_income ?? 0),
      totalSales: Number(summaryRes.rows[0]?.total_sales ?? 0),
      totalDiscount: Number(summaryRes.rows[0]?.total_discount ?? 0),
    },
    payments: txRes.rows,
  });
};
