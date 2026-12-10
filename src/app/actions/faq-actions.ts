"use server";

import { verifyAdmin } from "@/lib/auth-utils";
import { query } from "@/lib/db";
import {
  classifyFaqBatchWithGemini,
  ensureFaqCategory,
} from "@/lib/faq-auto-categorize";
import {
  ensureFaqCategoryLinksTable,
  syncFaqCategoryLinks,
} from "@/lib/faq-category-links";
import { invalidateFaqSearchCache } from "@/lib/faq-search-cache";
import {
  embedGeminiText,
  GEMINI_EMBED_MODEL,
  GEMINI_EMBED_MODEL_V2,
  getGeminiKeys,
} from "@/lib/gemini-client";
import type { FaqAttachment } from "@/types";

const slugify = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 80);

const buildFaqEmbeddings = async (
  question: string,
  answer: string,
  tags: string[] = [],
): Promise<{ embedding: number[] | null; embedding_v2: number[] | null }> => {
  if (getGeminiKeys().length === 0) {
    return { embedding: null, embedding_v2: null };
  }
  const text = `Question: ${question}\nTags: ${tags.join(", ")}\nAnswer: ${answer}`;
  const [v1, v2] = await Promise.all([
    embedGeminiText(text, "RETRIEVAL_DOCUMENT", GEMINI_EMBED_MODEL).catch(
      (err) => {
        console.warn("[faq-actions] v1 embedding skipped:", err);
        return [];
      },
    ),
    embedGeminiText(text, "RETRIEVAL_DOCUMENT", GEMINI_EMBED_MODEL_V2).catch(
      (err) => {
        console.warn("[faq-actions] v2 embedding skipped:", err);
        return [];
      },
    ),
  ]);
  return {
    embedding: v1.length > 0 ? v1 : null,
    embedding_v2: v2.length > 0 ? v2 : null,
  };
};

// ------------------------------------------------------------------
// FAQ CATEGORIES
// ------------------------------------------------------------------

export const createFaqCategory = async (data: {
  name: string;
  slug: string;
  order_ind?: number;
}) => {
  await verifyAdmin();
  try {
    await query(
      `INSERT INTO prod.faq_categories (name, slug, order_ind)
       VALUES ($1, $2, $3)`,
      [data.name, data.slug, data.order_ind ?? 0],
    );
    invalidateFaqSearchCache();
    return { success: true };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("Error creating FAQ category:", msg);
    return { success: false, error: msg };
  }
};

export const updateFaqCategory = async (
  id: number,
  data: {
    name: string;
    slug: string;
    order_ind?: number;
  },
) => {
  await verifyAdmin();
  try {
    await query(
      `UPDATE prod.faq_categories
       SET name = $1, slug = $2, order_ind = $3, updated_at = now()
       WHERE id = $4`,
      [data.name, data.slug, data.order_ind ?? 0, id],
    );
    invalidateFaqSearchCache();
    return { success: true };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("Error updating FAQ category:", msg);
    return { success: false, error: msg };
  }
};

export const deleteFaqCategory = async (id: number) => {
  await verifyAdmin();
  try {
    await query(`DELETE FROM prod.faq_categories WHERE id = $1`, [id]);
    invalidateFaqSearchCache();
    return { success: true };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("Error deleting FAQ category:", msg);
    return { success: false, error: msg };
  }
};

export const reorderFaqCategories = async (
  items: { id: number; order_ind: number }[],
) => {
  await verifyAdmin();
  try {
    await Promise.all(
      items.map((item) =>
        query(
          `UPDATE prod.faq_categories SET order_ind = $1, updated_at = now() WHERE id = $2`,
          [item.order_ind, item.id],
        ),
      ),
    );
    invalidateFaqSearchCache();
    return { success: true };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("Error reordering FAQ categories:", msg);
    return { success: false, error: msg };
  }
};

// ------------------------------------------------------------------
// FAQS
// ------------------------------------------------------------------

