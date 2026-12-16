import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest, hasLmsRole } from "@/lib/lms-auth";

const parseUserId = (raw: string): number | null => {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) return null;
  return id;
};

export const GET = async (
  req: NextRequest,
  context: { params: Promise<{ userId: string }> },
) => {
  const admin = await getLmsUserFromRequest(req);
  if (!hasLmsRole(admin, "admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { userId: rawUserId } = await context.params;
  const targetUserId = parseUserId(rawUserId);
  if (!targetUserId) {
    return NextResponse.json({ error: "Invalid userId" }, { status: 400 });
  }

  try {
    const userRes = await query(
      "SELECT id, name, email, phone, status, created_at FROM rsp.users WHERE id = $1 LIMIT 1",
      [targetUserId],
    );
    if (userRes.rows.length === 0) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const [enrollmentsRes, availableCoursesRes] = await Promise.all([
      query(
        `SELECT e.id, e.course_id, e.amount_paid, e.payment_id, e.enrolled_at,
                c.title, c.slug, c.thumbnail_url, c.category, c.level, c.price, c.status AS course_status,
                COALESCE(cp.percent_complete, 0) AS percent_complete,
                COALESCE(cp.lessons_completed, 0) AS lessons_completed,
                COALESCE(
                  NULLIF(cp.total_lessons, 0),
                  (SELECT COUNT(*)::int FROM lms.lessons l WHERE l.course_id = c.id),
                  0
                ) AS total_lessons
         FROM lms.enrollments e
         JOIN lms.courses c ON c.id = e.course_id
         LEFT JOIN lms.course_progress cp ON cp.user_id = e.user_id AND cp.course_id = e.course_id
         WHERE e.user_id = $1 AND e.status = 'active'
         ORDER BY e.enrolled_at DESC`,
        [targetUserId],
      ),
      query(
        `SELECT c.id, c.title, c.slug, c.price, c.status, c.category, c.level,
                (SELECT COUNT(*)::int FROM lms.lessons l WHERE l.course_id = c.id) AS total_lessons
         FROM lms.courses c
         WHERE c.id NOT IN (
           SELECT course_id FROM lms.enrollments WHERE user_id = $1 AND status = 'active'
         )
         ORDER BY (c.status = 'published') DESC, c.title ASC`,
        [targetUserId],
      ),
    ]);

    return NextResponse.json({
      user: userRes.rows[0],
      enrollments: enrollmentsRes.rows.map((r) => ({
        ...r,
        amount_paid: Number(r.amount_paid ?? 0),
        price: Number(r.price ?? 0),
        percent_complete: Number(r.percent_complete ?? 0),
        lessons_completed: Number(r.lessons_completed ?? 0),
        total_lessons: Number(r.total_lessons ?? 0),
      })),
      availableCourses: availableCoursesRes.rows.map((c) => ({
        ...c,
        price: Number(c.price ?? 0),
        total_lessons: Number(c.total_lessons ?? 0),
      })),
    });
  } catch (error) {
    console.error(
      "GET /api/lms/admin/users/[userId]/enrollments error:",
      error,
    );
    return NextResponse.json(
      { error: "Failed to load user enrollments" },
      { status: 500 },
    );
  }
};

export const POST = async (
  req: NextRequest,
  context: { params: Promise<{ userId: string }> },
) => {
  const admin = await getLmsUserFromRequest(req);
  if (!hasLmsRole(admin, "admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { userId: rawUserId } = await context.params;
  const targetUserId = parseUserId(rawUserId);
  if (!targetUserId) {
    return NextResponse.json({ error: "Invalid userId" }, { status: 400 });
  }

  try {
    const body = (await req.json()) as { courseId?: string };
    const courseId = String(body.courseId ?? "").trim();
    if (!courseId) {
      return NextResponse.json(
        { error: "courseId is required" },
        { status: 400 },
      );
    }

    const [userRes, courseRes] = await Promise.all([
      query("SELECT id FROM rsp.users WHERE id = $1 LIMIT 1", [targetUserId]),
      query(
        `SELECT id, title,
                (SELECT COUNT(*)::int FROM lms.lessons l WHERE l.course_id = lms.courses.id) AS total_lessons
         FROM lms.courses WHERE id = $1 LIMIT 1`,
        [courseId],
      ),
    ]);

    if (userRes.rows.length === 0) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    const course = courseRes.rows[0];
    if (!course) {
      return NextResponse.json({ error: "Course not found" }, { status: 404 });
    }

    await query(
      `INSERT INTO lms.enrollments (user_id, course_id, amount_paid, status, enrolled_at)
       VALUES ($1, $2, 0, 'active', NOW())
       ON CONFLICT (user_id, course_id) DO UPDATE SET
         status = 'active',
         enrolled_at = CASE
           WHEN lms.enrollments.status <> 'active' THEN NOW()
           ELSE lms.enrollments.enrolled_at
         END`,
      [targetUserId, course.id],
    );

    await query(
      `INSERT INTO lms.course_progress (user_id, course_id, total_lessons)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, course_id) DO NOTHING`,
      [targetUserId, course.id, Number(course.total_lessons ?? 0)],
    );

    return NextResponse.json({
      enrolled: true,
      courseId: course.id,
      courseTitle: course.title,
    });
  } catch (error) {
    console.error(
      "POST /api/lms/admin/users/[userId]/enrollments error:",
      error,
    );
    return NextResponse.json(
      { error: "Failed to enroll user in course" },
      { status: 500 },
    );
  }
};

export const DELETE = async (
  req: NextRequest,
  context: { params: Promise<{ userId: string }> },
) => {
  const admin = await getLmsUserFromRequest(req);
  if (!hasLmsRole(admin, "admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { userId: rawUserId } = await context.params;
  const targetUserId = parseUserId(rawUserId);
  if (!targetUserId) {
    return NextResponse.json({ error: "Invalid userId" }, { status: 400 });
  }

  try {
    let courseId = req.nextUrl.searchParams.get("courseId")?.trim() ?? "";
    if (!courseId) {
      try {
        const body = (await req.json()) as { courseId?: string };
        courseId = String(body.courseId ?? "").trim();
      } catch {
        // No JSON body provided
      }
    }

    if (!courseId) {
      return NextResponse.json(
        { error: "courseId is required" },
        { status: 400 },
      );
    }

    const res = await query(
      `UPDATE lms.enrollments
       SET status = 'cancelled'
       WHERE user_id = $1 AND course_id = $2 AND status = 'active'
       RETURNING id`,
      [targetUserId, courseId],
    );

    if (res.rows.length === 0) {
      return NextResponse.json(
        { error: "Active enrollment not found" },
        { status: 404 },
      );
    }

    return NextResponse.json({ removed: true, courseId });
  } catch (error) {
    console.error(
      "DELETE /api/lms/admin/users/[userId]/enrollments error:",
      error,
    );
    return NextResponse.json(
      { error: "Failed to remove course from user" },
      { status: 500 },
    );
  }
};
