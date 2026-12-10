import { type NextRequest, NextResponse } from "next/server";
import { getQueuedQueryEmbedding } from "@/lib/faq-embed-queue";
import { scoreFaqsLexically } from "@/lib/faq-local-search";
import { loadPublishedFaqVectors } from "@/lib/faq-search-cache";
import { cosineSimilarity, getGeminiKeys } from "@/lib/gemini-client";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const toIsoDate = (val: unknown): string | null => {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  const str = String(val).trim();
  const match = str.match(/^\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : null;
};

const runSearch = async (
  q: string,
  categoryId: number | null,
  tag: string,
  limit: number,
  emit?: (progress: number, message: string) => void,
  dateFrom?: string | null,
  dateTo?: string | null,
) => {
  emit?.(15, "Loading knowledge base...");
  let items = await loadPublishedFaqVectors();

  if (categoryId && Number.isFinite(categoryId)) {
    items = items.filter(
      (item) =>
        item.category_id === categoryId ||
        Boolean(item.category_ids?.includes(categoryId)),
    );
  }

  if (tag) {
    items = items.filter((item) =>
      item.tags.some((t) => t.toLowerCase() === tag),
    );
  }

  if (dateFrom || dateTo) {
    items = items.filter((item) => {
      const d = toIsoDate(item.source_date);
      if (!d) return false;
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo) return false;
      return true;
    });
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

  const lexicalScores = scoreFaqsLexically(items, q);

  let queryEmbedding: number[] = [];
  let modelVersion: "v1" | "v2" = "v1";
  let usedSemantic = false;
  if (
    getGeminiKeys().length > 0 &&
    items.some((i) => i.embedding?.length || i.embedding_v2?.length)
  ) {
    try {
      emit?.(55, `Matching meaning across ${items.length} teachings...`);
      const embedRes = await getQueuedQueryEmbedding(q, (pos) => {
        if (pos > 0) {
          emit?.(
            45,
            `In queue (position #${pos}) — finding your exact answer...`,
          );
        }
      });
      queryEmbedding = embedRes.vector;
      modelVersion = embedRes.modelVersion;
      usedSemantic = queryEmbedding.length > 0;
    } catch (err) {
      console.warn("[faq/search] Semantic embed fallback to lexical:", err);
    }
  }

  emit?.(85, "Ranking and polishing best matching answers...");

  const rankedAll = items
    .map((item) => {
      const lex = lexicalScores.get(item.id) ?? 0;
      const targetVec =
        modelVersion === "v2" ? item.embedding_v2 : item.embedding;
      const sem =
        usedSemantic && targetVec?.length
          ? Math.max(0, cosineSimilarity(queryEmbedding, targetVec))
          : 0;
      const combined = usedSemantic ? sem * 0.65 + lex * 0.35 : lex;
      return { item, score: combined, lex, sem };
    })
    .sort((a, b) => b.score - a.score);

  const topLex = rankedAll[0]?.lex ?? 0;
  const minLex = Math.max(0.15, topLex * 0.45);

  const ranked = rankedAll
    .filter((entry) =>
      usedSemantic
        ? entry.score >= 0.35 || entry.lex >= minLex
        : entry.lex >= minLex,
    )
    .slice(0, limit)
    .map(({ item, score }) => {
      const { embedding: _e, embedding_v2: _e2, ...rest } = item;
      return { ...rest, score: Number(score.toFixed(4)) };
    });

  return {
    results: ranked,
    mode: usedSemantic
      ? modelVersion === "v2"
        ? "hybrid-v2"
        : "hybrid"
      : "lexical",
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
    const dateFromRaw = (sp.get("dateFrom") || "").trim();
    const dateToRaw = (sp.get("dateTo") || "").trim();
    const dateFrom = /^\d{4}-\d{2}-\d{2}$/.test(dateFromRaw)
      ? dateFromRaw
      : null;
    const dateTo = /^\d{4}-\d{2}-\d{2}$/.test(dateToRaw) ? dateToRaw : null;
    const limit = Math.min(50, Math.max(1, Number(sp.get("limit")) || 20));
    const stream = sp.get("stream") === "1";

    if (!stream) {
      const result = await runSearch(
        q,
        categoryId,
        tag,
        limit,
        undefined,
        dateFrom,
        dateTo,
      );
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
            dateFrom,
            dateTo,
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
