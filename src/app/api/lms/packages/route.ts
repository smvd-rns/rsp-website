import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest, hasLmsRole } from "@/lib/lms-auth";
import { ensurePackagesSchema } from "@/lib/lms-packages-schema";

export const GET = async (req: NextRequest) => {
  await ensurePackagesSchema();
  const user = await getLmsUserFromRequest(req);
  const includeAll =
    req.nextUrl.searchParams.get("all") === "1" && hasLmsRole(user, "course_builder");

  const res = await query(
    `SELECT p.*,
            COALESCE(p.status, CASE WHEN p.is_active THEN 'published' ELSE 'draft' END) AS status,
            COALESCE(
              json_agg(
                json_build_object(
                  'id', c.id,
                  'title', c.title,
                  'slug', c.slug,
                  'thumbnail_url', c.thumbnail_url,
                  'category', c.category,
                  'level', c.level,
                  'has_certificate', c.has_certificate
                )
                ORDER BY c.title
              ) FILTER (WHERE c.id IS NOT NULL),
              '[]'
            ) AS courses
     FROM lms.packages p
     LEFT JOIN lms.package_courses pc ON pc.package_id = p.id
     LEFT JOIN lms.courses c ON c.id = pc.course_id
     ${includeAll ? "" : "WHERE p.is_active = TRUE"}
     GROUP BY p.id
     ORDER BY p.created_at DESC`
  );

  let enrolledIds = new Set<string>();
  if (user) {
    const enrollRes = await query(
      "SELECT course_id FROM lms.enrollments WHERE user_id = $1 AND status = 'active'",
      [user.userId]
    );
    enrolledIds = new Set(enrollRes.rows.map((r: { course_id: string }) => r.course_id));
  }

  const packages = res.rows.map((pkg: Record<string, unknown>) => {
    const rawCourses = Array.isArray(pkg.courses) ? pkg.courses : [];
    const sortedCourses = [...rawCourses]
      .sort((a, b) =>
        String((a as { title?: string }).title ?? "").localeCompare(
          String((b as { title?: string }).title ?? ""),
          undefined,
          { numeric: true, sensitivity: "base" }
        )
      )
      .map((c) => {
        const item = c as Record<string, unknown>;
        return {
          ...item,
          is_enrolled: enrolledIds.has(String(item.id ?? "")),
        };
      });
    return { ...pkg, courses: sortedCourses };
  });

  return NextResponse.json({ packages });
};

export const POST = async (req: NextRequest) => {
  await ensurePackagesSchema();
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const title = String(body.title ?? "").trim();
    if (!title) {
      return NextResponse.json({ error: "Title is required" }, { status: 400 });
    }
    const slug =
      String(body.slug ?? title)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") || `pkg-${Date.now()}`;

    const status = ["draft", "published", "archived"].includes(body.status)
      ? body.status
      : body.is_active === false
        ? "draft"
        : "published";
    const isActive = status === "published";

    const res = await query(
      `INSERT INTO lms.packages (title, slug, short_description, description, thumbnail_url, price, original_price, status, is_active, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
      [
        title,
        slug,
        body.short_description ?? null,
        body.description ?? null,
        body.thumbnail_url || null,
        Number(body.price ?? 0),
        body.original_price ? Number(body.original_price) : null,
        status,
        isActive,
        user!.userId,
      ]
    );
    const pkg = res.rows[0];
    const rawCourseIds = Array.isArray(body.course_ids)
      ? body.course_ids
      : Array.isArray(body.courseIds)
        ? body.courseIds
        : [];
    for (const cid of rawCourseIds) {
      await query(
        "INSERT INTO lms.package_courses (package_id, course_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
        [pkg.id, cid]
      );
    }
    return NextResponse.json({ package: pkg }, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to create package";
    return NextResponse.json({ error: message }, { status: 500 });
  }
};

export const DELETE = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  await query("DELETE FROM lms.packages WHERE id = $1", [id]);
  return NextResponse.json({ deleted: true });
};
