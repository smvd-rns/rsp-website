import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockQuery = vi.fn();
const mockGetSession = vi.fn();

vi.mock("@/lib/db", () => ({
  default: { query: mockQuery },
}));

vi.mock("@/lib/auth-server", () => ({
  getSessionFromRequest: mockGetSession,
}));

describe("src/app/api/admin/quick-answers/route.ts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSession.mockResolvedValue({
      userId: "1",
      email: "admin@example.com",
      name: "Admin",
      role: 1,
    });
  });

  it("rejects non-admin users with 403", async () => {
    mockGetSession.mockResolvedValueOnce({
      userId: "42",
      email: "user@example.com",
      role: 2,
    });

    const { GET } = await import("./route");
    const req = new NextRequest(
      "http://localhost:3000/api/admin/quick-answers",
    );
    const res = await GET(req);
    expect(res.status).toBe(403);
  });

  it("returns quick answers from database", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] }) // CREATE TABLE IF NOT EXISTS
      .mockResolvedValueOnce({
        rows: [
          {
            id: "qa-1",
            title: "Greeting",
            category: "General",
            preview: "Hare Krishna...",
            content: "Hare Krishna!\n\nYs\nMedia Team",
          },
        ],
      });

    const { GET } = await import("./route");
    const req = new NextRequest(
      "http://localhost:3000/api/admin/quick-answers",
    );
    const res = await GET(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.quickAnswers).toHaveLength(1);
    expect(json.quickAnswers[0].id).toBe("qa-1");
  });

  it("creates a new quick answer with POST", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] }) // CREATE TABLE IF NOT EXISTS
      .mockResolvedValueOnce({ rows: [{ next_order: 6 }] }) // MAX sort_order
      .mockResolvedValueOnce({
        rows: [
          {
            id: "qa-new",
            title: "New Template",
            category: "Technical",
            preview: "Please clear cache...",
            content: "Please clear cache.\n\nYs\nMedia Team",
          },
        ],
      });

    const { POST } = await import("./route");
    const req = new NextRequest(
      "http://localhost:3000/api/admin/quick-answers",
      {
        method: "POST",
        body: JSON.stringify({
          title: "New Template",
          category: "Technical",
          content: "Please clear cache.\n\nYs\nMedia Team",
        }),
      },
    );

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(json.quickAnswer.title).toBe("New Template");
  });

  it("updates an existing quick answer with PATCH", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] }) // CREATE TABLE IF NOT EXISTS
      .mockResolvedValueOnce({
        rows: [
          {
            id: "qa-1",
            title: "Updated Title",
            category: "General",
            preview: "Updated body...",
            content: "Updated body\n\nYs\nMedia Team",
          },
        ],
      });

    const { PATCH } = await import("./route");
    const req = new NextRequest(
      "http://localhost:3000/api/admin/quick-answers",
      {
        method: "PATCH",
        body: JSON.stringify({
          id: "qa-1",
          title: "Updated Title",
          category: "General",
          content: "Updated body\n\nYs\nMedia Team",
        }),
      },
    );

    const res = await PATCH(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.quickAnswer.title).toBe("Updated Title");
  });

  it("deletes a quick answer with DELETE", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] }) // CREATE TABLE IF NOT EXISTS
      .mockResolvedValueOnce({ rows: [{ id: "qa-1" }] });

    const { DELETE } = await import("./route");
    const req = new NextRequest(
      "http://localhost:3000/api/admin/quick-answers?id=qa-1",
      { method: "DELETE" },
    );

    const res = await DELETE(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.id).toBe("qa-1");
  });
});
