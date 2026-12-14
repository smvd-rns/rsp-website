import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest } from "@/lib/lms-auth";

export const GET = async (req: NextRequest) => {
  const lessonId = req.nextUrl.searchParams.get("lessonId");
  if (!lessonId) {
    return NextResponse.json({ error: "lessonId is required" }, { status: 400 });
  }

  const res = await query(
    `SELECT d.*, u.name AS user_name, u.avatar_url AS user_avatar
     FROM lms.discussions d
     JOIN rsp.users u ON u.id = d.user_id
     WHERE d.lesson_id = $1
     ORDER BY d.is_pinned DESC, d.created_at ASC`,
    [lessonId]
  );

  return NextResponse.json({ discussions: res.rows });
};

export const POST = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { lessonId, courseId, message, parentId = null } = await req.json();
    const trimmed = String(message ?? "").trim();
    if (!lessonId || !courseId || !trimmed) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const res = await query(
      `INSERT INTO lms.discussions (lesson_id, course_id, user_id, message, parent_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [lessonId, courseId, user.userId, trimmed, parentId]
    );

    return NextResponse.json(
      {
        discussion: {
          ...res.rows[0],
          user_name: user.name,
          user_avatar: user.avatarUrl,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/lms/discussions error:", error);
    return NextResponse.json({ error: "Failed to post comment" }, { status: 500 });
  }
};
