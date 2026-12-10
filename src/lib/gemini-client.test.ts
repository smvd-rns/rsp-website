import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearGeminiKeyCooldowns,
  embedGeminiTextWithFallback,
} from "./gemini-client";

describe("src/lib/gemini-client.ts cooldown & fallback", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    clearGeminiKeyCooldowns();
    process.env = {
      ...originalEnv,
      GEMINI_API_KEYS: "key-1,key-2",
      GEMINI_API_KEY: "",
    };
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  it("skips a 429 key on v1 for subsequent calls while still using healthy v1 keys", async () => {
    const fetchMock = vi
      .fn()
      // Call 1: key-1 -> 429 on v1, key-2 -> 200 on v1
      .mockResolvedValueOnce(new Response("rate limit", { status: 429 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ embedding: { values: [0.1, 0.2] } }), {
          status: 200,
        }),
      )
      // Call 2: key-1 is in cooldown, so only key-2 is called on v1
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ embedding: { values: [0.3, 0.4] } }), {
          status: 200,
        }),
      );

    vi.stubGlobal("fetch", fetchMock);

    const r1 = await embedGeminiTextWithFallback("hello");
    expect(r1.modelVersion).toBe("v1");
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const r2 = await embedGeminiTextWithFallback("world");
    expect(r2.modelVersion).toBe("v1");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("goes straight to v2 on subsequent searches when all v1 keys are in cooldown", async () => {
    const fetchMock = vi
      .fn()
      // Call 1: both v1 keys 429, then v2 succeeds
      .mockResolvedValueOnce(new Response("rate limit", { status: 429 }))
      .mockResolvedValueOnce(new Response("rate limit", { status: 429 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ embedding: { values: [0.5, 0.6] } }), {
          status: 200,
        }),
      )
      // Call 2: all v1 keys in cooldown -> 0 v1 calls, 1 v2 call
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ embedding: { values: [0.7, 0.8] } }), {
          status: 200,
        }),
      );

    vi.stubGlobal("fetch", fetchMock);

    const r1 = await embedGeminiTextWithFallback("first");
    expect(r1.modelVersion).toBe("v2");
    expect(fetchMock).toHaveBeenCalledTimes(3);

    const r2 = await embedGeminiTextWithFallback("second");
    expect(r2.modelVersion).toBe("v2");
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(String(fetchMock.mock.calls[3][0])).toContain("gemini-embedding-2");
  });
});
