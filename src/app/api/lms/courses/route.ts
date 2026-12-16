import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest, hasLmsRole } from "@/lib/lms-auth";
import { buildDefaultSpecialLayout } from "@/lib/lms-default-special-layout";

export const GET = async (req: NextRequest) => {
  try {
    const user = await getLmsUserFromRequest(req);
    const includeAll =
      req.nextUrl.searchParams.get("all") === "1" &&
      hasLmsRole(user, "course_builder");

    const whereClause = includeAll ? "" : "WHERE c.status = 'published'";
    const coursesRes = await query(
      `SELECT c.*,
              (SELECT COUNT(*)::int FROM lms.lessons l WHERE l.course_id = c.id) AS lesson_count,
              (SELECT COUNT(*)::int FROM lms.enrollments e WHERE e.course_id = c.id AND e.status = 'active') AS student_count,
              (SELECT ROUND(AVG(r.rating)::numeric, 1)::float FROM lms.course_reviews r WHERE r.course_id = c.id) AS avg_rating,
              (SELECT COUNT(*)::int FROM lms.course_reviews r WHERE r.course_id = c.id) AS review_count
       FROM lms.courses c
       ${whereClause}
       ORDER BY c.created_at DESC`,
    );

    let enrolledSet = new Set<string>();
    const progressMap = new Map<string, number>();

    if (user) {
      const enrRes = await query(
        "SELECT course_id FROM lms.enrollments WHERE user_id = $1 AND status = 'active'",
        [user.userId],
      );
      enrolledSet = new Set(enrRes.rows.map((r) => String(r.course_id)));

      const progRes = await query(
        "SELECT course_id, percent_complete FROM lms.course_progress WHERE user_id = $1",
        [user.userId],
      );
      for (const row of progRes.rows) {
        progressMap.set(
          String(row.course_id),
          Number(row.percent_complete || 0),
        );
      }
    }

    const courses = coursesRes.rows.map((row) => ({
      ...row,
      price: Number(row.price),
      original_price:
        row.original_price !== null ? Number(row.original_price) : null,
      total_lessons: Number(row.lesson_count ?? row.total_lessons ?? 0),
      is_enrolled: enrolledSet.has(String(row.id)),
      percent_complete: progressMap.get(String(row.id)) ?? 0,
      avg_rating:
        row.avg_rating !== null && row.avg_rating !== undefined
          ? Number(row.avg_rating)
          : null,
      review_count: Number(row.review_count ?? 0),
    }));

    return NextResponse.json({ courses });
  } catch (error) {
    console.error("GET /api/lms/courses error:", error);
    return NextResponse.json(
      { error: "Failed to load courses" },
      { status: 500 },
    );
  }
};

export const POST = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "course_builder")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const title = String(body.title ?? "").trim();
    if (!title) {
      return NextResponse.json({ error: "Title is required" }, { status: 400 });
    }

    const rawSlug = String(body.slug ?? title)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    const slug = rawSlug || `course-${Date.now()}`;

    const defaultLayout = buildDefaultSpecialLayout({
      title,
      short_description: body.short_description ?? null,
      description: body.description ?? null,
      thumbnail_url: body.thumbnail_url ?? null,
    });

    const res = await query(
      `INSERT INTO lms.courses (
         title, slug, short_description, description, thumbnail_url,
         price, original_price, category, level, status,
         has_certificate, is_sequential, is_special, custom_layout, created_by
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,TRUE,$13,$14)
       RETURNING *`,
      [
        title,
        slug,
        body.short_description ?? null,
        body.description ?? null,
        body.thumbnail_url ?? null,
        Number(body.price ?? 0),
        body.original_price ? Number(body.original_price) : null,
        body.category ?? "General",
        body.level ?? "beginner",
        body.status ?? "draft",
        Boolean(body.has_certificate),
        Boolean(body.is_sequential),
        JSON.stringify(defaultLayout),
        user!.userId,
      ],
    );

    const course = res.rows[0];
    await query(
      `INSERT INTO lms.course_managers (course_id, user_id, assigned_by)
       VALUES ($1, $2, $2) ON CONFLICT DO NOTHING`,
      [course.id, user!.userId],
    );

    return NextResponse.json({ course }, { status: 201 });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to create course";
    return NextResponse.json({ error: message }, { status: 500 });
  }
};
