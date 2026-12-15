import { query } from "@/lib/db";

let schemaEnsured = false;

export const ensurePackagesSchema = async () => {
  if (schemaEnsured) return;
  await query(`
    ALTER TABLE lms.packages ADD COLUMN IF NOT EXISTS short_description TEXT;
    ALTER TABLE lms.packages ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'published';
    ALTER TABLE lms.lms_payments ADD COLUMN IF NOT EXISTS package_id UUID REFERENCES lms.packages(id) ON DELETE SET NULL;
    ALTER TABLE lms.lms_payments ALTER COLUMN course_id DROP NOT NULL;
    CREATE TABLE IF NOT EXISTS lms.coupon_packages (
      coupon_id UUID NOT NULL REFERENCES lms.coupons(id) ON DELETE CASCADE,
      package_id UUID NOT NULL REFERENCES lms.packages(id) ON DELETE CASCADE,
      PRIMARY KEY (coupon_id, package_id)
    );
  `);
  schemaEnsured = true;
};
