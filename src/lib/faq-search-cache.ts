import { query } from "@/lib/db";

export interface CachedFaqVector {
  id: number;
  category_id: number;
  question: string;
  answer: string;
  tags: string[];
  attachments: unknown;
  source_date: string | null;
  source_file: string | null;
  slug: string | null;
  view_count: number;
  like_count: number;
  embedding: number[] | null;
}

let cachedVectors: CachedFaqVector[] | null = null;
let cacheExpiresAt = 0;
let inflightLoad: Promise<CachedFaqVector[]> | null = null;

export const invalidateFaqSearchCache = () => {
  cachedVectors = null;
  cacheExpiresAt = 0;
};

export const loadPublishedFaqVectors = async (): Promise<CachedFaqVector[]> => {
  const now = Date.now();
  if (cachedVectors && now < cacheExpiresAt) {
    return cachedVectors;
  }

  if (inflightLoad) {
    return inflightLoad;
  }

  inflightLoad = (async () => {
    try {
      const res = await query(
        `SELECT id, category_id, question, answer, tags, attachments, source_date, source_file, slug, view_count, like_count, embedding
         FROM prod.faqs
         WHERE is_published = true
         ORDER BY order_ind ASC NULLS LAST, id ASC`,
      );

      cachedVectors = res.rows.map((row) => ({
        ...row,
        tags: Array.isArray(row.tags) ? row.tags : [],
        embedding: Array.isArray(row.embedding) ? row.embedding : null,
      }));
      cacheExpiresAt = Date.now() + 300_000; // 5 minutes (invalidated on admin edits)
      return cachedVectors;
    } finally {
      inflightLoad = null;
    }
  })();

  return inflightLoad;
};
