import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest, hasLmsRole } from "@/lib/lms-auth";

type RouteContext = { params: Promise<{ quizId: string }> };

export const GET = async (req: NextRequest, context: RouteContext) => {
  const user = await getLmsUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { quizId } = await context.params;
  const quizRes = await query("SELECT * FROM lms.quizzes WHERE id = $1 LIMIT 1", [quizId]);
  const quiz = quizRes.rows[0];
  if (!quiz) {
    return NextResponse.json({ error: "Quiz not found" }, { status: 404 });
  }

  const isManager = hasLmsRole(user, "evaluator");
  if (!isManager) {
    const enr = await query(
      "SELECT 1 FROM lms.enrollments WHERE user_id = $1 AND course_id = $2 AND status = 'active' LIMIT 1",
      [user.userId, quiz.course_id]
    );
    if (enr.rows.length === 0) {
      return NextResponse.json({ error: "Enroll in course to access quiz" }, { status: 403 });
    }
  }

  const questionsRes = await query(
    "SELECT id, quiz_id, question_text, type, options, marks, order_index" +
      (isManager ? ", correct_answer, explanation" : "") +
      " FROM lms.quiz_questions WHERE quiz_id = $1 ORDER BY order_index ASC, created_at ASC",
    [quizId]
  );

  const attemptsRes = await query(
    "SELECT * FROM lms.quiz_attempts WHERE quiz_id = $1 AND user_id = $2 ORDER BY attempt_number DESC",
    [quizId, user.userId]
  );

  let review: { id: string; correct_answer: string | null; explanation: string }[] = [];
  if (quiz.show_correct_answers && (isManager || attemptsRes.rows.length > 0)) {
    const revRes = await query(
      "SELECT id, correct_answer, explanation FROM lms.quiz_questions WHERE quiz_id = $1 ORDER BY order_index ASC, created_at ASC",
      [quizId]
    );
    review = revRes.rows;
  }

  return NextResponse.json({
    quiz,
    questions: questionsRes.rows,
    attempts: attemptsRes.rows,
    review,
  });
};

export const POST = async (req: NextRequest, context: RouteContext) => {
  const user = await getLmsUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { quizId } = await context.params;
    const { answers = {} } = await req.json();

    const quizRes = await query("SELECT * FROM lms.quizzes WHERE id = $1 LIMIT 1", [quizId]);
    const quiz = quizRes.rows[0];
    if (!quiz) {
      return NextResponse.json({ error: "Quiz not found" }, { status: 404 });
    }

    const isManager = hasLmsRole(user, "evaluator");
    if (!isManager) {
      const enr = await query(
        "SELECT 1 FROM lms.enrollments WHERE user_id = $1 AND course_id = $2 AND status = 'active' LIMIT 1",
        [user.userId, quiz.course_id]
      );
      if (enr.rows.length === 0) {
        return NextResponse.json({ error: "Enroll in course to submit quiz" }, { status: 403 });
      }
    }

    const attemptsCountRes = await query(
      "SELECT COUNT(*)::int AS cnt FROM lms.quiz_attempts WHERE quiz_id = $1 AND user_id = $2",
      [quizId, user.userId]
    );
    const attemptCount = Number(attemptsCountRes.rows[0]?.cnt ?? 0);
    if (quiz.max_attempts && attemptCount >= Number(quiz.max_attempts)) {
      return NextResponse.json(
        { error: `Maximum attempts (${quiz.max_attempts}) reached` },
        { status: 400 }
      );
    }

    const qRes = await query(
      "SELECT * FROM lms.quiz_questions WHERE quiz_id = $1 ORDER BY order_index ASC",
      [quizId]
    );
    const questions = qRes.rows;

    let score = 0;
    let totalMarks = 0;
    let hasSubjective = false;

    for (const q of questions) {
      const marks = Number(q.marks ?? 1);
      totalMarks += marks;
      if (q.type === "subjective") {
        hasSubjective = true;
      } else if (q.type === "mcq_multi") {
        let userArr: string[] = [];
        let correctArr: string[] = [];
        try {
          const rawU = answers[q.id];
          userArr = Array.isArray(rawU) ? rawU.map(String) : JSON.parse(String(rawU || "[]"));
        } catch {
          userArr = [];
        }
        try {
          correctArr = JSON.parse(String(q.correct_answer || "[]")).map(String);
        } catch {
          correctArr = [];
        }
        const sortedU = [...new Set(userArr)].sort();
        const sortedC = [...new Set(correctArr)].sort();
        if (
          sortedC.length > 0 &&
          sortedU.length === sortedC.length &&
          sortedU.every((v, i) => v === sortedC[i])
        ) {
          score += marks;
        }
      } else {
        const userAns = String(answers[q.id] ?? "").trim();
        const correct = String(q.correct_answer ?? "").trim();
        const opts: string[] = Array.isArray(q.options) ? q.options : [];
        const correctIdxText =
          /^\d+$/.test(correct) && opts[Number(correct)] ? opts[Number(correct)]!.trim() : null;
        if (
          userAns &&
          ((correct && userAns.toLowerCase() === correct.toLowerCase()) ||
            (correctIdxText && userAns.toLowerCase() === correctIdxText.toLowerCase()))
        ) {
          score += marks;
        }
      }
    }

    const percent = totalMarks > 0 ? (score / totalMarks) * 100 : 0;
    const passed = !hasSubjective && percent >= Number(quiz.pass_score_percent ?? 60);
    const status = hasSubjective ? "pending_grade" : "auto_graded";

    const insertRes = await query(
      `INSERT INTO lms.quiz_attempts (
         user_id, quiz_id, answers, score, total_marks, passed, status, attempt_number, submitted_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
       RETURNING *`,
      [
        user.userId,
        quizId,
        JSON.stringify(answers),
        score,
        totalMarks,
        passed,
        status,
        attemptCount + 1,
      ]
    );

    const review = quiz.show_correct_answers
      ? questions.map((q) => ({
          id: q.id,
          correct_answer: q.correct_answer,
          explanation: q.explanation ?? "",
        }))
      : [];

    return NextResponse.json({ attempt: insertRes.rows[0], review }, { status: 201 });
  } catch (error) {
    console.error("POST /api/lms/quizzes/[quizId] error:", error);
    return NextResponse.json({ error: "Failed to submit quiz" }, { status: 500 });
  }
};
