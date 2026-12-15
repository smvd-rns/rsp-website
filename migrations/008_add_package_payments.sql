-- Allow package-level payments in lms.lms_payments
ALTER TABLE lms.lms_payments
  ADD COLUMN IF NOT EXISTS package_id UUID REFERENCES lms.packages(id) ON DELETE SET NULL;

ALTER TABLE lms.lms_payments
  ALTER COLUMN course_id DROP NOT NULL;
