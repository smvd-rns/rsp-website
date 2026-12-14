import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest } from "@/lib/lms-auth";

export const POST = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Please sign in first" }, { status: 401 });
  }

  try {
    const { courseId, couponCode } = await req.json();
    if (!courseId) {
      return NextResponse.json({ error: "courseId is required" }, { status: 400 });
    }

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

    const originalAmount = Number(course.price || 0);
    let discountAmount = 0;
    let couponId: string | null = null;

    if (couponCode && String(couponCode).trim()) {
      const code = String(couponCode).trim().toUpperCase();
      const couponRes = await query(
        `SELECT * FROM lms.coupons
         WHERE UPPER(code) = $1 AND is_active = TRUE
           AND (valid_from IS NULL OR valid_from <= NOW())
           AND (valid_until IS NULL OR valid_until >= NOW())
           AND (max_uses IS NULL OR uses_count < max_uses)
         LIMIT 1`,
        [code]
      );
      const coupon = couponRes.rows[0];
      if (!coupon) {
        return NextResponse.json({ error: "Invalid or expired coupon" }, { status: 400 });
      }

      if (coupon.applies_to === "specific") {
        const matchCourse = await query(
          "SELECT 1 FROM lms.coupon_courses WHERE coupon_id = $1 AND course_id = $2",
          [coupon.id, course.id]
        );
        if (matchCourse.rows.length === 0) {
          return NextResponse.json(
            { error: "Coupon does not apply to this course" },
            { status: 400 }
          );
        }
      }

      const usedBefore = await query(
        "SELECT 1 FROM lms.coupon_uses WHERE coupon_id = $1 AND user_id = $2",
        [coupon.id, user.userId]
      );
      if (usedBefore.rows.length > 0) {
        return NextResponse.json(
          { error: "You have already used this coupon" },
          { status: 400 }
        );
      }

      couponId = coupon.id;
      if (coupon.type === "free") {
        discountAmount = originalAmount;
      } else if (coupon.type === "percent") {
        discountAmount = Math.round((originalAmount * Number(coupon.discount_value)) / 100);
      } else {
        discountAmount = Number(coupon.discount_value);
      }
      discountAmount = Math.min(originalAmount, Math.max(0, discountAmount));
    }

    const finalAmount = Math.max(0, originalAmount - discountAmount);

    // Free enrollment or 100% coupon discount
    if (finalAmount === 0) {
      const payRes = await query(
        `INSERT INTO lms.lms_payments (user_id, course_id, coupon_id, original_amount, discount_amount, final_amount, status)
         VALUES ($1, $2, $3, $4, $5, 0, 'success') RETURNING id`,
        [user.userId, course.id, couponId, originalAmount, discountAmount]
      );

      await query(
        `INSERT INTO lms.enrollments (user_id, course_id, payment_id, coupon_id, amount_paid, status)
         VALUES ($1, $2, $3, $4, 0, 'active')
         ON CONFLICT (user_id, course_id) DO UPDATE SET status = 'active'`,
        [user.userId, course.id, payRes.rows[0].id, couponId]
      );

      await query(
        `INSERT INTO lms.course_progress (user_id, course_id, total_lessons)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, course_id) DO NOTHING`,
        [user.userId, course.id, Number(course.total_lessons ?? 0)]
      );

      if (couponId) {
        await query("UPDATE lms.coupons SET uses_count = uses_count + 1 WHERE id = $1", [couponId]);
        await query(
          "INSERT INTO lms.coupon_uses (coupon_id, user_id, payment_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
          [couponId, user.userId, payRes.rows[0].id]
        );
      }

      return NextResponse.json({ enrolled: true, free: true });
    }

    // Paid course: check Razorpay env configuration (not stored until user provides keys)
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

    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${authHeader}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: Math.round(finalAmount * 100),
        currency: "INR",
        receipt: `lms_${course.id.slice(0, 8)}_${Date.now()}`,
        notes: { courseId: course.id, userId: String(user.userId) },
      }),
    });

    if (!rzpRes.ok) {
      return NextResponse.json({ error: "Failed to create payment order" }, { status: 502 });
    }
    const order = await rzpRes.json();

    await query(
      `INSERT INTO lms.lms_payments (user_id, course_id, coupon_id, original_amount, discount_amount, final_amount, razorpay_order_id, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')`,
      [user.userId, course.id, couponId, originalAmount, discountAmount, finalAmount, order.id]
    );

    return NextResponse.json({
      enrolled: false,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId,
      courseTitle: course.title,
      user: { name: user.name, email: user.email },
    });
  } catch (error) {
    console.error("POST /api/lms/enroll error:", error);
    return NextResponse.json({ error: "Enrollment failed" }, { status: 500 });
  }
};
