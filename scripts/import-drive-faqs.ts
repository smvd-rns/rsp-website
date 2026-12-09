import { google } from "googleapis";
import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";
import pg from "pg";
import {
  embedGeminiText,
  GEMINI_EXTRACT_MODEL,
  generateGeminiJson,
} from "../src/lib/gemini-client.ts";

const DRIVE_FOLDER_IDS = [
  "1lLfGkW3TfS7u1kqKoSEjKpbNwdLe9qXC",
  "1dbCPbgWwOYdA2J4XjEml0wqRV9q0RIzb",
];

const BATCH_MAX_FILES = 8;
const BATCH_MAX_CHARS = 36000;
const DOWNLOAD_CONCURRENCY = 8;
const BATCH_CONCURRENCY = 3;
const EMBED_CONCURRENCY = 6;

const args = process.argv.slice(2);
const isDryRun = args.includes("--dry-run");
const forceReimport = args.includes("--force");
const publishDirectly = args.includes("--publish");
const limitArg = args.find((a) => a.startsWith("--limit="));
const maxFiles = limitArg ? Number(limitArg.split("=")[1]) : Infinity;

interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  folderPath: string;
}

interface ExtractedFaqItem {
  fileIndex?: number;
  question: string;
  answer: string;
  category: string;
  tags: string[];
  attachments?: Array<{
    title: string;
    url: string;
    type?: "link" | "pdf" | "audio" | "material";
  }>;
}

const mapWithConcurrency = async <T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> => {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  const runWorker = async () => {
    while (true) {
      const idx = nextIndex++;
      if (idx >= items.length) break;
      results[idx] = await worker(items[idx], idx);
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () =>
      runWorker(),
    ),
  );
  return results;
};

const getDriveClient = () => {
  const clientId = process.env.GOOGLE_CLIENT_ID || process.env.CLIENT_ID;
  const clientSecret =
    process.env.GOOGLE_CLIENT_SECRET || process.env.CLIENT_SECRET;
  const refreshToken =
    process.env.GOOGLE_REFRESH_TOKEN || process.env.REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error("Missing Google Drive OAuth credentials in env");
  }

  const oauth2Client = new google.auth.OAuth2(
    clientId,
    clientSecret,
    "urn:ietf:wg:oauth:2.0:oob",
  );
  oauth2Client.setCredentials({ refresh_token: refreshToken });
  return google.drive({ version: "v3", auth: oauth2Client });
};

const listDriveFilesRecursive = async (
  drive: ReturnType<typeof google.drive>,
  folderId: string,
  folderPath = "",
): Promise<DriveFileItem[]> => {
  const collected: DriveFileItem[] = [];
  let pageToken: string | undefined;

  do {
    const res = await drive.files.list({
      q: `'${folderId}' in parents and trashed = false`,
      fields: "nextPageToken, files(id, name, mimeType)",
      pageSize: 100,
      pageToken,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });

    for (const file of res.data.files ?? []) {
      if (!file.id || !file.name || !file.mimeType) continue;
      if (file.mimeType === "application/vnd.google-apps.folder") {
        const subPath = folderPath ? `${folderPath}/${file.name}` : file.name;
        const nested = await listDriveFilesRecursive(drive, file.id, subPath);
        collected.push(...nested);
      } else {
        collected.push({
          id: file.id,
          name: file.name,
          mimeType: file.mimeType,
          folderPath,
        });
      }
    }
    pageToken = res.data.nextPageToken ?? undefined;
  } while (pageToken);

  return collected;
};

const extractTextFromDriveFile = async (
  drive: ReturnType<typeof google.drive>,
  file: DriveFileItem,
): Promise<string> => {
  if (file.mimeType === "application/vnd.google-apps.document") {
    const res = await drive.files.export(
      { fileId: file.id, mimeType: "text/plain" },
      { responseType: "text" },
    );
    return typeof res.data === "string" ? res.data : String(res.data ?? "");
  }

  const res = await drive.files.get(
    { fileId: file.id, alt: "media", supportsAllDrives: true },
    { responseType: "arraybuffer" },
  );
  const buffer = Buffer.from(res.data as ArrayBuffer);

  if (
    file.mimeType ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    file.name.toLowerCase().endsWith(".docx")
  ) {
    const result = await mammoth.extractRawText({ buffer });
    return result.value;
  }

  if (
    file.mimeType === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf")
  ) {
    const parser = new PDFParse({ data: buffer });
    const textResult = await parser.getText();
    await parser.destroy();
    return textResult.text;
  }

  return "";
};

