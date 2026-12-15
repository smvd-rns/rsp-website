import { describe, expect, it, vi } from "vitest";

const mockGetSessionFromRequest = vi.fn();

vi.mock("@/lib/auth-server", () => ({
  getSessionFromRequest: (...args: unknown[]) => mockGetSessionFromRequest(...args),
}));

vi.mock("@/lib/supabase-server", () => ({
  getSupabaseServerClient: () => ({
    from: () => ({
      insert: () => ({
        select: () => ({
          single: () =>
            Promise.resolve({
              data: { id: "rep_1", message: "Answer" },
              error: null,
            }),
        }),
      }),
      update: () => ({
        eq: () => Promise.resolve({ error: null }),
      }),
    }),
  }),
}));

describe("api/queries/reply/route suite", () => {
  it("POST rejects unauthenticated requests", async () => {
    mockGetSessionFromRequest.mockResolvedValueOnce(null);
    const { POST } = await import("./route");
    const req = new Request("https://localhost/api/queries/reply", {
      method: "POST",
      body: JSON.stringify({
        query_id: "q_1",
        message: "Unauthorized attempt",
      }),
    });

    const res = await POST(req as any);
    expect(res.status).toBe(401);
  });

  it("POST inserts reply for authorized admin", async () => {
    mockGetSessionFromRequest.mockResolvedValueOnce({
      userId: "1",
      email: "admin@example.com",
      name: "Admin",
      role: 1,
    });
    const { POST } = await import("./route");
    const req = new Request("https://localhost/api/queries/reply", {
      method: "POST",
      body: JSON.stringify({
        query_id: "q_1",
        message: "Hare Krishna! Here is your answer.",
      }),
    });

    const res = await POST(req as any);
    expect(res.status).toBe(200);
  });
});
