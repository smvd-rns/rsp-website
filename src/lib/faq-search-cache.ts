import { query } from "@/lib/db";
import type { Faq, FaqCategory } from "@/types";

export interface CachedFaqVector {
  id: number;
  category_id: number;
  question: string;
  answer: string;
  order_ind: number | null;
  is_published: boolean;
  tags: string[];
  attachments: unknown;
  source_date: string | null;
  source_file: string | null;
  slug: string | null;
  view_count: number;
  like_count: number;
  embedding: number[] | null;
  embedding_v2: number[] | null;
}

const CACHE_TTL_MS = 300_000; // 5 minutes (invalidated on admin edits)

let cachedVectors: CachedFaqVector[] | null = null;
let cacheExpiresAt = 0;
let inflightLoad: Promise<CachedFaqVector[]> | null = null;

let cachedCategories: FaqCategory[] | null = null;
let catCacheExpiresAt = 0;
let inflightCatLoad: Promise<FaqCategory[]> | null = null;

export const invalidateFaqSearchCache = () => {
  cachedVectors = null;
  cacheExpiresAt = 0;
  cachedCategories = null;
  catCacheExpiresAt = 0;
};

export const loadPublishedFaqCategories = async (): Promise<FaqCategory[]> => {
  const now = Date.now();
  if (cachedCategories && now < catCacheExpiresAt) {
    return cachedCategories;
  }

  if (inflightCatLoad) {
    return inflightCatLoad;
  }

  inflightCatLoad = (async () => {
    try {
      const res = await query(
        `SELECT id, name, slug, order_ind
         FROM prod.faq_categories
         ORDER BY order_ind ASC NULLS LAST, id ASC`,
      );
      cachedCategories = res.rows as FaqCategory[];
      catCacheExpiresAt = Date.now() + CACHE_TTL_MS;
      return cachedCategories;
    } finally {
      inflightCatLoad = null;
    }
  })();

  return inflightCatLoad;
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
        `SELECT id, category_id, question, answer, order_ind, is_published, tags, attachments, source_date, source_file, slug, view_count, like_count, embedding, embedding_v2
         FROM prod.faqs
         WHERE is_published = true
         ORDER BY order_ind ASC NULLS LAST, id DESC`,
      );

      cachedVectors = res.rows.map((row) => ({
        ...row,
        tags: Array.isArray(row.tags) ? row.tags : [],
        embedding: Array.isArray(row.embedding) ? row.embedding : null,
        embedding_v2: Array.isArray(row.embedding_v2) ? row.embedding_v2 : null,
      }));
      cacheExpiresAt = Date.now() + CACHE_TTL_MS;
      return cachedVectors;
    } finally {
      inflightLoad = null;
    }
  })();

  return inflightLoad;
};

/**
 * Returns cached categories and published FAQs without embedding vectors
 * so `/faq` SSR does not hit Postgres on every request or serialize embeddings.
 */
export const loadPublishedFaqPageData = async (): Promise<{
  categories: FaqCategory[];
  faqs: Faq[];
}> => {
  const [categories, vectors] = await Promise.all([
    loadPublishedFaqCategories(),
    loadPublishedFaqVectors(),
  ]);

  const faqs = vectors.map(
    ({ embedding: _e, embedding_v2: _e2, ...rest }) => rest as Faq,
  );
  return { categories, faqs };
};