const parseSourceDate = (
  fileName: string,
  folderPath: string,
): string | null => {
  const match = fileName.match(
    /^(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{4})/i,
  );
  if (match) {
    const monthMap: Record<string, string> = {
      jan: "01",
      feb: "02",
      mar: "03",
      apr: "04",
      may: "05",
      jun: "06",
      jul: "07",
      aug: "08",
      sep: "09",
      sept: "09",
      oct: "10",
      nov: "11",
      dec: "12",
    };
    const day = match[1].padStart(2, "0");
    const month =
      monthMap[match[2].toLowerCase().slice(0, 4)] ??
      monthMap[match[2].toLowerCase().slice(0, 3)];
    if (month) return `${match[3]}-${month}-${day}`;
  }
  const folderMatch = folderPath.match(/(\d{4})-(\d{2})/);
  if (folderMatch) {
    return `${folderMatch[1]}-${folderMatch[2]}-01`;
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

const splitBatchIntoFaqs = async (
  batch: Array<{ file: DriveFileItem; text: string }>,
): Promise<ExtractedFaqItem[]> => {
  const sections = batch
    .map(
      (entry, idx) =>
        `=== FILE ${idx} (${entry.file.name}) ===\n${entry.text.trim().slice(0, 28000)}`,
    )
    .join("\n\n");

  const prompt = `You are structuring spiritual Q&A transcripts answered by HG Radheshyam Prabhu (ISKCON) from reading rooms or classes.
Below are ${batch.length} files, each marked with === FILE <index> (<filename>) ===.

Extract every distinct Question and Answer pair from ALL files.
Rules:
1. Set "fileIndex" to the integer index (0..${batch.length - 1}) of the file that Q&A came from.
2. Preserve HG Radheshyam Prabhu's answer faithfully and completely in clean Markdown (do not summarize away details or stories; fix only obvious OCR/line-break glitches).
3. Clean up the question into a clear, standalone question while keeping the questioner's intent.
4. Assign 1 broad "category" (examples: "Chaitanya Lila", "Krishna Lila", "Bhagavad Gita", "Sadhana & Chanting", "Relationships & Mind", "Philosophy & Shastra", "General Q&A").
5. Assign 2 to 5 concise lowercase "tags" (e.g. ["chanting", "mind-control", "humility", "japa"]).
6. If the answer contains any URLs or explicit references to external materials/links, extract them into "attachments": [{ "title": "...", "url": "...", "type": "link" }]. Otherwise use [].
7. Return strictly valid JSON: { "items": [ { "fileIndex": 0, "question": "...", "answer": "...", "category": "...", "tags": ["..."], "attachments": [] } ] }

Files:
${sections}`;

  const parsed = await generateGeminiJson<{ items?: ExtractedFaqItem[] }>(
    prompt,
    GEMINI_EXTRACT_MODEL,
  );
  return Array.isArray(parsed.items) ? parsed.items : [];
};

const ensureCategory = async (
  pool: pg.Pool,
  name: string,
  cache: Map<string, number>,
): Promise<number> => {
  const cleanName = name.trim() || "General Q&A";
  const slug = slugify(cleanName) || "general";
  const cached = cache.get(slug);
  if (cached !== undefined) return cached;

  const existing = await pool.query(
    `SELECT id FROM prod.faq_categories WHERE slug = $1 OR lower(name) = lower($2) LIMIT 1`,
    [slug, cleanName],
  );
  if ((existing.rowCount ?? 0) > 0) {
    const id = existing.rows[0].id as number;
    cache.set(slug, id);
    return id;
  }

  const inserted = await pool.query(
    `INSERT INTO prod.faq_categories (name, slug, order_ind)
     VALUES ($1, $2, (SELECT coalesce(max(order_ind), 0) + 1 FROM prod.faq_categories))
     RETURNING id`,
    [cleanName, slug],
  );
  const id = inserted.rows[0].id as number;
  cache.set(slug, id);
  return id;
};

const main = async () => {
  const drive = getDriveClient();
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const categoryCache = new Map<string, number>();

  try {
    console.log("Listing files from Google Drive folders...");
    const allFiles: DriveFileItem[] = [];
    for (const folderId of DRIVE_FOLDER_IDS) {
      const files = await listDriveFilesRecursive(drive, folderId);
      allFiles.push(...files);
    }

    console.log(`Found ${allFiles.length} total files across Drive folders.`);

    const existingDriveIds = new Set<string>();
    if (!forceReimport) {
      const res = await pool.query(
        `SELECT DISTINCT source_drive_id FROM prod.faqs WHERE source_drive_id IS NOT NULL`,
      );
      for (const row of res.rows) {
        existingDriveIds.add(row.source_drive_id);
      }
    }

    const toProcess = allFiles
      .filter((f) => forceReimport || !existingDriveIds.has(f.id))
      .slice(0, maxFiles);

    console.log(
      `Remaining ${toProcess.length} files. Downloading in parallel (concurrency=${DOWNLOAD_CONCURRENCY})...`,
    );

    const downloaded = await mapWithConcurrency(
      toProcess,
      DOWNLOAD_CONCURRENCY,
      async (file, idx) => {
        try {
          const text = await extractTextFromDriveFile(drive, file);
          if (!text || text.trim().length < 40) return null;
          if ((idx + 1) % 50 === 0 || idx + 1 === toProcess.length) {
            console.log(`Downloaded ${idx + 1}/${toProcess.length} files...`);
          }
          return { file, text };
        } catch (err) {
          console.error(
            `Download ERROR (${file.name}):`,
            err instanceof Error ? err.message : err,
          );
          return null;
        }
      },
    );

    const validDocs = downloaded.filter(
      (d): d is { file: DriveFileItem; text: string } => d !== null,
    );

    // Build batches
    const batches: Array<Array<{ file: DriveFileItem; text: string }>> = [];
    let currentBatch: Array<{ file: DriveFileItem; text: string }> = [];
    let currentChars = 0;

    for (const doc of validDocs) {
      const clippedLen = Math.min(doc.text.trim().length, 28000);
      if (
        currentBatch.length >= BATCH_MAX_FILES ||
        (currentBatch.length > 0 && currentChars + clippedLen > BATCH_MAX_CHARS)
      ) {
        batches.push(currentBatch);
        currentBatch = [];
        currentChars = 0;
      }
      currentBatch.push(doc);
      currentChars += clippedLen;
    }
    if (currentBatch.length > 0) batches.push(currentBatch);

    console.log(
      `Prepared ${batches.length} batches from ${validDocs.length} non-empty files. Extracting with ${BATCH_CONCURRENCY}x parallel Gemini workers...`,
    );

    let totalInserted = 0;

    await mapWithConcurrency(batches, BATCH_CONCURRENCY, async (batch, bIdx) => {
      const names = batch.map((b) => b.file.name).join(" | ");
      try {
        const items = await splitBatchIntoFaqs(batch);
        console.log(
          `[Batch ${bIdx + 1}/${batches.length}] (${batch.length} files) -> extracted ${items.length} Q&As`,
        );

        if (isDryRun) return;

        const validItems = items.filter(
          (i) => i.question?.trim() && i.answer?.trim(),
        );
        const embeddings = await mapWithConcurrency(
          validItems,
          EMBED_CONCURRENCY,
          async (item) => {
            const tags = Array.isArray(item.tags)
              ? item.tags.map((t) => t.trim().toLowerCase()).filter(Boolean)
              : [];
            return embedGeminiText(
              `Question: ${item.question}\nTags: ${tags.join(", ")}\nAnswer: ${item.answer}`,
              "RETRIEVAL_DOCUMENT",
            ).catch(() => [] as number[]);
          },
        );

        const perFileCounter = new Map<number, number>();
        for (let i = 0; i < validItems.length; i++) {
          const item = validItems[i];
          const embedding = embeddings[i] ?? [];
          const fileIdx =
            typeof item.fileIndex === "number" &&
            item.fileIndex >= 0 &&
            item.fileIndex < batch.length
              ? item.fileIndex
              : 0;
          const sourceEntry = batch[fileIdx].file;
          const qIdx = perFileCounter.get(fileIdx) ?? 0;
          perFileCounter.set(fileIdx, qIdx + 1);

          const sourceDate = parseSourceDate(
            sourceEntry.name,
            sourceEntry.folderPath,
          );
          const sourceFile = sourceEntry.folderPath
            ? `${sourceEntry.folderPath}/${sourceEntry.name}`
            : sourceEntry.name;

          const categoryId = await ensureCategory(
            pool,
            item.category || "General Q&A",
            categoryCache,
          );
          const tags = Array.isArray(item.tags)
            ? item.tags.map((t) => t.trim().toLowerCase()).filter(Boolean)
            : [];
          const attachments = Array.isArray(item.attachments)
            ? item.attachments
            : [];
          const slug = `${slugify(item.question)}-${sourceEntry.id.slice(-4)}-${qIdx + 1}`;

          await pool.query(
            `INSERT INTO prod.faqs
              (category_id, question, answer, order_ind, is_published, tags, attachments, source_date, source_file, source_drive_id, slug, embedding)
             VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11, $12)`,
            [
              categoryId,
              item.question.trim(),
              item.answer.trim(),
              qIdx,
              publishDirectly,
              tags,
              JSON.stringify(attachments),
              sourceDate,
              sourceFile,
              sourceEntry.id,
              slug,
              embedding.length > 0 ? embedding : null,
            ],
          );
          totalInserted++;
        }
      } catch (err) {
        console.error(
          `[Batch ${bIdx + 1}/${batches.length}] ERROR (${names.slice(0, 60)}):`,
          err instanceof Error ? err.message : err,
        );
      }
    });

    console.log(`Done! Total FAQs inserted in this run: ${totalInserted}`);
  } finally {
    await pool.end();
  }
};

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
