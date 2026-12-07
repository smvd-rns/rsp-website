import { describe, expect, it, vi, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "./route";

describe("GET /api/drive-image/[id]", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns 400 for an invalid Drive ID", async () => {
    const req = new NextRequest("http://localhost:3000/api/drive-image/bad");
    const res = await GET(req, { params: Promise.resolve({ id: "bad" }) });
    expect(res.status).toBe(400);
  });

  it("proxies image bytes with shared server/browser cache headers", async () => {
    const bytes = new Uint8Array([1, 2, 3, 4]).buffer;
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(bytes, {
        status: 200,
        headers: { "Content-Type": "image/webp" },
      }),
    );

    const req = new NextRequest(
      "http://localhost:3000/api/drive-image/128dQVoVLqT7WOdsOoqyXRtjprA4H4VkQ?s=600",
    );
    const res = await GET(req, {
      params: Promise.resolve({ id: "128dQVoVLqT7WOdsOoqyXRtjprA4H4VkQ" }),
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      "https://lh3.googleusercontent.com/d/128dQVoVLqT7WOdsOoqyXRtjprA4H4VkQ=s600",
      { next: { revalidate: 604800 } },
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/webp");
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=604800");
  });

  it("redirects to /rsp.webp when upstream Drive fetch fails", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("Forbidden", { status: 403 }),
    );

    const req = new NextRequest(
      "http://localhost:3000/api/drive-image/128dQVoVLqT7WOdsOoqyXRtjprA4H4VkQ",
    );
    const res = await GET(req, {
      params: Promise.resolve({ id: "128dQVoVLqT7WOdsOoqyXRtjprA4H4VkQ" }),
    });

    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("http://localhost:3000/rsp.webp");
  });
});
