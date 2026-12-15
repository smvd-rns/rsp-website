import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest } from "@/lib/lms-auth";
import { validateLmsCoupon } from "@/lib/lms-coupon-utils";
import { ensurePackagesSchema } from "@/lib/lms-packages-schema";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const POST = async (req: NextRequest) => {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`coupon-validate:${ip}`, 20, 5 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          success: false,
          valid: false,
          error: `Too many coupon attempts. Please try again in ${rl.retryAfterSec}s.`,
        },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
      );
    }

    await ensurePackagesSchema();
    const user = await getLmsUserFromRequest(req);
    const body = await req.json();

    const code = String(body.code ?? body.couponCode ?? "").trim();
    const courseId = (body.courseId ?? body.course_id ?? null) as string | null;
    const packageId = (body.packageId ?? body.package_id ?? null) as string | null;

    if (!code) {
      return NextResponse.json(
        { success: false, valid: false, error: "Please enter a coupon code" },
        { status: 400 }
      );
    }
    if (!courseId && !packageId) {
      return NextResponse.json(
        { success: false, valid: false, error: "courseId or packageId is required" },
        { status: 400 }
      );
    }

    let originalAmount = 0;
    if (packageId) {
      const pkgRes = await query(
        "SELECT price FROM lms.packages WHERE id = $1 AND is_active = TRUE LIMIT 1",
        [packageId]
      );
      if (pkgRes.rows.length === 0) {
        return NextResponse.json(
          { success: false, valid: false, error: "Package not found" },
          { status: 404 }
        );
      }
      originalAmount = Number(pkgRes.rows[0].price || 0);
    } else if (courseId) {
      const courseRes = await query(
        "SELECT price FROM lms.courses WHERE id = $1 AND status = 'published' LIMIT 1",
        [courseId]
      );
      if (courseRes.rows.length === 0) {
        return NextResponse.json(
          { success: false, valid: false, error: "Course not found" },
          { status: 404 }
        );
      }
      originalAmount = Number(courseRes.rows[0].price || 0);
    }

    const result = await validateLmsCoupon({
      couponCode: code,
      userId: user?.userId ?? null,
      originalAmount,
      targetCourseId: courseId,
      targetPackageId: packageId,
    });

    if (!result.ok) {
      return NextResponse.json(
        { success: false, valid: false, error: result.error },
        { status: result.status }
      );
    }

    if (!result.couponId) {
      return NextResponse.json(
        { success: false, valid: false, error: "Invalid coupon code" },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      valid: true,
      code: result.code,
      type: result.type,
      discount_value: result.discountValue,
      discount_amount: result.discountAmount,
      final_price: result.finalPrice,
      original_price: originalAmount,
      description: result.description,
    });
  } catch (error) {
    console.error("POST /api/lms/coupons/validate error:", error);
    return NextResponse.json(
      { success: false, valid: false, error: "Failed to validate coupon" },
      { status: 500 }
    );
  }
};
