import { type NextRequest, NextResponse } from "next/server";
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

const MONTHS: Record<string, string> = {
  january: "01",
  february: "02",
  march: "03",
  april: "04",
  may: "05",
  june: "06",
  july: "07",
  august: "08",
  september: "09",
  october: "10",
  november: "11",
  december: "12",
};

const parseDateFromFilename = (filename: string): string | null => {
  const iso = filename.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  const dmy = filename.match(
    /\b(\d{1,2})\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s+(20\d{2})\b/i,
  );
  if (dmy) {
    const day = dmy[1].padStart(2, "0");
    const month = MONTHS[dmy[2].toLowerCase()];
    const year = dmy[3];
    if (month) return `${year}-${month}-${day}`;
  }
  return null;
};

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
    const { PDFParse } = await import("pdf-parse");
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
    const sourceDateRaw = String(formData.get("sourceDate") || "").trim();
    const explicitSourceDate = /^\d{4}-\d{2}-\d{2}$/.test(sourceDateRaw)
      ? sourceDateRaw
      : null;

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

    const stream = request.nextUrl.searchParams.get("stream") === "1";

    const runImport = async (
      emit?: (evt: {
        progress: number;
        message: string;
        importedCount?: number;
        skippedCount?: number;
      }) => void,
    ) => {
      let totalImported = 0;
      let totalSkipped = 0;
      const errors: string[] = [];

      for (const file of files) {
        const effectiveSourceDate =
          explicitSourceDate || parseDateFromFilename(file.name);
        try {
          emit?.({
            progress: 10,
            message: `Reading "${file.name}"...`,
            importedCount: totalImported,
            skippedCount: totalSkipped,
          });
          const rawText = await extractTextFromFile(file);
          const clipped = rawText.trim().slice(0, 45000);
          if (clipped.length < 30) {
            errors.push(`${file.name}: File appears empty or unreadable.`);
            continue;
          }

          emit?.({
            progress: 25,
            message: `Extracting Q&As from "${file.name}" with Gemini AI...`,
            importedCount: totalImported,
            skippedCount: totalSkipped,
          });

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

          const validItems = items
            .map((item, idx) => ({ item, idx }))
            .filter(
              ({ item }) =>
                Boolean(item.question?.trim()) && Boolean(item.answer?.trim()),
            );

          emit?.({
            progress: 50,
            message: `Found ${validItems.length} Q&A(s) — saving & generating embeddings...`,
            importedCount: totalImported,
            skippedCount: totalSkipped,
          });

          let processedInFile = 0;
          const CONCURRENCY = 4;
          for (let i = 0; i < validItems.length; i += CONCURRENCY) {
            const chunk = validItems.slice(i, i + CONCURRENCY);
            await Promise.all(
              chunk.map(async ({ item, idx }) => {
                const cleanQuestion = item.question.trim();
                const cleanAnswer = item.answer.trim();
                const normAnswerPrefix = cleanAnswer
                  .slice(0, 240)
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, " ")
                  .trim();

                const existingFaq = await query(
                  `SELECT id FROM prod.faqs
                   WHERE lower(trim(question)) = lower(trim($1))
                      OR (
                        length($2) >= 40
                        AND trim(regexp_replace(lower(left(answer, 240)), '[^a-z0-9]+', ' ', 'g')) = $2
                      )
                   LIMIT 1`,
                  [cleanQuestion, normAnswerPrefix],
                );
                if ((existingFaq.rowCount ?? 0) > 0) {
                  totalSkipped++;
                  processedInFile++;
                  return;
                }

                const rawCats =
                  Array.isArray(item.categories) && item.categories.length > 0
                    ? item.categories
                    : [item.category || "General Q&A"];
                const ensuredCats = await Promise.all(
                  rawCats.slice(0, 3).map((c) => ensureFaqCategory(c)),
                );
                const categoryId =
                  ensuredCats[0]?.id ?? (await ensureCategory("General Q&A"));
                const categoryIds = ensuredCats.map((c) => c.id);
                const tags = Array.isArray(item.tags)
                  ? item.tags.map((t) => t.trim().toLowerCase()).filter(Boolean)
                  : [];
                const attachments = Array.isArray(item.attachments)
                  ? item.attachments
                  : [];
                const slug = `${slugify(cleanQuestion)}-${Date.now().toString(36)}-${idx + 1}`;
                const embedText = `Question: ${cleanQuestion}\nTags: ${tags.join(", ")}\nAnswer: ${cleanAnswer}`;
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
                   VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, COALESCE($8::date, CURRENT_DATE), $9, $10, $11, $12, now(), now())
                   RETURNING id`,
                  [
                    categoryId,
                    cleanQuestion,
                    cleanAnswer,
                    idx,
                    publish,
                    tags,
                    JSON.stringify(attachments),
                    effectiveSourceDate,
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
                processedInFile++;
              }),
            );

            const pct =
              validItems.length > 0
                ? 50 + Math.round((processedInFile / validItems.length) * 45)
                : 95;
            emit?.({
              progress: Math.min(95, pct),
              message: `Processed ${processedInFile}/${validItems.length} Q&As (+${totalImported} imported, ${totalSkipped} skipped)...`,
              importedCount: totalImported,
              skippedCount: totalSkipped,
            });
          }
        } catch (err) {
          errors.push(
            `${file.name}: ${err instanceof Error ? err.message : "Failed to process"}`,
          );
        }
      }

      invalidateFaqSearchCache();
      return {
        success: true,
        importedCount: totalImported,
        skippedCount: totalSkipped,
        errors,
      };
    };

    if (!stream) {
      const result = await runImport();
      return NextResponse.json(result);
    }

    const encoder = new TextEncoder();
    const readable = new ReadableStream({
      async start(controller) {
        const send = (payload: Record<string, unknown>) => {
          controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
        };
        try {
          const result = await runImport((evt) => send(evt));
          send({
            progress: 100,
            message: "Done!",
            done: true,
            ...result,
          });
        } catch (err) {
          send({
            done: true,
            success: false,
            error:
              err instanceof Error ? err.message : "Failed to import FAQ file",
          });
        } finally {
          controller.close();
        }
      },
    });

    return new Response(readable, {
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-cache",
      },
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
