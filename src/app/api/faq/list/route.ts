import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import type { Faq } from "@/types";

const FAQ_SELECT_FIELDS =
  "id, category_id, question, answer, order_ind, is_published, tags, attachments, source_date, source_file, slug, view_count, like_count";

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const rawPage = Number(sp.get("page") || "1");
    const rawPageSize = Number(sp.get("pageSize") || "20");
    const page =
      Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
    const pageSize =
      Number.isFinite(rawPageSize) && rawPageSize >= 1
        ? Math.min(100, Math.floor(rawPageSize))
        : 20;

    const categoryIdParam = sp.get("category_id");
    const categoryId = categoryIdParam ? Number(categoryIdParam) : null;
    const tag = sp.get("tag")?.trim().toLowerCase() || null;
    const sort = sp.get("sort") || "default";
    const idsParam = sp.get("ids");
    const ids = idsParam
      ? idsParam
          .split(",")
          .map((v) => Number(v.trim()))
          .filter((n) => Number.isFinite(n) && n > 0)
      : null;

    if (ids && ids.length === 0) {
      return NextResponse.json({
        faqs: [],
        totalCount: 0,
        page: 1,
        pageSize,
      });
    }

    const conditions: string[] = ["is_published = true"];
    const params: unknown[] = [];

    if (categoryId && Number.isFinite(categoryId)) {
      params.push(categoryId);
      conditions.push(`category_id = $${params.length}`);
    }

    if (tag) {
      params.push(tag);
      conditions.push(
        `EXISTS (SELECT 1 FROM unnest(tags) AS t WHERE LOWER(TRIM(t)) = $${params.length})`,
      );
    }

    if (ids && ids.length > 0) {
      params.push(ids);
      conditions.push(`id = ANY($${params.length}::int[])`);
    }

    const whereClause = conditions.join(" AND ");

    let orderBy = "id DESC";
    if (sort === "most-liked") {
      orderBy = "COALESCE(like_count, 0) DESC, id DESC";
    } else if (sort === "most-viewed") {
      orderBy = "COALESCE(view_count, 0) DESC, id DESC";
    }

    const offset = (page - 1) * pageSize;
    const listParams = [...params, pageSize, offset];

    const [countRes, rowsRes] = await Promise.all([
      query(
        `SELECT COUNT(*)::int AS total FROM prod.faqs WHERE ${whereClause}`,
        params,
      ),
      query(
        `SELECT ${FAQ_SELECT_FIELDS}
         FROM prod.faqs
         WHERE ${whereClause}
         ORDER BY ${orderBy}
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        listParams,
      ),
    ]);

    const totalCount = Number(countRes.rows[0]?.total ?? 0);
    const faqs = rowsRes.rows.map((row) => ({
      ...row,
      tags: Array.isArray(row.tags) ? row.tags : [],
    })) as Faq[];

    return NextResponse.json({
      faqs,
      totalCount,
      page,
      pageSize,
    });
  } catch (err) {
    console.error("[/api/faq/list] Error:", err);
    return NextResponse.json({ error: "Failed to load FAQs" }, { status: 500 });
  }
}
