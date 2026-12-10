import { google } from "googleapis";
import pg from "pg";
import { docxToMarkdown } from "../src/lib/docx-markdown.ts";

const DRIVE_FOLDER_IDS = [
  "1lLfGkW3TfS7u1kqKoSEjKpbNwdLe9qXC",
  "1dbCPbgWwOYdA2J4XjEml0wqRV9q0RIzb",
];

const args = process.argv.slice(2);
const isDryRun = args.includes("--dry-run");
const isVerbose = args.includes("--verbose");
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

const findMatchingMarkdownSlice = (
  dbAnswer: string,
  blocks: string[],
  normBlocks: string[],
): string | null => {
  const normTarget = normalizePlain(dbAnswer);
  const targetTokens = tokenize(normTarget);
  if (targetTokens.length < 4) return null;

  const targetSet = new Set(targetTokens);
  const firstWord = targetTokens[0];
  const secondWord = targetTokens[1] ?? firstWord;
  const thirdWord = targetTokens[2] ?? secondWord;
  const openingPhrase = targetTokens.slice(0, 4).join(" ");
  const lastWord = targetTokens[targetTokens.length - 1];

  let bestScore = 0;
  let bestSlice: string | null = null;

  for (let start = 0; start < blocks.length; start++) {
    const startTokens = tokenize(normBlocks[start]);
    if (startTokens.length === 0) continue;

    // Candidate start block should share the opening words (allowing an optional "Answer:" or "Q1..." prefix)
    const cleanStartTokens =
      startTokens[0] === "answer" || startTokens[0] === "ans"
        ? startTokens.slice(1)
        : startTokens;
    if (cleanStartTokens.length === 0) continue;

    const startsClose =
      cleanStartTokens[0] === firstWord ||
      (cleanStartTokens.includes(firstWord) &&
        cleanStartTokens.includes(secondWord) &&
        cleanStartTokens.includes(thirdWord)) ||
      (openingPhrase.length >= 12 && normBlocks[start].includes(openingPhrase));
    if (!startsClose) continue;

    // If the opening phrase appears mid-line (e.g. after "Q1. ...? "), slice from the opening word
    let trimmedFirstBlock = blocks[start];
    let trimmedFirstNorm = cleanStartTokens.join(" ");
    if (cleanStartTokens[0] !== firstWord && openingPhrase.length >= 10) {
      const openRegex = new RegExp(
        `\\b${firstWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b[\\s\\S]*`,
        "i",
      );
      const match = blocks[start].match(openRegex);
      if (match) {
        trimmedFirstBlock = match[0];
        trimmedFirstNorm = normalizePlain(trimmedFirstBlock);
      }
    }

    let combinedNorm = "";
    for (let end = start; end < Math.min(blocks.length, start + 150); end++) {
      const blockNorm = end === start ? trimmedFirstNorm : normBlocks[end];
      combinedNorm = combinedNorm
        ? `${combinedNorm} ${blockNorm}`.trim()
        : blockNorm;

      const candTokens = tokenize(combinedNorm);
      const lenRatio = candTokens.length / targetTokens.length;
      if (lenRatio < 0.78) continue;
      if (lenRatio > 1.25) break;

      const candSet = new Set(candTokens);
      let overlap = 0;
      for (const w of targetSet) {
        if (candSet.has(w)) overlap++;
      }
      const containment = overlap / targetSet.size;
      const precision = overlap / candSet.size;
      const f1 =
        containment + precision > 0
          ? (2 * containment * precision) / (containment + precision)
          : 0;

      const endsClose =
        candTokens[candTokens.length - 1] === lastWord ||
        candTokens.slice(-3).includes(lastWord);

      if (
        ((f1 >= 0.78 && endsClose) || f1 >= 0.84) &&
        f1 > bestScore
      ) {
        bestScore = f1;
        bestSlice = blocks
          .slice(start, end + 1)
          .map((line, idx) => {
            const content = idx === 0 ? trimmedFirstBlock : line;
            if (idx === 0) return content;
            const prev = blocks[start + idx - 1];
            const isListContinuation =
              content.startsWith("- ") && prev.startsWith("- ");
            return (isListContinuation ? "\n" : "\n\n") + content;
          })
          .join("")
          .replace(/^(?:\*{0,2}(?:Answer|Ans)\s*:\*{0,2}\s*)+/i, "")
          .trim();
      }
    }
  }

  return bestSlice;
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
    console.log(`Loaded ${dbFaqs.length} FAQs from prod.faqs.`);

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
      `Matched ${matchingPairs.length} Drive .docx files to DB FAQs. Starting restore...`,
    );

    let filesProcessed = 0;
    let updatedCount = 0;
    let alreadySameCount = 0;
    let skippedCount = 0;

    const CONCURRENCY = 6;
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
              const matchedMd = findMatchingMarkdownSlice(
                faq.answer,
                blocks,
                normBlocks,
              );
              if (!matchedMd) {
                skippedCount++;
                if (isVerbose && skippedCount <= 5) {
                  const tWords = tokenize(normalizePlain(faq.answer));
                  const phrase = tWords.slice(0, 5).join(" ");
                  const idx = normBlocks.findIndex((b) => b.includes(phrase));
                  console.log(`\n[SKIPPED] FAQ #${faq.id} (${file.name}) [blocks=${blocks.length}, targetWords=${tWords.length}]`);
                  console.log(`  DB start: ${faq.answer.slice(0, 120).replace(/\n/g, " ")}`);
                  console.log(`  Opening phrase "${phrase}" in block #${idx}: ${idx >= 0 ? blocks[idx].slice(0, 140).replace(/\n/g, " ") : "NOT IN ANY SINGLE BLOCK"}`);
                  if (idx < 0) {
                    const flatDoc = normBlocks.join(" ");
                    console.log(`  In flat doc? ${flatDoc.includes(phrase) ? "YES" : "NO"} | Doc sample: ${blocks.slice(0, 2).map((b) => b.slice(0, 90).replace(/\n/g, " ")).join(" // ")}`);
                  }
                }
                continue;
              }

              if (matchedMd.trim() === faq.answer.trim()) {
                alreadySameCount++;
                continue;
              }

              if (isDryRun) {
                if (updatedCount < 3) {
                  console.log(`\n[DRY-RUN MATCH] FAQ #${faq.id} (${file.name})`);
                  console.log(`  Q: ${faq.question.slice(0, 80)}`);
                  console.log(
                    `  Formatted preview: ${matchedMd.slice(0, 180)}...`,
                  );
                }
              } else {
                await pool.query(
                  `UPDATE prod.faqs SET answer = $1, updated_at = now() WHERE id = $2`,
                  [matchedMd, faq.id],
                );
              }
              updatedCount++;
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

      if (filesProcessed % 24 === 0 || filesProcessed === matchingPairs.length) {
        console.log(
          `Progress: ${filesProcessed}/${matchingPairs.length} files | updated=${updatedCount} | same=${alreadySameCount} | skipped=${skippedCount}`,
        );
      }
    }

    console.log(
      `\nDone (${isDryRun ? "DRY RUN" : "APPLIED"}). Files=${filesProcessed}, Updated=${updatedCount}, Unchanged=${alreadySameCount}, Skipped=${skippedCount}`,
    );
  } finally {
    await pool.end();
  }
};

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
