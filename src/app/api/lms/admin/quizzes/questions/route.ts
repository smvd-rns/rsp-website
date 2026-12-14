import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest, hasLmsRole } from "@/lib/lms-auth";

interface QuestionInput {
  question_text?: string;
  type?: string;
  options?: string[] | null;
  correct_answer?: string | null;
  explanation?: string;
  marks?: number;
}

export const POST = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "course_builder")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = (await req.json()) as { quiz_id?: string; questions?: QuestionInput[] };
    const { quiz_id, questions } = body;

    if (!quiz_id || !Array.isArray(questions)) {
      return NextResponse.json({ error: "quiz_id and questions array required" }, { status: 400 });
    }

    await query(`DELETE FROM lms.quiz_questions WHERE quiz_id = $1`, [quiz_id]);

    const inserted = [];
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i]!;
      const res = await query(
        `INSERT INTO lms.quiz_questions (
           quiz_id, question_text, type, options, correct_answer, explanation, marks, order_index
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [
          quiz_id,
          q.question_text ?? "",
          q.type ?? "mcq",
          q.options ? JSON.stringify(q.options) : null,
          q.correct_answer ?? null,
          q.explanation ?? "",
          Number(q.marks ?? 1),
          i,
        ]
      );
      inserted.push(res.rows[0]);
    }

    return NextResponse.json({ questions: inserted });
  } catch (error) {
    console.error("POST /api/lms/admin/quizzes/questions error:", error);
    return NextResponse.json({ error: "Failed to save quiz questions" }, { status: 500 });
  }
};