export const createFaq = async (data: {
  category_id: number;
  category_ids?: number[];
  auto_categorize?: boolean;
  question: string;
  answer: string;
  order_ind?: number;
  is_published?: boolean;
  tags?: string[];
  attachments?: FaqAttachment[];
  source_date?: string | null;
  source_file?: string | null;
}) => {
  await verifyAdmin();
  try {
    await ensureFaqCategoryLinksTable();
    let tags = (data.tags ?? []).map((t) => t.trim()).filter(Boolean);
    let primaryCategoryId = data.category_id;
    let resolvedCategoryIds = [...(data.category_ids ?? [])];
    let autoCategorized = false;

    if (
      (data.auto_categorize || !primaryCategoryId) &&
      getGeminiKeys().length > 0
    ) {
      try {
        const catsRes = await query(
          `SELECT name FROM prod.faq_categories ORDER BY order_ind ASC NULLS LAST, id ASC`,
        );
        const existingNames = catsRes.rows.map((r) => String(r.name));
        const [classified] = await classifyFaqBatchWithGemini(
          [{ id: 0, question: data.question, answer: data.answer }],
          existingNames,
          true,
        );
        if (classified && classified.categories.length > 0) {
          const ensured = await Promise.all(
            classified.categories.map((name) => ensureFaqCategory(name)),
          );
          const aiIds = ensured.map((c) => c.id);
          resolvedCategoryIds = Array.from(
            new Set([...resolvedCategoryIds, ...aiIds]),
          );
          if (!primaryCategoryId) {
            primaryCategoryId = aiIds[0];
          }
          if (tags.length === 0 && classified.tags.length > 0) {
            tags = classified.tags;
          }
          autoCategorized = true;
        }
      } catch (aiErr) {
        console.warn("[createFaq] Auto-categorize skipped:", aiErr);
      }
    }

    if (!primaryCategoryId) {
      const fallback = await ensureFaqCategory("General Q&A");
      primaryCategoryId = fallback.id;
    }

    const attachments = data.attachments ?? [];
    const slug = slugify(data.question);
    const { embedding, embedding_v2 } = await buildFaqEmbeddings(
      data.question,
      data.answer,
      tags,
    );

    const inserted = await query(
      `INSERT INTO prod.faqs
         (category_id, question, answer, order_ind, is_published, tags, attachments, source_date, source_file, slug, embedding, embedding_v2, auto_categorized_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11, $12, $13)
       RETURNING id`,
      [
        primaryCategoryId,
        data.question,
        data.answer,
        data.order_ind ?? 0,
        data.is_published ?? true,
        tags,
        JSON.stringify(attachments),
        data.source_date || null,
        data.source_file || null,
        slug || null,
        embedding,
        embedding_v2,
        autoCategorized ? new Date().toISOString() : null,
      ],
    );
    const newId = Number(inserted.rows[0]?.id);
    if (Number.isFinite(newId) && newId > 0) {
      await syncFaqCategoryLinks(newId, primaryCategoryId, resolvedCategoryIds);
    }
    invalidateFaqSearchCache();
    return { success: true };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("Error creating FAQ:", msg);
    return { success: false, error: msg };
  }
};

export const updateFaq = async (
  id: number,
  data: {
    category_id: number;
    category_ids?: number[];
    question: string;
    answer: string;
    order_ind?: number;
    is_published?: boolean;
    tags?: string[];
    attachments?: FaqAttachment[];
    source_date?: string | null;
    source_file?: string | null;
  },
) => {
  await verifyAdmin();
  try {
    await ensureFaqCategoryLinksTable();
    const tags = (data.tags ?? []).map((t) => t.trim()).filter(Boolean);
    const attachments = data.attachments ?? [];
    const slug = slugify(data.question);
    const { embedding, embedding_v2 } = await buildFaqEmbeddings(
      data.question,
      data.answer,
      tags,
    );

    await query(
      `UPDATE prod.faqs
       SET category_id = $1,
           question = $2,
           answer = $3,
           order_ind = $4,
           is_published = $5,
           tags = $6,
           attachments = $7::jsonb,
           source_date = $8,
           source_file = $9,
           slug = COALESCE(slug, $10),
           embedding = COALESCE($11, embedding),
           embedding_v2 = COALESCE($12, embedding_v2),
           updated_at = now()
       WHERE id = $13`,
      [
        data.category_id,
        data.question,
        data.answer,
        data.order_ind ?? 0,
        data.is_published ?? true,
        tags,
        JSON.stringify(attachments),
        data.source_date || null,
        data.source_file || null,
        slug || null,
        embedding,
        embedding_v2,
        id,
      ],
    );
    await syncFaqCategoryLinks(id, data.category_id, data.category_ids);
    invalidateFaqSearchCache();
    return { success: true };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("Error updating FAQ:", msg);
    return { success: false, error: msg };
  }
};

export const deleteFaq = async (id: number) => {
  await verifyAdmin();
  try {
    await query(`DELETE FROM prod.faqs WHERE id = $1`, [id]);
    invalidateFaqSearchCache();
    return { success: true };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("Error deleting FAQ:", msg);
    return { success: false, error: msg };
  }
};

export const reorderFaqs = async (
  items: { id: number; order_ind: number }[],
) => {
  await verifyAdmin();
  try {
    await Promise.all(
      items.map((item) =>
        query(
          `UPDATE prod.faqs SET order_ind = $1, updated_at = now() WHERE id = $2`,
          [item.order_ind, item.id],
        ),
      ),
    );
    invalidateFaqSearchCache();
    return { success: true };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("Error reordering FAQs:", msg);
    return { success: false, error: msg };
  }
};

export const bulkPublishFaqs = async (ids: number[], isPublished: boolean) => {
  await verifyAdmin();
  if (ids.length === 0) return { success: true };
  try {
    await query(
      `UPDATE prod.faqs SET is_published = $1, updated_at = now() WHERE id = ANY($2::int[])`,
      [isPublished, ids],
    );
    invalidateFaqSearchCache();
    return { success: true };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("Error bulk updating FAQs:", msg);
    return { success: false, error: msg };
  }
};

