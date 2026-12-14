import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest, recordLearningActivity } from "@/lib/lms-auth";

export const POST = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { lessonId, courseId, completed = true, watchSeconds = 0 } = await req.json();
    if (!lessonId || !courseId) {
      return NextResponse.json({ error: "lessonId and courseId are required" }, { status: 400 });
    }

    const enr = await query(
      "SELECT 1 FROM lms.enrollments WHERE user_id = $1 AND course_id = $2 AND status = 'active' LIMIT 1",
      [user.userId, courseId]
    );
    if (enr.rows.length === 0) {
      return NextResponse.json({ error: "Not enrolled in this course" }, { status: 403 });
    }

    await query(
      `INSERT INTO lms.lesson_progress (user_id, lesson_id, course_id, completed, watch_seconds, last_accessed_at, completed_at)
       VALUES ($1, $2, $3, $4, $5, NOW(), CASE WHEN $4 THEN NOW() ELSE NULL END)
       ON CONFLICT (user_id, lesson_id) DO UPDATE SET
         completed = GREATEST(lms.lesson_progress.completed::int, $4::int)::boolean,
         watch_seconds = GREATEST(lms.lesson_progress.watch_seconds, $5),
         last_accessed_at = NOW(),
         completed_at = COALESCE(lms.lesson_progress.completed_at, CASE WHEN $4 THEN NOW() ELSE NULL END)`,
      [user.userId, lessonId, courseId, Boolean(completed), Number(watchSeconds)]
    );

    const countsRes = await query(
      `SELECT
         (SELECT COUNT(*)::int FROM lms.lessons WHERE course_id = $1) AS total_lessons,
         (SELECT COUNT(*)::int FROM lms.lesson_progress WHERE user_id = $2 AND course_id = $1 AND completed = TRUE) AS completed_lessons,
         (SELECT has_certificate FROM lms.courses WHERE id = $1) AS has_certificate`,
      [courseId, user.userId]
    );

    const totalLessons = Number(countsRes.rows[0]?.total_lessons ?? 0);
    const completedLessons = Number(countsRes.rows[0]?.completed_lessons ?? 0);
    const hasCert = Boolean(countsRes.rows[0]?.has_certificate);
    const percentComplete =
      totalLessons > 0 ? Math.min(100, Math.round((completedLessons / totalLessons) * 100)) : 0;
    const isCompleted = totalLessons > 0 && completedLessons >= totalLessons;

    await query(
      `INSERT INTO lms.course_progress (
         user_id, course_id, lessons_completed, total_lessons, percent_complete,
         last_lesson_id, certificate_issued, certificate_issued_at, completed_at, last_accessed_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, CASE WHEN $7 THEN NOW() ELSE NULL END, CASE WHEN $8 THEN NOW() ELSE NULL END, NOW())
       ON CONFLICT (user_id, course_id) DO UPDATE SET
         lessons_completed = $3,
         total_lessons = $4,
         percent_complete = $5,
         last_lesson_id = $6,
         certificate_issued = CASE WHEN lms.course_progress.certificate_issued THEN TRUE ELSE $7 END,
         certificate_issued_at = COALESCE(lms.course_progress.certificate_issued_at, CASE WHEN $7 THEN NOW() ELSE NULL END),
         completed_at = COALESCE(lms.course_progress.completed_at, CASE WHEN $8 THEN NOW() ELSE NULL END),
         last_accessed_at = NOW()`,
      [
        user.userId,
        courseId,
        completedLessons,
        totalLessons,
        percentComplete,
        lessonId,
        isCompleted && hasCert,
        isCompleted,
      ]
    );

    await recordLearningActivity(user.userId);

    return NextResponse.json({
      lessonsCompleted: completedLessons,
      totalLessons,
      percentComplete,
      certificateIssued: isCompleted && hasCert,
    });
  } catch (error) {
    console.error("POST /api/lms/progress error:", error);
    return NextResponse.json({ error: "Failed to save progress" }, { status: 500 });
  }
};
