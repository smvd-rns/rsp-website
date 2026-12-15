-- Add short_description and status to lms.packages to match EduLMS package management
ALTER TABLE lms.packages ADD COLUMN IF NOT EXISTS short_description TEXT;
ALTER TABLE lms.packages ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'published';
