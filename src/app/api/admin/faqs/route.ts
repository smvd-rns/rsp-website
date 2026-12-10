import { NextResponse } from "next/server";
import { verifyAdmin } from "@/lib/auth-utils";
import { query } from "@/lib/db";
import { ensureFaqCategoryLinksTable } from "@/lib/faq-category-links";

export async function GET() {
  try {
    await verifyAdmin();
    await ensureFaqCategoryLinksTable();
    const [catRes, faqRes] = await Promise.all([
      query(
        `SELECT id, name, slug, order_ind, created_at, updated_at
         FROM prod.faq_categories
         ORDER BY order_ind ASC NULLS LAST, id ASC`,
      ),
      query(
        `SELECT f.id, f.category_id,
                COALESCE(
                  NULLIF(ARRAY(SELECT l.category_id FROM prod.faq_category_links l WHERE l.faq_id = f.id ORDER BY l.category_id), '{}'::int[]),
                  ARRAY[f.category_id]
                ) AS category_ids,
                f.question, f.answer, f.order_ind, f.is_published,
                f.tags, f.attachments, f.source_date, f.source_file, f.slug, f.view_count, f.like_count,
                f.auto_categorized_at, f.created_at, f.updated_at
         FROM prod.faqs f
         ORDER BY f.order_ind ASC NULLS LAST, f.id DESC`,
      ),
    ]);
    return NextResponse.json({
      categories: catRes.rows,
      faqs: faqRes.rows,
    });
  } catch (error) {
    console.error("[api/admin/faqs] Error:", error);
    return NextResponse.json(
      { error: "Failed to load admin FAQs" },
      { status: 500 },
    );
  }
}
