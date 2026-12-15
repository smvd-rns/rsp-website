import { query } from "@/lib/db";

export interface CouponValidationSuccess {
  ok: true;
  couponId: string;
  code: string;
  type: "free" | "percent" | "fixed";
  discountValue: number;
  discountAmount: number;
  finalPrice: number;
  description: string;
}

export interface CouponValidationError {
  ok: false;
  error: string;
  status: number;
}

export const validateLmsCoupon = async ({
  couponCode,
  userId,
  originalAmount,
  targetCourseId,
  targetPackageId,
}: {
  couponCode: string | undefined;
  userId: number | null;
  originalAmount: number;
  targetCourseId: string | null;
  targetPackageId: string | null;
}): Promise<CouponValidationSuccess | CouponValidationError | { ok: true; couponId: null; discountAmount: 0; finalPrice: number }> => {
  if (!couponCode || !String(couponCode).trim()) {
    return { ok: true, couponId: null, discountAmount: 0, finalPrice: originalAmount };
  }

  const code = String(couponCode).trim().toUpperCase();
  const couponRes = await query(
    `SELECT * FROM lms.coupons
     WHERE UPPER(code) = $1
     LIMIT 1`,
    [code]
  );
  const coupon = couponRes.rows[0];
  if (!coupon) {
    return { ok: false, error: "Invalid coupon code", status: 400 };
  }

  if (!coupon.is_active) {
    return { ok: false, error: "This coupon is inactive", status: 400 };
  }

  const now = new Date();
  if (coupon.valid_from && new Date(coupon.valid_from) > now) {
    return { ok: false, error: "This coupon is not active yet", status: 400 };
  }
  if (coupon.valid_until && new Date(coupon.valid_until) < now) {
    return { ok: false, error: "This coupon has expired", status: 400 };
  }
  if (coupon.max_uses !== null && Number(coupon.uses_count) >= Number(coupon.max_uses)) {
    return { ok: false, error: "This coupon usage limit has been reached", status: 400 };
  }

  if (coupon.applies_to === "specific") {
    if (targetPackageId) {
      const matchPkg = await query(
        "SELECT 1 FROM lms.coupon_packages WHERE coupon_id = $1 AND package_id = $2 LIMIT 1",
        [coupon.id, targetPackageId]
      );
      if (matchPkg.rows.length === 0) {
        return { ok: false, error: "This coupon does not apply to this package", status: 400 };
      }
    } else if (targetCourseId) {
      const matchCourse = await query(
        "SELECT 1 FROM lms.coupon_courses WHERE coupon_id = $1 AND course_id = $2 LIMIT 1",
        [coupon.id, targetCourseId]
      );
      if (matchCourse.rows.length === 0) {
        return { ok: false, error: "This coupon does not apply to this course", status: 400 };
      }
    }
  }

  if (userId !== null) {
    const usedBefore = await query(
      "SELECT 1 FROM lms.coupon_uses WHERE coupon_id = $1 AND user_id = $2 LIMIT 1",
      [coupon.id, userId]
    );
    if (usedBefore.rows.length > 0) {
      return { ok: false, error: "You have already used this coupon code", status: 400 };
    }
  }

  const discountVal = Number(coupon.discount_value || 0);
  let rawDiscount = 0;
  let description = "";

  if (coupon.type === "free") {
    rawDiscount = originalAmount;
    description = "100% Free entry";
  } else if (coupon.type === "percent") {
    rawDiscount = Math.round((originalAmount * discountVal) / 100);
    description = `${discountVal}% off`;
  } else {
    rawDiscount = discountVal;
    description = `₹${discountVal.toLocaleString("en-IN")} off`;
  }

  const discountAmount = Math.min(originalAmount, Math.max(0, rawDiscount));
  const finalPrice = Math.max(0, originalAmount - discountAmount);

  return {
    ok: true,
    couponId: coupon.id,
    code,
    type: coupon.type,
    discountValue: discountVal,
    discountAmount,
    finalPrice,
    description,
  };
};
