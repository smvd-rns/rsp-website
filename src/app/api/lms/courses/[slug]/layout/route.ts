import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest, hasLmsRole } from "@/lib/lms-auth";
import { buildDefaultSpecialLayout } from "@/lib/lms-default-special-layout";

type RouteContext = { params: Promise<{ slug: string }> };

export const GET = async (req: NextRequest, context: RouteContext) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "course_builder")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { slug } = await context.params;
  const courseRes = await query(
    "SELECT * FROM lms.courses WHERE slug = $1 OR id::text = $1 LIMIT 1",
    [slug],
  );
  const course = courseRes.rows[0];
  if (!course) {
    return NextResponse.json({ error: "Course not found" }, { status: 404 });
  }

  const [modulesRes, lessonsRes, quizzesRes, statsRes] = await Promise.all([
    query(
      "SELECT * FROM lms.modules WHERE course_id = $1 ORDER BY order_index ASC",
      [course.id],
    ),
    query(
      "SELECT * FROM lms.lessons WHERE course_id = $1 ORDER BY order_index ASC",
      [course.id],
    ),
    query(
      "SELECT * FROM lms.quizzes WHERE course_id = $1 ORDER BY order_index ASC",
      [course.id],
    ),
    query(
      `SELECT
         (SELECT COUNT(*)::int FROM lms.enrollments WHERE course_id = $1 AND status = 'active') AS student_count,
         (SELECT ROUND(AVG(rating)::numeric, 1)::float FROM lms.course_reviews WHERE course_id = $1) AS avg_rating,
         (SELECT COUNT(*)::int FROM lms.course_reviews WHERE course_id = $1) AS review_count`,
      [course.id],
    ),
  ]);

  const courseStats = statsRes.rows[0] ?? {};

  const lessonsByMod = new Map<string, unknown[]>();
  for (const l of lessonsRes.rows) {
    const arr = lessonsByMod.get(String(l.module_id)) ?? [];
    arr.push(l);
    lessonsByMod.set(String(l.module_id), arr);
  }

  const modules = modulesRes.rows.map((m) => ({
    ...m,
    lessons: lessonsByMod.get(String(m.id)) ?? [],
  }));

  const hasSavedBlocks =
    Array.isArray(course.custom_layout?.blocks) &&
    course.custom_layout.blocks.length > 0;

  return NextResponse.json({
    ...course,
    is_special: Boolean(course.is_special) || !hasSavedBlocks,
    custom_layout: hasSavedBlocks
      ? course.custom_layout
      : buildDefaultSpecialLayout(course),
    price: Number(course.price),
    original_price:
      course.original_price !== null ? Number(course.original_price) : null,
    student_count: Number(courseStats.student_count ?? 0),
    avg_rating:
      courseStats.avg_rating !== null && courseStats.avg_rating !== undefined
        ? Number(courseStats.avg_rating)
        : null,
    review_count: Number(courseStats.review_count ?? 0),
    modules,
    quizzes: quizzesRes.rows,
  });
};

export const PATCH = async (req: NextRequest, context: RouteContext) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "course_builder")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { slug } = await context.params;
  const body = await req.json();

  const res = await query(
    `UPDATE lms.courses
     SET is_special = COALESCE($1, is_special),
         custom_layout = COALESCE($2, custom_layout),
         updated_at = NOW()
     WHERE slug = $3 OR id::text = $3
     RETURNING *`,
    [
      body.is_special !== undefined ? Boolean(body.is_special) : null,
      body.custom_layout !== undefined
        ? JSON.stringify(body.custom_layout)
        : null,
      slug,
    ],
  );

  if (!res.rows[0]) {
    return NextResponse.json({ error: "Course not found" }, { status: 404 });
  }
  return NextResponse.json({ course: res.rows[0] });
};
