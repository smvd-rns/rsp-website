-- Allow coupons to target specific course packages/bundles
CREATE TABLE IF NOT EXISTS lms.coupon_packages (
  coupon_id UUID NOT NULL REFERENCES lms.coupons(id) ON DELETE CASCADE,
  package_id UUID NOT NULL REFERENCES lms.packages(id) ON DELETE CASCADE,
  PRIMARY KEY (coupon_id, package_id)
);
