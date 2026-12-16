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

  const search = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  const status = req.nextUrl.searchParams.get("status")?.trim() ?? "all";
  const paymentType = req.nextUrl.searchParams.get("type")?.trim() ?? "all";
  const couponFilter = req.nextUrl.searchParams.get("coupon")?.trim() ?? "all";
  const fromDate = req.nextUrl.searchParams.get("from")?.trim() ?? "";
  const toDate = req.nextUrl.searchParams.get("to")?.trim() ?? "";

  const page = Math.max(1, Number(req.nextUrl.searchParams.get("page") ?? 1));
  const rawLimit = Number(req.nextUrl.searchParams.get("limit") ?? 20);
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
      `(u.name ILIKE $${idx} OR u.email ILIKE $${idx} OR COALESCE(c.title, pkg.title, '') ILIKE $${idx} OR COALESCE(cp.code, '') ILIKE $${idx} OR COALESCE(p.razorpay_payment_id, '') ILIKE $${idx})`,
    );
  }

  if (
    status !== "all" &&
    ["success", "pending", "failed", "created"].includes(status)
  ) {
    params.push(status);
    conditions.push(`p.status = $${params.length}`);
  }

  if (paymentType === "paid") {
    conditions.push("p.final_amount > 0");
  } else if (paymentType === "free") {
    conditions.push("p.final_amount = 0");
  }

  if (couponFilter === "with_coupon") {
    conditions.push("p.coupon_id IS NOT NULL");
  } else if (couponFilter === "without_coupon") {
    conditions.push("p.coupon_id IS NULL");
  }

  if (fromDate && /^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
    params.push(fromDate);
    conditions.push(`p.created_at >= $${params.length}::date`);
  }

  if (toDate && /^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
    params.push(toDate);
    conditions.push(
      `p.created_at < ($${params.length}::date + INTERVAL '1 day')`,
    );
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const fromAndJoins = `
    FROM lms.lms_payments p
    JOIN rsp.users u ON u.id = p.user_id
    LEFT JOIN lms.courses c ON c.id = p.course_id
    LEFT JOIN lms.packages pkg ON pkg.id = p.package_id
    LEFT JOIN lms.coupons cp ON cp.id = p.coupon_id
  `;

  const [summaryRes, countRes, txRes] = await Promise.all([
    query(`
      SELECT
        COALESCE(SUM(final_amount) FILTER (WHERE status = 'success'), 0)::numeric AS total_income,
        COUNT(*) FILTER (WHERE status = 'success')::int AS total_sales,
        COALESCE(SUM(discount_amount) FILTER (WHERE status = 'success'), 0)::numeric AS total_discount
      FROM lms.lms_payments
    `),
    query(
      `SELECT COUNT(*)::int AS total
       ${fromAndJoins}
       ${whereClause}`,
      params,
    ),
    query(
      `SELECT p.*, u.name AS student_name, u.email AS student_email, u.phone AS student_phone,
              COALESCE(c.title, CASE WHEN pkg.id IS NOT NULL THEN pkg.title || ' (Bundle)' ELSE 'Course' END) AS course_title,
              cp.code AS coupon_code
       ${fromAndJoins}
       ${whereClause}
       ORDER BY p.created_at DESC
       LIMIT ${limit} OFFSET ${offset}`,
      params,
    ),
  ]);

  return NextResponse.json({
    summary: {
      totalIncome: Number(summaryRes.rows[0]?.total_income ?? 0),
      totalSales: Number(summaryRes.rows[0]?.total_sales ?? 0),
      totalDiscount: Number(summaryRes.rows[0]?.total_discount ?? 0),
    },
    payments: txRes.rows,
    total: Number(countRes.rows[0]?.total ?? 0),
    page,
    limit,
  });
};
