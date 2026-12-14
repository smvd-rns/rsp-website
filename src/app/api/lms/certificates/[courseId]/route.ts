import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest } from "@/lib/lms-auth";

type RouteContext = { params: Promise<{ courseId: string }> };

export const GET = async (req: NextRequest, context: RouteContext) => {
  const user = await getLmsUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { courseId } = await context.params;
  const res = await query(
    `SELECT c.id AS course_id, c.title AS course_title, c.has_certificate,
            cp.percent_complete, cp.certificate_issued, cp.certificate_issued_at, cp.completed_at
     FROM lms.courses c
     LEFT JOIN lms.course_progress cp ON cp.course_id = c.id AND cp.user_id = $2
     WHERE c.id::text = $1 OR c.slug = $1
     LIMIT 1`,
    [courseId, user.userId]
  );

  const row = res.rows[0];
  if (!row) {
    return NextResponse.json({ error: "Course not found" }, { status: 404 });
  }

  const eligible =
    Boolean(row.has_certificate) &&
    (Boolean(row.certificate_issued) || Number(row.percent_complete ?? 0) >= 100);

  if (!eligible) {
    return NextResponse.json(
      { error: "Complete all lessons to unlock your certificate" },
      { status: 403 }
    );
  }

  return NextResponse.json({
    certificate: {
      studentName: user.name,
      studentEmail: user.email,
      courseTitle: row.course_title,
      courseId: row.course_id,
      issuedAt: row.certificate_issued_at || row.completed_at || new Date().toISOString(),
      certificateCode: `RSP-${String(row.course_id).slice(0, 6).toUpperCase()}-${user.userId}`,
    },
  });
};
