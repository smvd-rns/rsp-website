import { beforeEach, describe, expect, it, vi } from "vitest";
import { query } from "@/lib/db";
import { createEvent, createSpeaker, createVenue } from "./dictionary-actions";

vi.mock("@/lib/auth-utils", () => ({
  verifyAdmin: vi.fn().mockResolvedValue({ id: "admin-1" }),
}));

vi.mock("@/lib/db", () => ({
  query: vi.fn(),
}));

describe("dictionary-actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates a new venue in prod.venues when it does not exist", async () => {
    const mockQuery = vi.mocked(query);
    mockQuery
      .mockResolvedValueOnce({ rows: [] } as never) // existing check
      .mockResolvedValueOnce({
        rows: [{ id: 12, name: "Yavatmal" }],
      } as never) // insert
      .mockResolvedValueOnce({ rows: [] } as never); // sync_meta

    const res = await createVenue(" Yavatmal ");
    expect(res).toEqual({ id: 12, name: "Yavatmal" });
    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO prod.venues"),
      ["Yavatmal"],
    );
  });

  it("returns existing speaker instead of duplicating", async () => {
    const mockQuery = vi.mocked(query);
    mockQuery.mockResolvedValueOnce({
      rows: [{ id: 1, name: "HG Radheshyam Das" }],
    } as never);

    const res = await createSpeaker("HG Radheshyam Das");
    expect(res).toEqual({ id: 1, name: "HG Radheshyam Das" });
    expect(mockQuery).toHaveBeenCalledTimes(1);
  });

  it("creates a new event in prod.events", async () => {
    const mockQuery = vi.mocked(query);
    mockQuery
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockResolvedValueOnce({
        rows: [{ id: 5, name: "Janmashtami", short_name: "JM" }],
      } as never)
      .mockResolvedValueOnce({ rows: [] } as never);

    const res = await createEvent({ name: "Janmashtami", short_name: "JM" });
    expect(res).toEqual({ id: 5, name: "Janmashtami", short_name: "JM" });
  });
});
