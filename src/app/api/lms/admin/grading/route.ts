import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest, hasLmsRole } from "@/lib/lms-auth";

export const GET = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "evaluator")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const res = await query(
    `SELECT qa.*, u.name AS student_name, u.email AS student_email,
            q.title AS quiz_title, q.pass_score_percent,
            COALESCE(c.title, 'Library Quiz') AS course_title
     FROM lms.quiz_attempts qa
     JOIN rsp.users u ON u.id = qa.user_id
     JOIN lms.quizzes q ON q.id = qa.quiz_id
     LEFT JOIN lms.courses c ON c.id = q.course_id
     WHERE qa.status = 'pending_grade'
     ORDER BY qa.submitted_at ASC`
  );

  const quizIds = [...new Set(res.rows.map((r) => String(r.quiz_id)))];
  const questionsByQuiz = new Map<string, unknown[]>();
  if (quizIds.length > 0) {
    const qRes = await query(
      `SELECT id, quiz_id, question_text, type, options, correct_answer, marks, order_index
       FROM lms.quiz_questions
       WHERE quiz_id = ANY($1::uuid[])
       ORDER BY order_index ASC, created_at ASC`,
      [quizIds]
    );
    for (const q of qRes.rows) {
      const k = String(q.quiz_id);
      const list = questionsByQuiz.get(k) ?? [];
      list.push(q);
      questionsByQuiz.set(k, list);
    }
  }

  const attempts = res.rows.map((r) => ({
    ...r,
    questions: questionsByQuiz.get(String(r.quiz_id)) ?? [],
  }));

  return NextResponse.json({ attempts });
};

export const POST = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "evaluator")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { attemptId, score, passed, feedback } = await req.json();
    if (!attemptId) {
      return NextResponse.json({ error: "attemptId is required" }, { status: 400 });
    }

    const res = await query(
      `UPDATE lms.quiz_attempts
       SET score = $1, passed = $2, evaluator_feedback = $3,
           status = 'graded', graded_by = $4, graded_at = NOW()
       WHERE id = $5
       RETURNING *`,
      [Number(score ?? 0), Boolean(passed), feedback ?? "", user!.userId, attemptId]
    );

    return NextResponse.json({ attempt: res.rows[0] });
  } catch (error) {
    console.error("POST /api/lms/admin/grading error:", error);
    return NextResponse.json({ error: "Failed to grade attempt" }, { status: 500 });
  }
};
