ALTER TABLE lms.courses ADD COLUMN IF NOT EXISTS instructor_name TEXT;
ALTER TABLE lms.courses ADD COLUMN IF NOT EXISTS instructor_title TEXT;
ALTER TABLE lms.courses ADD COLUMN IF NOT EXISTS instructor_initials TEXT;
ALTER TABLE lms.courses ADD COLUMN IF NOT EXISTS instructor_bio TEXT;
ALTER TABLE lms.courses ADD COLUMN IF NOT EXISTS highlights JSONB DEFAULT '[]'::jsonb;
ALTER TABLE lms.courses ADD COLUMN IF NOT EXISTS faqs JSONB DEFAULT '[]'::jsonb;
ALTER TABLE lms.courses ADD COLUMN IF NOT EXISTS show_correct_answers BOOLEAN DEFAULT TRUE;
ALTER TABLE lms.courses ADD COLUMN IF NOT EXISTS has_materials BOOLEAN DEFAULT FALSE;
