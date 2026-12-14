-- ============================================================
-- RSP WEB LMS — POSTGRESQL SCHEMA (lms schema in rsp_db)
-- Uses unified rsp.users(id) BIGINT accounts (no duplicate auth)
-- ============================================================

CREATE SCHEMA IF NOT EXISTS lms;

-- 1. LMS-specific role assignments (rsp.users.role = 1 is automatically LMS Admin)
CREATE TABLE IF NOT EXISTS lms.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id BIGINT NOT NULL REFERENCES rsp.users(id) ON DELETE CASCADE,
  lms_role TEXT NOT NULL DEFAULT 'student'
    CHECK (lms_role IN ('admin', 'course_builder', 'evaluator', 'student')),
  assigned_by BIGINT REFERENCES rsp.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id)
);

-- Learning streaks per user
CREATE TABLE IF NOT EXISTS lms.user_streaks (
  user_id BIGINT PRIMARY KEY REFERENCES rsp.users(id) ON DELETE CASCADE,
  current_streak INTEGER NOT NULL DEFAULT 0,
  last_active_date DATE,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Courses, Modules, Lessons
CREATE TABLE IF NOT EXISTS lms.courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  short_description TEXT,
  description TEXT,
  thumbnail_url TEXT,
  price DECIMAL(10,2) NOT NULL DEFAULT 0,
  original_price DECIMAL(10,2),
  category TEXT DEFAULT 'General',
  level TEXT DEFAULT 'beginner'
    CHECK (level IN ('beginner', 'intermediate', 'advanced')),
  status TEXT DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'archived')),
  has_certificate BOOLEAN DEFAULT FALSE,
  certificate_image_url TEXT,
  is_sequential BOOLEAN DEFAULT FALSE,
  total_lessons INTEGER DEFAULT 0,
  total_duration_seconds INTEGER DEFAULT 0,
  created_by BIGINT REFERENCES rsp.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS lms.course_managers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES lms.courses(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL REFERENCES rsp.users(id) ON DELETE CASCADE,
  assigned_by BIGINT REFERENCES rsp.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(course_id, user_id)
);

