export type CourseLevel = "beginner" | "intermediate" | "advanced";
export type CourseStatus = "draft" | "published" | "archived";
export type LessonType = "youtube" | "gdrive" | "text";
export type QuizType = "mcq" | "subjective" | "mixed";
export type AttemptStatus =
  | "in_progress"
  | "submitted"
  | "auto_graded"
  | "pending_grade"
  | "graded";

export interface LmsCourse {
  id: string;
  title: string;
  slug: string;
  short_description: string | null;
  description: string | null;
  thumbnail_url: string | null;
  price: number;
  original_price: number | null;
  category: string;
  level: CourseLevel;
  status: CourseStatus;
  has_certificate: boolean;
  certificate_image_url: string | null;
  is_sequential: boolean;
  is_special?: boolean;
  show_correct_answers?: boolean;
  has_materials?: boolean;
  instructor_name?: string | null;
  instructor_title?: string | null;
  instructor_initials?: string | null;
  instructor_bio?: string | null;
  highlights?: { title: string; description: string }[];
  faqs?: { question: string; answer: string }[];
  custom_layout?: {
    blocks?: unknown[];
    heroBadge?: string;
    heroTitle?: string;
    heroSubtitle?: string;
    trailerUrl?: string;
    ctaText?: string;
    highlights?: string[];
  } | null;
  total_lessons: number;
  total_duration_seconds: number;
  created_by: number | null;
  created_at: string;
  updated_at: string;
  is_enrolled?: boolean;
  percent_complete?: number;
  avg_rating?: number | null;
  review_count?: number;
}

export interface LmsCourseReview {
  id: string;
  course_id: string;
  user_id: number;
  user_name: string;
  rating: number;
  comment: string | null;
  created_at: string;
  updated_at: string;
}

export interface LmsModule {
  id: string;
  course_id: string;
  title: string;
  description: string | null;
  order_index: number;
  lessons: LmsLesson[];
}

export interface LmsLesson {
  id: string;
  module_id: string;
  course_id: string;
  title: string;
  type: LessonType;
  content_url: string | null;
  content_text: string | null;
  description: string | null;
  duration_seconds: number;
  order_index: number;
  is_free_preview: boolean;
  completed?: boolean;
  watch_seconds?: number;
}

export interface LmsQuiz {
  id: string;
  course_id: string;
  lesson_id: string | null;
  module_id: string | null;
  title: string;
  description: string | null;
  type: QuizType;
  pass_score_percent: number;
  time_limit_mins: number | null;
  max_attempts: number;
  show_correct_answers: boolean;
  order_index: number;
  question_count?: number;
  course_title?: string;
}

export interface LmsQuizQuestion {
  id: string;
  quiz_id: string;
  question_text: string;
  type: "mcq" | "mcq_multi" | "subjective";
  options: string[] | null;
  correct_answer?: string | null;
  explanation?: string;
  marks: number;
  order_index: number;
}

export interface LmsDiscussion {
  id: string;
  lesson_id: string;
  course_id: string;
  user_id: number;
  user_name: string;
  user_avatar: string | null;
  message: string;
  parent_id: string | null;
  is_pinned: boolean;
  created_at: string;
}

/**
 * Extracts a 11-character YouTube video ID from any YouTube URL or raw ID.
 */
export const extractYouTubeId = (url: string | null | undefined): string | null => {
  if (!url) return null;
  const trimmed = url.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(
    /(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?|shorts|live)\/|.*[?&]v=)|youtu\.be\/)([^"&?/\s]{11})/i
  );
  return match?.[1] ?? null;
};
