import { query } from "@/lib/db";
import { generateGeminiJson, getGeminiKeys } from "@/lib/gemini-client";

export const slugifyCategory = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 80);

export interface EnsuredCategory {
  id: number;
  name: string;
  created: boolean;
}

/**
 * Finds an existing FAQ category by slug or case-insensitive name, or creates it.
 */
export const ensureFaqCategory = async (
  rawName: string,
): Promise<EnsuredCategory> => {
  const cleanName = rawName.trim().replace(/\s+/g, " ").slice(0, 60) || "General Q&A";
  const slug = slugifyCategory(cleanName) || "general";

  const existing = await query(
    `SELECT id, name FROM prod.faq_categories WHERE slug = $1 OR lower(name) = lower($2) LIMIT 1`,
    [slug, cleanName],
  );
  if ((existing.rowCount ?? 0) > 0) {
    return {
      id: Number(existing.rows[0].id),
      name: String(existing.rows[0].name),
      created: false,
    };
  }

  const inserted = await query(
    `INSERT INTO prod.faq_categories (name, slug, order_ind, updated_at)
     VALUES ($1, $2, (SELECT coalesce(max(order_ind), 0) + 1 FROM prod.faq_categories), now())
     RETURNING id, name`,
    [cleanName, slug],
  );
  return {
    id: Number(inserted.rows[0].id),
    name: String(inserted.rows[0].name),
    created: true,
  };
};

export interface FaqClassificationInput {
  id: number;
  question: string;
  answer: string;
}

export interface FaqClassificationResult {
  id: number;
  categories: string[];
  tags: string[];
}

interface GeminiBatchClassificationResponse {
  items?: Array<{
    id?: number;
    categories?: string[];
    tags?: string[];
  }>;
}

const stripMarkdownForPrompt = (text: string): string =>
  text
    .replace(/[#*_`>[\]()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Classifies a batch of FAQs (up to ~20 per request) into 1-3 categories
 * and 2-4 concise tags using Gemini Flash-Lite.
 */
export const classifyFaqBatchWithGemini = async (
  items: FaqClassificationInput[],
  existingCategoryNames: string[],
  allowNewCategories = true,
): Promise<FaqClassificationResult[]> => {
  if (items.length === 0 || getGeminiKeys().length === 0) {
    return [];
  }

  const categoryListText =
    existingCategoryNames.length > 0
      ? existingCategoryNames.join(", ")
      : "General Q&A, Bhagavad Gita, Sadhana & Chanting, Philosophy & Shastra, Scientific, Preaching, ISKCON, Contradictions";

  const serializedItems = items.map((item) => ({
    id: item.id,
    question: item.question.trim().slice(0, 260),
    answer: stripMarkdownForPrompt(item.answer).slice(0, 280),
  }));

  const newCategoryRule = allowNewCategories
    ? `You SHOULD use or create specific, well-defined categories (1-3 words, Title Case) whenever they fit better than a broad catch-all. Good examples include: "Scientific", "Contradictions", "Preaching", "ISKCON", "Deity Worship", "Mind & Emotions", "Family & Marriage", "Career & Studies", "Guru & Initiation", "Karma & Reincarnation", "Vaishnava Etiquette", "Vedic Cosmology". Avoid leaving questions in "General Q&A" if a more specific topic applies, and avoid creating overly narrow one-off categories.`
    : `You MUST choose ONLY from the existing categories list.`;

  const prompt = `You are categorizing spiritual & leadership Q&A entries (by HG Radheshyam Das, ISKCON) so readers can browse them by clear, specific topics.

Existing categories:
[${categoryListText}]

Rules:
1. For each FAQ item, assign 1 to 3 relevant categories in "categories" based on the nature of BOTH the question and the answer. Order them with the best primary category first.
2. Use existing specific categories whenever they fit (for example "Scientific", "Preaching", "ISKCON", "Contradictions"). Do NOT default to broad catch-alls like "General Q&A" or "Philosophy & Shastra" when a more specific category fits. ${newCategoryRule}
3. Also assign 2 to 4 concise lowercase "tags" (e.g. ["science", "evolution", "bhagavad-gita"]).
4. Return strictly valid JSON matching:
{
  "items": [
    { "id": 123, "categories": ["Scientific", "Preaching"], "tags": ["science", "logic"] }
  ]
}

FAQs to classify:
${JSON.stringify(serializedItems)}`;

  const parsed = await generateGeminiJson<GeminiBatchClassificationResponse>(prompt);
  const rawItems = Array.isArray(parsed.items) ? parsed.items : [];

  return rawItems
    .filter((entry) => typeof entry.id === "number")
    .map((entry) => ({
      id: Number(entry.id),
      categories: Array.isArray(entry.categories)
        ? entry.categories
            .map((c) => String(c).trim())
            .filter(Boolean)
            .slice(0, 3)
        : [],
      tags: Array.isArray(entry.tags)
        ? entry.tags
            .map((t) => String(t).trim().toLowerCase())
            .filter(Boolean)
            .slice(0, 5)
        : [],
    }));
};
