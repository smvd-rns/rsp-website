import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest } from "@/lib/lms-auth";
import { validateLmsCoupon } from "@/lib/lms-coupon-utils";
import { ensurePackagesSchema } from "@/lib/lms-packages-schema";

interface EnrollTargetCourse {
  id: string;
  title: string;
  total_lessons: number;
}

export const POST = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Please sign in first" }, { status: 401 });
  }

  try {
    const { courseId, packageId, couponCode } = await req.json();
    if (!courseId && !packageId) {
      return NextResponse.json(
        { error: "courseId or packageId is required" },
        { status: 400 }
      );
    }

    let targetTitle = "";
    let originalAmount = 0;
    let targetCourses: EnrollTargetCourse[] = [];
    let resolvedCourseId: string | null = null;
    let resolvedPackageId: string | null = null;

    if (packageId) {
      await ensurePackagesSchema();
      const pkgRes = await query(
        "SELECT id, title, price FROM lms.packages WHERE id = $1 AND is_active = TRUE LIMIT 1",
        [packageId]
      );
      const pkg = pkgRes.rows[0];
      if (!pkg) {
        return NextResponse.json({ error: "Package not found" }, { status: 404 });
      }

      const pkgCoursesRes = await query(
        `SELECT c.id, c.title, c.total_lessons
         FROM lms.package_courses pc
         JOIN lms.courses c ON c.id = pc.course_id
         WHERE pc.package_id = $1`,
        [pkg.id]
      );
      if (pkgCoursesRes.rows.length === 0) {
        return NextResponse.json(
          { error: "This package does not contain any courses yet" },
          { status: 400 }
        );
      }

      targetCourses = pkgCoursesRes.rows;
      const targetIds = targetCourses.map((c) => c.id);
      const existingRes = await query(
        "SELECT COUNT(DISTINCT course_id)::int AS cnt FROM lms.enrollments WHERE user_id = $1 AND course_id = ANY($2::uuid[]) AND status = 'active'",
        [user.userId, targetIds]
      );
      if (Number(existingRes.rows[0]?.cnt ?? 0) >= targetCourses.length) {
        return NextResponse.json({ enrolled: true, alreadyEnrolled: true });
      }

      targetTitle = pkg.title;
      originalAmount = Number(pkg.price || 0);
      resolvedPackageId = pkg.id;
    } else {
      const courseRes = await query(
        "SELECT id, title, price, total_lessons FROM lms.courses WHERE id = $1 AND status = 'published' LIMIT 1",
        [courseId]
      );
      const course = courseRes.rows[0];
      if (!course) {
        return NextResponse.json({ error: "Course not found" }, { status: 404 });
      }

      const existing = await query(
        "SELECT id FROM lms.enrollments WHERE user_id = $1 AND course_id = $2 AND status = 'active' LIMIT 1",
        [user.userId, course.id]
      );
      if (existing.rows.length > 0) {
        return NextResponse.json({ enrolled: true, alreadyEnrolled: true });
      }

      targetTitle = course.title;
      originalAmount = Number(course.price || 0);
      targetCourses = [course];
      resolvedCourseId = course.id;
    }

    const couponCheck = await validateLmsCoupon({
      couponCode,
      userId: user.userId,
      originalAmount,
      targetCourseId: resolvedCourseId,
      targetPackageId: resolvedPackageId,
    });
    if (!couponCheck.ok) {
      return NextResponse.json({ error: couponCheck.error }, { status: couponCheck.status });
    }

    const { couponId, discountAmount } = couponCheck;
    const finalAmount = Math.max(0, originalAmount - discountAmount);

    // Free enrollment or 100% coupon discount
    if (finalAmount === 0) {
      await ensurePackagesSchema();
      const payRes = await query(
        `INSERT INTO lms.lms_payments (user_id, course_id, package_id, coupon_id, original_amount, discount_amount, final_amount, status)
         VALUES ($1, $2, $3, $4, $5, $6, 0, 'success') RETURNING id`,
        [user.userId, resolvedCourseId, resolvedPackageId, couponId, originalAmount, discountAmount]
      );
      const paymentId = payRes.rows[0].id;

      for (const c of targetCourses) {
        await query(
          `INSERT INTO lms.enrollments (user_id, course_id, payment_id, coupon_id, amount_paid, status)
           VALUES ($1, $2, $3, $4, 0, 'active')
           ON CONFLICT (user_id, course_id) DO UPDATE SET status = 'active', payment_id = $3`,
          [user.userId, c.id, paymentId, couponId]
        );

        await query(
          `INSERT INTO lms.course_progress (user_id, course_id, total_lessons)
           VALUES ($1, $2, $3)
           ON CONFLICT (user_id, course_id) DO NOTHING`,
          [user.userId, c.id, Number(c.total_lessons ?? 0)]
        );
      }

      if (couponId) {
        await query("UPDATE lms.coupons SET uses_count = uses_count + 1 WHERE id = $1", [couponId]);
        await query(
          "INSERT INTO lms.coupon_uses (coupon_id, user_id, payment_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
          [couponId, user.userId, paymentId]
        );
      }

      return NextResponse.json({
        enrolled: true,
        free: true,
        enrolledCount: targetCourses.length,
      });
    }

    // Paid course or bundle: check Razorpay env configuration
    const keyId =
      process.env["RAZORPAY_KEY_ID"] || process.env["NEXT_PUBLIC_RAZORPAY_KEY_ID"];
    const keySecret = process.env["RAZORPAY_KEY_SECRET"];
    if (!keyId || !keySecret) {
      return NextResponse.json(
        {
          error:
            "Online payments are not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to enable paid checkout, or use a free/100% coupon.",
        },
        { status: 503 }
      );
    }

    await ensurePackagesSchema();
    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const entityTag = resolvedPackageId ? `pkg_${resolvedPackageId.slice(0, 8)}` : `lms_${resolvedCourseId!.slice(0, 8)}`;
    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${authHeader}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: Math.round(finalAmount * 100),
        currency: "INR",
        receipt: `${entityTag}_${Date.now()}`,
        notes: {
          courseId: resolvedCourseId ?? "",
          packageId: resolvedPackageId ?? "",
          userId: String(user.userId),
        },
      }),
    });

    if (!rzpRes.ok) {
      return NextResponse.json({ error: "Failed to create payment order" }, { status: 502 });
    }
    const order = await rzpRes.json();

    await query(
      `INSERT INTO lms.lms_payments (user_id, course_id, package_id, coupon_id, original_amount, discount_amount, final_amount, razorpay_order_id, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending')`,
      [
        user.userId,
        resolvedCourseId,
        resolvedPackageId,
        couponId,
        originalAmount,
        discountAmount,
        finalAmount,
        order.id,
      ]
    );

    return NextResponse.json({
      enrolled: false,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId,
      courseTitle: targetTitle,
      user: { name: user.name, email: user.email },
    });
  } catch (error) {
    console.error("POST /api/lms/enroll error:", error);
    return NextResponse.json({ error: "Enrollment failed" }, { status: 500 });
  }
};
