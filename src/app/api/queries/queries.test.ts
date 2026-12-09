import { describe, expect, it, vi } from "vitest";

const { mockGetSessionFromRequest } = vi.hoisted(() => ({
  mockGetSessionFromRequest: vi.fn(),
}));

vi.mock("@/lib/auth-server", () => ({
  getSessionFromRequest: mockGetSessionFromRequest,
}));

describe("api/queries route suite", () => {
  it("POST handler rejects unauthenticated guest requests with 401", async () => {
    mockGetSessionFromRequest.mockResolvedValueOnce(null);
    const { POST } = await import("./route");
    expect(typeof POST).toBe("function");

    const req = new Request("https://localhost/api/queries", {
      method: "POST",
      body: JSON.stringify({
        category: "general",
        subject: "Test",
        message: "Test message",
      }),
    });

    const res = await POST(req as any);
    expect(res.status).toBe(401);
  });

  it("POST handler checks required fields when authenticated", async () => {
    mockGetSessionFromRequest.mockResolvedValueOnce({ userId: "user-1" });
    const { POST } = await import("./route");

    const req = new Request("https://localhost/api/queries", {
      method: "POST",
      body: JSON.stringify({}),
    });

    const res = await POST(req as any);
    expect(res.status).toBe(400);
  });

  it("PATCH handler validates query_id and status", async () => {
    const { PATCH } = await import("./route");
    expect(typeof PATCH).toBe("function");

    // Missing fields
    const req1 = new Request("https://localhost/api/queries", {
      method: "PATCH",
      body: JSON.stringify({}),
    });
    const res1 = await PATCH(req1 as any);
    expect(res1.status).toBe(400);

    // Invalid status
    const req2 = new Request("https://localhost/api/queries", {
      method: "PATCH",
      body: JSON.stringify({ query_id: "q-123", status: "invalid_status" }),
    });
    const res2 = await PATCH(req2 as any);
    expect(res2.status).toBe(400);
  });
});
