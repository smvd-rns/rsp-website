import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { ensureFaqCategoryLinksTable } from "@/lib/faq-category-links";
import type { Faq } from "@/types";

const FAQ_SELECT_FIELDS =
  "f.id, f.category_id, COALESCE(NULLIF(ARRAY(SELECT l.category_id FROM prod.faq_category_links l WHERE l.faq_id = f.id ORDER BY l.category_id), '{}'::int[]), ARRAY[f.category_id]) AS category_ids, f.question, f.answer, f.order_ind, f.is_published, f.tags, f.attachments, f.source_date, f.source_file, f.slug, f.view_count, f.like_count";

export async function GET(request: NextRequest) {
  try {
    await ensureFaqCategoryLinksTable();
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
    const dateFromRaw = sp.get("dateFrom")?.trim() || "";
    const dateToRaw = sp.get("dateTo")?.trim() || "";
    const dateFrom = /^\d{4}-\d{2}-\d{2}$/.test(dateFromRaw)
      ? dateFromRaw
      : null;
    const dateTo = /^\d{4}-\d{2}-\d{2}$/.test(dateToRaw) ? dateToRaw : null;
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

    const conditions: string[] = ["f.is_published = true"];
    const params: unknown[] = [];

    if (categoryId && Number.isFinite(categoryId)) {
      params.push(categoryId);
      conditions.push(
        `(f.category_id = $${params.length} OR EXISTS (SELECT 1 FROM prod.faq_category_links l WHERE l.faq_id = f.id AND l.category_id = $${params.length}))`,
      );
    }

    if (tag) {
      params.push(tag);
      conditions.push(
        `EXISTS (SELECT 1 FROM unnest(f.tags) AS t WHERE LOWER(TRIM(t)) = $${params.length})`,
      );
    }

    if (ids && ids.length > 0) {
      params.push(ids);
      conditions.push(`f.id = ANY($${params.length}::int[])`);
    }

    if (dateFrom) {
      params.push(dateFrom);
      conditions.push(
        `COALESCE(f.source_date, f.created_at::date) >= $${params.length}::date`,
      );
    }

    if (dateTo) {
      params.push(dateTo);
      conditions.push(
        `COALESCE(f.source_date, f.created_at::date) <= $${params.length}::date`,
      );
    }

    const whereClause = conditions.join(" AND ");

    let orderBy = "f.id DESC";
    if (sort === "newest") {
      orderBy =
        "COALESCE(f.source_date, f.created_at::date) DESC NULLS LAST, f.id DESC";
    } else if (sort === "most-liked") {
      orderBy = "COALESCE(f.like_count, 0) DESC, f.id DESC";
    } else if (sort === "most-viewed") {
      orderBy = "COALESCE(f.view_count, 0) DESC, f.id DESC";
    }

    const offset = (page - 1) * pageSize;
    const listParams = [...params, pageSize, offset];

    const [countRes, rowsRes] = await Promise.all([
      query(
        `SELECT COUNT(*)::int AS total FROM prod.faqs f WHERE ${whereClause}`,
        params,
      ),
      query(
        `SELECT ${FAQ_SELECT_FIELDS}
         FROM prod.faqs f
         WHERE ${whereClause}
         ORDER BY ${orderBy}
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        listParams,
      ),
    ]);

    const totalCount = Number(countRes.rows[0]?.total ?? 0);
    const faqs = rowsRes.rows.map((row) => ({
      ...row,
      category_ids: Array.isArray(row.category_ids)
        ? row.category_ids.map(Number)
        : [Number(row.category_id)],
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
