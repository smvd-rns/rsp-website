import crypto from "node:crypto";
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

  const res = await query(`
    SELECT c.*,
           (SELECT COUNT(*)::int FROM lms.coupon_courses cc WHERE cc.coupon_id = c.id) AS course_count,
           (SELECT COUNT(*)::int FROM lms.coupon_packages cp WHERE cp.coupon_id = c.id) AS package_count
    FROM lms.coupons c
    ORDER BY c.created_at DESC
  `);
  return NextResponse.json({ coupons: res.rows });
};

const attachTargets = async (couponId: string, courseIds: string[], packageIds: string[]) => {
  for (const cid of courseIds) {
    await query(
      "INSERT INTO lms.coupon_courses (coupon_id, course_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
      [couponId, cid]
    );
  }
  for (const pid of packageIds) {
    await query(
      "INSERT INTO lms.coupon_packages (coupon_id, package_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
      [couponId, pid]
    );
  }
};

export const POST = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    await ensurePackagesSchema();
    const body = await req.json();
    const courseIds: string[] = Array.isArray(body.course_ids)
      ? body.course_ids
      : Array.isArray(body.courseIds)
        ? body.courseIds
        : [];
    const packageIds: string[] = Array.isArray(body.package_ids)
      ? body.package_ids
      : Array.isArray(body.packageIds)
        ? body.packageIds
        : [];

    if (body.applies_to === "specific" && courseIds.length === 0 && packageIds.length === 0) {
      return NextResponse.json(
        { error: "Please select at least one course or package for a specific-scope coupon" },
        { status: 400 }
      );
    }

    const appliesTo =
      body.applies_to === "specific" && (courseIds.length > 0 || packageIds.length > 0)
        ? "specific"
        : "all";
    const validUntil = body.valid_until ? new Date(body.valid_until).toISOString() : null;
    const maxUses = body.max_uses ? Number(body.max_uses) : body.maxUses ? Number(body.maxUses) : null;

    if (body.action === "bulk_generate") {
      const prefix = String(body.prefix ?? "RSP")
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, "");
      const quantity = Math.min(200, Math.max(1, Number(body.quantity ?? 10)));
      const created: unknown[] = [];

      for (let i = 0; i < quantity; i++) {
        const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
        const code = `${prefix}-${suffix}`;
        const res = await query(
          `INSERT INTO lms.coupons (
             code, description, type, discount_value, applies_to, max_uses, valid_until, created_by
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (code) DO NOTHING
           RETURNING *`,
          [
            code,
            `Bulk generated batch with prefix ${prefix}`,
            body.type ?? "free",
            Number(body.discount_value ?? body.discountValue ?? 0),
            appliesTo,
            maxUses,
            validUntil,
            user!.userId,
          ]
        );
        if (res.rows[0]) {
          if (appliesTo === "specific") {
            await attachTargets(res.rows[0].id, courseIds, packageIds);
          }
          created.push(res.rows[0]);
        }
      }

      return NextResponse.json({ coupons: created }, { status: 201 });
    }

    const code = String(body.code ?? "").trim().toUpperCase();
    if (!code) {
      return NextResponse.json({ error: "Coupon code is required" }, { status: 400 });
    }

    const res = await query(
      `INSERT INTO lms.coupons (
         code, description, type, discount_value, applies_to, max_uses, valid_until, created_by
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [
        code,
        body.description ?? null,
        body.type ?? "percent",
        Number(body.discount_value ?? body.discountValue ?? 0),
        appliesTo,
        maxUses,
        validUntil,
        user!.userId,
      ]
    );
    if (appliesTo === "specific") {
      await attachTargets(res.rows[0].id, courseIds, packageIds);
    }

    return NextResponse.json({ coupon: res.rows[0] }, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to create coupon";
    return NextResponse.json({ error: message }, { status: 500 });
  }
};

export const DELETE = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
  await query("DELETE FROM lms.coupons WHERE id = $1", [id]);
  return NextResponse.json({ deleted: true });
};