CREATE TABLE IF NOT EXISTS lms.modules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES lms.courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS lms.lessons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id UUID NOT NULL REFERENCES lms.modules(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES lms.courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'youtube'
    CHECK (type IN ('youtube', 'gdrive', 'text')),
  content_url TEXT,
  content_text TEXT,
  description TEXT,
  duration_seconds INTEGER DEFAULT 0,
  order_index INTEGER NOT NULL DEFAULT 0,
  is_free_preview BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Assessments (Quizzes, Questions, Attempts, Evaluators)
CREATE TABLE IF NOT EXISTS lms.quizzes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES lms.courses(id) ON DELETE CASCADE,
  lesson_id UUID REFERENCES lms.lessons(id) ON DELETE SET NULL,
  module_id UUID REFERENCES lms.modules(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  type TEXT DEFAULT 'mcq'
    CHECK (type IN ('mcq', 'subjective', 'mixed')),
  pass_score_percent INTEGER DEFAULT 60,
  time_limit_mins INTEGER,
  max_attempts INTEGER DEFAULT 3,
  show_correct_answers BOOLEAN DEFAULT TRUE,
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS lms.quiz_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id UUID NOT NULL REFERENCES lms.quizzes(id) ON DELETE CASCADE,
  question_text TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'mcq'
    CHECK (type IN ('mcq', 'subjective')),
  options JSONB,
  correct_answer TEXT,
  explanation TEXT DEFAULT '',
  marks INTEGER DEFAULT 1,
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS lms.quiz_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id BIGINT NOT NULL REFERENCES rsp.users(id) ON DELETE CASCADE,
  quiz_id UUID NOT NULL REFERENCES lms.quizzes(id) ON DELETE CASCADE,
  answers JSONB NOT NULL DEFAULT '{}',
  score DECIMAL(5,2) DEFAULT 0,
  total_marks INTEGER DEFAULT 0,
  passed BOOLEAN DEFAULT FALSE,
  status TEXT DEFAULT 'submitted'
    CHECK (status IN ('in_progress', 'submitted', 'auto_graded', 'pending_grade', 'graded')),
  graded_by BIGINT REFERENCES rsp.users(id) ON DELETE SET NULL,
  evaluator_feedback TEXT,
  attempt_number INTEGER DEFAULT 1,
  started_at TIMESTAMPTZ DEFAULT NOW(),
  submitted_at TIMESTAMPTZ,
  graded_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS lms.quiz_evaluators (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id UUID NOT NULL REFERENCES lms.quizzes(id) ON DELETE CASCADE,
  evaluator_user_id BIGINT NOT NULL REFERENCES rsp.users(id) ON DELETE CASCADE,
  assigned_by BIGINT REFERENCES rsp.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(quiz_id, evaluator_user_id)
);

-- 4. Enrollments & Progress
CREATE TABLE IF NOT EXISTS lms.enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id BIGINT NOT NULL REFERENCES rsp.users(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES lms.courses(id) ON DELETE CASCADE,
  payment_id UUID,
  coupon_id UUID,
  amount_paid DECIMAL(10,2) DEFAULT 0,
  status TEXT DEFAULT 'active'
    CHECK (status IN ('active', 'expired', 'cancelled')),
  enrolled_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  UNIQUE(user_id, course_id)
);

CREATE TABLE IF NOT EXISTS lms.lesson_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id BIGINT NOT NULL REFERENCES rsp.users(id) ON DELETE CASCADE,
  lesson_id UUID NOT NULL REFERENCES lms.lessons(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES lms.courses(id) ON DELETE CASCADE,
  completed BOOLEAN DEFAULT FALSE,
  watch_seconds INTEGER DEFAULT 0,
  last_accessed_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  UNIQUE(user_id, lesson_id)
);

CREATE TABLE IF NOT EXISTS lms.course_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id BIGINT NOT NULL REFERENCES rsp.users(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES lms.courses(id) ON DELETE CASCADE,
  lessons_completed INTEGER DEFAULT 0,
  total_lessons INTEGER DEFAULT 0,
  percent_complete DECIMAL(5,2) DEFAULT 0,
  last_lesson_id UUID,
  certificate_issued BOOLEAN DEFAULT FALSE,
  certificate_issued_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  last_accessed_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, course_id)
);

-- 5. Payments & Coupons
CREATE TABLE IF NOT EXISTS lms.lms_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id BIGINT NOT NULL REFERENCES rsp.users(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES lms.courses(id) ON DELETE CASCADE,
  coupon_id UUID,
  original_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  discount_amount DECIMAL(10,2) DEFAULT 0,
  final_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  razorpay_order_id TEXT,
  razorpay_payment_id TEXT,
  razorpay_signature TEXT,
  status TEXT DEFAULT 'pending'
    CHECK (status IN ('pending', 'success', 'failed')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS lms.coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  description TEXT,
  type TEXT NOT NULL DEFAULT 'percent'
    CHECK (type IN ('percent', 'fixed', 'free')),
  discount_value DECIMAL(10,2) DEFAULT 0,
  applies_to TEXT DEFAULT 'all'
    CHECK (applies_to IN ('all', 'specific')),
  max_uses INTEGER,
  uses_count INTEGER DEFAULT 0,
  valid_from TIMESTAMPTZ DEFAULT NOW(),
  valid_until TIMESTAMPTZ,
  is_active BOOLEAN DEFAULT TRUE,
  created_by BIGINT REFERENCES rsp.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS lms.coupon_courses (
  coupon_id UUID NOT NULL REFERENCES lms.coupons(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES lms.courses(id) ON DELETE CASCADE,
  PRIMARY KEY (coupon_id, course_id)
);

CREATE TABLE IF NOT EXISTS lms.coupon_uses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id UUID NOT NULL REFERENCES lms.coupons(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL REFERENCES rsp.users(id) ON DELETE CASCADE,
  payment_id UUID,
  used_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(coupon_id, user_id)
);

-- 6. Lesson Discussions / Q&A
CREATE TABLE IF NOT EXISTS lms.discussions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id UUID NOT NULL REFERENCES lms.lessons(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES lms.courses(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL REFERENCES rsp.users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  parent_id UUID REFERENCES lms.discussions(id) ON DELETE CASCADE,
  is_pinned BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. Indexes
CREATE INDEX IF NOT EXISTS idx_lms_user_roles_user_id ON lms.user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_lms_courses_slug ON lms.courses(slug);
CREATE INDEX IF NOT EXISTS idx_lms_courses_status ON lms.courses(status);
CREATE INDEX IF NOT EXISTS idx_lms_modules_course_id ON lms.modules(course_id);
CREATE INDEX IF NOT EXISTS idx_lms_lessons_module_id ON lms.lessons(module_id);
CREATE INDEX IF NOT EXISTS idx_lms_lessons_course_id ON lms.lessons(course_id);
CREATE INDEX IF NOT EXISTS idx_lms_enrollments_user_id ON lms.enrollments(user_id);
CREATE INDEX IF NOT EXISTS idx_lms_enrollments_course_id ON lms.enrollments(course_id);
CREATE INDEX IF NOT EXISTS idx_lms_lesson_progress_user_id ON lms.lesson_progress(user_id);
CREATE INDEX IF NOT EXISTS idx_lms_course_progress_user_id ON lms.course_progress(user_id);
CREATE INDEX IF NOT EXISTS idx_lms_quiz_attempts_user_id ON lms.quiz_attempts(user_id);
CREATE INDEX IF NOT EXISTS idx_lms_discussions_lesson_id ON lms.discussions(lesson_id);
CREATE INDEX IF NOT EXISTS idx_lms_coupons_code ON lms.coupons(code);
