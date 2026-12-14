import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest, hasLmsRole } from "@/lib/lms-auth";

export const POST = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "course_builder")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const { quiz_id, target_course_id, target_module_id } = body;
    if (!quiz_id || !target_course_id) {
      return NextResponse.json(
        { error: "quiz_id and target_course_id are required" },
        { status: 400 }
      );
    }

    const srcQuizRes = await query(`SELECT * FROM lms.quizzes WHERE id = $1`, [quiz_id]);
    if (srcQuizRes.rows.length === 0) {
      return NextResponse.json({ error: "Source quiz not found" }, { status: 404 });
    }
    const src = srcQuizRes.rows[0];

    const newQuizRes = await query(
      `INSERT INTO lms.quizzes (
         course_id, module_id, title, description, type,
         pass_score_percent, time_limit_mins, max_attempts, show_correct_answers, order_index
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [
        target_course_id,
        target_module_id ?? null,
        src.title,
        src.description ?? null,
        src.type ?? "mcq",
        src.pass_score_percent ?? 60,
        src.time_limit_mins ?? null,
        src.max_attempts ?? 3,
        src.show_correct_answers !== false,
        src.order_index ?? 0,
      ]
    );
    const newQuiz = newQuizRes.rows[0];

    const srcQuestionsRes = await query(
      `SELECT * FROM lms.quiz_questions WHERE quiz_id = $1 ORDER BY order_index ASC, created_at ASC`,
      [quiz_id]
    );

    for (const q of srcQuestionsRes.rows) {
      await query(
        `INSERT INTO lms.quiz_questions (
           quiz_id, question_text, type, options, correct_answer, explanation, marks, order_index
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          newQuiz.id,
          q.question_text,
          q.type ?? "mcq",
          q.options ? JSON.stringify(q.options) : null,
          q.correct_answer ?? null,
          q.explanation ?? "",
          q.marks ?? 1,
          q.order_index ?? 0,
        ]
      );
    }

    return NextResponse.json(
      { quiz: { ...newQuiz, question_count: srcQuestionsRes.rows.length } },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/lms/admin/quizzes/duplicate error:", error);
    return NextResponse.json({ error: "Failed to duplicate quiz" }, { status: 500 });
  }
};
