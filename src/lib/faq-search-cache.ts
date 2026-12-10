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

export interface InitialFaqPageData {
  categories: FaqCategory[];
  faqs: Faq[];
  totalCount: number;
  categoryCounts: Record<number, number>;
  topTags: [string, number][];
  popularQuestions: Faq[];
}

const CACHE_TTL_MS = 300_000; // 5 minutes (invalidated on admin edits)

let cachedVectors: CachedFaqVector[] | null = null;
let cacheExpiresAt = 0;
let inflightLoad: Promise<CachedFaqVector[]> | null = null;

let cachedInitialPage: InitialFaqPageData | null = null;
let initialPageExpiresAt = 0;
let inflightInitialPageLoad: Promise<InitialFaqPageData> | null = null;

let cachedCategories: FaqCategory[] | null = null;
let catCacheExpiresAt = 0;
let inflightCatLoad: Promise<FaqCategory[]> | null = null;

export const invalidateFaqSearchCache = () => {
  cachedVectors = null;
  cacheExpiresAt = 0;
  cachedInitialPage = null;
  initialPageExpiresAt = 0;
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

const FAQ_SELECT_FIELDS =
  "id, category_id, question, answer, order_ind, is_published, tags, attachments, source_date, source_file, slug, view_count, like_count";

const mapFaqRow = (row: Record<string, unknown>): Faq =>
  ({
    ...row,
    tags: Array.isArray(row.tags) ? row.tags : [],
  }) as Faq;

const loadDefaultInitialPageData = async (): Promise<InitialFaqPageData> => {
  const now = Date.now();
  if (cachedInitialPage && now < initialPageExpiresAt) {
    return cachedInitialPage;
  }

  if (inflightInitialPageLoad) {
    return inflightInitialPageLoad;
  }

  inflightInitialPageLoad = (async () => {
    try {
      const [categories, countsRes, recentRes, popularRes, tagsRes] =
        await Promise.all([
          loadPublishedFaqCategories(),
          query(
            `SELECT category_id, COUNT(*)::int AS cnt
             FROM prod.faqs
             WHERE is_published = true
             GROUP BY category_id`,
          ),
          query(
            `SELECT ${FAQ_SELECT_FIELDS}
             FROM prod.faqs
             WHERE is_published = true
             ORDER BY id DESC
             LIMIT 20`,
          ),
          query(
            `SELECT ${FAQ_SELECT_FIELDS}
             FROM prod.faqs
             WHERE is_published = true
             ORDER BY (COALESCE(view_count, 0) + COALESCE(like_count, 0) * 2) DESC, id DESC
             LIMIT 4`,
          ),
          query(
            `SELECT LOWER(TRIM(t)) AS tag, COUNT(*)::int AS cnt
             FROM prod.faqs, unnest(tags) AS t
             WHERE is_published = true AND TRIM(t) <> ''
             GROUP BY LOWER(TRIM(t))
             ORDER BY cnt DESC
             LIMIT 24`,
          ),
        ]);

      const categoryCounts: Record<number, number> = {};
      let totalCount = 0;
      for (const r of countsRes.rows as Array<{
        category_id: number;
        cnt: number;
      }>) {
        const count = Number(r.cnt) || 0;
        categoryCounts[Number(r.category_id)] = count;
        totalCount += count;
      }

      const faqs = recentRes.rows.map((r) =>
        mapFaqRow(r as Record<string, unknown>),
      );
      const popularQuestions = popularRes.rows.map((r) =>
        mapFaqRow(r as Record<string, unknown>),
      );
      const topTags: [string, number][] = (
        tagsRes.rows as Array<{ tag: string; cnt: number }>
      ).map((r) => [String(r.tag), Number(r.cnt) || 0]);

      cachedInitialPage = {
        categories,
        faqs,
        totalCount,
        categoryCounts,
        topTags,
        popularQuestions,
      };
      initialPageExpiresAt = Date.now() + CACHE_TTL_MS;
      return cachedInitialPage;
    } finally {
      inflightInitialPageLoad = null;
    }
  })();

  return inflightInitialPageLoad;
};

/**
 * Loads only the 20 most recently added FAQs (plus sidebar counts/tags/popular)
 * so `/faq` opens quickly without transferring thousands of FAQs or embeddings.
 */
export const loadPublishedFaqPageData = async (
  selectedId?: number | null,
): Promise<InitialFaqPageData> => {
  const base = await loadDefaultInitialPageData();

  if (
    !selectedId ||
    !Number.isFinite(selectedId) ||
    base.faqs.some((f) => f.id === selectedId)
  ) {
    return base;
  }

  const selectedRes = await query(
    `SELECT ${FAQ_SELECT_FIELDS}
     FROM prod.faqs
     WHERE is_published = true AND id = $1
     LIMIT 1`,
    [selectedId],
  );

  if (selectedRes.rows.length === 0) {
    return base;
  }

  const selectedFaq = mapFaqRow(selectedRes.rows[0] as Record<string, unknown>);
  return {
    ...base,
    faqs: [selectedFaq, ...base.faqs],
  };
};
