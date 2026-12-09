import { NextResponse } from "next/server";
import { verifyAdmin } from "@/lib/auth-utils";
import { query } from "@/lib/db";

export async function GET() {
  try {
    await verifyAdmin();
    const [catRes, faqRes] = await Promise.all([
      query(
        `SELECT id, name, slug, order_ind, created_at, updated_at
         FROM prod.faq_categories
         ORDER BY order_ind ASC NULLS LAST, id ASC`,
      ),
      query(
        `SELECT id, category_id, question, answer, order_ind, is_published,
                tags, attachments, source_date, source_file, slug, view_count, like_count,
                created_at, updated_at
         FROM prod.faqs
         ORDER BY order_ind ASC NULLS LAST, id DESC`,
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
