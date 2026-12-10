import { google } from "googleapis";
import pg from "pg";
import { docxToMarkdown } from "../src/lib/docx-markdown.ts";

const DRIVE_FOLDER_IDS = [
  "1lLfGkW3TfS7u1kqKoSEjKpbNwdLe9qXC",
  "1dbCPbgWwOYdA2J4XjEml0wqRV9q0RIzb",
];

const args = process.argv.slice(2);
const isDryRun = args.includes("--dry-run");
const limitArg = args.find((a) => a.startsWith("--limit="));
const maxFiles = limitArg ? Number(limitArg.split("=")[1]) : Infinity;

interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
}

interface DbFaqRow {
  id: number;
  question: string;
  answer: string;
  source_file: string | null;
  source_drive_id: string | null;
}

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
    "https://developers.google.com/oauthplayground",
  );
  oauth2Client.setCredentials({ refresh_token: refreshToken });
  return google.drive({ version: "v3", auth: oauth2Client });
};

const listDriveDocxFiles = async (
  drive: ReturnType<typeof google.drive>,
  folderId: string,
): Promise<DriveFileItem[]> => {
  const results: DriveFileItem[] = [];
  let pageToken: string | undefined;

  do {
    const res = await drive.files.list({
      q: `'${folderId}' in parents and trashed = false`,
      fields: "nextPageToken, files(id, name, mimeType)",
      pageSize: 1000,
      pageToken,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });

    for (const file of res.data.files ?? []) {
      if (!file.id || !file.name || !file.mimeType) continue;
      if (file.mimeType === "application/vnd.google-apps.folder") {
        const nested = await listDriveDocxFiles(drive, file.id);
        results.push(...nested);
      } else if (
        file.name.toLowerCase().endsWith(".docx") ||
        file.mimeType === "application/vnd.google-apps.document"
      ) {
        results.push({
          id: file.id,
          name: file.name,
          mimeType: file.mimeType,
        });
      }
    }
    pageToken = res.data.nextPageToken ?? undefined;
  } while (pageToken);

  return results;
};

const downloadDocxMarkdown = async (
  drive: ReturnType<typeof google.drive>,
  file: DriveFileItem,
): Promise<string> => {
  const isGoogleDoc =
    file.mimeType === "application/vnd.google-apps.document";
  const res = isGoogleDoc
    ? await drive.files.export(
        {
          fileId: file.id,
          mimeType:
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        },
        { responseType: "arraybuffer" },
      )
    : await drive.files.get(
        { fileId: file.id, alt: "media", supportsAllDrives: true },
        { responseType: "arraybuffer" },
      );

  const buffer = Buffer.from(res.data as ArrayBuffer);
  return docxToMarkdown(buffer);
};