export const autoCategorizeExistingFaqs = async (options?: {
  batchSize?: number;
  onlyUncategorized?: boolean;
  allowNewCategories?: boolean;
  offset?: number;
  categoryId?: number;
}) => {
  await verifyAdmin();
  if (getGeminiKeys().length === 0) {
    return {
      success: false,
      error: "No GEMINI_API_KEYS or GEMINI_API_KEY configured",
    };
  }

  try {
    await ensureFaqCategoryLinksTable();

    const batchSize = Math.min(40, Math.max(1, options?.batchSize ?? 35));
    const onlyUncategorized = options?.onlyUncategorized ?? true;
    const allowNewCategories = options?.allowNewCategories ?? true;
    const offset = Math.max(0, options?.offset ?? 0);
    const categoryId = options?.categoryId;

    const conditions: string[] = [];
    const filterParams: unknown[] = [];
    if (onlyUncategorized) {
      conditions.push("f.auto_categorized_at IS NULL");
    }
    if (categoryId && Number.isFinite(categoryId)) {
      filterParams.push(categoryId);
      conditions.push(
        `(f.category_id = $${filterParams.length} OR EXISTS (SELECT 1 FROM prod.faq_category_links l WHERE l.faq_id = f.id AND l.category_id = $${filterParams.length}))`,
      );
    }
    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const [totalRes, batchRes, catsRes] = await Promise.all([
      query(
        `SELECT COUNT(*)::int AS cnt FROM prod.faqs f ${whereClause}`,
        filterParams,
      ),
      query(
        `SELECT f.id, f.category_id, f.question, f.answer, f.tags
         FROM prod.faqs f
         ${whereClause}
         ORDER BY f.id ASC
         LIMIT $${filterParams.length + 1} OFFSET $${filterParams.length + 2}`,
        [...filterParams, batchSize, onlyUncategorized ? 0 : offset],
      ),
      query(
        `SELECT id, name FROM prod.faq_categories ORDER BY order_ind ASC NULLS LAST, id ASC`,
      ),
    ]);

    const totalPending = Number(totalRes.rows[0]?.cnt ?? 0);
    const batchRows = batchRes.rows as Array<{
      id: number;
      category_id: number;
      question: string;
      answer: string;
      tags: string[] | null;
    }>;

    if (batchRows.length === 0) {
      return {
        success: true,
        processed: 0,
        remaining: 0,
        totalPending: 0,
        createdCategories: [] as string[],
      };
    }

    const existingNames = catsRes.rows.map((r) => String(r.name));
    const classifiedList = await classifyFaqBatchWithGemini(
      batchRows.map((r) => ({
        id: Number(r.id),
        question: r.question,
        answer: r.answer,
      })),
      existingNames,
      allowNewCategories,
    );

    const classifiedMap = new Map(classifiedList.map((c) => [c.id, c]));
    const categoryCache = new Map<string, { id: number; name: string }>();
    for (const r of catsRes.rows) {
      categoryCache.set(String(r.name).toLowerCase(), {
        id: Number(r.id),
        name: String(r.name),
      });
    }
    const createdCategories: string[] = [];

    const dbUpdates: Promise<unknown>[] = [];

    for (const row of batchRows) {
      const faqId = Number(row.id);
      const result = classifiedMap.get(faqId);
      const matchedIds: number[] = [];

      if (result && result.categories.length > 0) {
        for (const catName of result.categories) {
          const key = catName.toLowerCase();
          let resolved = categoryCache.get(key);
          if (!resolved) {
            const ensured = await ensureFaqCategory(catName);
            resolved = { id: ensured.id, name: ensured.name };
            categoryCache.set(key, resolved);
            categoryCache.set(ensured.name.toLowerCase(), resolved);
            if (ensured.created) {
              createdCategories.push(ensured.name);
            }
          }
          matchedIds.push(resolved.id);
        }
      }

      const primaryCatId = matchedIds[0] || Number(row.category_id);
      const linksToSave =
        matchedIds.length > 0 ? matchedIds : [Number(row.category_id)];

      const existingTags = Array.isArray(row.tags) ? row.tags : [];
      const mergedTags =
        existingTags.length > 0
          ? existingTags
          : (result?.tags ?? []);

      dbUpdates.push(
        (async () => {
          await syncFaqCategoryLinks(faqId, primaryCatId, linksToSave);
          await query(
            `UPDATE prod.faqs
             SET category_id = $1,
                 tags = $2,
                 auto_categorized_at = now(),
                 updated_at = now()
             WHERE id = $3`,
            [primaryCatId, mergedTags, faqId],
          );
        })(),
      );
    }

    await Promise.all(dbUpdates);

    invalidateFaqSearchCache();
    const remaining = onlyUncategorized
      ? Math.max(0, totalPending - batchRows.length)
      : Math.max(0, totalPending - (offset + batchRows.length));

    return {
      success: true,
      processed: batchRows.length,
      remaining,
      totalPending,
      createdCategories,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("[autoCategorizeExistingFaqs] Error:", msg);
    return { success: false, error: msg };
  }
};
