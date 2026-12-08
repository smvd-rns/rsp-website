import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { query } from "./db";
import {
  deleteDriveItemDirect,
  getDrivePathSegmentsFromRoot,
  getRecordingRecFolderId,
  moveFileToFolder,
  moveItemToTrashPath,
  resolveActivePathFolderId,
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
        // isDriveItemActive / resolveExistingRecFolderId checks
        if (url.includes("fields=id,mimeType,trashed,parents")) {
          const itemId = url.includes("rec-audio-1")
            ? "rec-audio-1"
            : "rec-video-1";
          return new Response(
            JSON.stringify({
              id: itemId,
              mimeType: "application/vnd.google-apps.folder",
              trashed: false,
            }),
            { status: 200 },
          );
        }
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

  it("returns rec_* folder ID directly when fileId itself is a rec_* folder", async () => {
    vi.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("oauth2.googleapis.com/token")) {
        return new Response(
          JSON.stringify({ access_token: "tok", expires_in: 3600 }),
          { status: 200 },
        );
      }
      if (url.includes("/files/rec-folder-1")) {
        return new Response(
          JSON.stringify({
            id: "rec-folder-1",
            name: "rec_CC Madhya Lila",
            mimeType: "application/vnd.google-apps.folder",
            parents: ["cat-folder-1"],
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    const folderId = await getRecordingRecFolderId("rec-folder-1");
    expect(folderId).toBe("rec-folder-1");
  });

  it("routes video items to CVMS/trash/Radheshyam Das Videos and audio items to CVMS/trash/Radheshyam Das", async () => {
    vi.resetModules();
    process.env.ROOT_FOLDER_ID = "audio-root";
    process.env.ROOT_VIDEO_FOLDER_ID = "video-root";
    const { moveItemToTrashPath: freshMoveItemToTrashPath } = await import(
      "./gdrive-service"
    );

    const movedToParents: string[] = [];
    vi.spyOn(global, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes("oauth2.googleapis.com/token")) {
        return new Response(
          JSON.stringify({ access_token: "tok", expires_in: 3600 }),
          { status: 200 },
        );
      }
      if (url.includes("/files/audio-root?fields=parents")) {
        return new Response(JSON.stringify({ parents: ["cvms-root"] }), {
          status: 200,
        });
      }
      if (url.includes("q=")) {
        const decoded = decodeURIComponent(url);
        if (
          decoded.includes("'cvms-root' in parents") &&
          decoded.includes("name = 'trash'")
        ) {
          return new Response(
            JSON.stringify({ files: [{ id: "cvms-trash", name: "trash" }] }),
            { status: 200 },
          );
        }
        if (
          decoded.includes("'cvms-trash' in parents") &&
          decoded.includes("name = 'Radheshyam Das'")
        ) {
          return new Response(
            JSON.stringify({
              files: [{ id: "audio-trash", name: "Radheshyam Das" }],
            }),
            { status: 200 },
          );
        }
        if (
          decoded.includes("'cvms-trash' in parents") &&
          decoded.includes("name = 'Radheshyam Das Videos'")
        ) {
          return new Response(
            JSON.stringify({
              files: [{ id: "video-trash", name: "Radheshyam Das Videos" }],
            }),
            { status: 200 },
          );
        }
        if (decoded.includes("'audio-trash' in parents")) {
          return new Response(
            JSON.stringify({
              files: [{ id: "audio-trash-cat", name: "Daily" }],
            }),
            { status: 200 },
          );
        }
        if (decoded.includes("'video-trash' in parents")) {
          return new Response(
            JSON.stringify({
              files: [{ id: "video-trash-cat", name: "Daily" }],
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ files: [] }), { status: 200 });
      }
      if (url.includes("/files/item-audio?") && !init?.method) {
        return new Response(JSON.stringify({ parents: ["orig-a"] }), {
          status: 200,
        });
      }
      if (url.includes("/files/item-video?") && !init?.method) {
        return new Response(JSON.stringify({ parents: ["orig-v"] }), {
          status: 200,
        });
      }
      if (init?.method === "PATCH") {
        const match = url.match(/addParents=([^&]+)/);
        if (match) movedToParents.push(match[1]);
        return new Response(JSON.stringify({ id: "ok" }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    const audioRes = await freshMoveItemToTrashPath(
      "item-audio",
      ["Daily"],
      false,
    );
    const videoRes = await freshMoveItemToTrashPath(
      "item-video",
      ["Daily"],
      true,
    );

    expect(audioRes.targetFolderId).toBe("audio-trash-cat");
    expect(videoRes.targetFolderId).toBe("video-trash-cat");
    expect(movedToParents).toEqual(["audio-trash-cat", "video-trash-cat"]);
  });

  it("walks Drive parent chain up to audio root via getDrivePathSegmentsFromRoot", async () => {
    vi.resetModules();
    process.env.ROOT_FOLDER_ID = "audio-root";
    process.env.ROOT_VIDEO_FOLDER_ID = "video-root";
    const { getDrivePathSegmentsFromRoot: freshGetPath } = await import(
      "./gdrive-service"
    );

    vi.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("oauth2.googleapis.com/token")) {
        return new Response(
          JSON.stringify({ access_token: "tok", expires_in: 3600 }),
          { status: 200 },
        );
      }
      if (url.includes("/files/audio-root?fields=parents")) {
        return new Response(JSON.stringify({ parents: ["cvms-root"] }), {
          status: 200,
        });
      }
      if (url.includes("q=")) {
        return new Response(
          JSON.stringify({ files: [{ id: "cvms-trash", name: "trash" }] }),
          { status: 200 },
        );
      }
      if (url.includes("/files/rec-1")) {
        return new Response(
          JSON.stringify({ id: "rec-1", name: "rec_Talk", parents: ["cat-2"] }),
          { status: 200 },
        );
      }
      if (url.includes("/files/cat-2")) {
        return new Response(
          JSON.stringify({
            id: "cat-2",
            name: "Chaitanya Leela",
            parents: ["cat-1"],
          }),
          { status: 200 },
        );
      }
      if (url.includes("/files/cat-1")) {
        return new Response(
          JSON.stringify({
            id: "cat-1",
            name: "Daily Reading",
            parents: ["audio-root"],
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    const segs = await freshGetPath("rec-1", false);
    expect(segs).toEqual(["Daily Reading", "Chaitanya Leela"]);
  });

  it("resolves parent rec_* folder instead of moving audio file when existingFolderId is a file inside rec_*", async () => {
    vi.resetModules();
    process.env.ROOT_FOLDER_ID = "audio-root";
    process.env.ROOT_VIDEO_FOLDER_ID = "video-root";
    const { query: freshQuery } = await import("./db");
    const { resolveRecordingDualFolderIds: freshResolveRec } = await import(
      "./gdrive-service"
    );

    vi.mocked(freshQuery).mockResolvedValue({
      rows: [
        {
          id: 42,
          name: "More Hindi lectures",
          path: "42",
          gdriveid: "cat-audio-folder",
          videogdriveid: "cat-video-folder",
        },
      ],
    } as never);

    const movedIds: string[] = [];
    vi.spyOn(global, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes("oauth2.googleapis.com/token")) {
        return new Response(
          JSON.stringify({ access_token: "tok", expires_in: 3600 }),
          { status: 200 },
        );
      }
      if (url.includes("/files/cat-audio-folder")) {
        return new Response(
          JSON.stringify({ id: "cat-audio-folder", trashed: false }),
          { status: 200 },
        );
      }
      if (url.includes("/files/cat-video-folder")) {
        return new Response(
          JSON.stringify({ id: "cat-video-folder", trashed: false }),
          { status: 200 },
        );
      }
      if (url.includes("/files/audio-file-1?fields=id,mimeType,trashed,parents")) {
        return new Response(
          JSON.stringify({
            id: "audio-file-1",
            mimeType: "audio/mpeg",
            trashed: false,
            parents: ["rec-folder-existing"],
          }),
          { status: 200 },
        );
      }
      if (url.includes("/files/rec-folder-existing?fields=id,name,mimeType,trashed")) {
        return new Response(
          JSON.stringify({
            id: "rec-folder-existing",
            name: "rec_Bhagavatam",
            mimeType: "application/vnd.google-apps.folder",
            trashed: false,
          }),
          { status: 200 },
        );
      }
      if (url.includes("/files/rec-folder-existing?fields=parents")) {
        return new Response(
          JSON.stringify({ parents: ["cat-audio-folder"] }),
          { status: 200 },
        );
      }
      if (init?.method === "PATCH") {
        movedIds.push(url);
        return new Response(JSON.stringify({ id: "ok" }), { status: 200 });
      }
      if (url.includes("q=")) {
        return new Response(
          JSON.stringify({ files: [{ id: "rec-video-1", name: "rec_Bhagavatam" }] }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    const res = await freshResolveRec(42, "Bhagavatam", "audio-file-1", null);
    expect(res.folderId).toBe("rec-folder-existing");
    expect(movedIds.some((u) => u.includes("audio-file-1"))).toBe(false);
  });

  it("creates/ensures rec_* folder when existingFolderId is a file directly in category folder", async () => {
    vi.resetModules();
    process.env.ROOT_FOLDER_ID = "audio-root";
    process.env.ROOT_VIDEO_FOLDER_ID = "video-root";
    const { query: freshQuery } = await import("./db");
    const { resolveRecordingDualFolderIds: freshResolveRec } = await import(
      "./gdrive-service"
    );

    vi.mocked(freshQuery).mockResolvedValue({
      rows: [
        {
          id: 42,
          name: "More Hindi lectures",
          path: "42",
          gdriveid: "cat-audio-folder",
          videogdriveid: "cat-video-folder",
        },
      ],
    } as never);

    vi.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("oauth2.googleapis.com/token")) {
        return new Response(
          JSON.stringify({ access_token: "tok", expires_in: 3600 }),
          { status: 200 },
        );
      }
      if (url.includes("/files/cat-audio-folder?fields=id,trashed")) {
        return new Response(
          JSON.stringify({ id: "cat-audio-folder", trashed: false }),
          { status: 200 },
        );
      }
      if (url.includes("/files/cat-video-folder?fields=id,trashed")) {
        return new Response(
          JSON.stringify({ id: "cat-video-folder", trashed: false }),
          { status: 200 },
        );
      }
      if (url.includes("/files/audio-file-2?fields=id,mimeType,trashed,parents")) {
        return new Response(
          JSON.stringify({
            id: "audio-file-2",
            mimeType: "audio/mpeg",
            trashed: false,
            parents: ["cat-audio-folder"],
          }),
          { status: 200 },
        );
      }
      if (url.includes("/files/cat-audio-folder?fields=id,name,mimeType,trashed")) {
        return new Response(
          JSON.stringify({
            id: "cat-audio-folder",
            name: "More Hindi lectures",
            mimeType: "application/vnd.google-apps.folder",
            trashed: false,
          }),
          { status: 200 },
        );
      }
      if (url.includes("q=")) {
        return new Response(
          JSON.stringify({ files: [{ id: "ensured-rec-folder", name: "rec_Bhagavatam" }] }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    const res = await freshResolveRec(42, "Bhagavatam", "audio-file-2", null);
    expect(res.folderId).toBe("ensured-rec-folder");
  });

  it("creates CVMS / Photo Gallery / Year / Month / Event Title folder hierarchy", async () => {
    vi.resetModules();
    process.env.ROOT_FOLDER_ID = "audio-root";
    const { resolvePhotoAlbumFolderId } = await import("./gdrive-service");

    const createdCalls: Array<{ name: string; parent?: string }> = [];
    vi.spyOn(global, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes("oauth2.googleapis.com/token")) {
        return new Response(
          JSON.stringify({ access_token: "tok", expires_in: 3600 }),
          { status: 200 },
        );
      }
      if (url.includes("/files/audio-root?fields=parents")) {
        return new Response(JSON.stringify({ parents: ["cvms-root"] }), {
          status: 200,
        });
      }
      if (url.includes("q=")) {
        return new Response(JSON.stringify({ files: [] }), { status: 200 });
      }
      if (init?.method === "POST" && url.includes("/permissions")) {
        return new Response(JSON.stringify({ id: "perm-1" }), { status: 200 });
      }
      if (init?.method === "POST" && init.body) {
        const parsed = JSON.parse(String(init.body));
        createdCalls.push({
          name: parsed.name,
          parent: parsed.parents?.[0],
        });
        return new Response(
          JSON.stringify({ id: `id-${parsed.name}`, name: parsed.name }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    const folderId = await resolvePhotoAlbumFolderId(
      "2026-12-08",
      "Sadbhavna Program",
      null,
      "Pune",
    );

    expect(folderId).toBe("id-2026-Dec-08_Pune_Sadbhavna Program");
    expect(createdCalls).toEqual([
      { name: "Photo Gallery", parent: "cvms-root" },
      { name: "2026", parent: "id-Photo Gallery" },
      { name: "December", parent: "id-2026" },
      { name: "2026-Dec-08_Pune_Sadbhavna Program", parent: "id-December" },
    ]);
  });
});
