import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest, hasLmsRole } from "@/lib/lms-auth";

export const GET = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "course_builder")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const quizId = req.nextUrl.searchParams.get("id");
  const courseId = req.nextUrl.searchParams.get("course_id");

  if (quizId) {
    const qRes = await query(`SELECT * FROM lms.quizzes WHERE id = $1`, [quizId]);
    if (qRes.rows.length === 0) {
      return NextResponse.json({ error: "Quiz not found" }, { status: 404 });
    }
    const questionsRes = await query(
      `SELECT * FROM lms.quiz_questions WHERE quiz_id = $1 ORDER BY order_index ASC, created_at ASC`,
      [quizId]
    );
    return NextResponse.json({
      quiz: {
        ...qRes.rows[0],
        questions: questionsRes.rows,
      },
    });
  }

  const whereClause = courseId && courseId !== "all" ? `WHERE q.course_id = $1` : "";
  const params = courseId && courseId !== "all" ? [courseId] : [];

  const res = await query(
    `SELECT q.*, COALESCE(c.title, 'Library (Unassigned)') AS course_title, c.slug AS course_slug,
            (SELECT COUNT(*)::int FROM lms.quiz_questions qq WHERE qq.quiz_id = q.id) AS question_count,
            (SELECT COUNT(*)::int FROM lms.quiz_attempts qa WHERE qa.quiz_id = q.id) AS attempt_count
     FROM lms.quizzes q
     LEFT JOIN lms.courses c ON c.id = q.course_id
     ${whereClause}
     ORDER BY q.order_index ASC, q.created_at DESC`,
    params
  );

  return NextResponse.json({ quizzes: res.rows });
};

export const POST = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "course_builder")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const res = await query(
      `INSERT INTO lms.quizzes (
         course_id, module_id, lesson_id, title, description, type,
         pass_score_percent, time_limit_mins, max_attempts, show_correct_answers, order_index
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [
        body.course_id || null,
        body.module_id ?? null,
        body.lesson_id ?? null,
        body.title,
        body.description ?? null,
        body.type ?? "mcq",
        Number(body.pass_score_percent ?? 60),
        body.time_limit_mins ? Number(body.time_limit_mins) : null,
        Number(body.max_attempts ?? 3),
        body.show_correct_answers !== false,
        Number(body.order_index ?? 0),
      ]
    );
    return NextResponse.json({ quiz: { ...res.rows[0], question_count: 0 } }, { status: 201 });
  } catch (error) {
    console.error("POST /api/lms/admin/quizzes error:", error);
    return NextResponse.json({ error: "Failed to create quiz" }, { status: 500 });
  }
};

export const PUT = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "course_builder")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const { id } = body;
    if (!id) {
      return NextResponse.json({ error: "Missing quiz id" }, { status: 400 });
    }

    const updates: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    if ("title" in body) {
      updates.push(`title = $${idx++}`);
      values.push(body.title);
    }
    if ("description" in body) {
      updates.push(`description = $${idx++}`);
      values.push(body.description ?? null);
    }
    if ("type" in body) {
      updates.push(`type = $${idx++}`);
      values.push(body.type);
    }
    if ("pass_score_percent" in body) {
      updates.push(`pass_score_percent = $${idx++}`);
      values.push(Number(body.pass_score_percent ?? 60));
    }
    if ("time_limit_mins" in body) {
      updates.push(`time_limit_mins = $${idx++}`);
      values.push(body.time_limit_mins ? Number(body.time_limit_mins) : null);
    }
    if ("max_attempts" in body) {
      updates.push(`max_attempts = $${idx++}`);
      values.push(Number(body.max_attempts ?? 3));
    }
    if ("show_correct_answers" in body) {
      updates.push(`show_correct_answers = $${idx++}`);
      values.push(Boolean(body.show_correct_answers));
    }
    if ("module_id" in body) {
      updates.push(`module_id = $${idx++}`);
      values.push(body.module_id ?? null);
    }
    if ("order_index" in body) {
      updates.push(`order_index = $${idx++}`);
      values.push(Number(body.order_index ?? 0));
    }

    if (updates.length === 0) {
      return NextResponse.json({ error: "No fields to update" }, { status: 400 });
    }

    values.push(id);
    const res = await query(
      `UPDATE lms.quizzes SET ${updates.join(", ")} WHERE id = $${idx} RETURNING *,
       (SELECT COUNT(*)::int FROM lms.quiz_questions qq WHERE qq.quiz_id = lms.quizzes.id) AS question_count`,
      values
    );

    if (res.rows.length === 0) {
      return NextResponse.json({ error: "Quiz not found" }, { status: 404 });
    }

    return NextResponse.json({ quiz: res.rows[0] });
  } catch (error) {
    console.error("PUT /api/lms/admin/quizzes error:", error);
    return NextResponse.json({ error: "Failed to update quiz" }, { status: 500 });
  }
};

export const DELETE = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "course_builder")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }

  await query(`DELETE FROM lms.quizzes WHERE id = $1`, [id]);
  return NextResponse.json({ ok: true });
};
