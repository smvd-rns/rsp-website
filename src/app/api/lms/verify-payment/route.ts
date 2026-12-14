import crypto from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest } from "@/lib/lms-auth";

export const POST = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const keySecret = process.env["RAZORPAY_KEY_SECRET"];
  if (!keySecret) {
    return NextResponse.json({ error: "Payments not configured" }, { status: 503 });
  }

  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = await req.json();
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return NextResponse.json({ error: "Missing payment fields" }, { status: 400 });
    }

    const expected = crypto
      .createHmac("sha256", keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    if (expected !== razorpay_signature) {
      return NextResponse.json({ error: "Invalid payment signature" }, { status: 400 });
    }

    const payRes = await query(
      `UPDATE lms.lms_payments
       SET razorpay_payment_id = $1, razorpay_signature = $2, status = 'success', updated_at = NOW()
       WHERE razorpay_order_id = $3 AND user_id = $4 AND status <> 'success'
       RETURNING *`,
      [razorpay_payment_id, razorpay_signature, razorpay_order_id, user.userId]
    );

    const payment = payRes.rows[0];
    if (!payment) {
      const existing = await query(
        "SELECT status FROM lms.lms_payments WHERE razorpay_order_id = $1 AND user_id = $2 LIMIT 1",
        [razorpay_order_id, user.userId]
      );
      if (existing.rows[0]?.status === "success") {
        return NextResponse.json({ verified: true, enrolled: true, alreadyVerified: true });
      }
      return NextResponse.json({ error: "Payment record not found" }, { status: 404 });
    }

    await query(
      `INSERT INTO lms.enrollments (user_id, course_id, payment_id, coupon_id, amount_paid, status)
       VALUES ($1, $2, $3, $4, $5, 'active')
       ON CONFLICT (user_id, course_id) DO UPDATE SET status = 'active', payment_id = $3`,
      [user.userId, payment.course_id, payment.id, payment.coupon_id, payment.final_amount]
    );

    await query(
      `INSERT INTO lms.course_progress (user_id, course_id)
       VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [user.userId, payment.course_id]
    );

    if (payment.coupon_id) {
      await query("UPDATE lms.coupons SET uses_count = uses_count + 1 WHERE id = $1", [
        payment.coupon_id,
      ]);
      await query(
        "INSERT INTO lms.coupon_uses (coupon_id, user_id, payment_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
        [payment.coupon_id, user.userId, payment.id]
      );
    }

    return NextResponse.json({ verified: true, enrolled: true });
  } catch (error) {
    console.error("POST /api/lms/verify-payment error:", error);
    return NextResponse.json({ error: "Payment verification failed" }, { status: 500 });
  }
};
