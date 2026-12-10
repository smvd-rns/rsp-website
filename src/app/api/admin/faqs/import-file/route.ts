import { type NextRequest, NextResponse } from "next/server";
import { PDFParse } from "pdf-parse";
import { verifyAdmin } from "@/lib/auth-utils";
import { query } from "@/lib/db";
import { docxToMarkdown } from "@/lib/docx-markdown";
import { ensureFaqCategory } from "@/lib/faq-auto-categorize";
import {
  ensureFaqCategoryLinksTable,
  syncFaqCategoryLinks,
} from "@/lib/faq-category-links";
import { invalidateFaqSearchCache } from "@/lib/faq-search-cache";
import {
  embedGeminiText,
  GEMINI_EMBED_MODEL,
  GEMINI_EMBED_MODEL_V2,
  GEMINI_EXTRACT_MODEL,
  generateGeminiJson,
} from "@/lib/gemini-client";

export const maxDuration = 300;

interface ExtractedFaqItem {
  question: string;
  answer: string;
  category?: string;
  categories?: string[];
  tags: string[];
  attachments?: Array<{
    title: string;
    url: string;
    type?: "link" | "pdf" | "audio" | "material";
  }>;
}

const slugify = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 80);

const extractTextFromFile = async (file: File): Promise<string> => {
  const name = file.name.toLowerCase();
  const buffer = Buffer.from(await file.arrayBuffer());

  if (name.endsWith(".docx")) {
    return docxToMarkdown(buffer);
  }

  if (name.endsWith(".pdf")) {
    const parser = new PDFParse({ data: buffer });
    const textResult = await parser.getText();
    await parser.destroy();
    return textResult.text;
  }

  if (name.endsWith(".txt") || name.endsWith(".md")) {
    return buffer.toString("utf-8");
  }

  throw new Error(
    `Unsupported file format "${file.name}". Please upload .docx, .pdf, .txt, or .md files.`,
  );
};

const ensureCategory = async (name: string): Promise<number> => {
  const cleanName = name.trim() || "General Q&A";
  const slug = slugify(cleanName) || "general";

  const existing = await query(
    `SELECT id FROM prod.faq_categories WHERE slug = $1 OR lower(name) = lower($2) LIMIT 1`,
    [slug, cleanName],
  );
  if ((existing.rowCount ?? 0) > 0) {
    return existing.rows[0].id as number;
  }

  const inserted = await query(
    `INSERT INTO prod.faq_categories (name, slug, order_ind, updated_at)
     VALUES ($1, $2, (SELECT coalesce(max(order_ind), 0) + 1 FROM prod.faq_categories), now())
     RETURNING id`,
    [cleanName, slug],
  );
  return inserted.rows[0].id as number;
};

