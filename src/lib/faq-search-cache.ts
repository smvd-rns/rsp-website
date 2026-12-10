import { query } from "@/lib/db";
import { ensureFaqCategoryLinksTable } from "@/lib/faq-category-links";
import type { Faq, FaqCategory } from "@/types";

export interface CachedFaqVector {
  id: number;
  category_id: number;
  category_ids?: number[];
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
      await ensureFaqCategoryLinksTable();
      const res = await query(
        `SELECT f.id, f.category_id,
                COALESCE(
                  NULLIF(ARRAY(SELECT l.category_id FROM prod.faq_category_links l WHERE l.faq_id = f.id ORDER BY l.category_id), '{}'::int[]),
                  ARRAY[f.category_id]
                ) AS category_ids,
                f.question, f.answer, f.order_ind, f.is_published, f.tags, f.attachments, f.source_date, f.source_file, f.slug, f.view_count, f.like_count, f.embedding, f.embedding_v2
         FROM prod.faqs f
         WHERE f.is_published = true
         ORDER BY f.order_ind ASC NULLS LAST, f.id DESC`,
      );

      cachedVectors = res.rows.map((row) => ({
        ...row,
        category_ids: Array.isArray(row.category_ids)
          ? row.category_ids.map(Number)
          : [Number(row.category_id)],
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
  "f.id, f.category_id, COALESCE(NULLIF(ARRAY(SELECT l.category_id FROM prod.faq_category_links l WHERE l.faq_id = f.id ORDER BY l.category_id), '{}'::int[]), ARRAY[f.category_id]) AS category_ids, f.question, f.answer, f.order_ind, f.is_published, f.tags, f.attachments, f.source_date, f.source_file, f.slug, f.view_count, f.like_count";

const mapFaqRow = (row: Record<string, unknown>): Faq =>
  ({
    ...row,
    category_ids: Array.isArray(row["category_ids"])
      ? row["category_ids"].map(Number)
      : [Number(row["category_id"])],
    tags: Array.isArray(row["tags"]) ? row["tags"] : [],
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
      await ensureFaqCategoryLinksTable();
      const [categories, countsRes, totalRes, recentRes, popularRes, tagsRes] =
        await Promise.all([
          loadPublishedFaqCategories(),
          query(
            `SELECT l.category_id, COUNT(DISTINCT l.faq_id)::int AS cnt
             FROM prod.faq_category_links l
             JOIN prod.faqs f ON f.id = l.faq_id
             WHERE f.is_published = true
             GROUP BY l.category_id`,
          ),
          query(
            `SELECT COUNT(*)::int AS cnt
             FROM prod.faqs
             WHERE is_published = true`,
          ),
          query(
            `SELECT ${FAQ_SELECT_FIELDS}
             FROM prod.faqs f
             WHERE f.is_published = true
             ORDER BY f.id DESC
             LIMIT 20`,
          ),
          query(
            `SELECT ${FAQ_SELECT_FIELDS}
             FROM prod.faqs f
             WHERE f.is_published = true
             ORDER BY (COALESCE(f.view_count, 0) + COALESCE(f.like_count, 0) * 2) DESC, f.id DESC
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
      for (const r of countsRes.rows as Array<{
        category_id: number;
        cnt: number;
      }>) {
        categoryCounts[Number(r.category_id)] = Number(r.cnt) || 0;
      }
      const totalCount = Number(totalRes.rows[0]?.cnt ?? 0);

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
     FROM prod.faqs f
     WHERE f.is_published = true AND f.id = $1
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
