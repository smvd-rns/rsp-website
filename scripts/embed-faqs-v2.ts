import { Pool } from "pg";

const MODEL = "gemini-embedding-2";
const DIMS = 768;
const BATCH_SIZE = 20;
const MAX_TEXT_CHARS = 2000;
const TARGET_TPM_PER_KEY = 26_000;
const TARGET_RPM_PER_KEY = 90;

interface FaqRow {
  id: number;
  question: string;
  answer: string;
  tags: string[] | null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const formatDuration = (ms: number): string => {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
};

const buildText = (row: FaqRow): string => {
  const tags = Array.isArray(row.tags) ? row.tags.join(", ") : "";
  return `Question: ${row.question}\nTags: ${tags}\nAnswer: ${row.answer}`.slice(
    0,
    MAX_TEXT_CHARS,
  );
};

const embedBatch = async (
  texts: string[],
  apiKey: string,
): Promise<number[][]> => {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:batchEmbedContents?key=${apiKey}`;
  const body = {
    requests: texts.map((text) => ({
      model: `models/${MODEL}`,
      content: { parts: [{ text }] },
      taskType: "RETRIEVAL_DOCUMENT",
      outputDimensionality: DIMS,
    })),
  };

  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (res.status === 429 || res.status === 503) {
      const waitMs = 15_000 * (attempt + 1);
      console.warn(
        `[429/503] Rate limited, backing off ${Math.round(waitMs / 1000)}s...`,
      );
      await sleep(waitMs);
      continue;
    }

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini error (${res.status}): ${errText.slice(0, 300)}`);
    }

    const data = (await res.json()) as {
      embeddings?: Array<{ values?: number[] }>;
    };
    return (data.embeddings ?? []).map((e) => e.values ?? []);
  }

  throw new Error("Max retries exceeded for batchEmbedContents");
};

const main = async () => {
  const keys = [
    ...(process.env.GEMINI_API_KEYS || "").split(","),
    process.env.GEMINI_API_KEY || "",
  ]
    .map((k) => k.trim())
    .filter(Boolean)
    .filter((k, idx, arr) => arr.indexOf(k) === idx);

  if (keys.length === 0) {
    throw new Error(
      "No GEMINI_API_KEYS or GEMINI_API_KEY found in environment",
    );
  }

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const res = await pool.query<FaqRow>(
      `SELECT id, question, answer, tags
       FROM prod.faqs
       WHERE is_published = true AND embedding_v2 IS NULL
       ORDER BY id ASC`,
    );

    const rows = res.rows;
    const total = rows.length;
    console.log(
      `Found ${total} FAQs missing embedding_v2. Using ${keys.length} parallel account(s) with ${MODEL}.`,
    );
    if (total === 0) return;

    const batches: FaqRow[][] = [];
    for (let i = 0; i < rows.length; i += BATCH_SIZE) {
      batches.push(rows.slice(i, i + BATCH_SIZE));
    }

    let nextBatchIdx = 0;
    let completed = 0;
    let failed = 0;
    let totalTokensEst = 0;
    const startedAt = Date.now();

    const worker = async (workerId: number, apiKey: string) => {
      let windowStart = Date.now();
      let windowTokens = 0;
      let windowItems = 0;

      while (true) {
        const idx = nextBatchIdx++;
        if (idx >= batches.length) break;

        const batch = batches[idx];
        const texts = batch.map(buildText);
        const batchTokensEst = texts.reduce(
          (sum, t) => sum + Math.ceil(t.length / 4),
          0,
        );

        // Respect per-key TPM (30K -> 26K) and RPM (100 items -> 90 items)
        const elapsedInWindow = Date.now() - windowStart;
        if (elapsedInWindow >= 60_000) {
          windowStart = Date.now();
          windowTokens = 0;
          windowItems = 0;
        } else if (
          windowTokens + batchTokensEst > TARGET_TPM_PER_KEY ||
          windowItems + batch.length > TARGET_RPM_PER_KEY
        ) {
          const waitMs = 60_500 - elapsedInWindow;
          await sleep(waitMs);
          windowStart = Date.now();
          windowTokens = 0;
          windowItems = 0;
        }

        try {
          const vectors = await embedBatch(texts, apiKey);
          windowTokens += batchTokensEst;
          windowItems += batch.length;
          totalTokensEst += batchTokensEst;

          await Promise.all(
            batch.map((row, i) => {
              const vec = vectors[i];
              if (!vec || vec.length !== DIMS) return Promise.resolve();
              return pool.query(
                `UPDATE prod.faqs SET embedding_v2 = $1 WHERE id = $2`,
                [vec, row.id],
              );
            }),
          );

          completed += batch.length;
          const pct = ((completed / total) * 100).toFixed(1);
          const elapsed = Date.now() - startedAt;
          const rate = completed / Math.max(1, elapsed);
          const eta = (total - completed) / Math.max(0.0001, rate);

          console.log(
            `[Account #${workerId} | ${pct}%] ${completed}/${total} FAQs | ~${totalTokensEst.toLocaleString()} tokens | Elapsed: ${formatDuration(elapsed)} | ETA: ${formatDuration(eta)}`,
          );
        } catch (err) {
          failed += batch.length;
          console.error(
            `[Account #${workerId}] Batch ${idx + 1} failed:`,
            err instanceof Error ? err.message : err,
          );
        }
      }
    };

    await Promise.all(keys.map((key, i) => worker(i + 1, key)));
    console.log(
      `Done! Embedded: ${completed}, Failed: ${failed}, Total time: ${formatDuration(Date.now() - startedAt)}`,
    );
  } finally {
    await pool.end();
  }
};

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exitCode = 1;
});
