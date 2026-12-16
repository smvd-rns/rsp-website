import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest, hasLmsRole } from "@/lib/lms-auth";

const syncCourseLessonCount = async (courseId: string) => {
  await query(
    `UPDATE lms.courses
     SET total_lessons = (SELECT COUNT(*)::int FROM lms.lessons WHERE course_id = $1),
         total_duration_seconds = COALESCE((SELECT SUM(duration_seconds)::int FROM lms.lessons WHERE course_id = $1), 0),
         updated_at = NOW()
     WHERE id = $1`,
    [courseId],
  );
};

export const POST = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "course_builder")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const { action } = body;

    if (action === "create_module") {
      const res = await query(
        `INSERT INTO lms.modules (course_id, title, description, order_index)
         VALUES ($1, $2, $3, $4) RETURNING *`,
        [
          body.courseId,
          body.title,
          body.description ?? null,
          Number(body.orderIndex ?? 0),
        ],
      );
      return NextResponse.json({ module: res.rows[0] }, { status: 201 });
    }

    if (action === "create_lesson") {
      const res = await query(
        `INSERT INTO lms.lessons (
           module_id, course_id, title, type, content_url, content_text,
           description, duration_seconds, order_index, is_free_preview
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
        [
          body.moduleId,
          body.courseId,
          body.title,
          "youtube",
          body.contentUrl ?? null,
          null,
          body.description ?? null,
          Number(body.durationSeconds ?? 0),
          Number(body.orderIndex ?? 0),
          Boolean(body.isFreePreview),
        ],
      );
      await syncCourseLessonCount(body.courseId);
      return NextResponse.json({ lesson: res.rows[0] }, { status: 201 });
    }

    if (action === "create_quiz") {
      const res = await query(
        `INSERT INTO lms.quizzes (
           course_id, module_id, lesson_id, title, description, type,
           pass_score_percent, time_limit_mins, max_attempts, show_correct_answers
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
        [
          body.courseId,
          body.moduleId ?? null,
          body.lessonId ?? null,
          body.title,
          body.description ?? null,
          body.type ?? "mcq",
          Number(body.passScorePercent ?? 60),
          body.timeLimitMins ? Number(body.timeLimitMins) : null,
          Number(body.maxAttempts ?? 3),
          body.showCorrectAnswers !== false,
        ],
      );
      return NextResponse.json({ quiz: res.rows[0] }, { status: 201 });
    }

    if (action === "create_question") {
      const res = await query(
        `INSERT INTO lms.quiz_questions (
           quiz_id, question_text, type, options, correct_answer, explanation, marks, order_index
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
        [
          body.quizId,
          body.questionText,
          body.type ?? "mcq",
          body.options ? JSON.stringify(body.options) : null,
          body.correctAnswer ?? null,
          body.explanation ?? "",
          Number(body.marks ?? 1),
          Number(body.orderIndex ?? 0),
        ],
      );
      return NextResponse.json({ question: res.rows[0] }, { status: 201 });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) {
    console.error("POST /api/lms/admin/curriculum error:", error);
    return NextResponse.json(
      { error: "Curriculum update failed" },
      { status: 500 },
    );
  }
};

export const PATCH = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "course_builder")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const { action, id } = body;

    if (action === "update_module") {
      const res = await query(
        `UPDATE lms.modules SET
           title = COALESCE($1, title),
           description = COALESCE($2, description),
           order_index = COALESCE($3, order_index),
           updated_at = NOW()
         WHERE id = $4 RETURNING *`,
        [
          body.title ?? null,
          body.description ?? null,
          body.orderIndex ?? null,
          id,
        ],
      );
      return NextResponse.json({ module: res.rows[0] });
    }

    if (action === "update_lesson") {
      const res = await query(
        `UPDATE lms.lessons SET
           title = COALESCE($1, title),
           type = COALESCE($2, type),
           content_url = COALESCE($3, content_url),
           content_text = COALESCE($4, content_text),
           description = COALESCE($5, description),
           duration_seconds = COALESCE($6, duration_seconds),
           is_free_preview = COALESCE($7, is_free_preview),
           order_index = COALESCE($8, order_index),
           updated_at = NOW()
         WHERE id = $9 RETURNING *`,
        [
          body.title ?? null,
          body.type ?? null,
          body.contentUrl ?? null,
          body.contentText ?? null,
          body.description ?? null,
          body.durationSeconds !== undefined
            ? Number(body.durationSeconds)
            : null,
          body.isFreePreview !== undefined ? Boolean(body.isFreePreview) : null,
          body.orderIndex !== undefined ? Number(body.orderIndex) : null,
          id,
        ],
      );
      if (res.rows[0]?.course_id) {
        await syncCourseLessonCount(res.rows[0].course_id);
      }
      return NextResponse.json({ lesson: res.rows[0] });
    }

    if (action === "update_quiz") {
      const res = await query(
        `UPDATE lms.quizzes SET
           title = COALESCE($1, title),
           description = COALESCE($2, description),
           type = COALESCE($3, type),
           pass_score_percent = COALESCE($4, pass_score_percent),
           time_limit_mins = $5,
           max_attempts = COALESCE($6, max_attempts),
           module_id = COALESCE($7, module_id),
           show_correct_answers = COALESCE($8, show_correct_answers)
         WHERE id = $9 RETURNING *`,
        [
          body.title ?? null,
          body.description ?? null,
          body.type ?? null,
          body.passScorePercent !== undefined
            ? Number(body.passScorePercent)
            : null,
          body.timeLimitMins ? Number(body.timeLimitMins) : null,
          body.maxAttempts !== undefined ? Number(body.maxAttempts) : null,
          body.moduleId ?? null,
          body.showCorrectAnswers !== undefined
            ? Boolean(body.showCorrectAnswers)
            : null,
          id,
        ],
      );
      return NextResponse.json({ quiz: res.rows[0] });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) {
    console.error("PATCH /api/lms/admin/curriculum error:", error);
    return NextResponse.json(
      { error: "Failed to update curriculum" },
      { status: 500 },
    );
  }
};

export const DELETE = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "course_builder")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const kind = req.nextUrl.searchParams.get("kind");
  const id = req.nextUrl.searchParams.get("id");
  const courseId = req.nextUrl.searchParams.get("courseId");
  if (!kind || !id) {
    return NextResponse.json(
      { error: "kind and id are required" },
      { status: 400 },
    );
  }

  if (kind === "module") {
    await query("DELETE FROM lms.modules WHERE id = $1", [id]);
    if (courseId) await syncCourseLessonCount(courseId);
  } else if (kind === "lesson") {
    await query("DELETE FROM lms.lessons WHERE id = $1", [id]);
    if (courseId) await syncCourseLessonCount(courseId);
  } else if (kind === "quiz") {
    await query("DELETE FROM lms.quizzes WHERE id = $1", [id]);
  } else if (kind === "question") {
    await query("DELETE FROM lms.quiz_questions WHERE id = $1", [id]);
  } else {
    return NextResponse.json({ error: "Invalid kind" }, { status: 400 });
  }

  return NextResponse.json({ deleted: true });
};
