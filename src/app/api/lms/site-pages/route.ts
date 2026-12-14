import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest, hasLmsRole } from "@/lib/lms-auth";

export const GET = async (req: NextRequest) => {
  const slug = req.nextUrl.searchParams.get("slug");
  const user = await getLmsUserFromRequest(req);
  const isStaff = hasLmsRole(user, "course_builder");

  if (slug) {
    const res = await query(
      `SELECT * FROM lms.site_pages WHERE slug = $1 ${isStaff ? "" : "AND is_published = TRUE"} LIMIT 1`,
      [slug]
    );
    if (!res.rows[0]) {
      return NextResponse.json({ error: "Page not found" }, { status: 404 });
    }
    return NextResponse.json({ page: res.rows[0] });
  }

  const res = await query(
    `SELECT * FROM lms.site_pages ${isStaff ? "" : "WHERE is_published = TRUE"} ORDER BY updated_at DESC`
  );
  return NextResponse.json({ pages: res.rows });
};

export const POST = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "course_builder")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const title = String(body.title ?? "").trim();
    if (!title) return NextResponse.json({ error: "Title is required" }, { status: 400 });
    const slug =
      String(body.slug ?? title)
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, "-")
        .replace(/(^-|-$)/g, "") || `page-${Date.now()}`;

    const res = await query(
      `INSERT INTO lms.site_pages (slug, title, meta_description, blocks, is_published, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (slug) DO UPDATE SET
         title = $2, meta_description = $3, blocks = $4, is_published = $5,
         updated_at = NOW(), updated_by = $6
       RETURNING *`,
      [
        slug,
        title,
        body.meta_description ?? null,
        JSON.stringify(body.blocks ?? []),
        Boolean(body.is_published),
        user!.userId,
      ]
    );
    return NextResponse.json({ page: res.rows[0] }, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to save page";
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
  await query("DELETE FROM lms.site_pages WHERE id = $1", [id]);
  return NextResponse.json({ deleted: true });
};
