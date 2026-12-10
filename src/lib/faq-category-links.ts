import { query } from "@/lib/db";

let ensured = false;
let ensurePromise: Promise<void> | null = null;

/**
 * Idempotently ensures `prod.faq_category_links` and `prod.faqs.auto_categorized_at`
 * exist, and backfills initial primary `category_id` links for existing FAQs.
 */
export const ensureFaqCategoryLinksTable = async (): Promise<void> => {
  if (ensured) return;
  if (ensurePromise) return ensurePromise;

  ensurePromise = (async () => {
    try {
      await query(`
        ALTER TABLE prod.faqs
          ADD COLUMN IF NOT EXISTS auto_categorized_at timestamptz;

        CREATE TABLE IF NOT EXISTS prod.faq_category_links (
          faq_id integer NOT NULL REFERENCES prod.faqs(id) ON DELETE CASCADE,
          category_id integer NOT NULL REFERENCES prod.faq_categories(id) ON DELETE CASCADE,
          created_at timestamptz NOT NULL DEFAULT now(),
          PRIMARY KEY (faq_id, category_id)
        );

        CREATE INDEX IF NOT EXISTS idx_faq_category_links_category_id
          ON prod.faq_category_links (category_id);

        INSERT INTO prod.faq_category_links (faq_id, category_id)
        SELECT id, category_id
        FROM prod.faqs
        WHERE category_id IS NOT NULL
        ON CONFLICT DO NOTHING;
      `);
      ensured = true;
    } finally {
      ensurePromise = null;
    }
  })();

  return ensurePromise;
};

/**
 * Replaces all category links for a given FAQ while always keeping its primary category_id.
 */
export const syncFaqCategoryLinks = async (
  faqId: number,
  primaryCategoryId: number,
  categoryIds?: number[] | null,
): Promise<number[]> => {
  await ensureFaqCategoryLinksTable();

  const merged = Array.from(
    new Set(
      [primaryCategoryId, ...(categoryIds ?? [])].filter(
        (id) => Number.isFinite(id) && id > 0,
      ),
    ),
  );

  await query(`DELETE FROM prod.faq_category_links WHERE faq_id = $1`, [faqId]);

  if (merged.length > 0) {
    await query(
      `INSERT INTO prod.faq_category_links (faq_id, category_id)
       SELECT $1, unnest($2::int[])
       ON CONFLICT DO NOTHING`,
      [faqId, merged],
    );
  }

  return merged;
};
