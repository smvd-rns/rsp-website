import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest, hasLmsRole } from "@/lib/lms-auth";

export const GET = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  const includeAll =
    req.nextUrl.searchParams.get("all") === "1" && hasLmsRole(user, "course_builder");

  const res = await query(
    `SELECT p.*,
            COALESCE(
              json_agg(
                json_build_object('id', c.id, 'title', c.title, 'slug', c.slug)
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

  return NextResponse.json({ packages: res.rows });
};

export const POST = async (req: NextRequest) => {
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

    const res = await query(
      `INSERT INTO lms.packages (title, slug, description, thumbnail_url, price, original_price, is_active, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [
        title,
        slug,
        body.description ?? null,
        body.thumbnail_url ?? null,
        Number(body.price ?? 0),
        body.original_price ? Number(body.original_price) : null,
        body.is_active !== false,
        user!.userId,
      ]
    );
    const pkg = res.rows[0];
    const courseIds: string[] = Array.isArray(body.courseIds) ? body.courseIds : [];
    for (const cid of courseIds) {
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
