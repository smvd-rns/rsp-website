import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest, hasLmsRole } from "@/lib/lms-auth";
import { ensurePackagesSchema } from "@/lib/lms-packages-schema";

export const GET = async (
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) => {
  await ensurePackagesSchema();
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "course_builder")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const pkgRes = await query(
    `SELECT p.*,
            COALESCE(p.status, CASE WHEN p.is_active THEN 'published' ELSE 'draft' END) AS status
     FROM lms.packages p
     WHERE p.id = $1`,
    [id]
  );

  if (pkgRes.rows.length === 0) {
    return NextResponse.json({ error: "Package not found." }, { status: 404 });
  }

  const mapRes = await query(
    "SELECT course_id FROM lms.package_courses WHERE package_id = $1",
    [id]
  );
  const courseIds = mapRes.rows.map((r: { course_id: string }) => r.course_id);

  return NextResponse.json({ package: pkgRes.rows[0], course_ids: courseIds });
};

export const PUT = async (
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) => {
  await ensurePackagesSchema();
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  try {
    const body = await req.json();
    const title = String(body.title ?? "").trim();
    if (!title) {
      return NextResponse.json({ error: "Title is required." }, { status: 400 });
    }

    const status = ["draft", "published", "archived"].includes(body.status)
      ? body.status
      : "draft";
    const isActive = status === "published";

    const pkgRes = await query(
      `UPDATE lms.packages
       SET title = $1,
           short_description = $2,
           description = $3,
           thumbnail_url = $4,
           price = $5,
           original_price = $6,
           status = $7,
           is_active = $8,
           updated_at = NOW()
       WHERE id = $9
       RETURNING *`,
      [
        title,
        body.short_description ?? null,
        body.description ?? null,
        body.thumbnail_url || null,
        Number(body.price ?? 0),
        body.original_price ? Number(body.original_price) : null,
        status,
        isActive,
        id,
      ]
    );

    if (pkgRes.rows.length === 0) {
      return NextResponse.json({ error: "Package not found." }, { status: 404 });
    }

    await query("DELETE FROM lms.package_courses WHERE package_id = $1", [id]);

    const rawCourseIds = Array.isArray(body.course_ids)
      ? body.course_ids
      : Array.isArray(body.courseIds)
        ? body.courseIds
        : [];
    for (const cid of rawCourseIds) {
      await query(
        "INSERT INTO lms.package_courses (package_id, course_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
        [id, cid]
      );
    }

    return NextResponse.json({ package: pkgRes.rows[0] });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to update package.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
};

export const DELETE = async (
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  await query("DELETE FROM lms.packages WHERE id = $1", [id]);
  return NextResponse.json({ success: true });
};
