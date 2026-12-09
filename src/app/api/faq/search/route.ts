import { type NextRequest, NextResponse } from "next/server";
import { getQueuedQueryEmbedding } from "@/lib/faq-embed-queue";
import { loadPublishedFaqVectors } from "@/lib/faq-search-cache";
import { cosineSimilarity, getGeminiKeys } from "@/lib/gemini-client";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const STOP_WORDS = new Set([
  "how",
  "what",
  "why",
  "when",
  "where",
  "who",
  "which",
  "whom",
  "to",
  "is",
  "are",
  "am",
  "was",
  "were",
  "be",
  "been",
  "being",
  "the",
  "a",
  "an",
  "in",
  "on",
  "at",
  "for",
  "of",
  "with",
  "by",
  "from",
  "about",
  "into",
  "and",
  "or",
  "but",
  "not",
  "if",
  "so",
  "can",
  "could",
  "should",
  "would",
  "will",
  "shall",
  "may",
  "might",
  "do",
  "does",
  "did",
  "have",
  "has",
  "had",
  "we",
  "i",
  "me",
  "my",
  "our",
  "us",
  "you",
  "your",
  "he",
  "she",
  "it",
  "its",
  "they",
  "them",
  "their",
  "this",
  "that",
  "these",
  "those",
  "one",
  "ones",
]);

const extractSearchTerms = (raw: string): string[] => {
  const tokens = raw
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  const meaningful = tokens.filter((t) => !STOP_WORDS.has(t));
  return meaningful.length > 0 ? meaningful : tokens;
};

const runSearch = async (
  q: string,
  categoryId: number | null,
  tag: string,
  limit: number,
  emit?: (progress: number, message: string) => void,
) => {
  emit?.(15, "Loading knowledge base...");
  let items = await loadPublishedFaqVectors();

  if (categoryId && Number.isFinite(categoryId)) {
    items = items.filter((item) => item.category_id === categoryId);
  }

  if (tag) {
    items = items.filter((item) =>
      item.tags.some((t) => t.toLowerCase() === tag),
    );
  }

  if (!q) {
    return {
      results: items.slice(0, limit).map(({ embedding: _e, ...rest }) => ({
        ...rest,
        score: 1,
      })),
      mode: "browse",
    };
  }

  emit?.(35, "Understanding your question...");

  const terms = extractSearchTerms(q);
  const qPhrase = q.toLowerCase();
  const meaningfulPhrase = terms.join(" ");

  const rawLexicalScores = new Map<number, number>();
  let maxLex = 0;

  for (const item of items) {
    const qLower = item.question.toLowerCase();
    const aLower = item.answer.toLowerCase();
    const tLower = item.tags.join(" ").toLowerCase();

    let score = 0;
    if (qLower.includes(qPhrase)) score += 6;
    if (meaningfulPhrase.length >= 4 && qLower.includes(meaningfulPhrase)) {
      score += 4;
    }

    let matchedTerms = 0;
    for (const term of terms) {
      const inQ = qLower.includes(term);
      const inT = tLower.includes(term);
      const inA = aLower.includes(term);
      if (inQ || inT || inA) matchedTerms++;
      if (inQ) score += 2.5;
      if (inT) score += 2.0;
      if (inA) score += 0.6;
    }

    if (terms.length > 1 && matchedTerms === terms.length) {
      score += 4;
    }

    if (score > 0) {
      rawLexicalScores.set(item.id, score);
      if (score > maxLex) maxLex = score;
    }
  }

  let queryEmbedding: number[] = [];
  let usedSemantic = false;
  if (getGeminiKeys().length > 0 && items.some((i) => i.embedding?.length)) {
    try {
      emit?.(55, `Matching meaning across ${items.length} teachings...`);
      queryEmbedding = await getQueuedQueryEmbedding(q, (pos) => {
        if (pos > 0) {
          emit?.(
            45,
            `In queue (position #${pos}) — finding your exact answer...`,
          );
        }
      });
      usedSemantic = queryEmbedding.length > 0;
    } catch (err) {
      console.warn("[faq/search] Semantic embed fallback to lexical:", err);
    }
  }

  emit?.(85, "Ranking and polishing best matching answers...");

  const ranked = items
    .map((item) => {
      const rawLex = rawLexicalScores.get(item.id) ?? 0;
      const lex = maxLex > 0 ? rawLex / maxLex : 0;
      const sem =
        usedSemantic && item.embedding?.length
          ? Math.max(0, cosineSimilarity(queryEmbedding, item.embedding))
          : 0;
      const combined = usedSemantic ? sem * 0.65 + lex * 0.35 : lex;
      return { item, score: combined, lex, sem };
    })
    .filter((entry) =>
      usedSemantic ? entry.score >= 0.35 || entry.lex > 0 : entry.lex > 0,
    )
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ item, score }) => {
      const { embedding: _e, ...rest } = item;
      return { ...rest, score: Number(score.toFixed(4)) };
    });

  return {
    results: ranked,
    mode: usedSemantic ? "hybrid" : "lexical",
  };
};

export async function GET(request: NextRequest) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`faq-search:${ip}`, 30, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many search requests. Please wait a moment." },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSec) },
        },
      );
    }

    const sp = request.nextUrl.searchParams;
    const q = (sp.get("q") || "").trim().slice(0, 300);
    const categoryId = sp.get("category_id")
      ? Number(sp.get("category_id"))
      : null;
    const tag = (sp.get("tag") || "").trim().toLowerCase();
    const limit = Math.min(50, Math.max(1, Number(sp.get("limit")) || 20));
    const stream = sp.get("stream") === "1";

    if (!stream) {
      const result = await runSearch(q, categoryId, tag, limit);
      return NextResponse.json(result);
    }

    const encoder = new TextEncoder();
    const readable = new ReadableStream({
      async start(controller) {
        const send = (payload: Record<string, unknown>) => {
          controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
        };
        try {
          const data = await runSearch(
            q,
            categoryId,
            tag,
            limit,
            (progress, message) => send({ progress, message }),
          );
          send({
            progress: 100,
            message: "Done!",
            done: true,
            results: data.results,
            mode: data.mode,
          });
        } catch (err) {
          send({
            error: err instanceof Error ? err.message : "Failed to search FAQs",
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
    console.error("[faq/search] Error:", error);
    return NextResponse.json(
      { error: "Failed to search FAQs" },
      { status: 500 },
    );
  }
}
