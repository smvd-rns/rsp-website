import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest } from "@/lib/lms-auth";

export const GET = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const [coursesRes, streakRes, attemptsRes, discoverRes] = await Promise.all([
      query(
        `SELECT c.id, c.title, c.slug, c.thumbnail_url, c.category, c.level, c.has_certificate,
                e.enrolled_at,
                COALESCE(cp.lessons_completed, 0) AS lessons_completed,
                COALESCE(NULLIF(cp.total_lessons, 0), (SELECT COUNT(*)::int FROM lms.lessons l WHERE l.course_id = c.id)) AS total_lessons,
                COALESCE(cp.percent_complete, 0) AS percent_complete,
                COALESCE(cp.certificate_issued, FALSE) AS certificate_issued,
                cp.completed_at
         FROM lms.enrollments e
         JOIN lms.courses c ON c.id = e.course_id
         LEFT JOIN lms.course_progress cp ON cp.course_id = c.id AND cp.user_id = e.user_id
         WHERE e.user_id = $1 AND e.status = 'active'
         ORDER BY COALESCE(cp.last_accessed_at, e.enrolled_at) DESC`,
        [user.userId]
      ),
      query(
        "SELECT current_streak, last_active_date FROM lms.user_streaks WHERE user_id = $1 LIMIT 1",
        [user.userId]
      ),
      query(
        `SELECT qa.id, qa.quiz_id, qa.score, qa.total_marks, qa.passed, qa.status, qa.submitted_at,
                q.title AS quiz_title, c.title AS course_title
         FROM lms.quiz_attempts qa
         JOIN lms.quizzes q ON q.id = qa.quiz_id
         JOIN lms.courses c ON c.id = q.course_id
         WHERE qa.user_id = $1
         ORDER BY qa.submitted_at DESC NULLS LAST
         LIMIT 10`,
        [user.userId]
      ),
      query(
        `SELECT c.id, c.title, c.slug, c.short_description, c.thumbnail_url, c.category, c.level,
                c.price, c.original_price, c.has_certificate, c.created_at,
                (SELECT COUNT(*)::int FROM lms.lessons l WHERE l.course_id = c.id) AS total_lessons,
                (SELECT COUNT(*)::int FROM lms.enrollments e2 WHERE e2.course_id = c.id AND e2.status = 'active') AS student_count,
                EXISTS(SELECT 1 FROM lms.enrollments e3 WHERE e3.course_id = c.id AND e3.user_id = $1 AND e3.status = 'active') AS is_enrolled
         FROM lms.courses c
         WHERE c.status = 'published'
         ORDER BY c.created_at DESC
         LIMIT 12`,
        [user.userId]
      ),
    ]);

    const published = discoverRes.rows.map((r) => ({
      ...r,
      price: Number(r.price ?? 0),
      original_price: r.original_price !== null ? Number(r.original_price) : null,
      student_count: Number(r.student_count ?? 0),
      total_lessons: Number(r.total_lessons ?? 0),
      is_enrolled: Boolean(r.is_enrolled),
    }));

    const newCourses = published.slice(0, 6);
    const popularCourses = [...published]
      .sort((a, b) => b.student_count - a.student_count)
      .slice(0, 6);

    return NextResponse.json({
      user,
      streak: streakRes.rows[0]?.current_streak ?? 0,
      enrollments: coursesRes.rows.map((r) => ({
        ...r,
        percent_complete: Number(r.percent_complete ?? 0),
      })),
      recentAttempts: attemptsRes.rows,
      newCourses,
      popularCourses,
    });
  } catch (error) {
    console.error("GET /api/lms/student/dashboard error:", error);
    return NextResponse.json({ error: "Failed to load dashboard" }, { status: 500 });
  }
};
