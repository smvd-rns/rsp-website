const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";
export const GEMINI_EXTRACT_MODEL = "gemini-3.1-flash-lite-preview";
export const GEMINI_FALLBACK_MODELS = [
  "gemini-3.1-flash-lite-preview",
  "gemini-2.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3-flash-preview",
  "gemini-flash-latest",
];
export const GEMINI_EMBED_MODEL = "gemini-embedding-001";
export const GEMINI_EMBED_MODEL_V2 = "gemini-embedding-2";
export const GEMINI_EMBED_DIMS = 768;

const RATE_LIMIT_COOLDOWN_MS = 10 * 60_000; // 10 minutes
const TRANSIENT_COOLDOWN_MS = 15_000; // 15 seconds for 503 high-demand spikes
let roundRobinIndex = 0;
const keyCooldowns = new Map<string, number>();

export const clearGeminiKeyCooldowns = () => {
  keyCooldowns.clear();
};

export const getGeminiKeys = (): string[] => {
  const multi = process.env.GEMINI_API_KEYS || "";
  const single = process.env.GEMINI_API_KEY || "";
  return [...multi.split(","), single]
    .map((k) => k.trim())
    .filter(Boolean)
    .filter((k, idx, arr) => arr.indexOf(k) === idx);
};

const fetchWithKeyRotation = async <T>(
  path: string,
  body: Record<string, unknown>,
): Promise<T> => {
  const keys = getGeminiKeys();
  if (keys.length === 0) {
    throw new Error("No GEMINI_API_KEYS or GEMINI_API_KEY configured");
  }

  const now = Date.now();
  const start = roundRobinIndex % keys.length;
  roundRobinIndex = (roundRobinIndex + 1) % keys.length;

  let lastError: Error | null = null;
  let triedAny = false;

  for (let attempt = 0; attempt < keys.length; attempt++) {
    const key = keys[(start + attempt) % keys.length];
    const cooldownKey = `${path}:${key}`;
    const cooldownUntil = keyCooldowns.get(cooldownKey) ?? 0;
    if (cooldownUntil > now) {
      continue;
    }

    triedAny = true;
    try {
      const res = await fetch(`${GEMINI_BASE}/${path}?key=${key}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (res.status === 429 || res.status === 503) {
        const errText = await res.text();
        const cooldownMs =
          res.status === 503 ? TRANSIENT_COOLDOWN_MS : RATE_LIMIT_COOLDOWN_MS;
        keyCooldowns.set(cooldownKey, Date.now() + cooldownMs);
        lastError = new Error(
          `Gemini rate/capacity error (${res.status}): ${errText.slice(0, 200)}`,
        );
        continue;
      }

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(
          `Gemini API error (${res.status}): ${errText.slice(0, 300)}`,
        );
      }

      return (await res.json()) as T;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }

  if (!triedAny) {
    throw new Error(`All Gemini API keys are in cooldown for ${path}`);
  }

  throw lastError ?? new Error("All Gemini API keys failed");
};

interface GenerateContentResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
}

export const generateGeminiJson = async <T>(
  prompt: string,
  model = GEMINI_EXTRACT_MODEL,
): Promise<T> => {
  const modelsToTry = [
    model,
    ...GEMINI_FALLBACK_MODELS.filter((m) => m !== model),
  ];

  let lastErr: Error | null = null;
  for (const m of modelsToTry) {
    try {
      const data = await fetchWithKeyRotation<GenerateContentResponse>(
        `models/${m}:generateContent`,
        {
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json",
          },
        },
      );

      const raw = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!raw) {
        throw new Error("Empty response from Gemini");
      }
      return JSON.parse(raw) as T;
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
    }
  }
  throw lastErr ?? new Error("All Gemini models failed");
};

interface EmbedContentResponse {
  embedding?: { values?: number[] };
}

export const embedGeminiText = async (
  text: string,
  taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY" = "RETRIEVAL_QUERY",
  model = GEMINI_EMBED_MODEL,
): Promise<number[]> => {
  const trimmed = text.trim().slice(0, 8000);
  if (!trimmed) return [];

  const data = await fetchWithKeyRotation<EmbedContentResponse>(
    `models/${model}:embedContent`,
    {
      model: `models/${model}`,
      content: { parts: [{ text: trimmed }] },
      taskType,
      outputDimensionality: GEMINI_EMBED_DIMS,
    },
  );

  return data.embedding?.values ?? [];
};

export type EmbedModelVersion = "v1" | "v2";

export const embedGeminiTextWithFallback = async (
  text: string,
  taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY" = "RETRIEVAL_QUERY",
): Promise<{ values: number[]; modelVersion: EmbedModelVersion }> => {
  try {
    const values = await embedGeminiText(text, taskType, GEMINI_EMBED_MODEL);
    if (values.length > 0) {
      return { values, modelVersion: "v1" };
    }
  } catch (err) {
    console.warn(
      "[gemini-client] v1 embed failed, trying Gemini Embedding 2:",
      err instanceof Error ? err.message : err,
    );
  }

  const values = await embedGeminiText(text, taskType, GEMINI_EMBED_MODEL_V2);
  return { values, modelVersion: "v2" };
};

export const cosineSimilarity = (a: number[], b: number[]): number => {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
};