export async function POST(request: NextRequest) {
  try {
    await verifyAdmin();
    await ensureFaqCategoryLinksTable();

    const existingCatRes = await query(
      `SELECT name FROM prod.faq_categories ORDER BY order_ind ASC NULLS LAST, id ASC`,
    );
    const existingCatNames = existingCatRes.rows.map((r) => String(r.name));

    const formData = await request.formData();
    const files = formData
      .getAll("files")
      .filter((f): f is File => f instanceof File && f.size > 0);
    const publish = formData.get("publish") === "true";

    if (files.length === 0) {
      return NextResponse.json(
        { error: "Please select at least one .docx or .pdf file" },
        { status: 400 },
      );
    }

    if (files.length > 20) {
      return NextResponse.json(
        { error: "Maximum 20 files allowed per upload batch" },
        { status: 400 },
      );
    }

    const oversized = files.find((f) => f.size > 15 * 1024 * 1024);
    if (oversized) {
      return NextResponse.json(
        { error: `File "${oversized.name}" exceeds the 15 MB limit` },
        { status: 400 },
      );
    }

    let totalImported = 0;
    const errors: string[] = [];

    for (const file of files) {
      try {
        const rawText = await extractTextFromFile(file);
        const clipped = rawText.trim().slice(0, 45000);
        if (clipped.length < 30) {
          errors.push(`${file.name}: File appears empty or unreadable.`);
          continue;
        }

        const prompt = `You are structuring spiritual Q&A transcripts answered by HG Radheshyam Prabhu (ISKCON) from reading rooms or classes.
Source file: "${file.name}"

Extract every distinct Question and Answer pair from the transcript below.
Rules:
1. Preserve HG Radheshyam Prabhu's answer 100% faithfully and completely in clean Markdown—keep all existing **bold**, *italic*, lists, Sanskrit ślokas, and concluding sentences verbatim (do not summarize or drop any trailing lines).
2. Clean up the question into a clear, standalone question while keeping the questioner's intent.
3. Assign 1 to 3 relevant "categories" (array of strings, primary first) based on the nature of the question and answer. Prefer existing categories ([${existingCatNames.join(", ")}]) when they fit, or introduce concise 1-3 word categories (e.g. "Scientific", "Preaching", "ISKCON", "Contradictions", "Chaitanya Lila", "Krishna Lila", "Bhagavad Gita", "Sadhana & Chanting", "Relationships & Mind", "Philosophy & Shastra", "General Q&A").
4. Assign 2 to 5 concise lowercase "tags" (e.g. ["chanting", "mind-control", "humility"]).
5. If the answer contains any URLs or explicit references to external materials/links, extract them into "attachments": [{ "title": "...", "url": "...", "type": "link" }]. Otherwise use [].
6. Return strictly valid JSON: { "items": [ { "question": "...", "answer": "...", "categories": ["..."], "tags": ["..."], "attachments": [] } ] }

Transcript:
${clipped}`;

        const parsed = await generateGeminiJson<{ items?: ExtractedFaqItem[] }>(
          prompt,
          GEMINI_EXTRACT_MODEL,
        );
        const items = Array.isArray(parsed.items) ? parsed.items : [];

        for (let idx = 0; idx < items.length; idx++) {
          const item = items[idx];
          if (!item.question?.trim() || !item.answer?.trim()) continue;

          const rawCats = Array.isArray(item.categories) && item.categories.length > 0
            ? item.categories
            : [item.category || "General Q&A"];
          const ensuredCats = await Promise.all(
            rawCats.slice(0, 3).map((c) => ensureFaqCategory(c)),
          );
          const categoryId = ensuredCats[0]?.id ?? (await ensureCategory("General Q&A"));
          const categoryIds = ensuredCats.map((c) => c.id);
          const tags = Array.isArray(item.tags)
            ? item.tags.map((t) => t.trim().toLowerCase()).filter(Boolean)
            : [];
          const attachments = Array.isArray(item.attachments)
            ? item.attachments
            : [];
          const slug = `${slugify(item.question)}-${Date.now().toString(36)}-${idx + 1}`;
          const embedText = `Question: ${item.question}\nTags: ${tags.join(", ")}\nAnswer: ${item.answer}`;
          const [embedding, embeddingV2] = await Promise.all([
            embedGeminiText(
              embedText,
              "RETRIEVAL_DOCUMENT",
              GEMINI_EMBED_MODEL,
            ).catch(() => [] as number[]),
            embedGeminiText(
              embedText,
              "RETRIEVAL_DOCUMENT",
              GEMINI_EMBED_MODEL_V2,
            ).catch(() => [] as number[]),
          ]);

          const inserted = await query(
            `INSERT INTO prod.faqs
              (category_id, question, answer, order_ind, is_published, tags, attachments, source_date, source_file, slug, embedding, embedding_v2, auto_categorized_at, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, CURRENT_DATE, $8, $9, $10, $11, now(), now())
             RETURNING id`,
            [
              categoryId,
              item.question.trim(),
              item.answer.trim(),
              idx,
              publish,
              tags,
              JSON.stringify(attachments),
              file.name,
              slug,
              embedding.length > 0 ? embedding : null,
              embeddingV2.length > 0 ? embeddingV2 : null,
            ],
          );
          const newFaqId = Number(inserted.rows[0]?.id);
          if (Number.isFinite(newFaqId) && newFaqId > 0) {
            await syncFaqCategoryLinks(newFaqId, categoryId, categoryIds);
          }
          totalImported++;
        }
      } catch (err) {
        errors.push(
          `${file.name}: ${err instanceof Error ? err.message : "Failed to process"}`,
        );
      }
    }

    invalidateFaqSearchCache();

    return NextResponse.json({
      success: true,
      importedCount: totalImported,
      errors,
    });
  } catch (error) {
    console.error("[api/admin/faqs/import-file] Error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to import FAQ file",
      },
      { status: 500 },
    );
  }
}
