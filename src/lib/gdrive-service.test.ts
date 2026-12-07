import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { query } from "./db";
import {
  deleteDriveItemDirect,
  moveFileToFolder,
  resolveCategoryDualFolderIds,
  resolveRecordingDualFolderIds,
} from "./gdrive-service";

vi.mock("./db", () => ({
  query: vi.fn(),
}));

describe("gdrive-service", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      GOOGLE_CLIENT_ID: "cid",
      GOOGLE_CLIENT_SECRET: "csecret",
      GOOGLE_REFRESH_TOKEN: "rtoken",
    };
    vi.clearAllMocks();
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  it("moves a file to a new parent folder and removes old parents", async () => {
    const fetchSpy = vi
      .spyOn(global, "fetch")
      // 1. OAuth token
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ access_token: "tok", expires_in: 3600 }),
          { status: 200 },
        ),
      )
      // 2. GET parents
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ parents: ["old-parent"] }), {
          status: 200,
        }),
      )
      // 3. PATCH move
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: "file-1" }), { status: 200 }),
      );

    await moveFileToFolder("file-1", "new-parent");

    expect(fetchSpy).toHaveBeenCalledTimes(3);
    const patchCall = fetchSpy.mock.calls[2];
    expect(String(patchCall[0])).toContain("addParents=new-parent");
    expect(String(patchCall[0])).toContain("removeParents=old-parent");
    expect(patchCall[1]?.method).toBe("PATCH");
    expect(patchCall[1]?.body).toBe("{}");
  });

  it("throws when moveFileToFolder fails instead of swallowing the error", async () => {
    vi.spyOn(global, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ access_token: "tok", expires_in: 3600 }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response("Permission denied", { status: 403 }),
      );

    await expect(moveFileToFolder("file-1", "new-parent")).rejects.toThrow(
      "Google Drive API error (403): Permission denied",
    );
  });

  it("moves active recording folder into the new category folder", async () => {
    const mockQuery = vi.mocked(query);
    mockQuery.mockResolvedValueOnce({
      rows: [
        {
          id: 20,
          name: "New Category",
          path: "",
          gdriveid: "new-cat-audio",
          videogdriveid: "new-cat-video",
        },
      ],
    } as never);

    const fetchSpy = vi
      .spyOn(global, "fetch")
      .mockImplementation(async (input, init) => {
        const url = String(input);
        if (url.includes("oauth2.googleapis.com/token")) {
          return new Response(
            JSON.stringify({ access_token: "tok", expires_in: 3600 }),
            { status: 200 },
          );
        }
        // Root folders lookup
        if (url.includes("q=")) {
          return new Response(
            JSON.stringify({ files: [{ id: "root-id", name: "root" }] }),
            { status: 200 },
          );
        }
        // isDriveItemActive checks
        if (url.includes("fields=id,trashed")) {
          return new Response(JSON.stringify({ id: "ok", trashed: false }), {
            status: 200,
          });
        }
        // moveFileToFolder GET parents
        if (url.includes("fields=parents")) {
          return new Response(JSON.stringify({ parents: ["old-cat"] }), {
            status: 200,
          });
        }
        // moveFileToFolder PATCH
        if (init?.method === "PATCH") {
          return new Response(JSON.stringify({ id: "moved" }), { status: 200 });
        }
        return new Response("{}", { status: 200 });
      });

    const res = await resolveRecordingDualFolderIds(
      20,
      "My Lecture",
      "rec-audio-1",
      "rec-video-1",
    );

    expect(res).toEqual({
      folderId: "rec-audio-1",
      videoFolderId: "rec-video-1",
    });

    const patchUrls = fetchSpy.mock.calls
      .filter((c) => c[1]?.method === "PATCH")
      .map((c) => String(c[0]));
    expect(
      patchUrls.some(
        (u) =>
          u.includes("/files/rec-audio-1?") &&
          u.includes("addParents=new-cat-audio") &&
          u.includes("removeParents=old-cat"),
      ),
    ).toBe(true);
    expect(
      patchUrls.some(
        (u) =>
          u.includes("/files/rec-video-1?") &&
          u.includes("addParents=new-cat-video") &&
          u.includes("removeParents=old-cat"),
      ),
    ).toBe(true);
  });

  it("throws instead of returning root folders when category is missing", async () => {
    const mockQuery = vi.mocked(query);
    mockQuery.mockResolvedValueOnce({ rows: [] } as never);

    vi.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("oauth2.googleapis.com/token")) {
        return new Response(
          JSON.stringify({ access_token: "tok", expires_in: 3600 }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({ files: [{ id: "root-id", name: "root" }] }),
        { status: 200 },
      );
    });

    await expect(resolveCategoryDualFolderIds(99999)).rejects.toThrow(
      "Category 99999 not found",
    );
  });

  it("moves item to Drive Trash on deleteDriveItemDirect and refuses root folders", async () => {
    const fetchSpy = vi
      .spyOn(global, "fetch")
      .mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes("oauth2.googleapis.com/token")) {
          return new Response(
            JSON.stringify({ access_token: "tok", expires_in: 3600 }),
            { status: 200 },
          );
        }
        if (url.includes("q=")) {
          return new Response(
            JSON.stringify({ files: [{ id: "root-id", name: "root" }] }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ id: "file-123", trashed: true }), {
          status: 200,
        });
      });

    await expect(deleteDriveItemDirect("root-id")).rejects.toThrow(
      "Refusing to trash or delete protected root Google Drive folder",
    );

    const res = await deleteDriveItemDirect("file-123");
    expect(res).toEqual({ success: true });
    const filePatch = fetchSpy.mock.calls.find((c) =>
      String(c[0]).includes("/files/file-123"),
    );
    expect(filePatch?.[1]?.method).toBe("PATCH");
    expect(filePatch?.[1]?.body).toBe(JSON.stringify({ trashed: true }));
  });
});