const normalizePlain = (text: string): string =>
  text
    .replace(/[*_`>#]/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

const tokenize = (norm: string): string[] =>
  norm ? norm.split(" ").filter(Boolean) : [];

const isBoundaryLine = (line: string): boolean => {
  const stripped = line.replace(/\*/g, "").trim();
  if (!stripped) return true;
  if (/^[-_*]{3,}$/.test(line.trim())) return true;
  if (/^(?:question|q)\s*\d*[\s.:–-]/i.test(stripped)) return true;
  if (/^\d+\.\s+.+\?$/.test(stripped)) return true;
  return false;
};

const findFullAnswerUntilBoundary = (
  dbAnswer: string,
  blocks: string[],
  normBlocks: string[],
): string | null => {
  const normTarget = normalizePlain(dbAnswer);
  const targetTokens = tokenize(normTarget);
  if (targetTokens.length < 6) return null;

  const targetSet = new Set(targetTokens);
  const firstWord = targetTokens[0];
  const openingPhrase = targetTokens.slice(0, 5).join(" ");

  for (let start = 0; start < blocks.length; start++) {
    const startTokens = tokenize(normBlocks[start]);
    if (startTokens.length === 0) continue;

    const cleanStartTokens =
      startTokens[0] === "answer" || startTokens[0] === "ans"
        ? startTokens.slice(1)
        : startTokens;
    if (cleanStartTokens.length === 0) continue;

    const matchesOpening =
      cleanStartTokens.slice(0, 5).join(" ") === openingPhrase ||
      (openingPhrase.length >= 14 && normBlocks[start].includes(openingPhrase));
    if (!matchesOpening) continue;

    let trimmedFirstBlock = blocks[start];
    if (cleanStartTokens[0] !== firstWord) {
      const openRegex = new RegExp(
        `\\b${firstWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b[\\s\\S]*`,
        "i",
      );
      const match = blocks[start].match(openRegex);
      if (match) trimmedFirstBlock = match[0];
    }

    let end = start;
    let runningTokens = tokenize(normBlocks[start]).length;
    while (end + 1 < blocks.length && end - start < 150) {
      const nextBlock = blocks[end + 1];
      // Only stop at a boundary line once we've covered most of the existing DB answer
      if (runningTokens >= targetTokens.length * 0.85 && isBoundaryLine(nextBlock)) {
        break;
      }
      end++;
      runningTokens += tokenize(normBlocks[end]).length;
    }

    const sliceLines = blocks.slice(start, end + 1).map((line, idx) => {
      const content = idx === 0 ? trimmedFirstBlock : line;
      if (idx === 0) return content;
      const prev = blocks[start + idx - 1];
      const isListContinuation =
        content.startsWith("- ") && prev.startsWith("- ");
      return (isListContinuation ? "\n" : "\n\n") + content;
    });

    const fullMd = sliceLines
      .join("")
      .replace(/^(?:\*{0,2}(?:Answer|Ans)\s*:\*{0,2}\s*)+/i, "")
      .trim();

    const candTokens = tokenize(normalizePlain(fullMd));
    // Must contain >= 92% of existing DB answer words, and not be wildly oversized (safety against missing boundary)
    if (
      candTokens.length <= targetTokens.length ||
      candTokens.length > targetTokens.length * 1.45 + 30
    ) {
      return null;
    }

    const candSet = new Set(candTokens);
    let overlap = 0;
    for (const w of targetSet) {
      if (candSet.has(w)) overlap++;
    }
    const containment = overlap / targetSet.size;
    if (containment < 0.92) return null;

    // Only return if it actually adds meaningful text (at least 4 extra words)
    if (candTokens.length - targetTokens.length < 4) return null;

    return fullMd;
  }

  return null;
};

const main = async () => {
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    const drive = getDriveClient();
    console.log("Listing .docx files from Google Drive folders...");
    const allFilesNested = await Promise.all(
      DRIVE_FOLDER_IDS.map((id) => listDriveDocxFiles(drive, id)),
    );
    const driveFiles = allFilesNested.flat();
    console.log(`Found ${driveFiles.length} .docx / Google Doc files in Drive.`);

    const faqsRes = await pool.query(
      `SELECT id, question, answer, source_file, source_drive_id
       FROM prod.faqs
       ORDER BY id ASC`,
    );
    const dbFaqs = faqsRes.rows as DbFaqRow[];

    const faqsByDriveId = new Map<string, DbFaqRow[]>();
    const faqsByFileName = new Map<string, DbFaqRow[]>();
    for (const faq of dbFaqs) {
      if (faq.source_drive_id) {
        const list = faqsByDriveId.get(faq.source_drive_id) ?? [];
        list.push(faq);
        faqsByDriveId.set(faq.source_drive_id, list);
      }
      if (faq.source_file) {
        const key = faq.source_file.trim().toLowerCase();
        const list = faqsByFileName.get(key) ?? [];
        list.push(faq);
        faqsByFileName.set(key, list);
      }
    }

    const matchingPairs: Array<{ file: DriveFileItem; faqs: DbFaqRow[] }> = [];
    for (const file of driveFiles) {
      if (matchingPairs.length >= maxFiles) break;
      const matchingFaqs =
        faqsByDriveId.get(file.id) ??
        faqsByFileName.get(file.name.trim().toLowerCase()) ??
        [];
      if (matchingFaqs.length > 0) {
        matchingPairs.push({ file, faqs: matchingFaqs });
      }
    }
    console.log(
      `Scanning ${matchingPairs.length} Drive .docx files for missing trailing lines (${isDryRun ? "DRY RUN" : "APPLY"})...`,
    );

    let filesProcessed = 0;
    let foundMissing = 0;

    const CONCURRENCY = 5;
    for (let i = 0; i < matchingPairs.length; i += CONCURRENCY) {
      const chunk = matchingPairs.slice(i, i + CONCURRENCY);
      await Promise.all(
        chunk.map(async ({ file, faqs: matchingFaqs }) => {
          try {
            const md = await downloadDocxMarkdown(drive, file);
            const blocks = md
              .split(/\n+/)
              .map((b) => b.trim())
              .filter(Boolean);
            const normBlocks = blocks.map(normalizePlain);

            for (const faq of matchingFaqs) {
              const restored = findFullAnswerUntilBoundary(
                faq.answer,
                blocks,
                normBlocks,
              );
              if (!restored) continue;

              foundMissing++;
              if (isDryRun) {
                if (foundMissing <= 5) {
                  console.log(`\n[MISSING TRAILING TEXT] FAQ #${faq.id} (${file.name})`);
                  console.log(`  DB end:      ...${faq.answer.slice(-100).replace(/\n/g, " ")}`);
                  console.log(`  Docx end:    ...${restored.slice(-140).replace(/\n/g, " ")}`);
                }
              } else {
                await pool.query(
                  `UPDATE prod.faqs SET answer = $1, updated_at = now() WHERE id = $2`,
                  [restored, faq.id],
                );
              }
            }
          } catch (err) {
            console.warn(
              `[warn] Failed processing ${file.name}:`,
              err instanceof Error ? err.message : err,
            );
          } finally {
            filesProcessed++;
          }
        }),
      );

      if (filesProcessed % 10 === 0 || filesProcessed === matchingPairs.length) {
        console.log(
          `Progress: ${filesProcessed}/${matchingPairs.length} completed | missing_lines_found=${foundMissing}`,
        );
      }
    }

    console.log(
      `\nDone (${isDryRun ? "DRY RUN" : "APPLIED"}). Files=${filesProcessed}, MissingLinesFound=${foundMissing}`,
    );
  } finally {
    await pool.end();
  }
};

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
