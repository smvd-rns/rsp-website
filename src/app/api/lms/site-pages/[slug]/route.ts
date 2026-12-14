import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest, hasLmsRole } from "@/lib/lms-auth";

type RouteContext = { params: Promise<{ slug: string }> };

export const GET = async (req: NextRequest, context: RouteContext) => {
  const { slug } = await context.params;
  const user = await getLmsUserFromRequest(req);
  const isStaff = hasLmsRole(user, "course_builder");

  const res = await query(
    `SELECT * FROM lms.site_pages
     WHERE slug = $1 ${isStaff ? "" : "AND is_published = TRUE"}
     LIMIT 1`,
    [slug]
  );

  if (!res.rows[0]) {
    return NextResponse.json({ error: "Page not found" }, { status: 404 });
  }
  return NextResponse.json({ page: res.rows[0] });
};

export const PUT = async (req: NextRequest, context: RouteContext) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "course_builder")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { slug } = await context.params;
  const body = await req.json();

  const res = await query(
    `UPDATE lms.site_pages
     SET title = COALESCE($1, title),
         meta_description = COALESCE($2, meta_description),
         blocks = COALESCE($3, blocks),
         is_published = COALESCE($4, is_published),
         updated_at = NOW(),
         updated_by = $5
     WHERE slug = $6
     RETURNING *`,
    [
      body.title ?? null,
      body.meta_description ?? null,
      body.blocks !== undefined ? JSON.stringify(body.blocks) : null,
      body.is_published !== undefined ? Boolean(body.is_published) : null,
      user!.userId,
      slug,
    ]
  );

  if (!res.rows[0]) {
    return NextResponse.json({ error: "Page not found" }, { status: 404 });
  }
  return NextResponse.json({ page: res.rows[0] });
};
