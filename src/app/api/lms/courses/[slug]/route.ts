import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest, hasLmsRole } from "@/lib/lms-auth";

type RouteContext = { params: Promise<{ slug: string }> };

export const GET = async (req: NextRequest, context: RouteContext) => {
  try {
    const { slug } = await context.params;
    const user = await getLmsUserFromRequest(req);
    const isManager = hasLmsRole(user, "course_builder");

    const courseRes = await query(
      "SELECT * FROM lms.courses WHERE slug = $1 OR id::text = $1 LIMIT 1",
      [slug],
    );
    const course = courseRes.rows[0];
    if (!course) {
      return NextResponse.json({ error: "Course not found" }, { status: 404 });
    }
    if (course.status !== "published" && !isManager) {
      return NextResponse.json({ error: "Course not found" }, { status: 404 });
    }

    let isEnrolled = false;
    if (user) {
      const enrRes = await query(
        "SELECT 1 FROM lms.enrollments WHERE user_id = $1 AND course_id = $2 AND status = 'active' LIMIT 1",
        [user.userId, course.id],
      );
      isEnrolled = enrRes.rows.length > 0;
    }

    const canAccessAllContent = isEnrolled || isManager;

    const [modulesRes, lessonsRes, quizzesRes, statsRes] = await Promise.all([
      query(
        "SELECT * FROM lms.modules WHERE course_id = $1 ORDER BY order_index ASC, created_at ASC",
        [course.id],
      ),
      query(
        "SELECT * FROM lms.lessons WHERE course_id = $1 ORDER BY order_index ASC, created_at ASC",
        [course.id],
      ),
      query(
        "SELECT * FROM lms.quizzes WHERE course_id = $1 ORDER BY order_index ASC, created_at ASC",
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

    const progressMap = new Map<
      string,
      { completed: boolean; watch_seconds: number }
    >();
    if (user && isEnrolled) {
      const progRes = await query(
        "SELECT lesson_id, completed, watch_seconds FROM lms.lesson_progress WHERE user_id = $1 AND course_id = $2",
        [user.userId, course.id],
      );
      for (const row of progRes.rows) {
        progressMap.set(String(row.lesson_id), {
          completed: Boolean(row.completed),
          watch_seconds: Number(row.watch_seconds ?? 0),
        });
      }
    }

    const lessonsByModule = new Map<string, unknown[]>();
    for (const l of lessonsRes.rows) {
      const canView = canAccessAllContent || Boolean(l.is_free_preview);
      const prog = progressMap.get(String(l.id));
      const sanitized = {
        ...l,
        content_url: canView ? l.content_url : null,
        content_text: canView ? l.content_text : null,
        completed: prog?.completed ?? false,
        watch_seconds: prog?.watch_seconds ?? 0,
      };
      const list = lessonsByModule.get(String(l.module_id)) ?? [];
      list.push(sanitized);
      lessonsByModule.set(String(l.module_id), list);
    }

    const modules = modulesRes.rows.map((m) => ({
      ...m,
      lessons: lessonsByModule.get(String(m.id)) ?? [],
    }));

    let passedQuizIds: string[] = [];
    if (user && isEnrolled) {
      const passedRes = await query(
        `SELECT DISTINCT qa.quiz_id
         FROM lms.quiz_attempts qa
         JOIN lms.quizzes q ON q.id = qa.quiz_id
         WHERE qa.user_id = $1 AND q.course_id = $2 AND qa.passed = TRUE`,
        [user.userId, course.id],
      );
      passedQuizIds = passedRes.rows.map((r) => String(r.quiz_id));
    }

    return NextResponse.json({
      course: {
        ...course,
        price: Number(course.price),
        original_price:
          course.original_price !== null ? Number(course.original_price) : null,
        is_enrolled: isEnrolled,
        student_count: Number(courseStats.student_count ?? 0),
        avg_rating:
          courseStats.avg_rating !== null &&
          courseStats.avg_rating !== undefined
            ? Number(courseStats.avg_rating)
            : null,
        review_count: Number(courseStats.review_count ?? 0),
      },
      modules,
      quizzes: quizzesRes.rows,
      passed_quiz_ids: passedQuizIds,
    });
  } catch (error) {
    console.error("GET /api/lms/courses/[slug] error:", error);
    return NextResponse.json(
      { error: "Failed to load course" },
      { status: 500 },
    );
  }
};

export const PATCH = async (req: NextRequest, context: RouteContext) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "course_builder")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { slug } = await context.params;
    const body = await req.json();

    const res = await query(
      `UPDATE lms.courses SET
         title = COALESCE($1, title),
         short_description = COALESCE($2, short_description),
         description = COALESCE($3, description),
         thumbnail_url = COALESCE($4, thumbnail_url),
         price = COALESCE($5, price),
         original_price = COALESCE($6, original_price),
         category = COALESCE($7, category),
         level = COALESCE($8, level),
         status = COALESCE($9, status),
         has_certificate = COALESCE($10, has_certificate),
         is_sequential = COALESCE($11, is_sequential),
         is_special = COALESCE($12, is_special),
         custom_layout = COALESCE($13, custom_layout),
         instructor_name = COALESCE($14, instructor_name),
         instructor_title = COALESCE($15, instructor_title),
         instructor_initials = COALESCE($16, instructor_initials),
         instructor_bio = COALESCE($17, instructor_bio),
         highlights = COALESCE($18, highlights),
         faqs = COALESCE($19, faqs),
         show_correct_answers = COALESCE($20, show_correct_answers),
         has_materials = COALESCE($21, has_materials),
         certificate_image_url = COALESCE($22, certificate_image_url),
         updated_at = NOW()
       WHERE slug = $23 OR id::text = $23
       RETURNING *`,
      [
        body.title ?? null,
        body.short_description ?? null,
        body.description ?? null,
        body.thumbnail_url ?? null,
        body.price !== undefined ? Number(body.price) : null,
        body.original_price !== undefined
          ? body.original_price === null
            ? null
            : Number(body.original_price)
          : null,
        body.category ?? null,
        body.level ?? null,
        body.status ?? null,
        body.has_certificate !== undefined
          ? Boolean(body.has_certificate)
          : null,
        body.is_sequential !== undefined ? Boolean(body.is_sequential) : null,
        body.is_special !== undefined ? Boolean(body.is_special) : null,
        body.custom_layout !== undefined
          ? JSON.stringify(body.custom_layout)
          : null,
        body.instructor_name ?? null,
        body.instructor_title ?? null,
        body.instructor_initials ?? null,
        body.instructor_bio ?? null,
        body.highlights !== undefined ? JSON.stringify(body.highlights) : null,
        body.faqs !== undefined ? JSON.stringify(body.faqs) : null,
        body.show_correct_answers !== undefined
          ? Boolean(body.show_correct_answers)
          : null,
        body.has_materials !== undefined ? Boolean(body.has_materials) : null,
        body.certificate_image_url ?? null,
        slug,
      ],
    );

    if (!res.rows[0]) {
      return NextResponse.json({ error: "Course not found" }, { status: 404 });
    }
    return NextResponse.json({ course: res.rows[0] });
  } catch (error) {
    console.error("PATCH /api/lms/courses/[slug] error:", error);
    return NextResponse.json(
      { error: "Failed to update course" },
      { status: 500 },
    );
  }
};

export const DELETE = async (req: NextRequest, context: RouteContext) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { slug } = await context.params;
  await query("DELETE FROM lms.courses WHERE slug = $1 OR id::text = $1", [
    slug,
  ]);
  return NextResponse.json({ deleted: true });
};
