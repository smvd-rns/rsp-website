"use server";

import { verifyAdmin } from "@/lib/auth-utils";
import { query } from "@/lib/db";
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
    const tags = (data.tags ?? []).map((t) => t.trim()).filter(Boolean);
    const attachments = data.attachments ?? [];
    const slug = slugify(data.question);
    const { embedding, embedding_v2 } = await buildFaqEmbeddings(
      data.question,
      data.answer,
      tags,
    );

    await query(
      `INSERT INTO prod.faqs
         (category_id, question, answer, order_ind, is_published, tags, attachments, source_date, source_file, slug, embedding, embedding_v2)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11, $12)`,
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
      ],
    );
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
