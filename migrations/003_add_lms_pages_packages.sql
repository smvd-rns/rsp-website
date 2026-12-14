-- ============================================================
-- RSP WEB LMS — PACKAGES, SITE BUILDER, HOME EDITOR & SPECIAL PAGES
-- ============================================================

ALTER TABLE lms.courses ADD COLUMN IF NOT EXISTS is_special BOOLEAN DEFAULT FALSE;
ALTER TABLE lms.courses ADD COLUMN IF NOT EXISTS custom_layout JSONB DEFAULT NULL;

CREATE TABLE IF NOT EXISTS lms.packages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT,
  thumbnail_url TEXT,
  price DECIMAL(10,2) NOT NULL DEFAULT 0,
  original_price DECIMAL(10,2),
  is_active BOOLEAN DEFAULT TRUE,
  created_by BIGINT REFERENCES rsp.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS lms.package_courses (
  package_id UUID NOT NULL REFERENCES lms.packages(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES lms.courses(id) ON DELETE CASCADE,
  PRIMARY KEY (package_id, course_id)
);

CREATE TABLE IF NOT EXISTS lms.site_pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  meta_description TEXT,
  blocks JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_published BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  updated_by BIGINT REFERENCES rsp.users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS lms.home_config (
  id TEXT PRIMARY KEY DEFAULT 'default',
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
