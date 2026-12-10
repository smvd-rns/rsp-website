import {
  type EmbedModelVersion,
  embedGeminiTextWithFallback,
} from "@/lib/gemini-client";

const MAX_CONCURRENT_EMBEDS = 4;
const QUERY_EMBED_TTL_MS = 10 * 60_000;
const MAX_CACHED_QUERY_EMBEDS = 500;

export interface QueryEmbedResult {
  vector: number[];
  modelVersion: EmbedModelVersion;
}

interface QueueTask {
  query: string;
  resolve: (res: QueryEmbedResult) => void;
  reject: (err: Error) => void;
  onProgress?: (position: number, queueLength: number) => void;
}

const queryEmbedCache = new Map<
  string,
  { result: QueryEmbedResult; expiresAt: number }
>();
const inflightEmbeds = new Map<string, Promise<QueryEmbedResult>>();
const queue: QueueTask[] = [];
let activeCount = 0;

const notifyQueuePositions = () => {
  for (let i = 0; i < queue.length; i++) {
    queue[i].onProgress?.(i + 1, queue.length);
  }
};

const processQueue = () => {
  while (activeCount < MAX_CONCURRENT_EMBEDS && queue.length > 0) {
    const task = queue.shift();
    if (!task) break;
    activeCount++;
    notifyQueuePositions();

    (async () => {
      try {
        const { values, modelVersion } = await embedGeminiTextWithFallback(
          task.query,
          "RETRIEVAL_QUERY",
        );
        const result: QueryEmbedResult = { vector: values, modelVersion };
        if (values.length > 0) {
          if (queryEmbedCache.size >= MAX_CACHED_QUERY_EMBEDS) {
            const oldestKey = queryEmbedCache.keys().next().value;
            if (oldestKey) queryEmbedCache.delete(oldestKey);
          }
          queryEmbedCache.set(task.query.toLowerCase(), {
            result,
            expiresAt: Date.now() + QUERY_EMBED_TTL_MS,
          });
        }
        task.resolve(result);
      } catch (err) {
        task.reject(err instanceof Error ? err : new Error(String(err)));
      } finally {
        activeCount--;
        processQueue();
      }
    })();
  }
};

export const getQueuedQueryEmbedding = (
  q: string,
  onQueuePosition?: (position: number, queueLength: number) => void,
): Promise<QueryEmbedResult> => {
  const key = q.toLowerCase();
  const now = Date.now();
  const cached = queryEmbedCache.get(key);
  if (cached && cached.expiresAt > now) {
    return Promise.resolve(cached.result);
  }

  const existing = inflightEmbeds.get(key);
  if (existing) {
    return existing;
  }

  const promise = new Promise<QueryEmbedResult>((resolve, reject) => {
    queue.push({
      query: q,
      resolve,
      reject,
      onProgress: onQueuePosition,
    });
    notifyQueuePositions();
    processQueue();
  }).finally(() => {
    inflightEmbeds.delete(key);
  });

  inflightEmbeds.set(key, promise);
  return promise;
};
